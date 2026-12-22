import * as T from 'three'
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js'

function fullscreen(uniforms,fragmentShader){
 return new FullScreenQuad(new T.ShaderMaterial({uniforms,fragmentShader,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}'}))
}
const reduce=`
varying vec2 st;
uniform sampler2D source;
uniform vec2 pixel;
uniform float cutoff;
vec3 sampleLight(vec2 offset){
 vec3 light=min(texture2D(source,st+offset*pixel).rgb,vec3(12.));
 if(cutoff<0.)return light;
 float l=max(max(light.r,light.g),light.b);
 float knee=cutoff*.42;
 float soft=clamp(l-cutoff+knee,0.,2.*knee);
 return light*(max(l-cutoff,soft*soft/(4.*knee))/max(.001,l));
}
void main(){
 vec3 c=sampleLight(vec2(0.))*.25;
 c+=(sampleLight(vec2(1.,1.))+sampleLight(vec2(-1.,1.))+sampleLight(vec2(1.,-1.))+sampleLight(vec2(-1.,-1.)))*.125;
 c+=(sampleLight(vec2(2.,0.))+sampleLight(vec2(-2.,0.))+sampleLight(vec2(0.,2.))+sampleLight(vec2(0.,-2.)))*.0625;
 gl_FragColor=vec4(c,1.);
}`
// Measure only the unoccluded solar disc, once per frame, on the GPU.
const visibility=`
uniform sampler2D beauty,depthMap;
uniform vec3 sunScreen;
uniform vec2 disc;
void main(){
 float amount=0.;
 if(sunScreen.z>0.){
  for(int j=0;j<64;j++){
   float a=float(j)*2.399963;
   vec2 p=sunScreen.xy+disc*sqrt((float(j)+.5)/64.)*vec2(cos(a),sin(a));
   if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))continue;
   float sky=step(.999999,texture2D(depthMap,p).r);
   amount+=sky*smoothstep(2.8,5.7,texture2D(beauty,p).r);
  }
 }
 gl_FragColor=vec4(amount/64.,0.,0.,1.);
}`
// A narrow, asymmetric point spread for highlights. Work at quarter
// resolution and reject broad, low-contrast areas such as the daytime sky.
const astigmatism=`
varying vec2 st;
uniform sampler2D highlights,broadGlow;
uniform vec2 extent;
vec3 filament(vec2 axis){
 vec3 light=vec3(0.);
 for(int i=-8;i<=8;i++){
  float t=float(i)/8.;
  // Off-axis coma spreads highlights away from the image centre.
  vec2 q=st+extent*(axis*t+(st-.5)*t*t*.6);
  vec3 peak=texture2D(highlights,q).rgb;
  vec3 haze=texture2D(broadGlow,q).rgb;
  light+=max(peak-haze*1.14,vec3(0.))*exp(-abs(t)*4.1)*(1.+.45*t);
 }
 return light*.17;
}
void main(){
 vec3 flare=filament(vec2(.945,.327))+.31*filament(vec2(-.21,.61));
 gl_FragColor=vec4(flare,1.);
}`
export const lens=`
uniform sampler2D glow0,glow1,glow2,glow3,glow4,visibleSun,lightStreaks;
uniform vec3 sunScreen;
float ghost(vec2 p,float radius){
 float r=length(p)/radius;
 return (.27+.73*smoothstep(.6,1.,r))*(1.-smoothstep(.88,1.08,r));
}
vec3 optics(vec2 uv,vec2 resolution,float day){
 vec3 halo=texture2D(glow0,uv).rgb*.18+texture2D(glow1,uv).rgb*.23+
   texture2D(glow2,uv).rgb*.24+texture2D(glow3,uv).rgb*.2+texture2D(glow4,uv).rgb*.15;
 vec3 result=halo*mix(.72,.36,day);
 result+=texture2D(lightStreaks,uv).rgb*mix(.36,.29,day);
 float visibility=texture2D(visibleSun,vec2(.5)).r*sunScreen.z;
 if(visibility>.001){
  vec2 aspect=vec2(resolution.x/resolution.y,1.);
  vec2 p=(uv-.5)*aspect,axis=(sunScreen.xy-.5)*aspect;
  vec2 d=p-axis;
  float r=length(d),a=atan(d.y,d.x);
  float glare=.115*exp(-r*3.8)+.22*exp(-r*13.);
  vec2 cell=p*94.;
  float mote=fract(sin(dot(floor(cell),vec2(71.1,13.7)))*4375.3);
  glare*=1.+.42*smoothstep(.94,1.,mote)*(1.-smoothstep(.02,.31,length(fract(cell)-.5)));
  float spikes=pow(abs(cos(a*5.+.38)),72.)*.25*exp(-r*12.);
  vec2 lensAxis=vec2(dot(d,vec2(.945,.327)),dot(d,vec2(-.327,.945)));
  float streak=.27*exp(-abs(lensAxis.y)*490.-abs(lensAxis.x)*9.);
  result+=vec3(1.,.61,.26)*visibility*(glare+spikes+streak);
  vec3 echoes=vec3(.96,.43,.14)*ghost(p-axis*.49,.032)
    +vec3(.25,.68,.56)*ghost(p+axis*.38,.026)
    +vec3(.24,.48,.68)*ghost(p+axis*.75,.067)
    +vec3(.98,.34,.12)*ghost(p+axis*1.12,.047);
  result+=echoes*.003*visibility*smoothstep(.05,.4,length(axis));
 }
 return result;
}`
// A centre-weighted light meter with temporal adaptation, kept on the GPU.
const meterShader=`
uniform sampler2D image,prior;
uniform float daylight,blend;
void main(){
 float total=0.;
 for(int i=0;i<36;i++){
  float a=float(i)*2.399963;
  vec2 q=.5+.46*sqrt((float(i)+.5)/36.)*vec2(cos(a),sin(a));
  float luma=dot(texture2D(image,q).rgb,vec3(.2126,.7152,.0722));
  total+=log(.045+min(luma,2.4));
 }
 // A long night exposure lifts moonlit ground out of black.
 float target=mix(1.75,clamp(pow(.41/exp(total/36.),.4),.72,1.45),daylight);
 float previous=texture2D(prior,vec2(.5)).r;
 gl_FragColor=vec4(vec3(mix(previous,target,blend)),1.);
}`
export function createOptics(renderer,camera,full,uniforms){
 const levels=[]
 for(let i=0;i<5;i++){
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  uniforms['glow'+i]={value:target.texture}
  levels.push(target)
 }
 const streaks=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
 uniforms.lightStreaks={value:streaks.texture}
 const extent=new T.Vector2()
 const spread=fullscreen({highlights:{value:levels[1].texture},broadGlow:{value:levels[3].texture},extent:{value:extent}},astigmatism)
 const mask=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const sunScreen=new T.Vector3(),disc=new T.Vector2()
 Object.assign(uniforms,{sunScreen:{value:sunScreen},disc:{value:disc},visibleSun:{value:mask.texture}})
 const measure=fullscreen({beauty:uniforms.beauty,depthMap:uniforms.depthMap,sunScreen:uniforms.sunScreen,disc:uniforms.disc},visibility)
 const params={source:{value:null},pixel:{value:new T.Vector2()},cutoff:{value:0}}
 const down=fullscreen(params,reduce)
 const meters=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}))
 let idx=0,last=-1
 const settings={image:{value:full.texture},prior:{value:meters[0].texture},daylight:{value:1},blend:{value:1}}
 const metering=fullscreen(settings,meterShader)
 uniforms.meterValue={value:meters[0].texture}
 return (sun,day)=>{
  const now=uniforms.exposureState.value.x
  settings.blend.value=last<0?1:1-Math.exp(-Math.max(0,now-last)*2.2)
  last=now;settings.daylight.value=day
  settings.prior.value=meters[idx].texture;idx=1-idx
  renderer.setRenderTarget(meters[idx]);metering.render(renderer)
  uniforms.meterValue.value=meters[idx].texture
  sunScreen.copy(sun).transformDirection(camera.matrixWorldInverse)
  const facing=-sunScreen.z
  const factor=camera.projectionMatrix.elements[5]*.5/Math.max(.01,facing)
  disc.set(.009*factor/camera.aspect,.009*factor)
  sunScreen.set(.5+sunScreen.x*factor/camera.aspect,.5+sunScreen.y*factor,
   facing>0?day*T.MathUtils.smoothstep(sun.y,-.014,.055):0)
  renderer.setRenderTarget(mask);measure.render(renderer)
  let src=full
  for(const dst of levels){
   dst.setSize(Math.ceil(src.width/2),Math.ceil(src.height/2))
   params.source.value=src.texture;params.pixel.value.set(1/src.width,1/src.height)
   params.cutoff.value=src===full?.34+.91*day:-1
   renderer.setRenderTarget(dst);down.render(renderer)
   src=dst
  }
  streaks.setSize(levels[1].width,levels[1].height)
  const reach=.043+.023*(1-day)
  extent.set(reach/camera.aspect,reach)
  renderer.setRenderTarget(streaks);spread.render(renderer)
 }
}
