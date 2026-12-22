import * as T from 'three'
import {FullScreenQuad} from 'three/examples/jsm/postprocessing/Pass.js'

// Apply lens effects after lighting and bloom, before drawing the HTML instruments.
const shader=`
varying vec2 st;
uniform sampler2D hdr,depthMap,beauty;
uniform vec2 size;
uniform mat4 previousScene,previousCar;
uniform float focusError,shutter,frameSeed,airTime,heat,dayGrade,slide;
uniform vec2 planes;
uniform vec3 exhaust,hood;uniform float engineHeat;
uniform vec3 verticalRay;
uniform bool cinema;uniform float still,slideFilm;uniform vec2 lintAt;
float noise(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
// Film grain needs independent pixels. The cheaper hash above leaves a faint
// lattice that shows in a clear sky.
float grainAt(vec2 p,uint seed){
 uvec2 q=uvec2(p);
 uint h=q.x*1597334677u^q.y*3812015801u^seed*2798796415u;
 h=(h^(h>>16))*0x7feb352du;h=(h^(h>>15))*0x846ca68bu;
 return float(h^(h>>16))/4294967295.;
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
 {
  vec3 nozzle=exhaust;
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
 vec3 color=mix(texture2D(hdr,uv).rgb,soft,mix(.34*(1.-smoothstep(1000.,1500.,range)),-.12+.12*slideFilm,still));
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
  vec3 printColor=mix(vec3(grey),color,.8)*mix(contrast,1.,smoothstep(.35,.9,grey));
  printColor*=mix(vec3(.86,.95,1.04),vec3(1.015,1.01,.99),smoothstep(.025,.43,grey));
  // Daylight negative contrast around middle grey.
  printColor=.4*pow(max(printColor,vec3(0.))/.4,vec3(1.17));
  color=mix(color,printColor,dayGrade);
  // Slide film under a high sun: midtones exposed for the bright ground, deep
  // skies and a short toe that still holds detail in the shade.
  float bright=dot(color,vec3(.2126,.7152,.0722));
  vec3 positive=1.16*pow(max(color,vec3(0.)),vec3(1.5));
  positive=mix(color*.3,positive,smoothstep(.01,.24,bright));
  // Balanced for a blue noon sky, so pale clay stays close to grey.
  positive*=vec3(.985,1.02,1.1);
  positive=mix(positive,color,smoothstep(.62,.95,bright));
  color=mix(color,positive,slide);
  // Rod vision: colour drains toward blue in the dark, but not near lamps.
  float rods=(1.-dayGrade)*(1.-smoothstep(.004,.07,max(color.r,max(color.g,color.b))));
  color=mix(color,grey*vec3(.74,.95,1.42),.68*rods);
  color=max(vec3(0.),color)*(1.-.15*smoothstep(.22,1.,edge));
 }
 if(slideFilm>0.){
  // Thirty-five millimetre slide stock: deep blacks, strong dyes and sunlit
  // white close to clear film. Exposure falls off toward the corners.
  color*=1.-.1*smoothstep(.12,1.1,edge);
  float dye=dot(color,vec3(.2126,.7152,.0722));
  color=mix(vec3(dye),color,mix(1.,.86,smoothstep(.16,.72,dye)));
  color=max(color,vec3(0.))*1.2*pow(max(dye,.0001)/.3,.13);
  color=min(color,vec3(.8)+(1.-exp(-max(color-.8,0.)*3.2))*.2);
  // Light bounces off the back of the film and glows red around highlights.
  color+=vec3(.03,.008,.002)*smoothstep(.45,1.1,dot(soft,vec3(.2126,.7152,.0722)));
  // Kept in the dark, the dyes have barely faded.
  color=color*vec3(.992,.985,.965)+vec3(.0035,.0028,.003);
 }
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 if(cinema){
  uint frameId=uint(frameSeed);
  float grain=grainAt(gl_FragCoord.xy,frameId)+grainAt(gl_FragCoord.xy,frameId+7919u)-1.;
  float luma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
  float response=(1.-slideFilm)*(1.-.35*still)*(.003+.01*sqrt(clamp(4.*luma*(1.-luma),0.,1.)));
  // Low-light gain makes sensor noise visible even in a long, sampled still.
  // Keep the sensor pattern fixed across the subpixel exposures.
  float gain=(1.-dayGrade)*(1.-smoothstep(.18,.7,luma));
  float sensor=grainAt(gl_FragCoord.xy,17u)+grainAt(gl_FragCoord.xy,53u)-1.;
  float chroma=noise(floor(gl_FragCoord.xy*.5)+109.)-.5;
  vec3 lowLight=vec3(sensor*.018)+vec3(.007,-.003,.009)*chroma;
  if(slideFilm>0.){
   // Most visible in the midtones, almost gone in the bright ground.
   // Dye clouds clump at several sizes and each layer has its own pattern.
   vec2 p=gl_FragCoord.xy*1024./size.y;
   vec3 clouds=vec3(0.);
   for(int i=0;i<3;i++){
    float every=i==0?.86:i==1?.52:.27,weight=i==0?1.1:i==1?.9:.4;
    vec2 q=mat2(.8,.6,-.6,.8)*p*every+float(i)*37.;
    clouds+=weight*(vec3(airNoise(q+11.),airNoise(q+211.),airNoise(q+431.))+airNoise(q*1.13+73.)*2.-1.5);
   }
   // A few specks of dust on the slide.
   vec2 speck=p/67.+lintAt,id=floor(speck);
   vec2 miss=fract(speck)-.5-.7*(vec2(airNoise(id*7.3),airNoise(id*5.1+90.))-.5);
   float turn=airNoise(id*3.7+17.)*12.,size=.007+.018*pow(airNoise(id*4.3+60.),3.);
   miss=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*miss;
   float lint=step(.89,airNoise(id*9.7+31.))*(1.-smoothstep(size*.5,size,length(miss*vec2(1.,.4+airNoise(id*3.1)))));
   gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.93,.9,.84),.5*lint);
   gl_FragColor.rgb=clamp(gl_FragColor.rgb+clouds*.0105*(.42+.58*exp(-pow((luma-.36)/.3,2.))),0.,1.);
  }
  gl_FragColor.rgb=clamp(gl_FragColor.rgb+grain*response+gain*lowLight+still*(1.-slideFilm)*(1.-gain)*(sensor*.015+vec3(.006,-.003,.007)*chroma)*sqrt(clamp(luma*1.6*(1.15-luma),0.,1.)),0.,1.);
 }
}`
export function createFilm(renderer,camera,full,size){
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
 const previous=new T.Matrix4(),oldBody=new T.Matrix4(),inverse=new T.Matrix4()
 const sceneMatrix=new T.Matrix4(),carMatrix=new T.Matrix4()
 const nozzle=new T.Vector3()
 const uniforms={hood:{value:new T.Vector3()},engineHeat:{value:0},exhaust:{value:new T.Vector3()},hdr:{value:target.texture},depthMap:{value:full.depthTexture},beauty:{value:full.texture},
  size:{value:size},previousScene:{value:sceneMatrix},previousCar:{value:carMatrix},
  airTime:{value:0},dayGrade:{value:0},slide:{value:0},heat:{value:0},planes:{value:new T.Vector2(camera.near,camera.far)},verticalRay:{value:new T.Vector3()},
  focusError:{value:0},shutter:{value:0},frameSeed:{value:0},cinema:{value:true},still:{value:0},slideFilm:{value:0},lintAt:{value:new T.Vector2()}}
 const pass=new FullScreenQuad(new T.ShaderMaterial({uniforms,fragmentShader:shader,depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 st; void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}'}))
 let last=-1,focus=0,velocity=0
 return {
  toggle(){uniforms.cinema.value=!uniforms.cinema.value},
  reset(){last=-1},
  get exposing(){return uniforms.still.value>0},
  // Stills average many exposures, so they can take a camera's sharpening.
  // Every slide has gathered its own lint.
  still(active,stock){uniforms.lintAt.value.set(Math.random()*90,Math.random()*90);uniforms.still.value=active?1:0;uniforms.slideFilm.value=active&&stock?1:0},
  draw(combine,time,car,sunHeight){
   nozzle.set(-.56,.36,2.55).applyMatrix4(car.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
   const depth=-nozzle.z
   nozzle.applyMatrix4(camera.projectionMatrix)
   uniforms.exhaust.value.set(.5+.5*nozzle.x,.5+.5*nozzle.y,depth)
   nozzle.set(0,1.08,2.05).applyMatrix4(car.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
   const hoodDepth=-nozzle.z
   nozzle.applyMatrix4(camera.projectionMatrix)
   uniforms.hood.value.set(.5+.5*nozzle.x,.5+.5*nozzle.y,hoodDepth)
   uniforms.engineHeat.value=car.userData.heat||0
   const view=camera.matrixWorld.elements,proj=camera.projectionMatrix.elements
   uniforms.verticalRay.value.set(view[1]/proj[0],view[5]/proj[5],-view[9])
   uniforms.airTime.value=time
   uniforms.dayGrade.value=T.MathUtils.smoothstep(sunHeight,-.14,.08)
   uniforms.slide.value=T.MathUtils.smoothstep(sunHeight,.08,.4)
   uniforms.heat.value=T.MathUtils.smoothstep(sunHeight,-.085,.06)*(.48+.69*Math.max(0,sunHeight))*(1-.85*(car.userData.storm||0))*(uniforms.still.value?.12:1)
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
