import * as T from 'three'
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js'

// Apply lens effects after lighting and bloom, before drawing the HTML instruments.
const shader=`
varying vec2 st;
uniform sampler2D hdr,depthMap,beauty;
uniform vec2 size;
uniform mat4 previousScene,previousCar;
uniform float focusError,shutter,frameSeed,airTime,heat,dayGrade;
uniform vec2 planes;
uniform vec3 exhaustA,exhaustB,hood;uniform float engineHeat;
uniform vec3 verticalRay;
uniform bool cinema;
float noise(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float airNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(noise(i),noise(i+vec2(1.,0.)),f.x),
            mix(noise(i+vec2(0.,1.)),noise(i+1.),f.x),f.y);
}
float distanceAt(vec2 uv){
 float depth=texture2D(depthMap,uv).r;
 return planes.x*planes.y/mix(planes.y,planes.x,depth);
}
vec3 tone(vec3 c){
 // Compress highlights together, then ease the brightest speculars to white.
 float peak=max(max(c.r,c.g),c.b);
 float over=max(0.,peak-.58);
 float mapped=min(peak,.58)+.42*over/(over+.42);
 vec3 toned=c*(mapped/max(peak,.00001));
 return mix(toned,vec3(mapped),smoothstep(.77,3.8,peak)*.94);
}
vec3 exposed(vec2 uv){return tone(texture2D(hdr,uv).rgb);}
void main(){
 vec2 d=st-.5;
 float edge=dot(d,d)*2.;
 vec2 uv=cinema?st-d*(.014*edge):st;
 // Rising hot air refracts distant scenery most strongly along low sightlines.
 float range=distanceAt(uv);
 // Shimmer only behind visible exhaust tips, never through the body.
 for(int i=0;i<2;i++){
  vec3 nozzle=i==0?exhaustA:exhaustB;
  vec2 offset=(uv-nozzle.xy)*vec2(size.x/size.y,1.);
  offset.y-=.012;
  if(range>nozzle.z-.12&&nozzle.z>0.&&dot(offset,offset)<.008){
   float turbulence=airNoise(uv*vec2(131.,104.)-vec2(0.,airTime*4.8))-.5;
   uv.x+=turbulence*.004*exp(-dot(offset,offset)*1120.);
  }
 }
 vec2 hoodDelta=(uv-hood.xy)*vec2(size.x/size.y,1.);
 if(hood.z>0.&&range>hood.z&&engineHeat>.01){
  float plume=exp(-dot(hoodDelta,hoodDelta)*82.)*engineHeat;
  uv.x+=(airNoise(uv*vec2(83.,51.)-vec2(0.,airTime*2.7))-.5)*.004*plume;
 }
 float elevation=dot(verticalRay,vec3(uv*2.-1.,1.));
 float shimmer=heat*smoothstep(32.,126.,range)*(1.-smoothstep(.05,.34,elevation));
 if(shimmer>.001){
  vec2 p=uv*vec2(size.x/size.y,1.);
  float a=airNoise(p*vec2(24.,63.)+vec2(airTime*.43,-airTime*2.7))-.5;
  float b=airNoise(p*vec2(51.,122.)+vec2(-airTime*.81,-airTime*4.4)+a*.63)-.5;
  // Thin, rising layers of hot air break up the distant ground line.
  float mirage=(1.-smoothstep(.015,.14,abs(elevation)))*smoothstep(65.,220.,range);
  float ripple=airNoise(p*vec2(16.,205.)+vec2(-airTime*.32,-airTime*5.2)+b*.7)-.5;
  vec2 offset=vec2(.0016*b,.0048*a+.0025*b+.0055*ripple*mirage)*shimmer;
  offset.x*=size.y/size.x;
  // Do not pull foreground silhouettes into the refracted background.
  uv+=offset*smoothstep(24.,45.,distanceAt(uv+offset));
 }
 // A small, symmetric lens blur before motion blur and film grain.
 vec2 radius=vec2(clamp(.52*size.y/1080.,.42,.78))/size;
 vec2 diagonal=vec2(radius.x,-radius.y);
 vec3 soft=.25*(texture2D(hdr,uv+radius).rgb+texture2D(hdr,uv-radius).rgb
               +texture2D(hdr,uv+diagonal).rgb+texture2D(hdr,uv-diagonal).rgb);
 // The sky shader already integrates point sources over a pixel.
 vec3 color=mix(texture2D(hdr,uv).rgb,soft,.34*(1.-smoothstep(1000.,1500.,range)));
 if(cinema){
  color=tone(color);
  float depth=texture2D(depthMap,uv).r;
  vec4 clip=vec4(uv*2.-1.,depth*2.-1.,1.);
  // The rally meshes mark their pixels in the opaque buffer's spare alpha channel.
  float car=1.-step(.55,texture2D(beauty,uv).a);
  vec4 old=mix(previousScene*clip,previousCar*clip,car);
  vec2 velocity=(uv-(old.xy/max(.001,old.w)*.5+.5))*shutter;
  float pixels=length(velocity*size);
  velocity*=1.+edge*.32;
  velocity*=min(1.,min(23.,size.y*.022)/max(.001,pixels));
  if(pixels>.65&&old.w>.001){
   float total=1.;
   float jitter=noise(gl_FragCoord.xy)-.5;
   for(int i=0;i<10;i++){
    float t=(float(i)-4.5+jitter)*.1;
    vec2 sampleUV=uv+velocity*t;
    float sampleDepth=texture2D(depthMap,sampleUV).r;
    float diff=abs(sampleDepth-depth)/max(.00003,1.-depth);
    float weight=(1.-smoothstep(.07,.38,diff))*(1.-abs(t)*.65);
    color+=exposed(sampleUV)*weight;
    total+=weight;
   }
   color/=total;
  }
  // Opposite red and blue shifts grow gradually toward the frame corners.
  // Temporary defocus as the lens catches up to a change in subject distance.
  if(focusError>.03){
   vec2 blur=vec2(1.35*focusError)/size;
   color=mix(color,.25*(exposed(uv+blur)+exposed(uv-blur)+exposed(uv+vec2(blur.x,-blur.y))+exposed(uv+vec2(-blur.x,blur.y))),.48*focusError);
  }
  vec2 fringe=d*edge*clamp(size.y/760.,.9,2.)*1.04/size;
  vec3 outside=exposed(uv+fringe),inside=exposed(uv-fringe);
  color.rb+=.53*(vec2(outside.r,inside.b)-exposed(uv).rb);
  color=mix(color,.5*(inside+outside),.21*smoothstep(.22,.88,edge));
  // Muted mineral colours with warm highlights and a cooler shadow toe.
  float grey=dot(color,vec3(.2126,.7152,.0722));
  // Keep the black point anchored while preserving detail in deep shade.
  float contrast=mix(.57,1.12,smoothstep(.008,.22,grey));
  vec3 printColor=mix(vec3(grey),color,.87)*mix(contrast,1.,smoothstep(.35,.9,grey));
  printColor*=mix(vec3(.86,.95,1.04),vec3(1.015,1.01,.99),smoothstep(.025,.43,grey));
  color=mix(color,printColor,dayGrade);
  color=max(vec3(0.),color)*(1.-.15*smoothstep(.22,1.,edge));
 }
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 if(cinema){
  vec2 p=gl_FragCoord.xy+vec2(frameSeed*19.,frameSeed*47.);
  float grain=noise(p)+noise(p.yx+71.9)-1.;
  float luma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
  float response=.0018+.006*sqrt(clamp(4.*luma*(1.-luma),0.,1.));
  // Low-light gain makes sensor noise visible even in a long, sampled still.
  // Keep the sensor pattern fixed across the subpixel exposures.
  float gain=(1.-dayGrade)*(1.-smoothstep(.18,.7,luma));
  float sensor=noise(gl_FragCoord.xy+17.)+noise(gl_FragCoord.yx+53.)-1.;
  float chroma=noise(floor(gl_FragCoord.xy*.5)+109.)-.5;
  vec3 lowLight=vec3(sensor*.034)+vec3(.012,-.006,.016)*chroma;
  gl_FragColor.rgb=clamp(gl_FragColor.rgb+grain*response+gain*lowLight,0.,1.);
 }
}`
export function createFilm(renderer,camera,full,size){
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
 const previous=new T.Matrix4(),oldBody=new T.Matrix4(),inverse=new T.Matrix4()
 const sceneMatrix=new T.Matrix4(),carMatrix=new T.Matrix4()
 const nozzle=new T.Vector3()
 const uniforms={hood:{value:new T.Vector3()},engineHeat:{value:0},exhaustA:{value:new T.Vector3()},exhaustB:{value:new T.Vector3()},hdr:{value:target.texture},depthMap:{value:full.depthTexture},beauty:{value:full.texture},
  size:{value:size},previousScene:{value:sceneMatrix},previousCar:{value:carMatrix},
  airTime:{value:0},dayGrade:{value:0},heat:{value:0},planes:{value:new T.Vector2(camera.near,camera.far)},verticalRay:{value:new T.Vector3()},
  focusError:{value:0},shutter:{value:0},frameSeed:{value:0},cinema:{value:true}}
 const pass=new FullScreenQuad(new T.ShaderMaterial({uniforms,fragmentShader:shader,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 st; void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}'}))
 let last=-1,focus=0,velocity=0
 return {
  toggle(){uniforms.cinema.value=!uniforms.cinema.value},
  reset(){last=-1},
  draw(combine,time,car,sunHeight){
   for(const sign of [-1,1]){
    nozzle.set(sign*.71,.51,3.04).applyMatrix4(car.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
    const depth=-nozzle.z
    nozzle.applyMatrix4(camera.projectionMatrix)
    uniforms[sign<0?'exhaustA':'exhaustB'].value.set(.5+.5*nozzle.x,.5+.5*nozzle.y,depth)
   }
   nozzle.set(0,1.29,-1.7).applyMatrix4(car.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
   const hoodDepth=-nozzle.z
   nozzle.applyMatrix4(camera.projectionMatrix)
   uniforms.hood.value.set(.5+.5*nozzle.x,.5+.5*nozzle.y,hoodDepth)
   uniforms.engineHeat.value=car.userData.heat||0
   const view=camera.matrixWorld.elements,proj=camera.projectionMatrix.elements
   uniforms.verticalRay.value.set(view[1]/proj[0],view[5]/proj[5],-view[9])
   uniforms.airTime.value=time
   uniforms.dayGrade.value=T.MathUtils.smoothstep(sunHeight,-.14,.08)
   uniforms.heat.value=T.MathUtils.smoothstep(sunHeight,-.085,.06)*(.48+.69*Math.max(0,sunHeight))*(1-.85*(car.userData.storm||0))
   if(target.width!==size.x||target.height!==size.y)last=-1
   target.setSize(size.x,size.y)
   renderer.setRenderTarget(target);combine.render(renderer)
   const dt=time-last
   const targetFocus=1/Math.max(1,camera.position.distanceTo(car.position))
   if(last<0||dt>.12){focus=targetFocus;velocity=0}
   if(dt>0){
    const decay=Math.exp(-9*dt),error=focus-targetFocus
    focus=targetFocus+(error+(velocity+9*error)*dt)*decay
    velocity=(velocity-9*(velocity+9*error)*dt)*decay
   }
   uniforms.focusError.value=Math.min(1,Math.abs(focus-targetFocus)*42)
   uniforms.shutter.value=last<0||dt<=0||dt>.12?0:Math.min(.9,.011/dt)
   uniforms.frameSeed.value=Math.floor(time*24)%1024
   inverse.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
   sceneMatrix.multiplyMatrices(previous,inverse)
   carMatrix.copy(car.matrixWorld).invert().multiply(inverse).premultiply(oldBody).premultiply(previous)
   previous.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
   oldBody.copy(car.matrixWorld);last=time
   renderer.setRenderTarget(null);pass.render(renderer)
  }
 }
}
