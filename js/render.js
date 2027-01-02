// Renderer: lighting model, sky, water, HDR post-processing.
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, smooth } from './noise.js';

const V3 = THREE.Vector3, C = (r, g, b) => new V3(r, g, b);
export const NPL = 8;

// Uniforms shared by every material in the game.
export const U = {
  uTime: { value: 0 }, uSun: { value: C(0, 1, 0) }, uTrueSun: { value: C(0, 1, 0) }, uSunCol: { value: C(1, 1, 1) }, uTop: { value: C(0.2, 0.4, 0.8) }, uHor: { value: C(0.7, 0.8, 0.9) },
  uGlow: { value: C(1, 0.8, 0.5) }, uAmb: { value: C(0.5, 0.6, 0.8) }, uNight: { value: 0 }, uFar: { value: 120 }, uCave: { value: 0 }, uFlick: { value: 1 }, uFeet: { value: C(0, 0, 0) },
  uHaze: { value: new THREE.Vector4(0.6, 0.7, 0.8, 0) }, uPL: { value: Array.from({ length: NPL }, () => new THREE.Vector4(0, 0, 0, 1)) }, uPLc: { value: Array.from({ length: NPL }, () => C(0, 0, 0)) },
  uAlb: { value: null }, uNrm: { value: null }, uUnder: { value: 0 }, uDim: { value: 0 }, uFill: { value: C(0, 0, 0) }, uLift: { value: 0.11 }, uCamP: { value: C(0, 0, 0) },
};

const GLSL_SKY = /* glsl */`
uniform float uTime, uNight, uFar, uCave, uFlick, uUnder, uDim; uniform vec3 uSun, uTrueSun, uSunCol, uTop, uHor, uGlow, uAmb, uCamP; uniform vec4 uHaze;
vec3 skyBase(vec3 d){
  if(uDim<-.5) return uHor; float y=uDim>.5?abs(d.y):max(d.y,0.); vec3 c=mix(uHor,uTop,1.-exp(-y*2.6));
  float s=max(dot(d,uTrueSun),0.);
  c+=uGlow*(pow(s,5.)*.22*(1.-y*.6)+pow(s,48.)*.4);
  return mix(c, uHaze.rgb*(.25+dot(uHor,vec3(.33))), uHaze.a*(1.-.5*y));
}
vec3 applyFog(vec3 col, vec3 wp){
  vec3 v=wp-uCamP; float d=length(v), h=length(v.xz); vec3 dir=v/max(d,.001);
  if(uUnder>.5) return mix(uUnder>1.5?vec3(1.,.22,.02):vec3(.02,.13,.2)*(.15+uAmb), col, exp(-d*(uUnder>1.5?1.4:.075)));
  float low=exp(-max(wp.y-41.,0.)*.07);
  float f=1.-exp(-d*(.0004+.0008*low+uHaze.a*.006));
  f=max(f, smoothstep(uFar*.7,uFar*.98,h));
  return mix(col, skyBase(normalize(vec3(dir.x,max(dir.y,.015),dir.z)))*mix(1.,.015,uCave), f);
}`;
const GLSL_LIGHT = /* glsl */`
uniform vec4 uPL[${NPL}]; uniform vec3 uPLc[${NPL}]; uniform float uLift; uniform vec3 uFill;
vec3 ambient(vec3 n, vec3 wp, float sky, float blk, float ao){
  float s=sky*(.4+.6*sky);
  vec3 a=uAmb*(.82+.18*n.y+.05*abs(n.z))*s+uSunCol*.05*s*(.55-.45*n.y);
  a+=vec3(1.,.56,.25)*pow(max(blk,0.),1.9)*2.5*uFlick+(vec3(1.,1.,1.1)*uLift+uFill*(.94+.12*n.x))*(.85+.15*n.y);
  a*=ao;
  for(int i=0;i<${NPL};i++){ vec3 l=uPL[i].xyz-wp; float q=dot(l,l)/(uPL[i].w*uPL[i].w); if(q<1.){ q=1.-q; a+=uPLc[i]*q*q*(.35+.65*max(dot(n,normalize(l)),0.)); } }
  return a;
}`;
const GLSL_NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float cfbm(vec2 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*vn(p); p=p*2.07+vec2(3.1,1.7); a*=.5; } return s; }
vec4 clouds(vec3 d,int o){ if(d.y<.015||abs(uDim)>.5) return vec4(0.);
  vec2 p=d.xz/(d.y+.12)*1.25+uCamP.xz*.0016+uTime*.006; float n=cfbm(p,o), c=smoothstep(.47,.78,n); if(c<=0.) return vec4(0.);
  float n2=cfbm(p+uSun.xz*.16,o); float lit=clamp(.62+(n-n2)*3.2,0.,1.);
  vec3 col=mix(uAmb*.62+uHor*.18,uSunCol*.42+uAmb*.55+uGlow*.25*pow(max(dot(d,uTrueSun),0.),8.),lit);
  return vec4(col, c*smoothstep(.015,.2,d.y)*.94); }`;

const FACE = /* glsl */`
const vec3 NRM[7]=vec3[7](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1),vec3(0,1,0));
const vec3 TAN[7]=vec3[7](vec3(0,0,-1),vec3(0,0,1),vec3(1,0,0),vec3(1,0,0),vec3(1,0,0),vec3(-1,0,0),vec3(1,0,0));
const vec3 BIT[7]=vec3[7](vec3(0,-1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1),vec3(0,-1,0),vec3(0,-1,0),vec3(0,0,1));`;
const SWAY = /* glsl */`
vec3 sway(vec3 p, vec3 w, float f){
  if(f>.5&&f<2.5){ float k=f>1.5?.11:.035; float t=uTime*1.7; float g=.6+.4*sin(t*.35+w.x*.05+w.z*.04);
    p.x+=sin(t+w.x*.7+w.z*.4+w.y*.5)*k*g; p.z+=cos(t*.83+w.z*.8+w.x*.3)*k*g;
    if(f>1.5){ vec2 d=w.xz-uFeet.xz; float q=length(d); if(q<1.1&&abs(w.y-uFeet.y-.8)<1.3) p.xz+=d/max(q,.05)*(1.1-q)*.55; } }
  return p; }`;

/** Patch a standard material with the game's lighting. kind: solid | cut | trans | entity */
export function patch(mat, kind, extra = {}) {
  const chunk = kind !== 'entity';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, extra);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;uniform float uTime;uniform vec3 uFeet;${chunk ? FACE + SWAY + 'attribute vec4 aData,aTex,aCol;varying vec4 vDat;varying vec3 vTx;varying vec3 vTint;varying float vFace;' : 'attribute float aGlow;varying float vGlow;'}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif');
    if (chunk) s.vertexShader = s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=NRM[int(aData.w+.5)];')
      .replace('#include <begin_vertex>', `vec3 transformed=sway(position,(modelMatrix*vec4(position,1.)).xyz,aTex.w);
        vDat=vec4(aData.xyz/255.,aTex.w); vTx=vec3(aTex.yz/16.,aTex.x); vTint=pow(aCol.rgb,vec3(2.2)); vTint=mix(vec3(dot(vTint,vec3(.3,.6,.1))),vTint,.78); vFace=aData.w;
        if(aTex.w>3.5) vTx.xy+=vec2(uTime*.02,uTime*.045);`);
    else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=aGlow;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;${GLSL_SKY}${GLSL_LIGHT}${chunk ? FACE + 'precision highp sampler2DArray;uniform sampler2DArray uAlb,uNrm;varying vec4 vDat;varying vec3 vTx;varying vec3 vTint;varying float vFace;' : 'uniform vec2 uEnt;uniform vec4 uTintC;uniform vec3 uGlowC;varying float vGlow;'}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 wn=inverseTransformDirection(normal,viewMatrix), wv=normalize(vWP-uCamP);
        ${chunk ? 'float SK=vDat.x,BK=vDat.y,AOv=mix(.52,1.,vDat.z);' : 'float SK=uEnt.x,BK=uEnt.y,AOv=1.;'}
        float sm=smoothstep(.15,.55,SK)*mix(.7,1.,AOv); reflectedLight.directDiffuse*=sm; reflectedLight.directSpecular*=sm;
        ${kind === 'cut' ? 'reflectedLight.directDiffuse+=uSunCol*diffuseColor.rgb*.09*sm*pow(max(dot(wv,uSun),0.),3.);' : ''}
        reflectedLight.indirectDiffuse+=ambient(wn,vWP,SK,BK,AOv)*diffuseColor.rgb;
        float gl=1.-material.roughness; if(gl>.35){ float fr=.05+.95*pow(1.-clamp(dot(-wv,wn),0.,1.),5.); vec3 rd=reflect(wv,wn); reflectedLight.indirectSpecular+=(skyBase(rd)*SK*SK+ambient(rd,vWP,0.,BK,1.)*.3)*fr*gl*gl; }`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb=applyFog(gl_FragColor.rgb,vWP);');
    if (chunk) s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', `vec4 tx=texture(uAlb,vec3(vTx.xy,floor(vTx.z+.5))), nx=texture(uNrm,vec3(vTx.xy,floor(vTx.z+.5)));
        ${kind === 'solid' ? 'diffuseColor.rgb=tx.rgb*mix(vec3(1.),vTint,tx.a);' : kind === 'cut' ? 'if(tx.a<.45) discard; diffuseColor.rgb=tx.rgb*vTint;' : 'diffuseColor=tx;'}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=nx.b;')
      .replace('#include <normal_fragment_maps>', `{ int fi=int(vFace+.5); vec2 q=(nx.xy*2.-1.)*${kind === 'cut' ? '.5' : '1.'}; vec3 w=normalize(TAN[fi]*q.x+BIT[fi]*q.y+NRM[fi]*sqrt(max(1.-dot(q,q),.05))); normal=normalize((viewMatrix*vec4(w,0.)).xyz); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=tx.rgb*tx.rgb*nx.a*3.2;');
    else s.fragmentShader = s.fragmentShader
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=diffuseColor.rgb*vGlow*2.4;
        { float g=pow(.501+.499*sin((vWP.x+vWP.y*1.6+vWP.z)*9.-uTime*4.),6.); totalEmissiveRadiance+=uGlowC*(.05+g*.55); }
        diffuseColor.rgb=mix(diffuseColor.rgb,uTintC.rgb,uTintC.a); totalEmissiveRadiance+=uTintC.rgb*uTintC.a*.35;`);
  };
  mat.customProgramCacheKey = () => 'cc-' + kind + (mat.skinning ?? '');
  return mat;
}

export function chunkMaterials(tex) {
  U.uAlb.value = tex.color; U.uNrm.value = tex.normal;
  const base = { roughness: 1, metalness: 0 };
  const solid = patch(new THREE.MeshStandardMaterial(base), 'solid');
  const cut = patch(new THREE.MeshStandardMaterial({ ...base, side: THREE.DoubleSide }), 'cut');
  const trans = patch(new THREE.MeshStandardMaterial({ ...base, transparent: true, depthWrite: false }), 'trans');
  const cutDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  cutDepth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uAlb: U.uAlb, uTime: U.uTime, uFeet: U.uFeet });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aTex;varying vec3 vTx;uniform float uTime;uniform vec3 uFeet;${SWAY}`)
      .replace('#include <begin_vertex>', 'vec3 transformed=sway(position,(modelMatrix*vec4(position,1.)).xyz,aTex.w);vTx=vec3(aTex.yz/16.,aTex.x);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;uniform sampler2DArray uAlb;varying vec3 vTx;')
      .replace('#include <map_fragment>', 'if(texture(uAlb,vec3(vTx.xy,floor(vTx.z+.5))).a<.45) discard;');
  };
  const water = new THREE.ShaderMaterial({
    uniforms: { ...U, uScene: { value: null }, uRes: { value: new THREE.Vector2() }, uProj: { value: new THREE.Matrix4() }, uSSR: { value: 1 } }, transparent: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */`attribute vec4 aData; varying vec3 vWP,vVP; varying vec3 vD; uniform float uTime;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); if(aData.w>1.5&&aData.w<2.5) w.y+=sin(w.x*.8+uTime*1.5)*.025+cos(w.z*.7+uTime*1.2)*.025; vWP=w.xyz; vD=vec3(aData.xy/255.,aData.w); vec4 v=viewMatrix*w; vVP=v.xyz; gl_Position=projectionMatrix*v; }`,
    fragmentShader: /* glsl */`varying vec3 vWP,vVP; varying vec3 vD; uniform sampler2D uScene; uniform vec2 uRes; uniform mat4 uProj; uniform float uSSR; ${GLSL_SKY}${GLSL_LIGHT}${GLSL_NOISE}
      float wh(vec2 p){ return vn(p*.9+uTime*.55)*.5+vn(p*2.1-uTime*.7)*.3+vn(p*4.7+vec2(uTime,-uTime)*.9)*.14; }
      void main(){
        vec2 suv=gl_FragCoord.xy/uRes; float top=step(1.5,vD.z)*step(vD.z,2.5); vec3 wv=normalize(vWP-uCamP); float fd=-vVP.z;
        vec2 p=top>.5?vWP.xz:vec2(vWP.x+vWP.z,vWP.y-uTime*2.); float e=.06,h=wh(p); vec2 g=vec2(wh(p+vec2(e,0))-h,wh(p+vec2(0,e))-h)/e;
        float att=1./(1.+fd*.03); vec3 n=normalize(vec3(-g.x*.17*att,1.,-g.y*.17*att)); if(!gl_FrontFacing) n=-n;
        vec2 ruv=clamp(suv+n.xz*.06*att,.002,.998); vec4 sc=texture2D(uScene,ruv); if(sc.a<fd) { ruv=suv; sc=texture2D(uScene,suv); }
        float th=max(sc.a-fd,0.); if(uUnder>.5) th=0.;
        float light=vD.x*vD.x; vec3 lum=uAmb*light+uSunCol*.22*light*max(uSun.y,0.)+vec3(1.,.56,.25)*pow(max(vD.y,0.),2.3);
        vec3 deep=mix(uHaze.rgb*.12,vec3(.012,.11,.15),1.-uHaze.a)*lum*1.5;
        vec3 refr=mix(deep,sc.rgb,exp(-th*vec3(.42,.16,.13)));
        float fr=.03+.97*pow(1.-clamp(abs(dot(wv,n)),0.,1.),5.); vec3 rd=reflect(wv,n); rd.y=abs(rd.y)+.01;
        vec4 cl=clouds(rd,3); vec3 refl=mix(skyBase(rd),cl.rgb,cl.a)*light;
        if(uSSR>.5&&top>.5&&uUnder<.5){ vec3 vr=(viewMatrix*vec4(rd,0.)).xyz, q=vVP; float st=.35; for(int i=0;i<26;i++){ q+=vr*st; st*=1.17; vec4 c=uProj*vec4(q,1.); if(c.w<=0.) break; vec2 s=c.xy/c.w*.5+.5; if(s.x<0.||s.x>1.||s.y<0.||s.y>1.) break;
            vec4 t=texture2D(uScene,s); float dz=-q.z-t.a; if(dz>0.&&dz<st*2.2+.3){ float ed=smoothstep(0.,.12,min(min(s.x,1.-s.x),1.-s.y)); refl=mix(refl,t.rgb,ed); break; } } }
        vec3 col=mix(refr,refl,uUnder>.5?fr*.3:fr);
        col+=uSunCol*pow(max(dot(rd,uSun),0.),420.)*7.*light; for(int i=0;i<${NPL};i++){ vec3 l=uPL[i].xyz-vWP; float q=1.-min(dot(l,l)/(uPL[i].w*uPL[i].w),1.); col+=uPLc[i]*q*q*(.06+pow(max(dot(rd,normalize(l)),0.),40.)); }
        float foam=top*smoothstep(.42,.0,th)*smoothstep(.34,.62,h+sin(uTime*1.6+th*12.)*.1)*step(uUnder,.5); col=mix(col,lum*1.1+.02,foam*.75);
        gl_FragColor=vec4(applyFog(col,vWP),1.);
      }`,
  });
  return { solid, cut, trans, water, cutDepth };
}

/** Lighting uniforms for one entity (character, item, debris). */
export const entUniforms = () => ({ uEnt: { value: new THREE.Vector2(1, 0) }, uTintC: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlowC: { value: C(0, 0, 0) } });

const QUAD_VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export class Renderer {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(75, 1, 0.08, 700);
    this.vm = new THREE.Scene(); this.vmCam = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; this.sun.layers.enableAll();
    this.scene.add(this.sun, this.sun.target);
    this.vmSun = new THREE.DirectionalLight(0xffffff, 1); this.vm.add(this.vmSun);
    this.opt = { scale: 1, shadow: 2048, shadowR: 60, bloom: true, rays: true, ssr: true };
    this.fx = { hurt: 0, flash: 0, low: 0, chroma: 0, frost: 0 }; this.frame = 0; this.cave = 0;
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsScene = new THREE.Scene();
    this.fsMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsMesh.frustumCulled = false; this.fsScene.add(this.fsMesh);
    this.makeSky(); this.makePost();
  }

  setQuality(o) {
    Object.assign(this.opt, o);
    const s = this.sun.shadow, R = this.opt.shadowR;
    s.mapSize.set(this.opt.shadow, this.opt.shadow); s.map?.dispose(); s.map = null;
    Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 260 }); s.camera.updateProjectionMatrix();
    s.bias = -0.0004; s.normalBias = 0.06; s.radius = 1.6;
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio, 2) * this.opt.scale;
    this.r.setPixelRatio(1); this.r.setSize(Math.max(2, (w * k) | 0), Math.max(2, (h * k) | 0), false);
    const W = this.r.domElement.width, H = this.r.domElement.height; this.W = W; this.H = H;
    this.cam.aspect = this.vmCam.aspect = W / H; this.cam.updateProjectionMatrix(); this.vmCam.updateProjectionMatrix();
    for (const t of this.rts ?? []) { t.depthTexture?.dispose(); t.dispose(); }
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.rt1 = new THREE.WebGLRenderTarget(W, H, { ...o, depthBuffer: true }); this.rt1.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.rt2 = new THREE.WebGLRenderTarget(W, H, o);
    this.mips = []; for (let i = 2; i <= 6; i++) this.mips.push(new THREE.WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), o));
    this.rayRT = new THREE.WebGLRenderTarget(Math.max(2, W >> 2), Math.max(2, H >> 2), o);
    this.rts = [this.rt1, this.rt2, ...this.mips, this.rayRT];
  }

  makeSky() {
    const m = new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w*.99999; }',
      fragmentShader: /* glsl */`varying vec3 vD; ${GLSL_SKY}${GLSL_NOISE}
        vec3 band2(vec3 d){ float n=cfbm(d.xy*3.+d.z*2.,4); return (vec3(.16,.03,.2)*smoothstep(.45,.85,n)+vec3(.02,.07,.16)*smoothstep(.4,.8,cfbm(d.zx*2.6+4.,4)))*.55; }
        vec3 planet(vec3 c, vec3 d, vec3 P, float r, vec3 sea, vec3 land, vec3 top, vec3 air){
          float q=dot(d,P), a=acos(clamp(q,-1.,1.)); if(q<0.) return c; float k=a/r; vec3 sd=normalize(uTrueSun+vec3(0.,0.,.4)); if(k>1.) return c+air*exp(-(k-1.)*9.)*.35*clamp(dot(normalize(d-P*q),sd)*.6+.55,0.,1.);
          vec3 n=normalize((d-P*q)/max(sin(a),1e-4)*k-P*sqrt(max(1.-k*k,0.))); float h=cfbm(n.xy*3.4+n.z*2.+uTime*.002,5), cl=smoothstep(.5,.72,cfbm(n.zx*4.6+uTime*.004,4)); vec3 m=mix(sea,land,smoothstep(.44,.5,h)); m=mix(m,top,cl*.75); float l=clamp(dot(n,sd)*1.1+.18,0.,1.); return m*(.03+l*1.15)+air*pow(k,6.)*.5*l+air*.02; }
        void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); float s=dot(d,uTrueSun), up=uDim>.5?1.:smoothstep(-.02,.1,d.y); if(uDim<-.5){ gl_FragColor=vec4(uUnder>1.5?vec3(1.,.22,.02):c,1.); return; }
          if(uNight>.01&&(d.y>0.||uDim>.5)){ vec3 q=floor(d*190.); float r=fract(sin(dot(q,vec3(12.98,78.23,37.72)))*43758.5); float tw=.6+.4*sin(uTime*2.+r*90.); c+=step(.9965,r)*tw*uNight*up*vec3(.9,.95,1.2)*(.5+r*.6);
            float band=pow(max(1.-abs(d.x*.6+d.y*.3-d.z*.7),0.),5.); c+=band*cfbm(d.xz*5.+d.y*3.,5)*vec3(.045,.05,.1)*uNight*up;
            float au=cfbm(vec2(d.x*3.+uTime*.03,d.z*1.2),4); float cur=smoothstep(.06,0.,abs(au-.45))*smoothstep(.12,.35,d.y)*smoothstep(.95,.4,d.y)*step(uDim,.5); c+=cur*mix(vec3(.05,.6,.3),vec3(.35,.1,.6),d.y)*uNight*.5; }
          c+=uGlow*smoothstep(.9992,.9996,s)*26.*up+uGlow*pow(max(s,0.),900.)*3.*up;
          float mo=dot(d,-uTrueSun); if(mo>.9985){ vec2 q=d.xz*160.; c=mix(c,vec3(.85,.9,1.)*(.55+.45*vn(q)),smoothstep(.9985,.9988,mo)*up*max(uNight,.15)); } c+=vec3(.25,.3,.45)*pow(max(mo,0.),240.)*.5*uNight;
          if(uDim>.5){ c+=band2(d); c=planet(c,d,normalize(vec3(.35,-.78,-.5)),.52,vec3(.05,.2,.55),vec3(.12,.36,.12),vec3(.9),vec3(.2,.5,1.)); c=planet(c,d,normalize(vec3(-.75,.38,.55)),.13,vec3(.5,.24,.1),vec3(.75,.5,.28),vec3(.95,.8,.55),vec3(.9,.5,.25)); c=planet(c,d,normalize(vec3(.6,.55,-.58)),.06,vec3(.3,.1,.4),vec3(.55,.3,.7),vec3(.8,.7,.9),vec3(.6,.3,.9)); }
          vec4 cl=clouds(d,5); c=mix(c,cl.rgb,cl.a);
          if(d.y<0.&&uDim<.5) c=mix(c,uHor*.5,clamp(-d.y*3.,0.,1.));
          c*=mix(1.,.015,uCave*step(d.y,.25)*.0+uCave*.9); if(uUnder>.5) c=uUnder>1.5?vec3(1.,.22,.02):vec3(.02,.13,.2)*(.15+uAmb);
          gl_FragColor=vec4(c,1.); }`,
    });
    const sky = this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), m); sky.frustumCulled = false; sky.renderOrder = -100; this.scene.add(sky);
  }

  makePost() {
    // one invalid pixel would be smeared over the whole screen by the bloom, so drop them by their bit pattern (compilers remove isnan)
    const SAFE = `vec3 safe(vec3 c){ uvec3 b=floatBitsToUint(c)&0x7fffffffu; return min(vec3(b.r>0x7f800000u?0.:c.r,b.g>0x7f800000u?0.:c.g,b.b>0x7f800000u?0.:c.b),vec3(1e3)); }`;
    const mk = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: QUAD_VS, fragmentShader: 'varying vec2 vUv;' + fs, depthTest: false, depthWrite: false });
    const T = () => ({ value: null });
    this.mCopy = mk(`uniform sampler2D t,d; uniform vec2 nf; void main(){ float z=texture2D(d,vUv).r; float l=nf.x*nf.y/(nf.y-z*(nf.y-nf.x)); gl_FragColor=vec4(min(texture2D(t,vUv).rgb,vec3(60.)),z>=.99999?9999.:l); }`, { t: T(), d: T(), nf: { value: new THREE.Vector2(0.08, 700) } });
    this.mDown = mk(`uniform sampler2D t; uniform vec2 px; uniform float first; ${SAFE} vec3 s(vec2 o){ vec3 c=safe(texture2D(t,vUv+o*px).rgb); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c=min(c,vec3(24.)); c*=smoothstep(1.1,2.6,l)/(1.+l*.08); } return c; }
      void main(){ vec3 c=s(vec2(0))*.25+(s(vec2(1,1))+s(vec2(-1,1))+s(vec2(1,-1))+s(vec2(-1,-1)))*.125+(s(vec2(2,0))+s(vec2(-2,0))+s(vec2(0,2))+s(vec2(0,-2)))*.0625; gl_FragColor=vec4(c,1.); }`, { t: T(), px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mUp = mk(`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) c+=texture2D(t,vUv+vec2(x,y)*px).rgb*float((2-abs(x))*(2-abs(y))); gl_FragColor=vec4(c/16.*.82,1.); }`, { t: T(), px: { value: new THREE.Vector2() } });
    this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;
    this.mRays = mk(`uniform sampler2D t; uniform vec2 sp; uniform float asp; void main(){ vec2 d=(sp-vUv)/36.; vec2 p=vUv+d*fract(sin(dot(vUv,vec2(12.9,78.2)))*43758.5); float s=0.,w=1.; for(int i=0;i<36;i++){ vec4 c=texture2D(t,clamp(p,0.,1.)); float m=step(600.,c.a); vec2 q=(p-sp)*vec2(asp,1.); s+=m*w*exp(-dot(q,q)*7.); w*=.965; p+=d; } gl_FragColor=vec4(vec3(s/36.),1.); }`, { t: T(), sp: { value: new THREE.Vector2() }, asp: { value: 1 } });
    this.mFinal = mk(/* glsl */`uniform sampler2D t,b,ry; uniform vec2 px; uniform float bloom,rays,expo,hurt,flash,low,chroma,frost,sharp,uTime,under; uniform vec3 rc;
      vec3 aces(vec3 x){ float m=max(x.r,max(x.g,x.b)); return x*((1.-exp(-m*1.25))/max(m,1e-4)); } // soft shoulder that keeps colours vivid
      vec3 ad;
      ${SAFE}
      vec3 T(vec2 u){ vec3 c=safe(texture2D(t,u).rgb); if(chroma>.001){ vec2 o=(u-.5)*chroma*.03; c.r=texture2D(t,u+o).r; c.b=texture2D(t,u-o).b; } c=aces((c+ad)*expo); return pow(c,vec3(1./2.2)); }
      float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
      void main(){ vec2 u=vUv; if(under>.5) u+=vec2(sin(u.y*18.+uTime*2.),cos(u.x*16.+uTime*1.7))*.003; u=clamp(u,0.,1.);
        ad=texture2D(b,u).rgb*bloom+texture2D(ry,u).r*rc*rays;
        vec3 m=T(u); float lm=L(m),a=L(T(u+vec2(-1,-1)*px)),c2=L(T(u+vec2(1,-1)*px)),d=L(T(u+vec2(-1,1)*px)),e=L(T(u+vec2(1,1)*px)); float mn=min(lm,min(min(a,c2),min(d,e))),mx=max(lm,max(max(a,c2),max(d,e)));
        if(mx-mn>max(.04,mx*.1)){ vec2 dir=vec2(-((a+c2)-(d+e)),(a+d)-(c2+e)); float rd=1./(min(abs(dir.x),abs(dir.y))+max((a+c2+d+e)*.03125,.0078)); dir=clamp(dir*rd,-8.,8.)*px; vec3 A=.5*(T(u+dir*(-1./6.))+T(u+dir*(1./6.))), B=A*.5+.25*(T(u-dir*.5)+T(u+dir*.5)); float lb=L(B); m=(lb<mn||lb>mx)?A:B; }
        m=max(m+(lm-(a+c2+d+e)*.25)*sharp,0.); float g=L(m); m=mix(vec3(g),m,1.16-low*.75);
        vec2 q=(vUv-.5)*vec2(1.,.92); float v=dot(q,q); m*=1.-v*.12; m=mix(m,vec3(.55,.02,.02),clamp(v*2.4*(hurt+low*.45*(.7+.3*sin(uTime*5.))),0.,.85)); m=mix(m,vec3(.75,.92,1.),clamp(v*2.6*frost,0.,.8)); m=mix(m,vec3(1.,.96,.88),flash);
        m+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; gl_FragColor=vec4(m,1.); }`,
      { t: T(), b: T(), ry: T(), px: { value: new THREE.Vector2() }, bloom: { value: 0.5 }, rays: { value: 0 }, rc: { value: C(1, 1, 1) }, expo: { value: 1 }, hurt: { value: 0 }, flash: { value: 0 }, low: { value: 0 }, chroma: { value: 0 }, frost: { value: 0 }, sharp: { value: 0.3 }, uTime: U.uTime, under: U.uUnder });
  }

  pass(mat, rt, clear = true) { this.fsMesh.material = mat; this.r.setRenderTarget(rt); if (clear && rt) this.r.clear(true, false, false); this.r.render(this.fsScene, this.fsCam); }

  /** t: time of day 0..1 (0.25 = sunrise, 0.5 = noon). haze: [r,g,b,amount] */
  setTime(t, haze, dt, dim = 0) {
    U.uDim.value = dim; if (dim > 0) t = 0.36;
    const a = (t - 0.25) * Math.PI * 2, s = U.uTrueSun.value.set(Math.cos(a), Math.sin(a), 0.38).normalize(), e = s.y;
    const day = smooth(-0.08, 0.3, e), dusk = smooth(0.34, 0.02, Math.abs(e - 0.02)) * smooth(-0.25, -0.05, e), night = 1 - smooth(-0.2, 0.02, e);
    const m3 = (k, x, y, z) => { k.value.set(x, y, z); };
    const l = (n, d, q, i) => lerp(lerp(n[i], d[i], day), q[i], dusk);
    const vec = (n, d, q) => [0, 1, 2].map((i) => l(n, d, q, i));
    m3(U.uTop, ...vec([0.014, 0.024, 0.07], [0.17, 0.4, 0.98], [0.2, 0.26, 0.62])); m3(U.uHor, ...vec([0.05, 0.075, 0.15], [0.56, 0.78, 1.05], [1.0, 0.56, 0.32]));
    m3(U.uGlow, ...vec([0, 0, 0], [1.0, 0.88, 0.66], [1.7, 0.68, 0.22])); m3(U.uAmb, ...vec([0.2, 0.25, 0.42], [0.86, 0.92, 1.0], [0.74, 0.64, 0.7]));
    U.uNight.value = night;
    const moon = e < -0.06, str = moon ? smooth(-0.06, -0.2, e) * 0.34 : smooth(-0.06, 0.14, e), lc = moon ? [0.42, 0.56, 1] : [1, lerp(0.55, 0.93, smooth(0, 0.4, e)), lerp(0.24, 0.8, smooth(0, 0.45, e))];
    U.uSun.value.copy(s); if (moon) U.uSun.value.negate();
    const K = str * (moon ? 1 : 1) * (1 - haze[3] * 0.5); U.uSunCol.value.set(lc[0] * K * 3.4, lc[1] * K * 3.4, lc[2] * K * 3.4);
    this.sun.color.setRGB(...lc); this.sun.intensity = K * 3.1; this.vmSun.color.copy(this.sun.color); this.vmSun.intensity = K * 2.4;
    const fl = U.uFill.value; if (dim > 0) { m3(U.uTop, 0.003, 0.004, 0.012); m3(U.uHor, 0.007, 0.008, 0.022); m3(U.uGlow, 1, 0.94, 0.8); m3(U.uAmb, 0.5, 0.55, 0.72); U.uNight.value = 1; fl.set(0.04, 0.05, 0.09); }
    else if (dim < 0) { m3(U.uGlow, 0, 0, 0); m3(U.uAmb, 0.3, 0.2, 0.2); U.uNight.value = 0; const q = U.uHor.value, g = this.hell ??= [0.2, 0.06, 0.03], e2 = 1 - Math.exp(-dt * 1.2); for (let i = 0; i < 3; i++) g[i] += (haze[i] - g[i]) * e2; q.set(...g); U.uTop.value.copy(q); const mx = Math.max(...g); fl.set(0.2 + g[0] / mx * 0.34, 0.2 + g[1] / mx * 0.3, 0.2 + g[2] / mx * 0.32); U.uHaze.value.w = 0; this.sun.intensity = 0.0001; U.uSunCol.value.set(0, 0, 0); this.vmSun.intensity = 0.8; if (this.eyes) fl.addScalar(0.3); return; } else fl.set(0, 0, 0); if (this.eyes) fl.addScalar(0.16);
    const h = U.uHaze.value, k = 1 - Math.exp(-dt * 0.8); h.x += (haze[0] - h.x) * k; h.y += (haze[1] - h.y) * k; h.z += (haze[2] - h.z) * k; h.w += (haze[3] - h.w) * k;
  }

  render(dt, focus, water, vmOn) {
    const { r, cam, scene } = this; this.frame++; r.info.reset();
    cam.updateMatrixWorld(); U.uCamP.value.setFromMatrixPosition(cam.matrixWorld);
    // snap the shadow frustum to texels so shadows do not crawl
    const sh = this.sun, sd = U.uSun.value, px = (this.opt.shadowR * 2) / this.opt.shadow;
    if ((this.frame % (this.opt.shadowSkip ?? 2) === 0 && U.uDim.value >= 0) || this.frame < 5) {
      const rt = new V3().crossVectors(sd, new V3(0, 1, 0.01)).normalize(), up = new V3().crossVectors(rt, sd).normalize(), f = new V3().copy(focus);
      const a = f.dot(rt), b = f.dot(up); f.addScaledVector(rt, Math.round(a / px) * px - a).addScaledVector(up, Math.round(b / px) * px - b);
      sh.target.position.copy(f); sh.position.copy(f).addScaledVector(sd, 130); sh.updateMatrixWorld(); sh.target.updateMatrixWorld(); r.shadowMap.needsUpdate = true;
    }
    r.setRenderTarget(this.rt1); r.clear(true, true, false); cam.layers.set(0); r.render(scene, cam);
    const cu = this.mCopy.uniforms; cu.t.value = this.rt1.texture; cu.d.value = this.rt1.depthTexture; cu.nf.value.set(cam.near, cam.far); this.pass(this.mCopy, this.rt2);
    const wu = water.uniforms; wu.uScene.value = this.rt2.texture; wu.uRes.value.set(this.W, this.H); wu.uProj.value.copy(cam.projectionMatrix); wu.uSSR.value = this.opt.ssr ? 1 : 0;
    r.setRenderTarget(this.rt1); cam.layers.set(1); r.render(scene, cam); cam.layers.set(0);
    if (vmOn) { this.vmSun.position.copy(sd).applyQuaternion(cam.quaternion.clone().invert()); r.clear(false, true, false); r.render(this.vm, this.vmCam); }

    const f = this.mFinal.uniforms;
    if (this.opt.bloom) {
      let src = this.rt1;
      this.mips.forEach((m, i) => { const u = this.mDown.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i === 0 ? 1 : 0; this.pass(this.mDown, m); src = m; });
      for (let i = this.mips.length - 1; i > 0; i--) { const u = this.mUp.uniforms, s = this.mips[i]; u.t.value = s.texture; u.px.value.set(1 / s.width, 1 / s.height); this.pass(this.mUp, this.mips[i - 1], false); }
    }
    f.b.value = this.mips[0].texture; f.bloom.value = this.opt.bloom ? 0.26 : 0;
    const sp = new V3().copy(U.uTrueSun.value).multiplyScalar(400).add(cam.position).project(cam), fw = cam.getWorldDirection(new V3()).dot(U.uTrueSun.value);
    const ray = this.opt.rays && U.uDim.value === 0 && fw > 0.1 && U.uTrueSun.value.y > -0.05 ? smooth(0.1, 0.6, fw) * (1 - U.uCave.value * 0.6) : 0;
    if (ray > 0) { const u = this.mRays.uniforms; u.t.value = this.rt2.texture; u.sp.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); u.asp.value = this.W / this.H; this.pass(this.mRays, this.rayRT); }
    f.ry.value = this.rayRT.texture; f.rays.value = ray * 0.5; f.rc.value.copy(U.uGlow.value);
    f.sharp.value = clamp(1.05 - this.opt.scale, 0.15, 0.55); f.t.value = this.rt1.texture; f.px.value.set(1 / this.W, 1 / this.H); f.expo.value = lerp(1, 1.25, Math.max(U.uCave.value, U.uNight.value * 0.6)) * (this.opt.bright ?? 1); U.uLift.value = 0.11 * (this.opt.bright ?? 1) ** 2;
    for (const k in this.fx) { f[k].value = this.fx[k]; }
    this.pass(this.mFinal, null);
  }
}
