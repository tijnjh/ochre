import {drivetrain,weather} from './dynamics.mjs'
import {field} from './field.mjs'
import {detailTerrain} from './terrain-detail.mjs'
import {cockpit} from './cockpit.mjs'
import {acoustics} from './acoustics.mjs'
import {restoreLocation,saveLocation} from './location.mjs'
import {sandTracks} from './tracks.mjs'
import {vehicle} from './suspension.mjs'
import {salvage} from './salvage.mjs'
import {grounding} from './grounding.mjs'
import {sunlight} from './sunlight.mjs'
const ridges=sunlight()
import {createGI} from './illumination.js'
import * as T from 'three'
const r=new T.WebGLRenderer({antialias:true}),s=new T.Scene,c=new T.PerspectiveCamera(59,1,.08,2300),V=T.Vector3,C=T.Color
import {stills} from './stills.mjs'
const gi=createGI(r,c,ridges.heights)
const photo=stills(r,c)
document.body.append(r.domElement)
onresize=()=>{photo.invalidate();r.setPixelRatio(Math.min(1.6,devicePixelRatio));r.setSize(innerWidth,innerHeight);c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix()};onresize()
r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap
const {sin,cos,max,min,abs,PI}=Math,cl=x=>max(0,min(1,x)),mix=(a,b,t)=>a+(b-a)*t,sm=x=>cl(x)**2*(3-2*cl(x))
let seed=82
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const table=Float32Array.from({length:65536},rand),at=(x,z)=>table[(x&255)+256*(z&255)]
function n(x,z){let a=Math.floor(x),b=Math.floor(z),u=sm(x-a);return mix(mix(at(a,b),at(a+1,b),u),mix(at(a,b+1),at(a+1,b+1),u),sm(z-b))}
function biome(x,z){return 4*n(x/740+5.4,z/740+2.3)}
// All scatter, road wear and utilities use the same curving alignment.
function route(z,i){return i*470+25*sin(z*.008+i*3)+8*sin(z*.021+i)}
function shoulder(x,z){return x-route(z,Math.round(x/470))}
// Fixed world-space outcrops. The same surface is sampled by tires, shadows and terrain.
function outcrop(x,z){
 const i=Math.round((x-135)/305),j=Math.round((z+270)/305)
 const key=i*7+j*19,seed=at(i+41,j+7)
 if(seed<.34&&!(j===0&&(i===0||i===-1)))return 0
 let u=x-135-i*305-(seed-.5)*53,w=z+270-j*305-(at(i,j)-.5)*50
 if(u*u+w*w>124*124)return 0
 const a=seed*5.2,b=u*cos(a)+w*sin(a),d=w*cos(a)-u*sin(a)
 let warp=(n(x/39+key,z/39)-.5)*27+(n(x/13,z/13)-.5)*9
 let spine=Math.hypot(b*.74,d*1.14+warp)
 let spur=Math.hypot((b-36)*1.12,(d+24)*1.3+warp*.45)
 let r=min(spine,spur+12)+warp*.48
 // Jointed cap rock breaks away above a more gently eroded apron.
 const gullies=abs(n(b/8+key,d/27)-.5)
 const fault=sm((gullies-.24)*5)*7+5*(n(x/8,z/9)-.5)
 let crest=sm((43-r-fault)/17),skirt=sm((91-r)/80)
 let cracks=1-abs(n(x/18,z/18+key)*2-1)
 return sm((124-Math.hypot(u,w))/30)*(skirt*26+crest*(24+seed*25+8*n(b/32,key)+cracks*4)-skirt*gullies*6+skirt*(n(x/7,z/7)-.5)*4)
}
// Seasonal channels wander across the flats and disappear under dunes.
function channel(x,z){
 const bank=abs(z+95+42*sin(x*.009)+12*sin(x*.036)+8*n(x/19,z/27)-310*Math.round((z+95)/310))
 return sm((13-bank)/10)*sm((abs(shoulder(x,z))-4)/9)*sm(abs(biome(x,z)-1)*1.6)
}
function h(x,z){let b=biome(x,z),d=sm(1-abs(b-1)),f=sm(b*1.6),a=n(x/90,z/90)
// Shared by the render mesh and Cannon heightfield.
let wash=n(x/17+8,z/12),roughness=.12+.48*sm((wash-.28)*1.8)
let relief=roughness*(n(x/4.7,z/5.6)-.5)+.52*(wash-.5)
// Long windward ramps and a narrower slip face, bent along the crest.
const belt=sm(1-abs(b-1)*1.65)
const phase=x*.033+z*.024+2.25*a+1.18*n(x/175+11,z/145)
const crest=14*sin(phase)+2.25*sin(2*phase+.54)-.85*sin(3*phase)
const dunes=mix(10*sin(x*.047+z*.035+3*a),crest,belt)
const shoulderFade=sm((abs(shoulder(x,z))-3)/14)
return -.48*channel(x,z)+relief*(.23+.77*f)*(.16+.84*shoulderFade)*(1-.8*belt)+outcrop(x,z)*(1-belt)*(.15+.85*sm((abs(shoulder(x,z))-6)/65))+f*(18*a+(1-.77*belt)*(4*n(x/31,z/31)+.45*n(x/8,z/8))+d*dunes+sm((a-.55)*3)*16)+65*sm((n(x/380+2,z/380)-.46)*3)*f}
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
let ground=new T.MeshStandardMaterial({map:surface(grit,true),normalMap:surface(relief),normalScale:new T.Vector2(.65,.65),vertexColors:true})
import shale from './mats/shale_diff.jpg'
import shaleNormals from './mats/shale_nor_gl.jpg'
import rockFace from './mats/rock_diff.jpg'
import rockRelief from './mats/rock_nor_gl.jpg'
const cliffColor=surface(rockFace,true),cliffNormals=surface(rockRelief)
const gravelColor=surface(shale,true),gravelNormals=surface(shaleNormals)
ground.onBeforeCompile=shader=>{
 const vary='varying float river; varying float corridor; varying float duneCover; varying vec3 hazeRay; varying vec3 terrainNormal; varying float elevation;\n'
 shader.vertexShader=vary+'attribute float riverBed; attribute float routeData; attribute float aeolian;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
 #include <begin_vertex>
 river=riverBed; duneCover=aeolian; corridor=routeData;
 hazeRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
 terrainNormal=normal;
 elevation=position.y;
 `)
 Object.assign(shader.uniforms,{hazeTop:uni.top,hazeSun:uni.sun,hazeDay:uni.day,cliffColor:{value:cliffColor},cliffNormals:{value:cliffNormals},gravelColor:{value:gravelColor},gravelNormals:{value:gravelNormals}})
 shader.fragmentShader=vary+`
 uniform sampler2D gravelColor,gravelNormals,cliffColor,cliffNormals;
 uniform vec3 hazeTop,hazeSun;
 uniform float hazeDay;
 float terrainHash(vec2 q){
  vec3 p=fract(q.xyx*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float terrainNoise(vec2 q){
  vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
  return mix(mix(terrainHash(i),terrainHash(i+vec2(1,0)),f.x),mix(terrainHash(i+vec2(0,1)),terrainHash(i+1.),f.x),f.y);
 }
 // Blend three independent, mirrored texture patches on a triangular grid.
 // Explicit gradients keep mip selection continuous at triangle boundaries.
 void rockPatch(vec2 uv,vec2 id,vec2 dx,vec2 dy,float weight,inout vec3 albedo,inout vec2 bump){
  vec2 seed=vec2(terrainHash(id),terrainHash(id+43.1));
  vec2 flip=step(vec2(.5),seed)*2.-1.;
  vec2 p=uv*flip+seed*3.71;
  albedo+=weight*textureGrad(cliffColor,p,dx*flip,dy*flip).rgb;
  bump+=weight*textureGrad(cliffNormals,p,dx*flip,dy*flip).xy*flip*2.-weight*flip;
 }
 void rockWall(vec2 uv,vec2 dx,vec2 dy,out vec3 albedo,out vec2 bump){
  vec2 grid=vec2(uv.x-.57735*uv.y,1.1547*uv.y)*1.32;
  vec2 id=floor(grid),f=fract(grid);
  float upper=step(1.,f.x+f.y);
  vec3 w=vec3(abs(1.-f.x-f.y),mix(f,1.-f.yx,upper));
  w=w*w;w/=dot(w,vec3(1.));

  albedo=vec3(0.);bump=vec2(0.);
  rockPatch(uv,id+upper,dx,dy,w.x,albedo,bump);
  rockPatch(uv,id+vec2(1.,0.),dx,dy,w.y,albedo,bump);
  rockPatch(uv,id+vec2(0.,1.),dx,dy,w.z,albedo,bump);
 }
 `+shader.fragmentShader.replace('#include <map_fragment>',`
 vec2 metres=vMapUv*5.;
 float broad=terrainNoise(metres*.061);
 float wash=terrainNoise(metres*vec2(.17,.39)+broad*2.);
 float breakup=terrainNoise(metres*1.65);
 float gravel=(1.-.96*duneCover)*smoothstep(.48,.74,.38*broad+.42*wash+.2*breakup);
 gravel=max(gravel,smoothstep(.15,.83,river+.18*(breakup-.5))*.94);
 vec2 gravelUV=metres*.39+.12*vec2(broad,wash);
 vec3 fine=texture2D(map,vMapUv).rgb;
 vec3 stones=texture2D(gravelColor,gravelUV).rgb;
 // Sand waves bend around the local slope. A second harmonic makes
 // a narrow lee side and a broad face towards the prevailing wind.
 float wind=dot(metres,vec2(4.08,2.52))+wash*.77+broad*4.4+breakup*.092+elevation*.86;
 float phase=6.283*wind;
 float fineBand=1.-smoothstep(.09,.26,fwidth(wind));
 float ripSlope=cos(phase)+.47*cos(phase*2.+.75)*fineBand;
 float ripple=sin(phase)+.23*sin(phase*2.+.75)*fineBand;
 float strength=(1.-gravel)*(1.-smoothstep(.15,.55,fwidth(wind)))*mix(smoothstep(.16,.66,broad),1.,duneCover);
 vec2 oblique=mat2(.8,.6,-.6,.8)*vMapUv*.673;
 vec3 sand=mix(fine,texture2D(map,oblique).rgb,.17+.62*wash)*2.78;
 sand=mix(sand,vec3(dot(sand,vec3(.3,.56,.14)))*vec3(1.05,1.,.94),.6+.35*duneCover);
 vec3 shingle=stones*vec3(2.48,2.77,3.04);
 diffuseColor.rgb*=mix(sand,shingle,gravel*.91)*(.84+.23*broad+.085*breakup+.083*ripple*strength);
 // Project onto both vertical planes so fractures stay sharp on sheer walls.
 vec3 faceN=normalize(terrainNormal);
 vec2 axes=pow(abs(faceN.xz),vec2(4.));
 float side=axes.x/max(axes.x+axes.y,.000001);
 float bedding=elevation+.95*broad+.18*wash;
 vec2 wallX=vec2(metres.y,bedding)/10.3;
 vec2 wallZ=vec2(metres.x,bedding)/10.3;
 vec2 warp=vec2(terrainNoise(wallX*.7),terrainNoise(wallZ*.83));
 float strata=terrainNoise(vec2(dot(metres,vec2(.048,.031))+warp.x,bedding*.32+warp.y*2.));
 float exposure=1.-faceN.y-.16*duneCover+.105*(wash-.5)+.07*(breakup-.5)+.09*(strata-.5);
 float bedrock=smoothstep(.115,.245,exposure);
 wallX+=warp*.37;
 wallZ+=warp.yx*.37+17.3;
 vec2 dxX=dFdx(wallX),dyX=dFdy(wallX),dxZ=dFdx(wallZ),dyZ=dFdy(wallZ);
 vec3 rx=vec3(0.),rz=vec3(0.);
 vec2 nx=vec2(0.),nz=vec2(0.);
 side=smoothstep(.03,.97,side);
 if(bedrock>0.){
  if(side>0.)rockWall(wallX,dxX,dyX,rx,nx);
  if(side<1.)rockWall(wallZ,dxZ,dyZ,rz,nz);
 }
 vec3 rock=mix(rz,rx,side);
 float sector=floor(metres.x/470.+.5);
 float alignment=metres.x-sector*470.-25.*sin(metres.y*.008+sector*3.)-8.*sin(metres.y*.021+sector);
 float lane=abs(alignment+.15*(wash-.5));
 float driftEdge=terrainNoise(metres*.046+7.);
 float road=(1.-smoothstep(3.2,5.9,lane+wash+driftEdge-1.1))*(1.-bedrock)*(1.-.84*duneCover);
 float meander=terrainNoise(vec2(metres.y*.071,sign(alignment)*19.))-.5;
 float pathWear=abs(lane-1.68+.54*meander);
 float rut=(1.-smoothstep(.065,.55,abs(pathWear-.82+.21*(driftEdge-.5))))*(.42+.58*wash);
 float remains=terrainNoise(metres*.027+2.7)*.64+.19*wash+.17*breakup;
 float asphalt=road*smoothstep(.57,.68,remains)*(1.-smoothstep(3.0,3.54,lane+.37*breakup));
 float stripe=(1.-smoothstep(.05,.095,abs(lane-.14)))*smoothstep(.43,.64,breakup);
 float crust=0.;
 float cracks=0.;
 if(corridor>.001||asphalt>.001){
  vec2 lake=metres*1.35+.25*wash;
  float nearest=9.,second=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 cell=vec2(float(i),float(j)),id=floor(lake)+cell;
   vec2 delta=cell+vec2(terrainHash(id),terrainHash(id+21.))-fract(lake);
   float dd=dot(delta,delta);
   second=min(second,max(nearest,dd));nearest=min(nearest,dd);
  }
  cracks=(1.-smoothstep(.0,.065,second-nearest))*(1.-smoothstep(24.,76.,length(hazeRay)));
  crust=cracks*corridor;
 }
 float talus=smoothstep(.054,.15,exposure)*(1.-bedrock);
 diffuseColor.rgb=mix(diffuseColor.rgb,shingle*.74,talus*.8);
 `).replace('#include <color_fragment>',`
 #include <color_fragment>
 // Warm, sorted grains collect in the troughs of the dune field.
 float sweep=terrainNoise(metres*vec2(.044,.018)+elevation*.092);
 diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.86,.64,.46),vec3(1.09,.94,.78),sweep),duneCover);
 vec3 stoneTint=mix(vec3(.86,.87,.96),vec3(1.16,.98,.85),smoothstep(.06,.68,vColor.r));
 diffuseColor.rgb=mix(diffuseColor.rgb,rock*stoneTint*(.57+.56*strata+.28*broad),bedrock);
 // Wind has filled most of a former trail crossing the current road.
 float oldLane=abs(mod(metres.y-.37*metres.x+5.*sin(metres.x*.053)+115.,230.)-115.);
 float oldRut=1.-smoothstep(.055,.21+fwidth(oldLane),abs(oldLane-.92));
 diffuseColor.rgb*=1.-.17*oldRut*smoothstep(.31,.71,wash)*(1.-road)*(1.-bedrock)*(1.-smoothstep(27.,94.,length(hazeRay)));
 diffuseColor.rgb*=1.-crust*.46;
 diffuseColor.rgb*=1.-road*(.13+.23*rut+.11*broad);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.076,.064,.052)*(.66+stones.r*1.6+breakup*.36)+stripe*vec3(.35,.225,.07),asphalt);
 diffuseColor.rgb*=1.-cracks*asphalt*.52;
 `).replace('#include <normal_fragment_maps>',`
 #include <normal_fragment_maps>
 normal=normalize(mix(normal,nonPerturbedNormal,.62*road));
 vec2 stoneSlope=texture2D(gravelNormals,gravelUV).xy*2.-1.;
 vec2 slopeXZ=stoneSlope*max(gravel,talus)*.63+vec2(.174,.108)*(1.-road)*ripSlope*strength;
 normal=normalize(normal+mat3(viewMatrix)*vec3(slopeXZ.x,0.,slopeXZ.y));
 vec3 relief=mix(vec3(nz,0.),vec3(0.,nx.y,nx.x),side);
 relief-=faceN*dot(faceN,relief);
 normal=normalize(mix(normal,mat3(viewMatrix)*(faceN+relief*.92),bedrock));
 `).replace('#include <fog_fragment>',`
 #ifdef USE_FOG
  // High, distant terrain picks up the sky gradient and forward-scattered sunlight.
  vec3 airRay=normalize(hazeRay);
  float high=1.-exp(-max(0.,airRay.y)*3.3);
  float glare=hazeDay*exp(-length(airRay-hazeSun)*4.8);
  vec3 air=mix(fogColor,hazeTop,.85*high);
  air=mix(air,vec3(.50,.615,.69),.32*hazeDay*smoothstep(.12,.55,hazeSun.y)*smoothstep(40.,245.,vFogDepth))+vec3(.66,.49,.30)*glare;
  // Keep distant crests legible above the heavier dust pooled in hollows.
  float opticalDepth=fogDensity*vFogDepth*mix(1.,.72,duneCover*smoothstep(-6.,15.,hazeRay.y));
  float veil=1.-exp(-opticalDepth*opticalDepth);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,air,veil);
 #endif
 `)
}
const colors=['#e7deca','#e1bf90','#cba176','#a57655','#534c42'].map(x=>new C(x))
function patch(X,Z){let N=48,L=160,g=new T.PlaneGeometry(L,L,N,N);g.rotateX(-PI/2);let {position:p,uv}=g.attributes,col=[],cover=[],lanes=[],beds=[]
for(let i=0;i<p.count;i++){let x=X*L+p.getX(i),z=Z*L+p.getZ(i),b=biome(x,z),k=Math.floor(b);p.setY(i,h(x,z));uv.setXY(i,x/5,z/5)
beds.push(channel(x,z))
lanes.push(sm((.64-b)*3.1))
cover.push(sm(1-abs(b-1)*1.35))
col.push(...colors[k].clone().lerp(colors[k+1],sm(b-k)).multiplyScalar(.73+.32*n(x/22,z/22)+.19*n(x/3.2,z/3.2)).toArray())}
g.setAttribute('riverBed',new T.Float32BufferAttribute(beds,1))
g.setAttribute('routeData',new T.Float32BufferAttribute(lanes,1))
g.setAttribute('aeolian',new T.Float32BufferAttribute(cover,1))
ridges.tile(X,Z,p)
g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals()
// Match the normal on both sides of each streamed tile boundary.
const step=L/N,normals=g.attributes.normal
for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
 if(i&&j&&i<N&&j<N)continue
 const u=X*L-L/2+i*step,w=Z*L-L/2+j*step
 const nx=h(u-step,w)-h(u+step,w),nz=h(u,w-step)-h(u,w+step)
 const inv=1/Math.hypot(nx,2*step,nz)
 normals.setXYZ(j*(N+1)+i,nx*inv,2*step*inv,nz*inv)
}
let m=new T.Mesh(g,ground);m.position.set(X*L,0,Z*L);m.castShadow=m.receiveShadow=true;s.add(m);return m}
const refine=detailTerrain(roadHeight,n,shoulder)
let tiles=new Map,last=''
function stream(x,z){let X=Math.round(x/160),Z=Math.round(z/160),key=X+','+Z;if(key===last)return;last=key
for(let [k,m] of tiles)if(Math.max(abs(m.position.x-X*160),abs(m.position.z-Z*160))>800){s.remove(m);m.geometry.dispose();m.userData.coarse?.dispose();tiles.delete(k)}
for(let i=X-5;i<=X+5;i++)for(let j=Z-5;j<=Z+5;j++)if(!tiles.has(i+','+j))tiles.set(i+','+j,patch(i,j))
for(const m of tiles.values())refine(m,Math.max(abs(m.position.x-X*160),abs(m.position.z-Z*160))<=160)
}
const light=new T.DirectionalLight(),ambient=new T.HemisphereLight(0xffebdc,0xc28361,1)
s.add(light,light.target,ambient);light.castShadow=true;Object.assign(light.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.1,far:150});light.shadow.mapSize.set(2048,2048);light.shadow.normalBias=.018
const hazeDensity=.0066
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
 return 1-.53*sm((f-.496)/.181)*sm((sun.y-.05)/.24)
}
const panorama=surface(cloudPhoto)
panorama.wrapT=T.ClampToEdgeWrapping
const uni={storm:{value:0},moon:{value:new V},panorama:{value:panorama},sunTransmission:{value:1},cloudField:{value:cloudField},windOffset:{value:new T.Vector2()},sun:{value:new V},top:{value:new C},edge:{value:s.fog.color},day:{value:1}}
let sky=new T.Mesh(new T.SphereGeometry(1600,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:uni,vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
varying vec3 v;uniform vec3 moon;uniform float storm;uniform vec3 sun,top,edge;uniform float day;uniform sampler2D cloudField,panorama;uniform vec2 windOffset;
float hash(vec2 p){return fract(sin(dot(p,vec2(23.41,47.53)))*43215.3);}
float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
void main(){vec3 d=normalize(v);float y=max(0.,d.y),a=length(d-sun);vec3 col=mix(edge,top,1.-exp(-y*3.55));
// Single scattering with wavelength-dependent extinction and a forward Mie lobe.
float mu=dot(d,sun),g=.76;
vec3 beta=vec3(.0058,.0135,.0331);
float aerosol=.004+storm*.045;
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
float bank=texture2D(cloudField,skyUV).r;
float density=clamp(plate.r*1.25-.35*plate.b-.13,0.,1.);
float cloud=smoothstep(.15,.64,density)*smoothstep(.025,.20,y);
float lowSun=1.-smoothstep(.02,.53,sun.y);
float edgeGlow=exp(-a*3.4);
vec3 shade=mix(top,edge,.49)+day*vec3(.076,.056,.055);
vec3 whites=mix(vec3(1.22,1.19,1.12),vec3(1.45,.82,.41),lowSun);
vec3 lit=mix(shade,whites,day*smoothstep(.53,1.,plate.r));
lit+=day*edgeGlow*vec3(1.,.72,.42)*(.55+plate.r);
col=mix(col,lit,cloud*(.56+.42*bank));
col+=day*(bank-.5)*.045*smoothstep(.02,.3,y);
col+=(1.-.84*cloud)*vec3(1.,.75,.46)*day*(.56*exp(-a*4.)+.7*exp(-a*19.)+2.*exp(-a*85.)+14.*(1.-smoothstep(.008,.0105,a)));
col+=day*vec3(1.,.75,.39)*.36*exp(-a*6.);
 vec2 skyGrid=vec2(atan(d.z,d.x),asin(d.y))*285.;
 vec2 cell=floor(skyGrid);
 vec3 h3=fract(cell.xyx*vec3(.1031,.103,.0973));
 h3+=dot(h3,h3.yzx+33.33);
 vec3 stars=fract((h3.xxy+h3.yzz)*h3.zyx);
 float point=1.-smoothstep(.025,.31,length(fract(skyGrid)-.2-.6*stars.xy));
 col+=(1.-cloud*.91)*(1.-day)*point*step(.986,stars.z)*smoothstep(.01,.27,y)*(.08+.56*stars.x);
vec3 lunar=(d-moon)*113.;
float disc=length(lunar);
if(disc<1.){
 vec3 surface=normalize(lunar-moon*sqrt(max(0.,1.-disc*disc)));
 col+=vec3(.79,.85,1.)*max(0.,dot(surface,sun))*(1.-cloud)*smoothstep(0.,.04,y);
}
col=mix(col,edge,storm*.91);
vec2 dir=d.xz/max(length(d.xz),.0001);
 for(int layer=0;layer<3;layer++){
 float l=float(layer);
 vec2 q=dir*6.+l*71.;
 float ridge=.018+.098*noise(q)+.051*noise(q*3.1)+.022*noise(q*10.)+.007*noise(q*34.)-.029*l;
 vec3 mountain=mix(edge,top,.1+l*.045)+vec3(.66,.49,.30)*day*exp(-a*4.8);
 col=mix(col,mountain,(1.-smoothstep(ridge-.008,ridge+.002,d.y))*.38);
 }
 gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`}))
s.add(sky)
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const car=new T.Group;s.add(car)
let iron=new T.MeshStandardMaterial({map:surface(oxide,true),normalMap:surface(pits),metalness:.26,roughness:.67}),black=new T.MeshStandardMaterial({color:0x211c1a}),steel=new T.MeshStandardMaterial({color:0x82766a,metalness:.45}),glass=new T.MeshStandardMaterial({color:0x242931,roughness:.18}),red=new T.MeshStandardMaterial({color:0x850e05,emissive:0xbe2109,roughness:.26})
function part(g,m,x,y,z,parent=car){let o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o}
function box(m,x,y,z,w,H,d,b=.024,parent){return part(new RoundedBoxGeometry(w,H,d,1,b),m,x,y,z,parent)}
const wheels=Array.from({length:4},()=>{const group=new T.Group;s.add(group);return group})
glass.color.set(0x15202a)
iron.color.set(0xcb9580)
for(let i of [-1,1]){
 let beam=new T.SpotLight(0xffdfae,0,65,.53,.74,1.45)
 beam.position.set(i*.74,.86,-2.7);beam.target.position.set(i*2,-.8,-19);car.add(beam,beam.target)
}
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import geometry from './desert.glb'
const Wind=new T.Group,Tank=new T.Group
// Reflections follow the same sky and sunset uniforms as the landscape.
for(const [mat,strength] of [[glass,.52],[steel,.27],[iron,.055]]){
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{skyTop:uni.top,skyEdge:uni.edge,solar:uni.sun,daylit:uni.day})
  if(mat===iron){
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
  }
  shader.fragmentShader='uniform vec3 skyTop, skyEdge, solar; uniform float daylit;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 ray= inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
  vec3 skyTint=mix(skyEdge,skyTop,1.-exp(-4.*max(ray.y,0.)));
  float fres=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
  vec3 bounce=mix(skyEdge*vec3(.16,.095,.055),skyTint,smoothstep(-.06,.08,ray.y));
  bounce+=daylit*pow(max(0.,dot(ray,solar)),58.)*vec3(1.34,.88,.48);
  outgoingLight+=bounce*(.34+fres)*${strength};
  #include <opaque_fragment>`)
 }
 mat.customProgramCacheKey=()=>String(strength)
}
import rustHeight from './mats/height.jpg'
import rustRoughness from './mats/rough.jpg'
const corrosion=surface(rustHeight)
iron.roughnessMap=surface(rustRoughness)
iron.roughness=.91
iron.normalScale.set(.91,.91)
steel.roughness=.63
import rally from './rally.glb'
const headlamp=new T.MeshStandardMaterial({map:iron.roughnessMap,normalMap:iron.normalMap,normalScale:new T.Vector2(.055,.055),color:0xd9c699,roughness:.36,emissive:0xffe6be})
import {finish} from './finish.mjs'
const bodywork=finish(r,sky,tiles,light,ambient,uni,iron,corrosion)
const paint=new T.MeshStandardMaterial()
const tread=new T.MeshStandardMaterial({color:0x372c25,roughness:.95})
const rim=new T.MeshStandardMaterial({color:0x857464,metalness:.43,roughness:.52})
const trim=new T.MeshStandardMaterial({color:0x282523,roughness:.76})
import fastback from './fastback.glb'
import fastbackAO from './fastback-ao.bin'
const tag=document.createElement('canvas');tag.width=512;tag.height=176
const pen=tag.getContext('2d')
pen.fillStyle='#dbc59d';pen.fillRect(0,0,512,176)
pen.strokeStyle='#392d27';pen.lineWidth=7;pen.strokeRect(8,8,496,160)
pen.fillStyle='#261e1b';pen.textAlign='center';pen.font='bold 110px monospace';pen.fillText('OC-207',256,132)
for(let i=0;i<1900;i++){pen.fillStyle='rgba(78,39,12,.18)';pen.fillRect(Math.random()*512,Math.random()*176,Math.random()*5,Math.random()*4)}
const plateMap=new T.CanvasTexture(tag);plateMap.colorSpace=T.SRGBColorSpace
const frontBumper=box(trim,0,.855,-2.49,1.94,.274,.139,.034)
for(let j=-3;j<=3;j++)box(steel,0,.858+j*.032,-2.566,1.013,.009,.018,.004)
box(steel,0,.64,-2.576,1.99,.105,.17,.044)
box(trim,0,.92,2.88,1.95,.29,.12,.038)
box(steel,0,.92,2.95,.54,.2,.04,.012)
part(new T.PlaneGeometry(.495,.171),new T.MeshStandardMaterial({map:plateMap,roughness:.72}),0,.92,2.972)
const bumper=steel.clone()
bumper.color.set(0x756861)
bumper.roughness=.69
bumper.normalMap=iron.normalMap;bumper.normalScale.set(.115,.115)
bumper.onBeforeCompile=shader=>{
 steel.onBeforeCompile(shader)
 shader.uniforms.pitting={value:corrosion}
 shader.fragmentShader='uniform sampler2D pitting;varying vec3 barPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  float pits=texture2D(pitting,barPoint.xy*1.35).r;
  float oxidation=(1.-smoothstep(.184,.241,pits))*(1.-smoothstep(-.05,.045,barPoint.y));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.043,.012),oxidation);
 `).replace('outgoingLight+=bounce','outgoingLight+=(1.-.91*oxidation)*bounce')
 shader.vertexShader='varying vec3 barPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbarPoint=position;')
}
bumper.customProgramCacheKey=()=>'agedBumper'
const rearBumper=box(bumper,0,.65,2.836,2.02,.13,.17,.052)
// Recessed plate hardware, bumper overriders and dark exhaust interiors.
const oxidized=steel.clone()
oxidized.color.set(0x65594b)
oxidized.roughness=.74
oxidized.map=iron.map
oxidized.normalMap=iron.normalMap
oxidized.normalScale.set(.27,.27)
const soot=new T.MeshStandardMaterial({color:0x090806,roughness:1})
for(const sign of [-1,1]){
 for(const dy of [-.062,.062]){
  part(new T.CylinderGeometry(.009,.009,.009,6),oxidized,sign*.204,.92+dy,2.976).rotation.x=PI/2
 }
 box(oxidized,sign*.365,.65,2.904,.065,.185,.075,.016)
 box(trim,sign*.365,.65,2.939,.044,.138,.016,.006)
 for(let k=0;k<3;k++){
  const x=sign*(.482+k*.165)
  box(steel,x,.92,2.942,.137,.234,.041,.018)
  box(red,x,.92,2.962,.108,.198,.033,.014)
  for(let j=-2;j<=2;j++)box(trim,x,.92+j*.034,2.979,.102,.004,.003,.001)
 }
 for(const x of [.615,.835]){
  part(new T.CylinderGeometry(.111,.111,.048,32),steel,sign*x,.87,-2.551).rotation.x=PI/2
  part(new T.CylinderGeometry(.092,.092,.03,32),headlamp,sign*x,.87,-2.578).rotation.x=PI/2
 }
 part(new T.CylinderGeometry(.07,.07,.45,24),steel,sign*.71,.475,2.62).rotation.x=PI/2
 part(new T.CircleGeometry(.061,24),soot,sign*.71,.475,2.846)
}
// Steel floor rails and exhaust cans break up the flat underside at low angles.
const underSteel=new T.MeshStandardMaterial({color:0x282522,metalness:.27,roughness:.89})
for(const sign of [-1,1]){
 box(underSteel,sign*.46,.325,.025,.095,.105,3.98,.014)
 box(underSteel,sign*.65,.396,2.184,.224,.165,.49,.069)
 part(new T.CylinderGeometry(.047,.047,.39,16),underSteel,sign*.71,.433,2.445).rotation.x=PI/2
}
const rearAxle=new T.Group()
car.add(rearAxle)
part(new T.CylinderGeometry(.057,.057,1.66,18),underSteel,0,0,0,rearAxle).rotation.z=PI/2
part(new T.SphereGeometry(.167,20,12),underSteel,0,0,0,rearAxle).scale.set(1.19,.92,1.14)
const links=wheels.map(()=>part(new T.CylinderGeometry(.038,.041,1,12),underSteel,0,0,0))
const linkBottom=new V(),linkTop=new V(),vertical=new V(0,1,0)
const axleLeft=new V(),axleRight=new V(),axleAxis=new V(1,0,0)
// Edge darkening and molded prisms inside each tail lens.
red.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
  #include <emissivemap_fragment>
  vec2 lensPos=vLensUv-.5;
  float lensDust=.5+.5*sin(vLensUv.x*86.+sin(vLensUv.y*16.)*4.);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.079,.031),(.08+.27*lensDust)*(1.-vLensUv.y));
  float lensFalloff=1.-smoothstep(.15,.71,length(lensPos));
  float prism=.86+.14*cos(vLensUv.x*75.4)*(1.-smoothstep(.02,.08,fwidth(vLensUv.x)));
  diffuseColor.rgb*=prism*(.44+.56*lensFalloff);
  totalEmissiveRadiance*=prism*(.32+.92*lensFalloff);
 `)
 shader.vertexShader='varying vec2 vLensUv;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vLensUv=uv;')
 shader.fragmentShader='varying vec2 vLensUv;\n'+shader.fragmentShader
}
red.customProgramCacheKey=()=>'lens'
// The interior is visible through a second, tinted pass over the cut-out panes.
const vinyl=new T.MeshStandardMaterial({color:0x493932,roughness:.79})
box(black,0,.68,.23,1.69,.13,2.4)
box(trim,0,1.1,-.62,1.57,.18,.36)
box(black,0,1.18,1.26,1.5,.1,.69)
box(vinyl,0,1.035,.97,1.43,.34,.18,.07).rotation.x=.26
for(const sign of [-1,1]){
 const u=sign*.419
 box(vinyl,u,.824,.12,.61,.19,.68,.085)
 box(vinyl,u,1.06,.412,.57,.60,.173,.077).rotation.x=.18
 box(vinyl,u,1.404,.48,.316,.171,.133,.05).rotation.x=.16
 for(const x of [-.119,.119])box(black,u+x,1.342,.47,.02,.1,.02)
 box(steel,sign*.995,1.216,-.537,.18,.042,.054,.014)
 box(trim,sign*1.091,1.26,-.555,.194,.113,.1,.04)
 box(steel,sign*1.091,1.26,-.501,.165,.086,.01,.004)
}
const steeringWheel=part(new T.TorusGeometry(.166,.016,8,32),black,-.42,1.15,-.281)
steeringWheel.rotation.x=-.44
box(black,0,0,0,.33,.041,.045,.012,steeringWheel)
box(steel,0,-.078,0,.033,.15,.014,.006,steeringWheel)
part(new T.CylinderGeometry(.045,.045,.041,24),black,0,0,.018,steeringWheel).rotation.x=PI/2
box(trim,0,1.502,-.324,.29,.074,.044)
const cabinView=cockpit(car,steel,black,part,box,bodywork.probe)
const wrecks=[]
const coupeReady=new GLTFLoader().parseAsync(fastback.buffer,'').then(({scene})=>{
 const model=scene.children[0]
 const g=model.geometry.rotateY(PI).scale(2.92,2.92,2.92).translate(0,.865,.135)
 wrecks.push(...salvage(g,model.material,iron.map))
 // The stock wheels share the body mesh. Leave the UVs and baked vertex indices intact.
 const idx=g.index.array,faces=[],v=new T.Vector3(),center=new T.Vector3()
 for(let i=0;i<idx.length;i+=3){
  center.set(0,0,0)
  for(let j=0;j<3;j++)center.add(v.fromBufferAttribute(g.attributes.position,idx[i+j]))
  center.divideScalar(3)
  if(Math.abs(center.x)>.63&&Math.hypot(Math.abs(center.z)-1.62,center.y-.456)<.416)continue
  faces.push(idx[i],idx[i+1],idx[i+2])
 }
 g.setIndex(faces)
 const pos=g.attributes.position
 for(let i=0;i<pos.count;i++){
  const X=pos.getX(i),Y=pos.getY(i),Z=pos.getZ(i)
  if(X>.88&&Y<1.17){
   const dent=Math.exp(-((Z-.87)**2*19+(Y-.91)**2*68))
   pos.setX(i,X-.048*dent)
  }
 }
 model.material.side=T.DoubleSide
 bodywork.apply(part(g,model.material,0,0,0),'paint',fastbackAO)
 const panes=part(g,model.material,0,0,0)
 panes.castShadow=false
 bodywork.apply(panes,'pane',fastbackAO)
})
const tirePlanes=wheels.map(()=>new T.Vector4(0,1,0,0))
wheels.forEach(w=>w.scale.set(.91,.82,.82))
const finishes={Metal_Brushed:steel,Paint_SatinGraphite:paint,Tyre_Rubber:tread,Trim_Black:trim,Light_Red:red,Light_White:headlamp,Glass_DarkTint:glass,Carbon_Dark:black,Wheel_Disc:rim}

const rallyReady=new GLTFLoader().parseAsync(rally.buffer,'').then(({scene})=>{
 scene.updateMatrixWorld(true)
 scene.traverse(o=>{
  if(!o.isMesh)return
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld).rotateY(PI).translate(0,0,.02)
  const wheel=o.name.match(/Wheel_(FL|RL|FR|RR)_/)
  if(!wheel){bodywork.skip(g.attributes.position.count);return}
  const corner=['FL','RL','FR','RR']
  let mat=finishes[o.material.name]||trim,parent=car
  if(wheel){
   const i=corner.indexOf(wheel[1])
   parent=wheels[i]
   g.translate(i<2?.87:-.87,-.52,i%2? -1.62:1.62)
   if(/Spokes|Rim/.test(o.name))mat=rim
  }
  const mesh=part(g,mat,0,0,0,parent);mesh.name=o.name
  bodywork.apply(mesh,mat===paint?'paint':mat===glass?'glass':mat===tread?'rubber':mat===rim?'rim':o.material.name)
  if(mat===tread){
   const src=mesh.material,idx=corner.indexOf(wheel[1])
   mesh.material=src.clone()
   mesh.material.customProgramCacheKey=()=>src.customProgramCacheKey()
   mesh.material.onBeforeCompile=shader=>{
    src.onBeforeCompile(shader)
    shader.uniforms.contactPlane={value:tirePlanes[idx]}
   }
  }
  if(mat===headlamp||mat===red)mesh.material=mat
 })
})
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
const built=new GLTFLoader().parseAsync(geometry.buffer,'').then(({scene})=>{
 scene.traverse(o=>{
 if(!o.isMesh||o.name.startsWith("Coupe"))return
 let [kind,finish]=o.name.split('_'),g=o.geometry,p=g.attributes.position,uv=[]
 for(let i=0;i<p.count;i++){
 let X=p.getX(i),Y=p.getY(i),Z=p.getZ(i)
 uv.push((X+Z)*.27,Y*.32)
 }
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 let mat={oxide:iron,metal:steel,dark:black,zinc:new T.MeshStandardMaterial({color:0xbba582,metalness:.27})}[finish]
 mat.side=T.DoubleSide
 let mesh=part(g,mat,0,0,0,{Coupe:car,Wind,Tank}[kind]);mesh.name=o.name
 })
})
const landmarks=new T.Group;s.add(landmarks)
function outposts(a,b){
 landmarks.clear()
 for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++){
 if(at(i+82,j+65)<.61)continue
 let w=j*504-64,u=route(w,i)+21
 for(let model of [Wind,Tank]){
 let o=model.clone()
 o.position.set(u,h(u,w),w);o.rotation.y=-.28+i*.54;landmarks.add(o)
 u+=17;w-=13
 }
 }
}

const wire=new T.LineBasicMaterial({color:0x29211b}),wood=new T.MeshStandardMaterial({color:0x674531,map:iron.map})
let lineKey='',grid=new T.Group;s.add(grid)
function lines(x,z){
 let a=Math.round((x+14)/470),b=Math.floor(z/42)
 if(lineKey===a+','+b)return
 lineKey=a+','+b;outposts(a,Math.round(z/504))
 grid.traverse(o=>{if(o.geometry)o.geometry.dispose()});grid.clear()
 // Adjacent spans share the same leaning crossarms and broken insulators.
 const lean=k=>(at(a+14,k+3)-.5)*.11
 const intact=k=>at(a+38,k+6)>.105
 let X
 for(let k=b-10;k<=b+10;k++){
 let Z=42*k-25;X=route(Z,a)-14;let nextX=route(Z+42,a)-14,Y=h(X,Z),next=h(nextX,Z+42),pole=new T.Group
 pole.position.set(X,Y-.18,Z);grid.add(pole)
 pole.rotation.z=lean(k)
 if(!intact(k)){
  part(new T.CylinderGeometry(.13,.18,2.8,8),wood,0,1.35,0,pole)
  const fallen=part(new T.CylinderGeometry(.1,.14,6.1,8),wood,0,0,0,pole)
  const tip=new V(X-5.8,roadHeight(X-5.8,Z+1.6)+.12,Z+1.6)
  pole.worldToLocal(tip)
  fallen.position.copy(tip).multiplyScalar(.5)
  fallen.quaternion.setFromUnitVectors(new V(0,1,0),tip.normalize())
  continue
 }
 part(new T.CylinderGeometry(.104,.185,9,10),wood,0,4.35,0,pole)
 for(let j of [7.6,8.35])box(wood,0,j,0,4,.16,.19,.015,pole)
 for(let i of [-1,1]){
 box(steel,i*.64,7.04,0,.065,1.94,.07,.01,pole).rotation.z=-i*.82
 for(let j of [1,1.78]){
 let xx=i*j,yy=j==1?7.84:8.59
 part(new T.CylinderGeometry(.08,.095,.33,7),glass,xx,yy-.08,0,pole)
 if(!intact(k+1)||at(a+i*4,k+Math.round(j*7))<.035)continue
 const tip=(q,base,H)=>new V(base+xx*cos(lean(q))-yy*sin(lean(q)),H-.18+xx*sin(lean(q))+yy*cos(lean(q)),q*42-25)
 const start=tip(k,X,Y),end=tip(k+1,nextX,next),sag=4.2+3.1*at(k+5,a+i)
 const points=[]
 for(let l=0;l<=18;l++){
  const u=l/18,p=start.clone().lerp(end,u)
  p.y-=sag*u*(1-u)
  points.push(p)
 }
 grid.add(new T.Line(new T.BufferGeometry().setFromPoints(points),wire))
 }}
 }}
import {desertFlora} from './desert.mjs'
const landscape=desertFlora(s,roadHeight,n,biome,shoulder,channel)
let keys={},x=0,z=0,yaw=0,v=0,t=12,look=-.48,pitch=0,dist=0,audio,engine
const motor=drivetrain()
let inside=false,worldDetail
const sceneryReady=field(s,roadHeight,route,shoulder,at,iron).then(update=>worldDetail=update)
import {chassisAudio} from './chassis-audio.mjs'
function sound(){
 if(audio)return
 audio=new AudioContext()
 const master=audio.createDynamicsCompressor()
 master.threshold.value=-16;master.ratio.value=5;master.connect(audio.destination)
 const mixBus=acoustics(audio,master,layer)
 chassis.onChassisSound=chassisAudio(audio,mixBus.cabin)
 function layer(data,type,hz,q){
 let src=audio.createBufferSource(),filter=audio.createBiquadFilter(),volume=audio.createGain()
 src.buffer=data;src.loop=true;filter.type=type;filter.frequency.value=hz;filter.Q.value=q
 volume.gain.value=0;src.connect(filter).connect(volume).connect(mixBus.cabin);src.start()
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
  tone.connect(gain).connect(pan).connect(mixBus.cabin)
  tone.start();tone.stop(now+.06)
 }
 engine=(dt,speed,throttle)=>{
 const rpm=motor.rpm,load=motor.shift?0:throttle
 let rate=rpm/900,amp=(.085+.095*load+.009*rate)*(1-motor.miss)
 mixBus.update(dt,inside,rpm,load,c.position.distanceTo(car.position),()=>{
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
 if(inside&&Math.random()<dt*(chassis.impact*21+rolling*3))ping(220+Math.random()*240,.028)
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
let previousView,resumeSound=false,started=false
function togglePhoto(){
 if(!started)return
 if(!photo.active){
  previousView={look,pitch}
  resumeSound=audio?.state==='running'
  if(resumeSound)audio.suspend()
  pitch=-.11
 }else{
  look=previousView.look;pitch=previousView.pitch
  if(resumeSound)audio.resume()
 }
 photo.toggle()
 gi.film.reset()
 keys={}
 releaseTouch()
 touchUI?.sync()
}
onwheel=e=>{if(photo.active){e.preventDefault();photo.zoom(e.deltaY)}}
onkeydown=e=>{
 if(e.code==='KeyP'||(photo.active&&e.code==='Escape')){if(!e.repeat)togglePhoto();return}
 if(photo.active){if(e.code==='Enter'&&!e.repeat)photo.save();return}
 if(e.code==='KeyC'&&!e.repeat)switchCamera()
 if(e.code==='KeyR'&&abs(v)<.5)repair()
 keys[e.code]=1;sound()}
onkeyup=e=>keys[e.code]=0;onblur=()=>keys={}
onpointerdown=()=>{if(!photo.active)sound()}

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
#tc-view,#tc-repair{width:42px;height:42px;top:calc(env(safe-area-inset-top) + 16px);right:calc(env(safe-area-inset-right) + 68px)}
#tc-repair{right:calc(env(safe-area-inset-right) + 120px)}
#tc-shutter{width:64px;height:64px;bottom:calc(env(safe-area-inset-bottom) + 28px);left:50%;margin-left:-32px;border-width:3px;background:#ffffff26}
#tc-ring,#tc-knob{pointer-events:none;border-radius:50%;position:fixed;z-index:4}
#tc-ring{width:112px;height:112px;margin:-56px 0 0 -56px;border:1.5px solid #ffffff59}
#tc-knob{width:44px;height:44px;margin:-22px 0 0 -22px;background:#ffffff4d}`
 document.head.appendChild(css)
 const camera='<svg viewBox="0 0 24 24"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.4"/></svg>'
 const close='<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
 const make=(tag,id,label)=>{const el=document.createElement(tag);el.id=id;if(label){el.className='tc';el.setAttribute('aria-label',label)}document.body.appendChild(el);return el}
 const button=make('button','tc-photo','Photo mode'),shutter=make('button','tc-shutter','Save photo'),ring=make('div','tc-ring'),knob=make('div','tc-knob')
 const view=make('button','tc-view','Switch camera'),fix=make('button','tc-repair','Repair while stopped')
 view.innerHTML='<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 11h18M12 12v9M4 13l8 3 8-3"/></svg>'
 fix.innerHTML='<svg viewBox="0 0 24 24"><path d="M14 7l4-4a6 6 0 0 0-7 7l-8 8 3 3 8-8a6 6 0 0 0 7-7l-4 4z"/></svg>'
 view.onclick=switchCamera
 fix.onclick=()=>{if(abs(v)<.5)repair()}
 for(const el of [button,shutter,view,fix])el.addEventListener('pointerdown',e=>e.stopPropagation())
 button.onclick=()=>togglePhoto()
 shutter.onclick=()=>photo.save()
 ring.hidden=knob.hidden=true
 const ui={
  sync(){view.hidden=fix.hidden=photo.active;button.innerHTML=photo.active?close:camera;button.setAttribute('aria-label',photo.active?'Close photo mode':'Photo mode');shutter.hidden=!photo.active},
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
onpointermove=e=>{if(e.pointerType!=='touch'&&e.buttons){photo.invalidate();look-=e.movementX*.006;pitch=Math.min(.65,max(photo.active?-.38:-.14,pitch+e.movementY*.004))}}

const vapor=texture(128,(i,j)=>{
 const grain=.3+.65*n(i/27,j/27)+.28*n(i/9,j/9)+.16*n(i/4,j/4)
 return [1,1,1,grain*sm(1-Math.hypot(i-64,j-64)/64)]
})
import {dustDevils} from './wind.mjs'
const vortices=dustDevils(s,roadHeight,vapor)
let dust=Array.from({length:192},()=>{let o=new T.Sprite(new T.SpriteMaterial({map:vapor,transparent:true,depthWrite:false,color:0xe9b178}));s.add(o);o.life=0;return o})
let prev=0,cam=0,cy,boom=8.05,bank=0,sway=0
function roadHeight(x,z){
 let d=160/48,u=Math.floor(x/d)*d,w=Math.floor(z/d)*d,a=(x-u)/d,b=(z-w)/d
 let r=h(u+d,w),l=h(u,w+d)
 return a+b<=1?h(u,w)*(1-a-b)+r*a+l*b:h(u+d,w+d)*(a+b-1)+r*(1-b)+l*(1-a)
}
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
const district=ruins(s,roadHeight,route,n,iron,cliffColor,vapor,wrecks)
const contactShade=grounding(s)
function compaction(x,z){
 const b=biome(x,z),dune=sm(1-abs(b-1)*1.35)
 return max(.54*sm((.64-b)*3.1),sm((5.5-abs(shoulder(x,z)))/2.4)*(.81-.69*dune))
}
const chassis=vehicle(roadHeight,0,compaction,(x,z)=>(1-compaction(x,z))**2*(1-channel(x,z))*(1-sm(biome(x,z)-2)),motor)
const damage=bodywork.damage.value
chassis.onDamage=(i,amount)=>{
 damage.setComponent(i,min(1,damage.getComponent(i)+amount))
 const bumper=i%2?rearBumper:frontBumper
 bumper.rotation.y=(damage.getComponent(i%2)-damage.getComponent(i%2+2))*.17
 for(const o of car.children){
  if(o.isMesh&&o.material===motionMaterials.get(i%2?red:headlamp)&&(o.position.x<0)===(i<2)&&damage.getComponent(i)>.42)o.visible=false
 }
}
function switchCamera(){
 inside=!inside;look=pitch=0;gi.film.reset()
 c.fov=inside?71:55;c.updateProjectionMatrix()
}
function repair(){
 damage.set(0,0,0,0);motor.damage=0
 rearBumper.rotation.y=frontBumper.rotation.y=0
 for(const tire of chassis.tires){tire.pressure=1;tire.leak=0}
 for(const o of car.children)if(o.isMesh&&(o.material===motionMaterials.get(red)||o.material===motionMaterials.get(headlamp)))o.visible=true
}
restoreLocation(chassis)
// Settle the suspension before the first exposure, without emitting tire marks.
for(let step=0;step<5;step++)chassis.advance(.1,0,0)
cam=chassis.yaw
let lastSave=0,capsized=0
try{bodywork.dust.value=max(.21,min(.91,Number(localStorage.getItem('ochre.dust'))||.21))}catch{}
function checkpoint(){
 saveLocation(chassis)
 try{localStorage.setItem('ochre.dust',bodywork.dust.value)}catch{}
}
window.addEventListener('blur',checkpoint)
window.addEventListener('pagehide',checkpoint)

document.addEventListener('visibilitychange',()=>{
 if(document.hidden)checkpoint()
})
import {spray} from './spray.mjs'
const throwSand=spray(s,chassis,roadHeight,dust,bodywork,vapor,car)
const chassisSlope=new T.Vector2(),underbody=new T.Vector4()
const contactPoints=wheels.map(()=>new T.Vector3())
const sandShader=ground.onBeforeCompile
ground.onBeforeCompile=shader=>{
 sandShader(shader)
 ridges.apply(shader,uni)
 shader.uniforms.chassisSlope={value:chassisSlope}
 shader.uniforms.underbody={value:underbody}
 shader.uniforms.soilShade={value:contactShade.map}
 shader.uniforms.shadeOrigin={value:contactShade.origin}
 shader.uniforms.shadeSpan={value:contactShade.span}
 shader.uniforms.contactPoints={value:contactPoints}
 shader.fragmentShader='uniform sampler2D soilShade;uniform vec2 shadeOrigin;uniform float shadeSpan;uniform vec2 chassisSlope;uniform vec4 underbody;uniform vec3 contactPoints[4];\n'+shader.fragmentShader.replace('#include <color_fragment>',`
 #include <color_fragment>
 vec2 nearUV=(vMapUv*5.-shadeOrigin)/shadeSpan;
 float occluded=texture2D(soilShade,nearUV+.5).r*(1.-smoothstep(.34,.485,max(abs(nearUV.x),abs(nearUV.y))));
 diffuseColor.rgb*=1.-occluded;
 // Project the chassis footprint onto the actual sand, including over crests.
 vec2 deltaCar=vMapUv*5.-underbody.xy;
 vec2 axis=vec2(sin(underbody.z),cos(underbody.z));
 vec2 localCar=vec2(dot(deltaCar,vec2(axis.y,-axis.x)),dot(deltaCar,axis));
 float gap=max(0.,underbody.w+dot(localCar,chassisSlope)-elevation);
 vec2 outside=max(abs(localCar)-vec2(.55,1.64),vec2(0.));
 float occlusion=exp(-dot(outside,outside)*3.2-gap*2.7);
 diffuseColor.rgb*=1.-vec3(.69,.73,.77)*occlusion;
 for(int i=0;i<4;i++){
  vec2 separation=vMapUv*5.-contactPoints[i].xy;
  float d2=dot(separation,separation);
  diffuseColor.rgb*=1.-contactPoints[i].z*(.62*exp(-d2*15.)+.27*exp(-d2*2.7));
 }
 `)
}
const tracks=sandTracks(r,ground,chassis)
let simulationTime=0
function frame(now){
 const dt=photo.active?0:max(0,min(.1,(now-prev)/1000))
 prev=now
 if(photo.active&&photo.ready){requestAnimationFrame(frame);return}
 simulationTime+=dt*1000
const unit=u=>Math.max(-1,Math.min(1,u))
let go=unit((keys.KeyW||keys.ArrowUp||0)-(keys.KeyS||keys.ArrowDown||0)+touch.go),turn=unit((keys.KeyA||keys.ArrowLeft||0)-(keys.KeyD||keys.ArrowRight||0)+touch.turn)
chassis.advance(dt,go,turn)
// No recover key: right the car in place after it has lain on its side for a moment.
capsized=abs(chassis.roll)>1.2&&abs(chassis.v)<2?capsized+dt:0
if(capsized>2.5){capsized=0;tracks.reset();chassis.reset(chassis.centerX,chassis.centerZ,chassis.yaw);gi.film.reset()}
if(now-lastSave>=500){checkpoint();lastSave=now}
;({x,z,yaw,v,travel:dist}=chassis)
stream(x,z)
landscape(x,z,simulationTime,tracks,chassis);lines(x,z)
let y=chassis.y
car.position.set(x,y+.014,z)
car.quaternion.copy(chassis.quaternion)
wheels.forEach((w,i)=>{
 const tire=chassis.tires[i]
 contactPoints[i].set(tire.x,tire.z,Math.exp(-max(0,tire.y-tire.ground)*5))
 const pressure=tire.touch?cl(.28+.55*tire.load+.46*(1-tire.pressure)):0
 tirePlanes[i].set(tire.nx||0,tire.groundNormalY||1,tire.nz||0,pressure)
 w.scale.y=w.scale.z=.82*(1-.18*(1-tire.pressure))
 w.position.set(tire.x,tire.y+.4264-.043*pressure,tire.z)
 w.quaternion.copy(tire.rotation)
 car.worldToLocal(linkBottom.copy(w.position))
 linkBottom.x*=.8;linkBottom.y-=.08
 linkTop.set(linkBottom.x*.81,.82,i%2?1.54:-1.54)
 cabinView.linkage(i,linkBottom,linkTop,chassis.steer)
 links[i].position.lerpVectors(linkBottom,linkTop,.5)
 links[i].scale.y=linkTop.distanceTo(linkBottom)
 links[i].quaternion.setFromUnitVectors(vertical,linkTop.sub(linkBottom).normalize())
})
car.worldToLocal(axleLeft.copy(wheels[1].position))
car.worldToLocal(axleRight.copy(wheels[3].position))
rearAxle.position.lerpVectors(axleLeft,axleRight,.5)
rearAxle.quaternion.setFromUnitVectors(axleAxis,axleRight.sub(axleLeft).normalize())
if(!photo.active||!now)motionMaterials.get(red).emissiveIntensity=go*v<-.65?3.8:.045+.72*(1-uni.day.value)
underbody.set(x,z,yaw,y)
chassisSlope.set(sin(chassis.roll),-sin(chassis.pitch))
if(engine&&!photo.active)engine(dt,abs(v),go*v>=0?abs(go):0)
steeringWheel.rotation.z=chassis.steer*3.8
cabinView.update(abs(v),motor,simulationTime*.001,chassis.impact)
cam+=(yaw-cam)*(1-Math.exp(-dt*(5.6-1.6*sm(abs(v)/32))))
if(!photo.active&&abs(v)>1){look*=Math.exp(-dt*2);pitch*=Math.exp(-dt*2)}
// A damped boom trails cornering loads and eases back under acceleration.
boom=mix(boom,8.05+min(1.05,abs(v)*.029),1-Math.exp(-dt*2.9))
const corner=cl(abs(v)/16)*Math.tanh((yaw-cam)*3.4)
sway=mix(sway,corner*.38,1-Math.exp(-dt*3.1))
bank=mix(bank,.018*corner+.042*chassis.roll,1-Math.exp(-dt*4.2))
const pace=sm((abs(v)-6)/32)
if(!photo.active){
 c.fov=mix(c.fov,inside?71:55+8*pace,1-Math.exp(-dt*2.35))
 c.updateProjectionMatrix()
}
let A=cam+look,D=photo.active?9.8:boom-2*pitch+chassis.air*.52,U=x+D*sin(A)+sway*cos(A),W=z+D*cos(A)-sway*sin(A)
cy=mix(cy??y,y,1-Math.exp(-dt*6.7))
let eye=max(roadHeight(U,W)+(photo.active?.42:1.4),cy+2.95+pitch*7-.33*pace)
for(let f of [.32,.5,.68,.85]){
 let ridge=roadHeight(mix(x,U,f),mix(z,W,f))
 eye=max(eye,y+1.25+(ridge-y-.92)/f)
}
const vibration=chassis.impact*.048+pace*.008
c.position.set(U+vibration*sin(simulationTime*.032),eye+chassis.impact*.08+vibration*sin(simulationTime*.043),W)
c.lookAt(x-sin(A)*4,cy+1.12+cl(abs(v)/12)*.48*chassis.pitch,z-cos(A)*4)
if(photo.active){
 c.lookAt(x,y+1.32,z)
 photo.before()
}else if(inside){
 c.position.set(-.42,1.435+vibration*.35,.16).applyQuaternion(car.quaternion).add(car.position)
 c.quaternion.copy(car.quaternion);c.rotateY(look);c.rotateX(-.095+pitch)
}else c.rotateZ(bank)
t=(t+dt/50)%24
const storm=uni.storm.value=weather(x,z,simulationTime*.001)
worldDetail(x,z,simulationTime*.001,uni.day.value)
let angle=(t-6)*PI/12,e=sin(angle),day=sm((e+.14)/.24),gold=sm((e+.09)/.18)*(1-sm((e-.08)/.54))
let sun=uni.sun.value.set(-.22*cos(angle)-.57*max(0,e),e,.93*cos(angle)).normalize()
const lunarAngle=angle+PI+simulationTime*.001*2*PI/(1200*29.53)
const moon=uni.moon.value.set(-.22*cos(lunarAngle)-.57*max(0,sin(lunarAngle)),sin(lunarAngle),.93*cos(lunarAngle)).normalize()
sky.position.copy(c.position);uni.day.value=day
uni.windOffset.value.set(simulationTime*.002,simulationTime*.00055)
vortices(x,z,simulationTime*.001,day)
district(x,z,simulationTime*.001,day)
contactShade.update(x,z)
const midday=sm((e-.56)/.44)
uni.top.value.set('#02040c').lerp(new C('#6993ab'),day).lerp(new C('#62616a'),gold).lerp(new C('#357db8'),midday)
s.fog.color.set('#101a2d').lerp(new C('#f5e1c2'),day).lerp(new C('#f2b477'),gold).lerp(new C('#c8dcec'),midday)
s.fog.color.lerp(new C(0xc99a69).multiplyScalar(.09+.78*day),storm*.86)
s.fog.density=.039*storm+hazeDensity+gold*.00085+(1-day)*.0018
ambient.intensity=.04+.075*max(0,moon.y)*(1-moon.dot(sun))*.5+day*.73;ambient.color.set('#839ee0').lerp(new C('#c0cde0'),day).lerp(new C('#abcbee'),midday)
light.color.set('#ffebcb').lerp(new C('#ffbf80'),gold).lerp(new C('#fff5e6'),midday);car.children.forEach(o=>{if(o.isSpotLight)o.intensity=(1-day)*115*(damage.getComponent(o.position.x<0?0:2)>.42?0:1)});uni.sunTransmission.value=cloudTransmission(x,y,z,sun);light.intensity=(1-.81*storm)*day*4.8*uni.sunTransmission.value;light.target.position.copy(car.position);light.position.copy(car.position).addScaledVector(sun,60)
motionMaterials.get(headlamp).emissiveIntensity=(1-day)*2.1+.05
sampleGround(dt,x,z,sun)
const zone=biome(x,z),k=Math.floor(zone)
if(!photo.active)throwSand(dt,day,colors[k].clone().lerp(colors[k+1],zone-k),sun,c.position,abs(go))
tracks.draw()
bodywork.airflow.value=mix(bodywork.airflow.value,Math.tanh(v*.18),1-Math.exp(-dt*.65))
car.userData.storm=storm
car.userData.heat=cl((motor.temperature-55)/48)
bodywork.reflect(car,s.fog,simulationTime)
gi.render(s,simulationTime*.001,abs(v),day,sun,car)
if(photo.active)photo.after()
requestAnimationFrame(frame)
}
async function start(){
 const jobs=[sceneryReady,...materialsReady,built,rallyReady,coupeReady]
 let loaded=0
 boot.stage('Loading models and textures',.22)
 await Promise.all(jobs.map(job=>job.then(()=>{
  loaded++
  boot.stage('Loading assets · '+loaded+' / '+jobs.length,.22+.43*loaded/jobs.length)
 })))
 markVehicle(car);wheels.forEach(markVehicle)
 boot.stage('Building terrain',.72)
 await boot.paint()
 stream(chassis.x,chassis.z)
 landscape(chassis.x,chassis.z,0,tracks,chassis)
 lines(chassis.x,chassis.z)
 boot.stage('Preparing light and shadows',.9)
 await boot.paint()
 started=true
 frame(performance.now())
 await boot.paint()
 boot.finish()
}
start().catch(boot.fail)
