import {heightGLSL} from './terrain/index.mjs'
import {createFilm} from './film.mjs'
import {createOptics,lens} from './optics.mjs'
import * as T from 'three'
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js'

// Integrate the visible part of the hemisphere in view space.
// Each successively higher horizon contributes only its newly covered angle.
const common=`
varying vec2 st;
uniform sampler2D beauty,depthMap;
uniform vec2 size,halfSize;
uniform mat4 invProjection;
vec3 positionAt(vec2 uv) {
 vec4 p=invProjection*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
 return p.xyz/p.w;
}
vec3 surfaceNormal(vec2 uv,vec3 p){
 vec2 d=1./size;
 vec3 l=p-positionAt(uv-vec2(d.x,0.)),r=positionAt(uv+vec2(d.x,0.))-p;
 vec3 b=p-positionAt(uv-vec2(0.,d.y)),t=positionAt(uv+vec2(0.,d.y))-p;
 return normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
}
`
const trace=common+`
// Re-rolled for every exposure of a still, so that the pattern averages out.
uniform vec2 reroll;
void main(){
 vec2 uv=(floor(st*size)+.5)/size;
 vec3 p=positionAt(uv);
 if(p.z < -95.){gl_FragColor=vec4(0.);return;}
 vec3 normalView=surfaceNormal(uv,p);
 float radius=min(.32,3.8/(-p.z*invProjection[1][1]))*size.y;
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy+reroll,vec2(.06711056,.00583715))));
 vec3 indirect=vec3(0.);
 float occlusion=0.;
 for(int i=0;i<8;i++){
  float a=(float(i)+noise)*.78539816;
  vec2 dir=vec2(cos(a),sin(a));
  float horizon=.035;
  for(int j=0;j<7;j++){
   float t=(float(j)+.48+.38*noise)/7.;
   vec2 offset=round(dir*(2.+radius*t*t));
   vec2 q=uv+offset/size;
   if(any(lessThanEqual(q,vec2(0.)))||any(greaterThanEqual(q,vec2(1.)))) break;
   vec3 delta=positionAt(q)-p;
   float d2=dot(delta,delta);
   if(d2<.0004||d2>64.)continue;
   float elevation=dot(normalView,delta)*inversesqrt(d2);
   float exposed=max(0.,elevation-horizon);
   if(exposed>0.){
    float weight=exposed*(1.-smoothstep(1.,8.,sqrt(d2)));
    occlusion+=weight/(1.+d2*.4);
    // Lamps and hot beam pools are direct light, not bounce. Capping their
    // luminance stops the sparse noise-rotated taps from turning into a dot lattice.
    vec3 incoming=texture2D(beauty,q).rgb;
    incoming*=min(1.,.45/max(dot(incoming,vec3(.2126,.7152,.0722)),.0001));
    indirect+=incoming*weight;
    horizon=elevation;
   }
  }
 }
 float fade=1.-smoothstep(42.,95.,-p.z);
 gl_FragColor=vec4(indirect*.125,occlusion*.125)*fade;
}`
const resolve=common+lens+heightGLSL+`
uniform vec2 windOffset,stormCenter;uniform float sandStorm;uniform vec3 exposureState,solar;
uniform mat4 eyeWorld,bodyInverse;uniform sampler2D beamMap;uniform vec2 lamps;
uniform sampler2D groundGrid,meterValue;
float drift(vec2 q){
 return .5+.24*sin(q.x+.86*sin(q.y*1.6))+.26*sin(q.y+.72*cos(q.x*1.47));
}
uniform bool indirectOn;
uniform sampler2D bounce;
void main(){
 vec3 base=texture2D(beauty,st).rgb;
 vec3 p=positionAt(st);
 if(indirectOn && p.z > -95.){
  vec3 n=surfaceNormal(st,p);
  vec4 sum=vec4(0.);
  float total=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   vec2 q=(floor(st*halfSize)+.5+vec2(float(i),float(j)))/halfSize;
   vec2 delta=(q-st)*halfSize;
   vec3 v=positionAt((floor(q*size)+.5)/size)-p;
   float edge=abs(dot(v,n))/max(.014,-p.z*.003);
   float w=exp(-dot(delta,delta)*.62-edge*edge);
   sum+=texture2D(bounce,q)*w;total+=w;
  }
  vec4 gi=sum/max(.001,total);
  // Estimate diffuse reflectance from linear scene color, limiting bright emitters.
  vec3 albedo=clamp(sqrt(max(base,vec3(0.)))*1.25,vec3(.09),vec3(.9));
  base=base*(1.-min(.74,gi.a*1.12))+gi.rgb*albedo*1.65;
 }
 float distanceToEye=-p.z;
 float blur=(smoothstep(40.,260.,distanceToEye)*.45+1.6*(1.-smoothstep(1.,4.1,distanceToEye)))*min(1.7,size.y/800.);
 if(distanceToEye>1500.)blur*=exposureState.z;
 if(blur>.1){
  vec3 accum=base;float totalBlur=1.;
  for(int k=0;k<8;k++){
   float angle=float(k)*2.39996;
   vec2 q=st+vec2(cos(angle),sin(angle))*blur*sqrt(float(k+1)/8.)/size;
   float weight=smoothstep(.15,.55,-positionAt(q).z/distanceToEye);
   accum+=texture2D(beauty,q).rgb*weight;
   totalBlur+=weight;
  }
  base=mix(base,accum/totalBlur,min(1.,blur));
 }
 // Integrate low drifting dust along the portion of the ray in front of geometry.
 vec3 ray=mat3(eyeWorld)*normalize(p);
 float reach=min(length(p),135.),sunlit=pow(max(0.,dot(ray,solar)),8.);
 if(reach>3.&&ray.y<.45){
  float dust=0.,headlight=0.;
  // Stable midpoints keep bright headlight scatter from forming a pixel
  // lattice against slopes. Normalize to the original nine-sample exposure.
  const int steps=16;
  for(int i=0;i<steps;i++){
   float t=(float(i)+.5)/float(steps);
   float weight=t*reach*(9./float(steps));
   vec3 pos=eyeWorld[3].xyz+ray*(reach*t*t);
   float ground=terrainHeight(groundGrid,pos.xz);
   float gap=max(0.,pos.y-ground);
   vec2 field=pos.xz-windOffset;
   float band=smoothstep(.45,.88,drift(field*vec2(.061,.19))+.17*drift(field*.54));
   float mass=exp(-gap*.36)*band*weight*.0016;
   // Saltating grains travel in narrow streaks just above the surface.
   float sheet=drift(vec2(field.x*.19,field.y*.87-field.x*.24));
   dust+=mass*mix(.12+.6*smoothstep(8.,65.,reach*t*t),4.4,sandStorm)*(1.+5.2*exp(-gap*4.8)*smoothstep(.38,.76,sheet));
   if(exposureState.z<.99){
    vec3 local=(bodyInverse*vec4(pos,1.)).xyz;
    float forward=-local.z-2.7;
    if(forward>.05&&forward<65.){
     vec2 cone=vec2(.74+.047*forward,.86-.05*forward);
     vec2 uv=(local.xy-cone)/(.877*forward);
     vec2 other=(local.xy-vec2(-cone.x,cone.y))/(.877*forward);
     float power=lamps.y*textureLod(beamMap,uv*.5+.5,0.).r;
     power+=lamps.x*textureLod(beamMap,other*.5+.5,0.).r;
     // Dust filaments cross the two beams at different heights.
     float filament=drift(field*vec2(.52,1.3)+vec2(gap*4.,gap*2.6));
     power*=mix(.56+.88*filament,.32+1.36*filament,sandStorm);
     // Forward scattering is strongest looking back toward the lamps.
     vec3 toLamp=normalize(vec3(sign(local.x)*.74,.86,-2.7)-local);
     float phase=max(0.,dot(mat3(bodyInverse)*ray,toLamp));
     power*=.12+.88*pow(phase,6.);
     headlight+=power*weight*.012*6./(6.+.35*forward*forward)*smoothstep(.05,1.6,forward)*(.16+.72*band)*(1.+4.*sandStorm);
    }
   }
  }
  // Dust near the surface is shaded by the same bank as the sky above it.
  vec3 scatter=mix(vec3(1.,.77,.5),vec3(.69,.43,.22),sandStorm)
    *(.012+exposureState.z*(.68+sunlit*mix(1.45,.38,sandStorm)));
  base=mix(base,scatter,1.-exp(-dust))+vec3(1.,.76,.46)*headlight;
 }
 // Intersect the view ray with the moving dust bank. Stop at opaque
 // geometry so a nearby rock can hide the front. Evaluate only the chord.
 vec2 origin=(eyeWorld[3].xz-stormCenter)/vec2(390.,680.);
 vec2 direction=ray.xz/vec2(390.,680.);
 float dd=max(dot(direction,direction),1e-10);
 float midpoint=-dot(origin,direction)/dd;
 vec2 closest=origin+direction*midpoint;
 float halfSpan=sqrt(max(0.,1.-dot(closest,closest))/dd);
 float entry=max(0.,midpoint-halfSpan);
 float exitPoint=min(min(length(p),1050.),midpoint+halfSpan);
 if(exitPoint>entry&&ray.y<.85){
  float thickness=0.;
  for(int j=0;j<6;j++){
   float t=mix(entry,exitPoint,(float(j)+.5)/6.);
   vec3 point=eyeWorld[3].xyz+ray*t;
   float r=length(origin+t*direction);
   vec2 gust=(point.xz-windOffset)*.048;
   float billow=drift(gust+point.y*.022);
   float streamer=drift(vec2(gust.x*.75+gust.y,point.y*.39+gust.y*1.95));
   billow=mix(billow,streamer,.56*exp(-abs(point.y-eyeWorld[3].y)*.055));
   float ceiling=75.+125.*(1.-r)+68.*billow;
   float coverage=1.-smoothstep(ceiling-48.,ceiling+24.,point.y);
   thickness+=coverage*(1.-smoothstep(.43,1.,r))*(.08+1.55*billow)*smoothstep(3.,21.,t);
  }
  float depth=thickness*(exitPoint-entry)*.0021;
  float veilNoise=drift((eyeWorld[3].xz+ray.xz*53.-windOffset)*vec2(.064,.12)+ray.y*vec2(6.,19.));
  // Wind shear stretches the smaller eddies across the face of the bank.
  vec2 sheet=(eyeWorld[3].xz+ray.xz*43.-windOffset)*.21+vec2(2.,39.)*ray.y;
  sheet.y+=3.*veilNoise;
  float folds=drift(sheet);
  float wisps=drift(sheet*3.7+folds*4.);
  float density=.52*folds+.31*wisps+.17*drift(sheet*11.+wisps*5.)-.5;
  depth*=1.+density*.85;
  vec3 wall=vec3(.62,.36,.17)*(.022+exposureState.z*(.72+.21*veilNoise+.36*sunlit-.32*density));
  base=mix(base,wall,1.-exp(-depth));
 }
 base+=optics(st,size,exposureState.z);
 base*=texture2D(meterValue,vec2(.5)).r;
 gl_FragColor=vec4(base,1.);
 #include <colorspace_fragment>
}`
export function createGI(renderer,camera,heights,windOffset,beamMap,lamps){
 let enabled=true
 const supported=renderer.extensions.has('EXT_color_buffer_float')
 const full=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),samples:Math.min(4,renderer.capabilities.maxSamples)})
 const half=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
 const size=new T.Vector2(),halfSize=new T.Vector2()
 const uniforms={reroll:{value:new T.Vector2()},beamMap:{value:beamMap},lamps:{value:lamps},windOffset,stormCenter:{value:new T.Vector2()},sandStorm:{value:0},solar:{value:new T.Vector3()},groundGrid:{value:heights},eyeWorld:{value:camera.matrixWorld},bodyInverse:{value:new T.Matrix4()},indirectOn:{value:true},exposureState:{value:new T.Vector3()},size:{value:size},halfSize:{value:halfSize},beauty:{value:full.texture},depthMap:{value:full.depthTexture},bounce:{value:half.texture},invProjection:{value:camera.projectionMatrixInverse}}
 function pass(fragmentShader){
  return new FullScreenQuad(new T.ShaderMaterial({uniforms,fragmentShader,depthTest:false,depthWrite:false,
   vertexShader:'varying vec2 st; void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}'}))
 }
 const film=createFilm(renderer,camera,full,size)
 const capture=createOptics(renderer,camera,full,uniforms)
 const gather=pass(trace),combine=pass(resolve)
 return {
  film,
  toggle(){enabled=!enabled},
  render(scene,time,speed,day,sun,car,front){
   uniforms.stormCenter.value.fromArray(front)
   if(film.exposing)uniforms.reroll.value.set(Math.floor(Math.random()*512),Math.floor(Math.random()*512))
   else uniforms.reroll.value.set(0,0)
   uniforms.sandStorm.value=car.userData.storm||0
   uniforms.exposureState.value.set(time,speed,day);uniforms.indirectOn.value=enabled
   if(!supported){renderer.render(scene,camera);return}
   renderer.getDrawingBufferSize(size)
   halfSize.copy(size).multiplyScalar(.5).ceil()
   full.setSize(size.x,size.y);half.setSize(halfSize.x,halfSize.y)
   renderer.setRenderTarget(full);renderer.render(scene,camera)
   if(enabled){renderer.setRenderTarget(half);gather.render(renderer)}
   uniforms.solar.value.copy(sun);uniforms.bodyInverse.value.copy(car.matrixWorld).invert()
   capture(sun,day)
   film.draw(combine,time,car,sun.y)
  }
 }
}
