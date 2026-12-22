import {lowBeam,moonStrength} from './night.mjs'
import {deflection,deformRubber,wheelRadius} from './tire.mjs'
import {collect} from './deposits.mjs'
import {drivetrain,weatherModes,weatherAt} from './dynamics.mjs'
import {field} from './field.mjs'
import {acoustics} from './acoustics.mjs'
import {restoreLocation,saveLocation} from './location.mjs'
import {sandTracks} from './tracks.mjs'
import {vehicle} from './suspension.mjs'
import {salvage} from './salvage.mjs'
import {grounding} from './grounding.mjs'
import {horizon,mountainsGLSL} from './horizon.mjs'
import {sunlight,localSun,sandLighting} from './sunlight.mjs'
import {farShadow} from './far-shadow.mjs'
import {createGI} from './illumination.js'
import * as T from 'three'
const r=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'}),s=new T.Scene,c=new T.PerspectiveCamera(59,1,.08,2300),V=T.Vector3,C=T.Color
import {stills} from './stills.mjs'
import {exposure} from './exposure.mjs'
const photo=stills(r,c,exposure(r))
document.body.append(r.domElement)
onresize=()=>{photo.invalidate();r.setPixelRatio(Math.min(1.6,devicePixelRatio));r.setSize(innerWidth,innerHeight);c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix()};onresize()
r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap
import {height as roadHeight,biome,route,shoulder,channel,compaction,mount,groundMaterial,colors} from './terrain/index.mjs'
import {noise as n,at,smooth as sm,mix,clamp as cl} from './noise.mjs'
const {sin,cos,max,min,abs,PI}=Math
function texture(size,fn){let data=new Uint8Array(size*size*4)
for(let j=0;j<size;j++)for(let i=0;i<size;i++)data.set([...fn(i,j).map(v=>255*cl(v)),255].slice(0,4),4*(i+j*size))
let t=new T.DataTexture(data,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t}
import cloudPhoto from './mats/sky.jpg'
import grit from './mats/gravelly_sand_diff.jpg'
import relief from './mats/gravelly_sand_nor_gl.jpg'
import oxide from './mats/rusty_metal_03_diff.jpg'
import pits from './mats/rusty_metal_03_nor_gl.jpg'
const boot=window.ochreBoot,materialsReady=[]
function surface(url,color=false){
 let t
 materialsReady.push(new Promise((resolve,reject)=>{
  t=new T.TextureLoader().load(url,resolve,undefined,reject)
 }))
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8
 if(color)t.colorSpace=T.SRGBColorSpace
 return t
}
import shale from './mats/shale_diff.jpg'
import shaleNormals from './mats/shale_nor_gl.jpg'
import rockFace from './mats/rock_diff.jpg'
import rockRelief from './mats/rock_nor_gl.jpg'
const cliffColor=surface(rockFace,true)
import panColor from './mats/dry_ground_diff.jpg'
import panRelief from './mats/dry_ground_relief.jpg'
import stonyColor from './mats/dry_rocks_diff.jpg'
import stonyRelief from './mats/dry_rocks_relief.jpg'
// The ground shader is out of texture units, so its scans share two arrays.
function layers(urls,color=false){
 const size=2048,data=new Uint8Array(size*size*4*urls.length)
 const t=new T.DataArrayTexture(data,size,size,urls.length)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true
 if(color)t.colorSpace=T.SRGBColorSpace
 materialsReady.push(Promise.all(urls.map(async(url,i)=>{
  const image=new Image();image.src=url;await image.decode()
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size
  const pen=canvas.getContext('2d',{willReadFrequently:true})
  // Match the orientation of textures uploaded from images.
  pen.translate(0,size);pen.scale(1,-1);pen.drawImage(image,0,0,size,size)
  data.set(pen.getImageData(0,0,size,size).data,i*size*size*4)
 })).then(()=>{t.needsUpdate=true}))
 return t
}
const groundScans=layers([shale,rockFace,panColor,stonyColor],true),groundRelief=layers([shaleNormals,rockRelief,panRelief,stonyRelief])
const light=new T.DirectionalLight(),ambient=new T.HemisphereLight(0xffebdc,0xc28361,1)
s.add(light,light.target,ambient);light.castShadow=true;light.shadow.intensity=.84;Object.assign(light.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.1,far:150});light.shadow.mapSize.set(2048,2048);light.shadow.normalBias=.034;light.shadow.bias=-.00012;light.shadow.radius=1.9
const shadeDistance=farShadow(s)
const hazeDensity=.0034
// Stones and brush are darker than the haze that fills in behind them.
// Three mirrors the ambient light in every surface. The car carries its own
// reflections and the desert is matte, so that sheen would only count twice.
T.ShaderChunk.lights_fragment_end=T.ShaderChunk.lights_fragment_end.replace('#if defined( RE_IndirectSpecular )','#if defined( RE_IndirectSpecular )\nradiance=vec3(0.);clearcoatRadiance=vec3(0.);')
T.ShaderChunk.fog_fragment=T.ShaderChunk.fog_fragment.replace('fogColor, fogFactor','fogColor*(1.-.2*smoothstep(70.,190.,vFogDepth)), fogFactor')
s.fog=new T.FogExp2(0xffc299,hazeDensity)
// Periodic, multi-scale density shared by the cloud layer and its shadow.
const cloudField=texture(256,(i,j)=>{
 let f=0
 for(let k=4,w=.52;k<=128;k*=2,w*=.51){
  const u=i*k/256,v=j*k/256,a=Math.floor(u),b=Math.floor(v)
  const cell=(x,y)=>at(x%k+11,y%k+23)
  f+=w*mix(mix(cell(a,b),cell(a+1,b),sm(u-a)),mix(cell(a,b+1),cell(a+1,b+1),sm(u-a)),sm(v-b))
 }
 return [f,f,f,1]
})
// Match nearby subjects to the same patch of shade as the ground.
function cloudTransmission(x,y,z,sun){
 const scale=(310-y)/max(.04,sun.y)
 const u=(x+sun.x*scale-uni.windOffset.value.x)*256/1750-.5
 const v=(z+sun.z*scale-uni.windOffset.value.y)*256/1750-.5
 const a=Math.floor(u),b=Math.floor(v)
 const cell=(i,j)=>cloudField.image.data[4*((i&255)+(j&255)*256)]/255
 const f=mix(mix(cell(a,b),cell(a+1,b),u-a),mix(cell(a,b+1),cell(a+1,b+1),u-a),v-b)
 return 1-.53*(1-uni.clarity.value)*sm((f-.496)/.181)*sm((sun.y-.05)/.24)
}
const panorama=surface(cloudPhoto)
panorama.wrapT=T.ClampToEdgeWrapping
import skylineProfile from './mats/ranges_skyline.bin'
import rangesDiff from './mats/ranges_diff.jpg'
import rangesRelief from './mats/ranges_relief.jpg'
const ranges=horizon(skylineProfile)
const rangeColour=surface(rangesDiff,true),rangeRelief=surface(rangesRelief)
rangeColour.wrapT=rangeRelief.wrapT=T.ClampToEdgeWrapping
const beamMap=texture(128,(i,j)=>{
 const power=lowBeam((i+.5)/64-1,((j+.5)/64-1)*1.5)
 return [power,power,power]
})
beamMap.wrapS=beamMap.wrapT=T.ClampToEdgeWrapping
const lamps=new T.Vector2()
const uni={sharpness:{value:1},campSite:{value:new V},clarity:{value:0},keyDirection:{value:new V},skyline:{value:ranges.texture},rangeColour:{value:rangeColour},rangeRelief:{value:rangeRelief},clearSun:{value:new C},storm:{value:0},moon:{value:new V},panorama:{value:panorama},cloudField:{value:cloudField},windOffset:{value:new T.Vector2()},sun:{value:new V},top:{value:new C},edge:{value:s.fog.color},day:{value:1}}
const ground=groundMaterial(uni,{
 map:surface(grit,true),normalMap:surface(relief),groundScans,groundRelief
})
const land=mount(s,ground)
const gi=createGI(r,c,land.heights,uni.windOffset,beamMap,lamps)
let sky=new T.Mesh(new T.SphereGeometry(1600,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:uni,vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
varying vec3 v;uniform vec3 moon;uniform float storm,clarity;uniform vec3 sun,top,edge;uniform float day;uniform sampler2D cloudField,panorama;uniform vec2 windOffset;
${mountainsGLSL}
void main(){vec3 d=normalize(v);float y=max(0.,d.y),a=length(d-sun);vec3 col=mix(edge,top,1.-exp(-y*3.55));
// Single scattering with wavelength-dependent extinction and a forward Mie lobe.
float mu=dot(d,sun),g=.76;
vec3 beta=vec3(.0058,.0135,.0331);
float aerosol=mix(.004,.001,clarity)+storm*.045;
vec3 extinction=beta+aerosol;
vec3 transmittance=exp(-extinction*(8./max(.09,y+.04)));
float mie=(1.-g*g)/pow(max(.01,1.+g*g-2.*g*mu),1.5);
vec3 scatter=(1.-transmittance)*(beta*.75*(1.+mu*mu)+aerosol*mie)/extinction;
col=mix(col,scatter*vec3(1.,.94,.83),day*.27);
vec2 skyUV=(cameraPosition.xz+d.xz*(310.-cameraPosition.y)/max(.04,y)-windOffset)/1750.;
// Use only the cloud structure of the panorama. Relight it throughout the day.
// Sample a second patch across the photographed solar disc to avoid a second sun.
vec3 skyDir=normalize(d-vec3(windOffset.x,0.,windOffset.y)*.00014*y);
vec2 pano=vec2(atan(skyDir.z,skyDir.x)*.15915494+.5,asin(clamp(skyDir.y,-1.,1.))*.31830989+.5);
vec2 gx=dFdx(pano),gy=dFdy(pano);
gx.x-=round(gx.x);gy.x-=round(gy.x);
vec3 plate=textureGrad(panorama,pano,gx,gy).rgb;
float hotspot=1.-smoothstep(.064,.17,length((pano-vec2(.60,.765))*vec2(1.7,1.)));
plate=mix(plate,textureGrad(panorama,pano+vec2(.32,0.),gx,gy).rgb,hotspot);
// The plate is soft for a long look, so restore its local contrast.
plate+=.5*(plate-textureGrad(panorama,pano,gx*9.+vec2(.0022,0.),gy*9.+vec2(0.,.0044)).rgb)*(1.-hotspot);
float bank=texture2D(cloudField,skyUV).r;
float density=clamp(plate.r*1.25-.35*plate.b-.13,0.,1.);
// Fray the edges at scales the plate cannot hold.
vec2 wisp=pano*vec2(2.,1.)*260.;
wisp+=1.3*vec2(spurNoise(wisp*.6),spurNoise(wisp*.6+9.));
float fray=spurNoise(wisp)*.5+spurNoise(wisp*2.3+5.)*.27+spurNoise(wisp*5.1+2.)*.15+spurNoise(wisp*11.)*.08;
density=clamp(density+(fray-.5)*1.5*density*(1.-density)*smoothstep(.24,.46,density),0.,1.);
float cloud=(1.-clarity)*smoothstep(.15,.64,density)*smoothstep(.025,.20,y);
float lowSun=1.-smoothstep(.02,.53,sun.y);
float edgeGlow=exp(-a*3.4);
vec3 shade=mix(top,edge,.49)+day*vec3(.076,.056,.055);
vec3 whites=mix(vec3(1.22,1.19,1.12),vec3(1.45,.82,.41),lowSun);
vec3 lit=mix(shade,whites,day*smoothstep(.53,1.,plate.r));
lit+=day*edgeGlow*vec3(1.,.72,.42)*(.55+plate.r);
col=mix(col,lit,cloud*(.56+.42*bank));
// Even a clear day has some ice high up, combed into long streaks.
vec2 ice=d.xz/(.07+y)+windOffset*.0002;
ice=mat2(.83,.56,-.56,.83)*ice;
ice+=.38*vec2(spurNoise(ice*.8+3.),spurNoise(ice*.8+31.))+.16*vec2(spurNoise(ice*4.1+11.),spurNoise(ice*4.1+47.));
float comb=.42*spurNoise(ice*vec2(.8,2.3))+.26*spurNoise(ice*vec2(2.4,7.3)+7.)+.18*spurNoise(ice*vec2(6.7,17.)+13.)+.14*spurNoise(ice*vec2(18.,41.)+19.);
float cirrus=smoothstep(.42,.8,comb)*smoothstep(.45,.78,spurNoise(ice*.42+61.))*smoothstep(.03,.14,y);
col=mix(col,whites*.86,.2*cirrus*clarity*day*(1.-storm));
col+=day*(1.-clarity)*(bank-.5)*.045*smoothstep(.02,.3,y);
col+=(1.-.84*cloud)*vec3(1.,.75,.46)*day*(.29*exp(-a*4.)+.52*exp(-a*19.)+2.*exp(-a*85.)+14.*(1.-smoothstep(.008,.0105,a)));
col+=day*vec3(1.,.75,.39)*.21*exp(-a*6.);
 vec2 skyGrid=vec2(atan(d.z,d.x),asin(d.y))*285.;
 vec2 cell=floor(skyGrid);
 vec3 h3=fract(cell.xyx*vec3(.1031,.103,.0973));
 h3+=dot(h3,h3.yzx+33.33);
 vec3 stars=fract((h3.xxy+h3.yzz)*h3.zyx);
 // Bright stars spread over more sensor pixels. Sample the apparent
 // magnitude independently of the position within the cell.
 float magnitude=fract((h3.x+h3.z)*h3.y);
 float flux=.012+.22*pow(magnitude,5.)+2.6*pow(magnitude,50.);
 float starWidth=clamp(length(fwidth(skyGrid))*.42,.10,.34)*(1.+.42*smoothstep(.15,1.,flux));
 vec2 starOffset=fract(skyGrid)-.24-.52*stars.xy;
 float point=exp(-dot(starOffset,starOffset)/(starWidth*starWidth))*.024/(starWidth*starWidth);
 float moonlight=smoothstep(.0,.12,moon.y)*(.5-.5*dot(sun,moon));
 col+=(1.-.88*moonlight*exp(-length(d-moon)*3.))*(1.-smoothstep(.015,.42,cloud))*(1.-smoothstep(.0,.28,day))*point*step(.976,stars.z)*smoothstep(.01,.27,y)*flux*mix(vec3(1.,.75,.56),vec3(.69,.84,1.),stars.y);
// The faint stellar band washes out near the moon and at the horizon.
float latitude=dot(d,normalize(vec3(.44,.55,-.71)));
float belt=exp(-latitude*latitude*58.);
float clearNight=(1.-day)*(1.-smoothstep(.02,.85,cloud))*smoothstep(.05,.45,y);
float halo=exp(-length(d-moon)*10.)*moonlight;
col+=clearNight*(vec3(.014,.018,.028)*belt*(.16+.84*bank)*(1.-halo)+vec3(.042,.057,.09)*halo);
col+=vec3(.18,.21,.28)*halo*exp(-length(d-moon)*42.)*(1.-.8*cloud);
vec3 lunar=(d-moon)*113.;
float disc=length(lunar);
if(disc<1.){
 vec3 surface=normalize(lunar-moon*sqrt(max(0.,1.-disc*disc)));
 col+=vec3(3.2,3.55,4.)*max(0.,dot(surface,sun))*(1.-cloud)*smoothstep(0.,.04,y);
}
col=mix(col,edge,storm*.91);
col=mountains(col,d,exp(-a*4.8));
 gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`}))
s.add(sky)
const car=new T.Group;s.add(car)
const iron=new T.MeshStandardMaterial({map:surface(oxide,true),normalMap:surface(pits),metalness:.26,roughness:.67})
const wheels=Array.from({length:4},()=>{const group=new T.Group;s.add(group);return group})
iron.color.set(0xcb9580)
// Light reflected off the road and suspended grit fills the shadow beneath
// the bumper. Its short reach keeps the direct beam dominant farther out.
const roadBounce=new T.PointLight(0xffd5a5,0,16,1.55)
roadBounce.position.set(0,1.1,-4.25)
car.add(roadBounce)
for(let i of [-1,1]){
 let beam=new T.SpotLight(0xffdfae,0,110,.72,.92,1.35)
 beam.map=beamMap
 beam.castShadow=true
 beam.shadow.mapSize.set(1024,1024)
 beam.shadow.camera.near=.15
 beam.shadow.normalBias=.009
 beam.shadow.bias=-.00004
 beam.shadow.radius=1.6
 beam.position.set(i*.765,.87,-2.5);beam.target.position.set(i*1.5,.04,-19);car.add(beam,beam.target)
}
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
// Reflections follow the same sky and sunset uniforms as the landscape.
iron.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{skyTop:uni.top,skyEdge:uni.edge,solar:uni.sun,daylit:uni.day})
  shader.uniforms.corrosion={value:corrosion}
  shader.fragmentShader='uniform sampler2D corrosion;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 dp1=dFdx(-vViewPosition),dp2=dFdy(-vViewPosition);
   vec2 dt1=dFdx(vMapUv),dt2=dFdy(vMapUv);
   vec3 sight=normalize(vViewPosition);
   vec3 axis=dp1*dt2.y-dp2*dt1.y;
   vec3 across=dp2*dt1.x-dp1*dt2.x;
   vec2 shift=vec2(dot(sight,axis/max(length(axis),1e-8)),dot(sight,across/max(length(across),1e-8)));
   shift*=sign(dt1.x*dt2.y-dt2.x*dt1.y)*.007;
   float pit=1.-texture2D(corrosion,vMapUv).r;
   vec2 paintUV=vMapUv-shift*pit;
   pit=1.-texture2D(corrosion,paintUV).r;
   diffuseColor.rgb*=texture2D(map,paintUV).rgb*(1.16-.58*pit);
  `).replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv','paintUV'))
  shader.fragmentShader='uniform vec3 skyTop, skyEdge, solar; uniform float daylit;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 ray= inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
  vec3 skyTint=mix(skyEdge,skyTop,1.-exp(-4.*max(ray.y,0.)));
  float fres=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
  vec3 bounce=mix(skyEdge*vec3(.16,.095,.055),skyTint,smoothstep(-.06,.08,ray.y));
  bounce+=daylit*pow(max(0.,dot(ray,solar)),58.)*vec3(1.34,.88,.48);
  outgoingLight+=bounce*(.34+fres)*.055;
  #include <opaque_fragment>`)
}
iron.customProgramCacheKey=()=>'iron'
import rustHeight from './mats/height.jpg'
import rustRoughness from './mats/rough.jpg'
const corrosion=surface(rustHeight)
iron.roughnessMap=surface(rustRoughness)
iron.roughness=.91
iron.normalScale.set(.91,.91)
import {finish} from './finish.mjs'
const bodywork=finish(r,sky,land,light,ambient,uni,groundScans)
import fastback from './fastback.glb'
import {porsche} from './porsche.mjs'
// The old fastback survives as roadside wreckage.
const wrecks=[]
const coupeReady=new GLTFLoader().parseAsync(fastback.buffer,'').then(({scene})=>{
 const model=scene.children[0]
 const g=model.geometry.rotateY(PI).scale(2.92,2.92,2.92).translate(0,.865,.135)
 wrecks.push(...salvage(g,model.material,iron.map))
})
const tireSlip=wheels.map(()=>({value:0}))
const tirePlanes=wheels.map(()=>new T.Vector4(0,1,0,0))
const carReady=porsche(car,wheels,bodywork,tirePlanes,tireSlip)
// Mark the whole vehicle, including lamps, trim and the plate. Clone shared
// materials before assigning the motion mask so scenery stays in world space.
const motionMaterials=new Map()
function markVehicle(root){
 root.traverse(o=>{
  if(!o.isMesh||o.material.transparent)return
  const src=o.material
  if(!motionMaterials.has(src)){
   const mat=src.clone()
   mat.customProgramCacheKey=()=>src.customProgramCacheKey()+'-vehicle'
   mat.onBeforeCompile=(shader,renderer)=>{
    src.onBeforeCompile(shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a=.2;')
   }
   motionMaterials.set(src,mat)
  }
  o.material=motionMaterials.get(src)
 })
}
import {desertFlora} from './desert.mjs'
const landscape=desertFlora(s,roadHeight,n,biome,shoulder,channel,cliffColor,land.surface)
let keys={},x=0,z=0,yaw=0,v=0,t=16.95,look=-.48,pitch=0,audio,engine
const motor=drivetrain()
let worldDetail
const sceneryReady=field(s,roadHeight,route,shoulder,at,iron,uni.campSite.value,biome).then(update=>worldDetail=update)
import {chassisAudio} from './chassis-audio.mjs'
function sound(){
 if(audio)return
 audio=new AudioContext()
 const master=audio.createDynamicsCompressor()
 master.threshold.value=-16;master.ratio.value=5;master.connect(audio.destination)
 const mixBus=acoustics(audio,master,layer)
 chassis.onChassisSound=chassisAudio(audio,mixBus.input)
 function layer(data,type,hz,q){
 let src=audio.createBufferSource(),filter=audio.createBiquadFilter(),volume=audio.createGain()
 src.buffer=data;src.loop=true;filter.type=type;filter.frequency.value=hz;filter.Q.value=q
 volume.gain.value=0;src.connect(filter).connect(volume).connect(mixBus.input);src.start()
 return (rate,level,freq)=>{let now=audio.currentTime
 src.playbackRate.setTargetAtTime(rate,now,.035);volume.gain.setTargetAtTime(level,now,.045);filter.frequency.setTargetAtTime(freq,now,.07)}
 }
 const sr=audio.sampleRate
 function pulses(bank){
 let buf=audio.createBuffer(1,sr*2,sr),out=buf.getChannelData(0)
 for(let k=0;k<120;k++){
 let side=[0,1,0,0,1,0,1,1][k%8],strength=(side===bank?1:.22)*(.85+.27*Math.random())
 let start=Math.floor(sr*(k/60+.001*Math.random()+.002*bank))
 for(let i=0;i<sr*.09;i++){
 let t=i/sr
 out[(start+i)%out.length]+=strength*(sin(2*PI*(59+bank*5+47*Math.exp(-t*160))*t)*Math.exp(-t*68)+.37*sin(2*PI*143*t)*Math.exp(-t*99)+.26*(Math.random()-.5)*Math.exp(-t*220))
 }}
 return buf
 }
 let noise=audio.createBuffer(1,sr*3,sr)
 let data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=2*Math.random()-1
 let left=layer(pulses(0),'lowpass',250,.6),right=layer(pulses(1),'lowpass',220,.7),intake=layer(noise,'bandpass',400,2),road=layer(noise,'lowpass',500,.4),wind=layer(noise,'bandpass',900,.8)
 const seal=layer(noise,'bandpass',1500,24),sand=layer(noise,'highpass',3300,.7)
 let heat=0,tick=0
 function ping(frequency,level,side=0){
  const tone=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime
  tone.frequency.value=frequency
  gain.gain.setValueAtTime(level,now)
  gain.gain.exponentialRampToValueAtTime(.00001,now+.055)
  const pan=audio.createStereoPanner()
  pan.pan.value=side
  tone.connect(gain).connect(pan).connect(mixBus.input)
  tone.start();tone.stop(now+.06)
 }
 engine=(dt,speed,throttle)=>{
 const rpm=motor.rpm,load=motor.shift?0:throttle
 let rate=rpm/900,amp=(.085+.095*load+.009*rate)
 mixBus.update(dt,rpm,load,c.position.distanceTo(car.position),()=>{
  for(let d=8;d<95;d+=8)for(const side of [-1,1]){
   if(roadHeight(x+side*d*cos(yaw),z-side*d*sin(yaw))>chassis.y+4)return d
  }
  return 100
 })
 left(rate,amp,185+load*360+rate*38);right(rate,amp*.91,145+load*310+rate*42)
 intake(.91,.018+load*.1,180+rate*82);wind(1.13,speed*speed*.000048+.15*uni.storm.value,720+240*uni.storm.value)
 const rolling=cl(speed/24)*chassis.contacts/4
 const gravel=channel(chassis.x,chassis.z),packed=compaction(chassis.x,chassis.z)
 const loose=(1-packed)*(1-gravel)
 road(.65+speed*.019,rolling*(.08+.05*gravel),270+speed*8+packed*390+gravel*920)
 sand(.83,rolling*loose*.022,2800)
 seal(.94,.044*cl((speed-12)/22)**2,1050+speed*23+chassis.roll*260)
 if(Math.random()<dt*rolling*(12*loose+23*gravel)){
  const corner=Math.floor(Math.random()*4)
  if(chassis.tires[corner].touch)ping((corner%2?620:1160)+Math.random()*840,.005+.017*gravel,corner<2?-.72:.72)
 }
 heat=cl(heat+dt*(cl(speed/12)*.13-.023))
 tick-=dt
 if(speed<.35&&heat>.09&&tick<=0){
  ping(1850+Math.random()*950,.022*heat)
  tick=(.4+Math.random()*1.8)/Math.sqrt(heat)
 }
 }
 engine(0,0,0)
}
function loadFilm(){
 gi.film.still(photo.active,slideFilm)
 photo.lens(slideFilm?1.45:1,slideFilm?4:8,abs(chassis.v)>1?256:64)
}
let previousView,resumeSound=false,started=false
let photoLights=true,slideFilm=true,photoDistance=9.8,photoPan=0,photoTilt=0
function togglePhoto(){
 if(!started)return
 if(!photo.active){
  photoLights=true
  photoPan=photoTilt=0
  photoDistance=9.8
  previousView={look,pitch,tail:bodywork.lamps.tail.value}
  resumeSound=audio?.state==='running'
  if(resumeSound)audio.suspend()
  pitch=-.11
 }else{
  look=previousView.look;pitch=previousView.pitch
  if(resumeSound)audio.resume()
 }
 photo.toggle()
 // Parked, the driver is the one behind the camera.
 car.getObjectByName('crew').visible=!photo.active||abs(chassis.v)>1
 uni.sharpness.value=photo.active?.2:1
 loadFilm()
 gi.film.reset()
 keys={}
 releaseTouch()
 touchUI?.sync()
}
onwheel=e=>{
 if(!photo.active)return
 e.preventDefault()
 // Shift + wheel moves the camera without changing the lens.
 if(e.shiftKey){
  photoDistance=Math.min(100,max(6,photoDistance*Math.exp(e.deltaY*.001)))
  photo.invalidate()
 }else photo.zoom(e.deltaY)
}
let weatherIndex=0,weatherTimer
const weatherLabel=document.createElement('div')
weatherLabel.setAttribute('role','status')
weatherLabel.style.cssText='position:fixed;top:6%;left:50%;transform:translateX(-50%);pointer-events:none;color:white;background:#17130dc9;padding:8px 14px;border-radius:6px;font:14px system-ui;z-index:5'
weatherLabel.hidden=true
document.body.appendChild(weatherLabel)
onkeydown=e=>{
 if(started&&e.code==='KeyC'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
  if(e.repeat)return
  weatherIndex=(weatherIndex+1)%weatherModes.length
  weatherLabel.textContent='Weather · '+weatherModes[weatherIndex]
  weatherLabel.hidden=false
  clearTimeout(weatherTimer)
  weatherTimer=setTimeout(()=>weatherLabel.hidden=true,1500)
  photo.invalidate()
  gi.film.reset()
  return
 }
 if(e.code==='KeyP'||(photo.active&&e.code==='Escape')){if(!e.repeat)togglePhoto();return}
 if(photo.active){
  if(e.code==='Enter'&&!e.repeat)photo.save()
  if(e.code==='KeyF'&&!e.repeat){slideFilm=!slideFilm;loadFilm()}
  if(e.code==='KeyL'&&!e.repeat){
   photoLights=!photoLights
   if(photoLights){
    bodywork.lamps.tail.value=previousView.tail
   }
   photo.invalidate()
   gi.film.reset()
  }
  if(e.code.startsWith('Arrow')){
   e.preventDefault()
   const step=c.fov*PI/3600
   photoPan+=step*((e.code==='ArrowLeft')-(e.code==='ArrowRight'))
   photoTilt+=step*((e.code==='ArrowUp')-(e.code==='ArrowDown'))
   photo.invalidate()
  }
  return
 }
 if(e.code==='Space')e.preventDefault()
 keys[e.code]=1;sound()}
onkeyup=e=>keys[e.code]=0;onblur=()=>keys={}
const mouseLocked=()=>document.pointerLockElement===r.domElement
onpointerdown=e=>{
 if(!photo.active)sound()
 if(started&&e.pointerType==='mouse'&&e.button===0&&e.target===r.domElement&&!mouseLocked()){
  // Keep drag controls available if the browser declines capture.
  r.domElement.requestPointerLock?.()?.catch(()=>{})
 }
}

// Touch: left thumb is an analog stick, right thumb looks around. Built on the
// first touch only, so mouse and keyboard play is unchanged.
const touch={go:0,turn:0,stick:null,lookId:null,points:new Map(),pinch:0}
let touchUI=null
function releaseTouch(){
 touch.go=touch.turn=0;touch.stick=touch.lookId=null;touch.points.clear();touch.pinch=0
 touchUI?.knob(null)
}
function buildTouchUI(){
 const css=document.createElement('style')
 css.textContent=`.tc{position:fixed;z-index:5;display:grid;place-items:center;border-radius:50%;color:#fff;border:1.5px solid #ffffffa8;background:#0000001f;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);padding:0;touch-action:none}
.tc svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.tc[hidden]{display:none}
#tc-photo{width:42px;height:42px;top:calc(env(safe-area-inset-top) + 16px);right:calc(env(safe-area-inset-right) + 16px)}
#tc-shutter{width:64px;height:64px;bottom:calc(env(safe-area-inset-bottom) + 28px);left:50%;margin-left:-32px;border-width:3px;background:#ffffff26}
#tc-ring,#tc-knob{pointer-events:none;border-radius:50%;position:fixed;z-index:4}
#tc-ring{width:112px;height:112px;margin:-56px 0 0 -56px;border:1.5px solid #ffffff59}
#tc-knob{width:44px;height:44px;margin:-22px 0 0 -22px;background:#ffffff4d}`
 document.head.appendChild(css)
 const camera='<svg viewBox="0 0 24 24"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.4"/></svg>'
 const close='<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
 const make=(tag,id,label)=>{const el=document.createElement(tag);el.id=id;if(label){el.className='tc';el.setAttribute('aria-label',label)}document.body.appendChild(el);return el}
 const button=make('button','tc-photo','Photo mode'),shutter=make('button','tc-shutter','Save photo'),ring=make('div','tc-ring'),knob=make('div','tc-knob')
 for(const el of [button,shutter])el.addEventListener('pointerdown',e=>e.stopPropagation())
 button.onclick=togglePhoto
 shutter.onclick=()=>photo.save()
 ring.hidden=knob.hidden=true
 const ui={
  sync(){button.innerHTML=photo.active?close:camera;button.setAttribute('aria-label',photo.active?'Close photo mode':'Photo mode');shutter.hidden=!photo.active},
  knob(stick,dx=0,dy=0){
   ring.hidden=knob.hidden=!stick
   if(!stick)return
   ring.style.left=stick.x+'px';ring.style.top=stick.y+'px'
   knob.style.left=stick.x+dx+'px';knob.style.top=stick.y+dy+'px'
  }
 }
 ui.sync()
 return ui
}
const STICK=50
addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch'||!started)return
 touchUI??=buildTouchUI()
 touch.points.set(e.pointerId,{x:e.clientX,y:e.clientY})
 if(photo.active){
  if(touch.points.size===2){const [a,b]=touch.points.values();touch.pinch=Math.hypot(a.x-b.x,a.y-b.y)}
  return
 }
 if(!touch.stick&&e.clientX<innerWidth/2){touch.stick={id:e.pointerId,x:e.clientX,y:e.clientY};touchUI.knob(touch.stick)}
 else if(touch.lookId===null)touch.lookId=e.pointerId
})
addEventListener('pointermove',e=>{
 const last=touch.points.get(e.pointerId)
 if(e.pointerType!=='touch'||!last)return
 const dx=e.clientX-last.x,dy=e.clientY-last.y
 last.x=e.clientX;last.y=e.clientY
 if(photo.active){
  if(touch.points.size>=2){
   const [a,b]=touch.points.values(),d=Math.hypot(a.x-b.x,a.y-b.y)
   if(touch.pinch)photo.zoom((touch.pinch-d)*4)
   touch.pinch=d
  }else{photo.invalidate();look-=dx*.008;pitch=Math.min(.65,max(-.38,pitch+dy*.005))}
  return
 }
 if(touch.stick?.id===e.pointerId){
  let ox=e.clientX-touch.stick.x,oy=e.clientY-touch.stick.y
  const length=Math.hypot(ox,oy)
  if(length>STICK){ox*=STICK/length;oy*=STICK/length}
  const axis=u=>abs(u)<.14?0:Math.sign(u)*(abs(u)-.14)/.86
  touch.go=axis(-oy/STICK);touch.turn=axis(-ox/STICK)
  touchUI.knob(touch.stick,ox,oy)
 }else if(touch.lookId===e.pointerId){look-=dx*.008;pitch=Math.min(.65,max(-.14,pitch+dy*.005))}
})
function liftTouch(e){
 if(e.pointerType!=='touch'||!touch.points.delete(e.pointerId))return
 touch.pinch=0
 if(touch.stick?.id===e.pointerId){touch.stick=null;touch.go=touch.turn=0;touchUI.knob(null)}
 if(touch.lookId===e.pointerId)touch.lookId=null
 if(!photo.active&&audio?.state==='suspended')audio.resume()
}
addEventListener('pointerup',liftTouch)
addEventListener('pointercancel',liftTouch)
addEventListener('blur',releaseTouch)
function moveCamera(e){
 photo.invalidate()
 look-=e.movementX*.006
 pitch=Math.min(.65,max(photo.active?-.38:-.14,pitch+e.movementY*.004))
}
onmousemove=e=>{if(mouseLocked())moveCamera(e)}
onpointermove=e=>{if(!mouseLocked()&&e.pointerType!=='touch'&&e.buttons)moveCamera(e)}

const vapor=texture(128,(i,j)=>{
 const grain=.3+.65*n(i/27,j/27)+.28*n(i/9,j/9)+.16*n(i/4,j/4)
 return [1,1,1,grain*sm(1-Math.hypot(i-64,j-64)/64)]
})
// A dense puff of silt. Rounded lobes bulge out of it, lit from above.
const lobes=(i,j)=>{
 let sum=0
 for(const [size,weight,seed] of [[58,.58,3],[27,.27,17],[13,.11,31],[6,.04,59]])sum+=weight*(1-abs(2*n(i/size+seed,j/size+seed)-1))
 return sum
}
const billow=texture(256,(i,j)=>{
 const h=lobes(i,j),r=Math.hypot(i-128,j-128)/128
 const lit=max(.48,min(1,.86+.8*(h-lobes(i,j+9))+.07*(j-128)/128))
 return [lit,lit,lit,sm((1-r)*1.25+(h-.62)*1.9)*sm((1-r)*2.2)]
})
import {dustDevils,groundDust,windAt} from './wind.mjs'
const sandAmbient=new C()
const shadeSand=sandLighting(uni,land.heights,light.shadow,sandAmbient,car.children.filter(o=>o.isSpotLight))
const vortices=dustDevils(s,roadHeight,vapor,shadeSand)
const driftingSand=groundDust(s,roadHeight,vapor,shadeSand)
let dust=Array.from({length:560},()=>{let o=new T.Sprite(new T.SpriteMaterial({map:billow,transparent:true,depthWrite:false,color:0xe9b178}));s.add(o);o.life=0;return o})
let prev=0,cam=0,cy,boom=8.05,bank=0,sway=0,surge=0
// Sample diffuse ground radiance over a cosine-weighted lower hemisphere.
// March against the same terrain triangles used by the wheels, including behind the camera.
const bounced=new C(),sampleTint=new C(),slope=new V()
let probeClock=1
function sampleGround(dt,x,z,sun){
 probeClock+=dt
 if(probeClock<.09)return
 const alpha=1-Math.exp(-probeClock*9)
 probeClock=0
 bounced.setRGB(0,0,0)
 const base=roadHeight(x,z)+1.55
 for(let k=0;k<32;k++){
  const phi=k*2.39996323,rho=Math.sqrt((k+.5)/32),dx=rho*cos(phi),dz=rho*sin(phi),dy=Math.sqrt(1-rho*rho)
  for(let dist=.55;dist<24;dist*=1.34){
   const u=x+dx*dist,w=z+dz*dist,Y=roadHeight(u,w)
   if(Y<base-dy*dist)continue
   slope.set(Y-roadHeight(u+1,w),1,Y-roadHeight(u,w+1)).normalize()
   let cosine=max(0,slope.dot(sun))
   for(let j=2;cosine>0&&j<90;j*=2){
    if(roadHeight(u+j*sun.x,w+j*sun.z)>Y+j*sun.y+.1)cosine=0
   }
   const b=biome(u,w),i=Math.floor(b)
   sampleTint.copy(colors[i]).lerp(colors[i+1],sm(b-i))
   const sky=ambient.color.clone().multiplyScalar(.42)
   sky.add(light.color.clone().multiplyScalar(cosine*light.intensity/ambient.intensity))
   bounced.add(sampleTint.multiply(sky).multiplyScalar(.88/32))
   break
  }
 }
 ambient.groundColor.lerp(bounced,alpha)
}
import {ruins} from './ruins.mjs'
const district=ruins(s,roadHeight,route,n,cliffColor,wrecks)
import {powerline} from './powerline.mjs'
const wires=powerline(s,roadHeight,route,n)
const contactShade=grounding(s,land.heights)
const chassis=vehicle(roadHeight,0,compaction,(x,z)=>(1-compaction(x,z))**2*(1-channel(x,z))*(1-sm(biome(x,z)-2)),motor)
restoreLocation(chassis)
// Settle the suspension before the first exposure, without emitting tire marks.
for(let step=0;step<5;step++)chassis.advance(.1,0,0)
cam=chassis.yaw
let lastSave=0,capsized=0
try{bodywork.dust.value=max(.21,min(.91,Number(localStorage.getItem('ochre.dust'))||.75))}catch{}
const wheelSoil=new C(),clay=new C(.72,.642,.6)
try{
 const saved=JSON.parse(localStorage.getItem('ochre.sediment'))
 if(Array.isArray(saved)&&saved.length===16&&saved.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
  bodywork.depositsByWheel.forEach((layer,i)=>layer.fromArray(saved,4*i))
}catch{}
function checkpoint(){
 saveLocation(chassis)
 try{localStorage.setItem('ochre.dust',bodywork.dust.value)
  localStorage.setItem('ochre.sediment',JSON.stringify(bodywork.depositsByWheel.flatMap(layer=>layer.toArray())))}catch{}
}
window.addEventListener('blur',checkpoint)
window.addEventListener('pagehide',checkpoint)

document.addEventListener('visibilitychange',()=>{
 if(document.hidden)checkpoint()
})
import {spray,cascades} from './spray.mjs'
const spillSand=cascades(s,roadHeight,vapor,shadeSand)
const plumeSoil=new C(),siltColour=new C(0xf0e4cd)
const throwSand=spray(s,chassis,roadHeight,dust,bodywork,vapor,car,shadeSand)
const chassisSlope=new T.Vector2(),underbody=new T.Vector4()
const contactPoints=wheels.map(()=>new T.Vector3())
const sandShader=ground.onBeforeCompile
ground.onBeforeCompile=shader=>{
 sandShader(shader)
 sunlight(shader,uni,land.heights)
 shader.uniforms.chassisSlope={value:chassisSlope}
 shader.uniforms.underbody={value:underbody}
 shader.uniforms.soilShade={value:contactShade.map}
 shader.uniforms.shadeOrigin={value:contactShade.origin}
 shader.uniforms.shadeSpan={value:contactShade.span}
 shader.uniforms.contactPoints={value:contactPoints}
 shader.fragmentShader='uniform sampler2D soilShade;uniform vec2 shadeOrigin;uniform float shadeSpan;uniform vec2 chassisSlope;uniform vec4 underbody;uniform vec3 contactPoints[4];\n'+shader.fragmentShader.replace('#include <color_fragment>',`
 #include <color_fragment>
 vec2 nearUV=(terrainXZ-shadeOrigin)/shadeSpan;
 vec2 contactSoil=texture2D(soilShade,nearUV+.5).rg*(1.-smoothstep(.34,.485,max(abs(nearUV.x),abs(nearUV.y))));
 sandBank=contactSoil.g*(1.-bedrock)*(1.-asphalt)*(1.-road)*(.84+.16*wash);
 diffuseColor.rgb=mix(diffuseColor.rgb,sand*vColor.rgb,.64*sandBank);
 diffuseColor.rgb*=1.-contactSoil.r;
 // Project the chassis footprint onto the actual sand, including over crests.
 vec2 deltaCar=terrainXZ-underbody.xy;
 vec2 axis=vec2(sin(underbody.z),cos(underbody.z));
 vec2 localCar=vec2(dot(deltaCar,vec2(axis.y,-axis.x)),dot(deltaCar,axis));
 float gap=max(0.,underbody.w+dot(localCar,chassisSlope)-elevation);
 vec2 outside=max(abs(localCar)-vec2(.62,1.75),vec2(0.));
 float occlusion=exp(-dot(outside,outside)*3.2-gap*2.7);
 float groundVisibility=1.-.66*occlusion;
 for(int i=0;i<4;i++){
  vec2 separation=terrainXZ-contactPoints[i].xy;
  vec2 footprint=vec2(dot(separation,axis),dot(separation,vec2(axis.y,-axis.x)));
  float d2=dot(separation,separation);
  groundVisibility*=1.-.86*contactPoints[i].z*exp(-dot(footprint*footprint,vec2(19.,48.)));
  groundVisibility*=1.-contactPoints[i].z*(.62*exp(-d2*15.)+.27*exp(-d2*2.7));
 }
 `).replace('#include <opaque_fragment>',`
 // Sand all around throws some light even into the deepest shade.
 groundVisibility=mix(.24,1.,groundVisibility);
 // Occlude sky reflections as well as diffuse light under the car.
 outgoingLight*=groundVisibility;
 #include <opaque_fragment>
 `)
}
const tracks=sandTracks(r,ground,chassis)
let simulationTime=0,timeScale=1
function frame(now){
 const elapsed=max(0,min(.1,(now-prev)/1000))
 timeScale=mix(timeScale,keys.ShiftLeft||keys.ShiftRight ? .25:1,1-Math.exp(-elapsed*12))
 const dt=photo.active?0:elapsed*timeScale
 prev=now
 if(photo.active&&photo.ready){requestAnimationFrame(frame);return}
 simulationTime+=dt*1000
const unit=u=>Math.max(-1,Math.min(1,u))
let go=unit((keys.KeyW||keys.ArrowUp||0)-(keys.KeyS||keys.ArrowDown||0)+touch.go),turn=unit((keys.KeyA||keys.ArrowLeft||0)-(keys.KeyD||keys.ArrowRight||0)+touch.turn)
const previousSpeed=chassis.v
chassis.advance(dt,go,turn,keys.Space)
if(dt){
 const acceleration=(chassis.v-previousSpeed)/dt
 surge=mix(surge,Math.tanh(acceleration/6),1-Math.exp(-dt*5))
}
// No recover key: right the car in place after it has lain on its side for a moment.
capsized=abs(chassis.roll)>1.2&&abs(chassis.v)<2?capsized+dt:0
if(capsized>2.5){capsized=0;tracks.reset();chassis.reset(chassis.centerX,chassis.centerZ,chassis.yaw);gi.film.reset()}
if(now-lastSave>=500){checkpoint();lastSave=now}
;({x,z,yaw,v}=chassis)
land.update(x,z)
const {front,storm,clarity}=weatherAt(weatherModes[weatherIndex],x,z,simulationTime*.001)
uni.storm.value=storm
uni.clarity.value=clarity
const wind=windAt(x,z,simulationTime*.001,storm)
uni.windOffset.value.addScaledVector(wind,dt)
landscape(x,z,simulationTime,tracks,chassis,wind)
let y=chassis.y
// Sit the body down over the road tyres.
car.position.set(x,y-.12,z)
car.quaternion.copy(chassis.quaternion)
wheels.forEach((w,i)=>{
 const tire=chassis.tires[i]
 if(tire.touch&&dt){
  const soil=biome(tire.hitX,tire.hitZ),index=Math.floor(soil)
  wheelSoil.copy(colors[index]).lerp(colors[index+1],sm(soil-index))
  // The dried lake bed gives off a pale clay powder.
  wheelSoil.lerp(clay,1-sm((soil-.3)/.3))
  bodywork.lakebed.value=mix(bodywork.lakebed.value,1-sm((soil-.3)/.3),1-Math.exp(-dt*2))
  bodywork.tint.value.lerp(wheelSoil,1-Math.exp(-dt*.25))
  collect(bodywork.depositsByWheel[i],tire,wheelSoil,abs(v)*dt)
 }
 contactPoints[i].set(tire.x,tire.z,Math.exp(-max(0,tire.y-tire.ground)*5))
 tireSlip[i].value=Math.tanh(tire.slip*.41)
 tirePlanes[i].set(tire.nx||0,tire.groundNormalY||1,tire.nz||0,deflection(tire))
 w.position.set(tire.x,tire.y+wheelRadius-deflection(tire),tire.z)
 w.quaternion.copy(tire.rotation)
})
underbody.set(x,z,yaw,y)
chassisSlope.set(sin(chassis.roll),-sin(chassis.pitch))
if(engine&&!photo.active)engine(dt,abs(v),go*v>=0?abs(go):0)
// Trail the direction of travel during a slide, preserving the mouse offset.
const drift=sm(abs(chassis.sideSpeed)/7)
const trail=Math.atan2(chassis.sideSpeed,max(5,abs(v)))*.52*drift
cam+=(yaw-trail-cam)*(1-Math.exp(-dt*(5.6-1.6*sm(abs(v)/32)-2.1*drift)))
if(!mouseLocked()&&!photo.active&&abs(v)>1){look*=Math.exp(-dt*2);pitch*=Math.exp(-dt*2)}
// A damped boom trails cornering loads and eases back under acceleration.
boom=mix(boom,8.05+min(1.05,abs(v)*.029),1-Math.exp(-dt*2.9))
const corner=cl(abs(v)/16)*Math.tanh((yaw-cam)*3.4)
sway=mix(sway,corner*.38,1-Math.exp(-dt*3.1))
bank=mix(bank,.018*corner+.042*chassis.roll,1-Math.exp(-dt*4.2))
const pace=sm((abs(v)-6)/32)
if(!photo.active){
 // Widen from 55° at rest to 75° at 120 km/h.
 const speedFov=55+20*sm(abs(v)*3.6/120)
 c.fov=mix(c.fov,speedFov,1-Math.exp(-dt*3.5))
 c.updateProjectionMatrix()
}
let A=cam+look,D=photo.active?photoDistance:boom-2*pitch+chassis.air*.52,U=x+D*sin(A)+sway*cos(A),W=z+D*cos(A)-sway*sin(A)
// Lag along the car axis even when looking sideways.
if(!photo.active){
 U+=.64*surge*sin(yaw)
 W+=.64*surge*cos(yaw)
}
cy=mix(cy??y,y,1-Math.exp(-dt*6.7))
let eye=max(roadHeight(U,W)+(photo.active?.42:1.4),cy+(photo.active?2.16:2.95)+pitch*7-.33*pace-(photo.active?0:.18*surge))
for(let f of [.32,.5,.68,.85]){
 let ridge=roadHeight(mix(x,U,f),mix(z,W,f))
 eye=max(eye,y+1.25+(ridge-y-.92)/f)
}
const vibration=chassis.impact*.048+pace*.008
c.position.set(U+vibration*sin(simulationTime*.032),eye+chassis.impact*.08+vibration*sin(simulationTime*.043),W)
c.lookAt(x-sin(A)*4,cy+1.12+cl(abs(v)/12)*.48*chassis.pitch,z-cos(A)*4)
if(photo.active){
 // Open the shutter for 1/45 s and pan with the car. Its wheels turn and the
 // ground streaks past during the exposure.
 const moved=v*photo.moment/45
 car.position.x-=moved*sin(yaw);car.position.z-=moved*cos(yaw)
 for(const w of wheels){
  w.position.x-=moved*sin(yaw);w.position.z-=moved*cos(yaw)
  w.rotateX(-v*photo.spin/45/wheelRadius)
 }
 // Follow the nose, as a photographer would, so the tail smears a little more.
 const bearing=ahead=>Math.atan2(x-ahead*sin(yaw)-U,z-ahead*cos(yaw)-W)
 c.lookAt(x,y+1.08,z)
 c.rotateOnWorldAxis(c.up,bearing(1.5+moved)-bearing(1.5))
 c.rotateY(photoPan)
 // Hands follow a moving car a little unevenly.
 const tremor=min(1,abs(v)/12)*c.fov*PI/180*.0008
 c.rotateX(photoTilt+tremor*sin(photo.moment*5.2+.6)+tremor*.4*sin(photo.moment*13))
 bodywork.flutter.value=sin(photo.moment*7+.8)
 c.rotateZ(-.014*min(1,abs(v)/12))
 photo.before(Math.hypot(U-x,W-z,eye-y-1.08))
}else{c.rotateZ(bank);bodywork.flutter.value=sin(simulationTime*.047)}
t=(t+dt*(keys.KeyT?1.8:1/50))%24
worldDetail(x,z,simulationTime*.001,uni.day.value)
let angle=(t-6)*PI/12,e=sin(angle),day=sm((e+.14)/.24),gold=sm((e+.09)/.18)*(1-sm((e-.08)/.54))
let sun=uni.sun.value.set(-.22*cos(angle)-.57*max(0,e),e,.93*cos(angle)).normalize()
const lunarAngle=angle+PI+simulationTime*.001*2*PI/(1200*29.53)
const moon=uni.moon.value.set(-.22*cos(lunarAngle)-.57*max(0,sin(lunarAngle)),sin(lunarAngle),.93*cos(lunarAngle)).normalize()
sky.position.copy(c.position);uni.day.value=day
vortices(x,z,simulationTime*.001,day)
driftingSand(x,z,uni.windOffset.value,sun,day,gold,storm)
district(x,z)
wires(x,z,day)
contactShade.update(x,z)
const midday=sm((e-.56)/.44)
const blueSky=clarity*sm((e-.04)/.28)
uni.top.value.set('#02040c').lerp(new C('#6993ab'),day).lerp(new C('#62616a'),gold).lerp(new C('#357db8'),midday).lerp(new C("#1a7bbf"),blueSky)
s.fog.color.set('#101a2d').lerp(new C('#f5e1c2'),day).lerp(new C('#f2b477'),gold).lerp(new C('#c8dcec'),midday).lerp(new C("#c2d9ea"),blueSky)
s.fog.color.lerp(new C(0xc18f60).multiplyScalar(.09+.78*day),storm*.86)
s.fog.density=.025*storm+(hazeDensity-.00208*clarity)+gold*.00085+(1-day)*.0018
ambient.intensity=.075+.11*max(0,moon.y)*(1-moon.dot(sun))*.5+day*.92;ambient.color.set('#7f9ce6').lerp(new C('#c0cde0'),day).lerp(new C('#abcbee'),midday)
light.color.set('#ffebcb').lerp(new C('#ffbf80'),gold).lerp(new C('#fff5e6'),midday)
const lightsOff=photo.active&&!photoLights
if(lightsOff){
 bodywork.lamps.tail.value=0
}else if(!photo.active||!now){
 const braking=keys.Space||go*v<-.65
 bodywork.lamps.tail.value=braking?2.05:.04+.84*(1-day)
}
// Match the diffuse skylight on an upward-facing patch of ground.
sandAmbient.copy(ambient.color).multiplyScalar(ambient.intensity/PI)
lamps.setScalar(lightsOff?0:1-day)
roadBounce.intensity=lamps.x*4.6
for(const lamp of car.children)if(lamp.isSpotLight){
 lamp.intensity=165*(lamp.position.x<0?lamps.x:lamps.y)
 lamp.shadow.autoUpdate=lamp.intensity>0
}
// Switch the shadow camera while both sources are below the twilight threshold.
const lunar=moonStrength(day,moon,sun)
const key=uni.keyDirection.value.copy(day<.32?moon:sun)
if(day<.32)light.color.set('#aac6ff')
const direct=(1-.81*storm)*(day<.32?lunar:day*4.8)*ranges.sunlight(y+1,key)
uni.clearSun.value.copy(light.color).multiplyScalar(direct)
light.intensity=direct*cloudTransmission(x,y,z,key)*localSun(roadHeight,x,y+1,z,key)
light.target.position.copy(car.position);light.position.copy(car.position).addScaledVector(key,60)
shadeDistance(car.position,key,photo.active)
bodywork.lamps.head.value=lamps.x*2.1
sampleGround(dt,x,z,key)
const zone=biome(x,z),k=Math.floor(zone)
car.userData.heat=cl((motor.temperature-55)/48)
if(!photo.active){
 const soil=colors[k].clone().lerp(colors[k+1],zone-k)
 // Dry lake beds shed a pale, very fine silt that hangs in thick plumes.
 // The road itself carries none of it.
 const silt=sm((.64-biome(x,z))*3.1)*sm((abs(x-route(z,0))-2.6)/1.6)
 plumeSoil.copy(soil).lerp(siltColour,.85*silt)
 throwSand(dt,day,plumeSoil,sun,c.position,abs(go),wind,silt)
 spillSand(dt,chassis,soil)
}
tracks.draw()
bodywork.airflow.value=mix(bodywork.airflow.value,Math.tanh(v*.18),1-Math.exp(-dt*.65))
car.userData.storm=storm
bodywork.reflect(car,s.fog,simulationTime)
gi.render(s,simulationTime*.001,abs(v),day,sun,car,front)
if(photo.active)photo.after()
requestAnimationFrame(frame)
}
async function start(){
 const jobs=[sceneryReady,...materialsReady,carReady,coupeReady]
 let loaded=0
 boot.stage('Loading models and textures',.22)
 await Promise.all(jobs.map(job=>job.then(()=>{
  loaded++
  boot.stage('Loading assets · '+loaded+' / '+jobs.length,.22+.43*loaded/jobs.length)
 })))
 markVehicle(car);wheels.forEach(markVehicle)
 boot.stage('Building terrain',.72)
 await boot.paint()
 land.update(chassis.x,chassis.z)
 landscape(chassis.x,chassis.z,0,tracks,chassis)
 boot.stage('Preparing light and shadows',.9)
 await boot.paint()
 started=true
 frame(performance.now())
 await boot.paint()
 boot.finish()
}
start().catch(boot.fail)
