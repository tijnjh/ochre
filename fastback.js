import {createGI} from './illumination.js'
import * as T from 'three'
const r=new T.WebGLRenderer({antialias:true}),s=new T.Scene,c=new T.PerspectiveCamera(59,1,.08,2300),V=T.Vector3,C=T.Color
const gi=createGI(r,c)
document.body.append(r.domElement)
onresize=()=>{r.setPixelRatio(Math.min(1.6,devicePixelRatio));r.setSize(innerWidth,innerHeight);c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix()};onresize()
r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap
const {sin,cos,max,min,abs,PI}=Math,cl=x=>max(0,min(1,x)),mix=(a,b,t)=>a+(b-a)*t,sm=x=>cl(x)**2*(3-2*cl(x))
let seed=82
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const table=Float32Array.from({length:65536},rand),at=(x,z)=>table[(x&255)+256*(z&255)]
function n(x,z){let a=Math.floor(x),b=Math.floor(z),u=sm(x-a);return mix(mix(at(a,b),at(a+1,b),u),mix(at(a,b+1),at(a+1,b+1),u),sm(z-b))}
function biome(x,z){return 4*n(x/740+5.4,z/740+2.3)}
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
 let crest=sm((46-r)/27),skirt=sm((91-r)/80)
 let cracks=1-abs(n(x/18,z/18+key)*2-1)
 return sm((124-Math.hypot(u,w))/30)*(skirt*26+crest*(23+seed*24+16*n(b/32,key)+cracks*6)+skirt*(n(x/7,z/7)-.5)*4)
}
function h(x,z){let b=biome(x,z),d=sm(1-abs(b-1)),f=sm(b*1.6),a=n(x/90,z/90)
return outcrop(x,z)+f*(18*a+4*n(x/31,z/31)+.45*n(x/8,z/8)+d*10*sin(x*.047+z*.035+3*a)+sm((a-.55)*3)*16)+65*sm((n(x/380+2,z/380)-.46)*3)*f}
function texture(size,fn){let data=new Uint8Array(size*size*4)
for(let j=0;j<size;j++)for(let i=0;i<size;i++)data.set([...fn(i,j).map(v=>255*cl(v)),255].slice(0,4),4*(i+j*size))
let t=new T.DataTexture(data,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t}
import grit from './mats/gravelly_sand_diff.jpg'
import relief from './mats/gravelly_sand_nor_gl.jpg'
import oxide from './mats/rusty_metal_03_diff.jpg'
import pits from './mats/rusty_metal_03_nor_gl.jpg'
function surface(url,color=false){
 let t=new T.TextureLoader().load(url);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8
 if(color)t.colorSpace=T.SRGBColorSpace
 return t
}
let ground=new T.MeshStandardMaterial({map:surface(grit,true),normalMap:surface(relief),normalScale:new T.Vector2(.65,.65),vertexColors:true})
ground.onBeforeCompile=shader=>{
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
 vec3 fine=texture2D(map,vMapUv).rgb;
 vec3 broad=texture2D(map,vMapUv*.173).rgb;
 diffuseColor.rgb*=mix(fine,broad,.26)*3.05;
 `)
}
const colors=['#eee1c8','#e5a060','#cc8750','#a45132','#443938'].map(x=>new C(x))
function patch(X,Z){let N=48,L=160,g=new T.PlaneGeometry(L,L,N,N);g.rotateX(-PI/2);let {position:p,uv}=g.attributes,col=[]
for(let i=0;i<p.count;i++){let x=X*L+p.getX(i),z=Z*L+p.getZ(i),b=biome(x,z),k=Math.floor(b);p.setY(i,h(x,z));uv.setXY(i,x/5,z/5)
col.push(...colors[k].clone().lerp(colors[k+1],sm(b-k)).multiplyScalar(.73+.32*n(x/22,z/22)+.19*rand()).toArray())}
g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals()
const normal=g.attributes.normal,tint=g.attributes.color
for(let i=0;i<p.count;i++){
 let cliff=sm((.94-normal.getY(i))/.38)
 if(cliff>0){
  let x=X*L+p.getX(i),z=Z*L+p.getZ(i)
  let layer=n(x/16+p.getY(i)/4,z/19)
  let stone=new C('#8c5440').multiplyScalar(.48+.65*layer+.31*n(x/5,z/5))
  let mixed=new C().fromBufferAttribute(tint,i).lerp(stone,cliff)
  tint.setXYZ(i,mixed.r,mixed.g,mixed.b)
 }
}
let m=new T.Mesh(g,ground);m.position.set(X*L,0,Z*L);m.receiveShadow=true;s.add(m);return m}
let tiles=new Map,last=''
function stream(x,z){let X=Math.round(x/160),Z=Math.round(z/160),key=X+','+Z;if(key===last)return;last=key
for(let [k,m] of tiles)if(Math.max(abs(m.position.x-X*160),abs(m.position.z-Z*160))>800){s.remove(m);m.geometry.dispose();tiles.delete(k)}
for(let i=X-5;i<=X+5;i++)for(let j=Z-5;j<=Z+5;j++)if(!tiles.has(i+','+j))tiles.set(i+','+j,patch(i,j))}
let obj=new T.Object3D
const pebbles=new T.InstancedMesh(new T.DodecahedronGeometry(1),new T.MeshStandardMaterial({flatShading:true}),3100)
pebbles.castShadow=pebbles.receiveShadow=true;pebbles.frustumCulled=false;s.add(pebbles)
const stones=Array.from({length:3100},()=>[rand()*380,rand()*380,rand(),rand()])
function rocks(x,z){
 stones.forEach(([a,b,k,l],i)=>{
  let u=a+380*Math.round((x-a)/380),w=b+380*Math.round((z-b)/380)
  let R=(.045+k**8*.67)*sm((Math.hypot(u-x,w-z)-5)/9)
  obj.position.set(u,h(u,w),w);obj.rotation.set(0,l*6,k);obj.scale.set(R,R*.8,R*(.55+l*.4));obj.updateMatrix()
  pebbles.setMatrixAt(i,obj.matrix);pebbles.setColorAt(i,new C(biome(u,w)>3?'#3c3030':'#815139').multiplyScalar(.5+l*.6))
 })
 pebbles.instanceMatrix.needsUpdate=pebbles.instanceColor.needsUpdate=true
}
const light=new T.DirectionalLight(),ambient=new T.HemisphereLight(0xffebdc,0xc28361,1)
s.add(light,light.target,ambient);light.castShadow=true;Object.assign(light.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.1,far:150});light.shadow.mapSize.set(2048,2048);light.shadow.normalBias=.018
s.fog=new T.FogExp2(0xffc299,.0026)
const uni={sun:{value:new V},top:{value:new C},edge:{value:s.fog.color},day:{value:1}}
let sky=new T.Mesh(new T.SphereGeometry(1600,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:uni,vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
varying vec3 v;uniform vec3 sun,top,edge;uniform float day;
float hash(vec2 p){return fract(sin(dot(p,vec2(23.41,47.53)))*43215.3);}
float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
void main(){vec3 d=normalize(v);float y=max(0.,d.y),a=length(d-sun);vec3 col=mix(edge,top,1.-exp(-y*4.3));
vec2 p=d.xz/(y+.04)*vec2(1.,4.);float f=0.,w=.52;for(int i=0;i<6;i++){f+=noise(p)*w;p=p*2.08+17.;w*=.5;}
col=mix(col,edge*1.3,smoothstep(.46,.79,f)*smoothstep(0.,.22,y)*.75);
col+=vec3(1.,.49,.14)*day*(.56*exp(-a*4.)+.7*exp(-a*19.)+2.*exp(-a*85.)+4.*(1.-smoothstep(.021,.023,a)));
float theta=atan(d.y-sun.y,d.x-sun.x);
 col+=day*vec3(1.,.75,.39)*(.5*exp(-a*6.)+pow(abs(cos(theta*4.)),48.)*.45*exp(-a*9.));
 vec2 skyGrid=vec2(atan(d.z,d.x),asin(d.y))*285.;
 vec2 cell=floor(skyGrid);
 vec3 h3=fract(cell.xyx*vec3(.1031,.103,.0973));
 h3+=dot(h3,h3.yzx+33.33);
 vec3 stars=fract((h3.xxy+h3.yzz)*h3.zyx);
 float point=1.-smoothstep(.025,.31,length(fract(skyGrid)-.2-.6*stars.xy));
 col+=(1.-day)*point*step(.986,stars.z)*smoothstep(.01,.27,y)*(.08+.56*stars.x);
vec2 dir=normalize(d.xz);
 for(int layer=0;layer<3;layer++){
 float l=float(layer);
 vec2 q=dir*6.+l*71.;
 float ridge=.018+.098*noise(q)+.051*noise(q*3.1)+.022*noise(q*10.)+.007*noise(q*34.)-.029*l;
 vec3 mountain=mix(edge,top,.32+l*.12)*(.94-.085*l)+vec3(1.,.51,.22)*day*exp(-a*6.)*.37;
 col=mix(col,mountain,(1.-smoothstep(ridge-.002,ridge,d.y))*.62);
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
const wheels=[],rubber=new T.MeshStandardMaterial({color:0x171616,roughness:.93})
iron.color.set(0xcb9580)
glass.color.set(0x243546)
glass.emissive.set(0x050709)
function panel(mat,rows){
 let points=[],uv=[],idx=[],N=rows[0].length
 rows.forEach((row,j)=>row.forEach((p,i)=>{
 let k=j*N+i;points.push(...p);uv.push(i/(N-1),j/(rows.length-1))
 if(i&&j)idx.push(k-N-1,k-N,k,k-N-1,k,k-1)
 }))
 let g=new T.BufferGeometry
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals()
 mat.side=T.DoubleSide;return part(g,mat,0,0,0)
}
function rail(mat,r,pts){
 part(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new V(...p))),Math.max(6,pts.length*2),r,7),mat,0,0,0)
}
box(black,0,.56,0,1.44,.32,4.55)
for(let i of [-1,1]){
 let lip=[],crease=[]
 for(let k=0;k<=200;k++){
 let z=k*.024-2.4,d=abs(abs(z)-1.51),arch=Math.sqrt(max(0,.565**2-d*d)),bulge=Math.exp(-d*d*3),tip=sm((abs(z)-2.15)*4)
 let w=1.006+.105*bulge-.105*tip,lo=.435+arch,hi=1.105+.094*bulge+.045*sm(z)-.037*tip
 let P=(u,y)=>[i*u,y,z]
 if(d<.58)lip.push(P(w+.002,lo+.02))
 crease.push(P(w+.013,hi-.11))
 }
 for(let half of [lip.slice(0,lip.length/2),lip.slice(lip.length/2)])rail(black,.026,half)
 rail(steel,.009,crease)
 rail(black,.009,[[i*1.03,1.06,-.81],[i*1.028,.79,-.83],[i*1.023,.51,-.71],[i*1.012,.5,.56],[i*1.024,.68,.67],[i*1.03,1.09,.69]])
 box(steel,i*1.037,.98,.46,.045,.04,.22)
 box(black,i*1.006,.442,0,.09,.08,1.83)
 let a=[i*.939,1.097,-1.05],b=[i*.741,1.623,-.38],d=[i*.742,1.611,.55],e=[i*.941,1.14,1.65],f=[i*.935,1.12,.99]
 panel(glass,[[a,b],[f,d]])
 panel(iron,[[f,d],[e,[i*.762,1.6,.64]]])
 for(let [u,v,r] of [[a,b,.037],[b,d,.037],[d,f,.041],[d,e,.045],[a,f,.022],[[i*.927,1.12,.31],[i*.746,1.62,.24],.033]])rail(iron,r,[u,v])
 rail(steel,.022,[[i*.94,1.14,-.69],[i*1.107,1.24,-.68]])
 box(iron,i*1.13,1.265,-.68,.22,.115,.145,.05)
 box(glass,i*1.13,1.265,-.609,.187,.083,.012)
 for(let j of [-1,1]){
 let group=new T.Group;car.add(group);group.position.set(i*.987,.466,j*1.51);wheels.push(group)
 function disc(m,r,len,x){part(new T.CylinderGeometry(r,r,len,48),m,i*x,0,0,group).rotation.z=PI/2}
 function ring(m,r,t,x){part(new T.TorusGeometry(r,t,12,56),m,i*x,0,0,group).rotation.y=PI/2}
 disc(rubber,.454,.31,0);ring(rubber,.366,.093,.092);ring(rubber,.366,.093,-.092)
 disc(black,.278,.344,0);ring(steel,.262,.015,.182);ring(steel,.213,.009,.178);disc(steel,.108,.39,0)
 for(let k=0;k<8;k++){let a=k*PI/4
 box(steel,.177*i,.162*cos(a),.162*sin(a),.025,.146,.054,.009,group).rotation.x=a
 part(new T.CylinderGeometry(.014,.014,.028,6),black,i*.202,.076*cos(a),.076*sin(a),group).rotation.z=PI/2}
 for(let k=0;k<42;k++){let a=k*PI/21
 box(rubber,0,.456*cos(a),.456*sin(a),.302,.023,.049,.006,group).rotation.x=a}
 }
 for(let j of [-1,1]){
 let Z=j*2.4
 box(iron,i*.88,.79,Z,.15,.65,.085)
 for(let m of [.546,.795]){
 let lens=j>0?red:new T.MeshBasicMaterial({color:0xffe6ac})
 for(let [r,off,mat] of [[.124,.049,steel],[.109,.064,black],[.09,.078,lens],[.063,.087,lens],[.046,.095,lens]]){
 part(new T.CylinderGeometry(r,r,.018,32),mat,i*m,.914,j*(2.4+off)).rotation.x=PI/2}
 }
 }
 for(let m of [.67,.815]){
 part(new T.CylinderGeometry(.069,.069,.48,28),steel,i*m,.433,2.32).rotation.x=PI/2
 part(new T.CircleGeometry(.056,28),black,i*m,.433,2.561)}
 // Bumper bolts, side markers and window seals
 for(let k of [-1,1]){
  let stud=part(new T.CylinderGeometry(.021,.021,.022,6),steel,i*.84,.64+k*.065,2.56)
  stud.rotation.x=PI/2
 }
 rail(steel,.012,[[i*.94,1.111,-1.035],[i*.94,1.12,.15],[i*.936,1.13,.97]])
 box(black,i*1.029,.837,2.14,.033,.081,.204)
 box(red,i*1.048,.837,2.14,.011,.049,.169)
 box(black,i*.84,.641,2.485,.073,.22,.14)
}
for(let j of [-1,1]){
 box(iron,0,.751,j*2.39,1.87,.609,.085,.04)
 box(black,0,.91,j*2.438,1.82,.285,.035)
 box(steel,0,.627,j*2.447,1.975,.114,.135,.043)
 box(iron,0,1.078,j*2.372,1.89,.079,.185)
}
for(let k=0;k<8;k++)box(steel,0,.794+k*.032,-2.46,.795,.009,.018)
panel(glass,[[[-.93,1.099,-1.06],[.93,1.099,-1.06]],[[-.74,1.621,-.38],[.74,1.621,-.38]]])
panel(glass,[[[-.746,1.61,.55],[.746,1.61,.55]],[[-.925,1.154,1.66],[.925,1.154,1.66]]])
for(let k=0;k<8;k++)box(black,0,1.606-k*.052,.63+k*.126,1.48+k*.039,.018,.105,.007).rotation.x=.19
panel(iron,Array.from({length:16},(_,k)=>Array.from({length:17},(_,j)=>[(j-8)*.094,1.62+.059*(1-((j-8)/8)**4)+.025*sin(k*PI/15),-.404+k*.068])))
rail(iron,.035,[[-.96,1.159,2.33],[0,1.146,2.36],[.96,1.159,2.33]])
box(iron,0,1.143,2.32,1.91,.068,.168).rotation.x=-.19
box(black,0,1.198,-1.53,.76,.105,.77,.048)
box(iron,0,1.25,-1.52,.8,.046,.78)
let dustTex=texture(128,(i,j)=>[1,1,1,cl(1-Math.hypot(i-64,j-64)/64)**2])
let plate=document.createElement('canvas');plate.width=320;plate.height=122
let ink=plate.getContext('2d');ink.fillStyle='#b29569';ink.fillRect(0,0,320,122);ink.fillStyle='#352a21';ink.font='bold 72px monospace';ink.fillText('OR-207',26,88)
let enamel=new T.CanvasTexture(plate);enamel.colorSpace=T.SRGBColorSpace
box(new T.MeshStandardMaterial({map:enamel}),0,.895,2.51,.44,.17,.025,.005)
for(let sign of [-1,1]){
 let lamp=new T.Sprite(new T.SpriteMaterial({map:dustTex,blending:T.AdditiveBlending,opacity:.24,color:0xff3211,depthWrite:false}))
 lamp.position.set(sign*.71,.94,2.55);lamp.scale.set(.95,.49,1);car.add(lamp)
}
const contact=part(new T.PlaneGeometry(4.4,7.3),new T.MeshBasicMaterial({map:dustTex,transparent:true,opacity:.94,color:0x100b09,depthWrite:false}),0,.025,0)
contact.rotation.x=-PI/2;contact.castShadow=false
for(let i of [-1,1]){
 let beam=new T.SpotLight(0xffdfae,0,65,.53,.74,1.45)
 beam.position.set(i*.76,1,-2.36);beam.target.position.set(i*2,-.8,-19);car.add(beam,beam.target)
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
  bounce+=daylit*pow(max(0.,dot(ray,solar)),95.)*vec3(3.,1.8,.85);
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
steel.roughness=.38
// Bake local dust variation into paint and tire albedo before lighting.
function dustCoat(g,sidewall=false){
 let p=g.attributes.position,colors=[]
 for(let i=0;i<p.count;i++){
  let x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  let amount=sidewall?.12+.11*n(y*24,z*24):sm((.98-y)*2.1)*(.23+.34*n(z*9,y*22))
  colors.push(...new C(sidewall?0x171616:0xcb9580).lerp(new C(sidewall?0x735236:0xffce96),amount).toArray())
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
}
rubber.vertexColors=true;rubber.color.set(0xffffff)
for(let wheel of wheels)for(let child of wheel.children)if(child.material===rubber)dustCoat(child.geometry,true)
const built=new GLTFLoader().parseAsync(geometry.buffer,'').then(({scene})=>{
 scene.traverse(o=>{
 if(!o.isMesh)return
 let [kind,finish]=o.name.split('_'),g=o.geometry,p=g.attributes.position,uv=[]
 for(let i=0;i<p.count;i++){
 let X=p.getX(i),Y=p.getY(i),Z=p.getZ(i)
 if(kind==='Coupe')uv.push((Z+2.4)/3,(Y+1.12-Math.abs(X))*.64)
 else uv.push((X+Z)*.27,Y*.32)
 }
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 if(o.name==='Coupe_oxide'){
  // Smooth the formed panels while retaining seams in the metal trim.
  let sums=new Map(),normal=g.attributes.normal
  const key=i=>[p.getX(i),p.getY(i),p.getZ(i)].join(',')
  for(let i=0;i<p.count;i++){
   let k=key(i),v=sums.get(k)||new V()
   sums.set(k,v.add(new V().fromBufferAttribute(normal,i)))
  }
  for(let i=0;i<p.count;i++){let v=sums.get(key(i)).normalize();normal.setXYZ(i,v.x,v.y,v.z)}
 }
 let mat={oxide:iron,metal:steel,dark:black,zinc:new T.MeshStandardMaterial({color:0xbba582,metalness:.27})}[finish]
 mat.side=T.DoubleSide
 if(o.name==='Coupe_oxide'){
   dustCoat(g)
   let paint=mat.clone();paint.color.set(0xffffff);paint.vertexColors=true
   paint.onBeforeCompile=mat.onBeforeCompile;paint.customProgramCacheKey=mat.customProgramCacheKey;mat=paint
  }
 let mesh=part(g,mat,0,0,0,{Coupe:car,Wind,Tank}[kind]);mesh.name=o.name
 })
})
const landmarks=new T.Group;s.add(landmarks)
function outposts(a,b){
 landmarks.clear()
 for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++){
 let u=i*470+18,w=j*504-64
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
 let X=a*470-14
 for(let k=b-10;k<=b+10;k++){
 let Z=42*k-25,Y=h(X,Z),next=h(X,Z+42),pole=new T.Group
 pole.position.set(X,Y,Z);grid.add(pole)
 part(new T.CylinderGeometry(.104,.185,9,10),wood,0,4.35,0,pole)
 for(let j of [7.6,8.35])box(wood,0,j,0,4,.16,.19,.015,pole)
 for(let i of [-1,1]){
 box(steel,i*.64,7.04,0,.065,1.94,.07,.01,pole).rotation.z=-i*.82
 for(let j of [1,1.78]){
 let xx=i*j,yy=j==1?7.84:8.59
 part(new T.CylinderGeometry(.08,.095,.33,7),glass,xx,yy-.08,0,pole)
 let points=[]
 for(let l=0;l<=18;l++){let u=l/18;points.push(new V(xx,yy+(next-Y)*u-6.3*u*(1-u),42*u))}
 pole.add(new T.Line(new T.BufferGeometry().setFromPoints(points),wire))
 }}
 }}
const grassG=new T.BufferGeometry(),blades=[]
for(let j=0;j<105;j++){let a=rand()*6.28,d=rand()*.41,b=rand()*.38+.06,u=cos(a)*d,w=sin(a)*d
 blades.push(u-.014,0,w,u+.014,0,w,u*1.8,b,w*1.8)}
grassG.setAttribute('position',new T.Float32BufferAttribute(blades,3));grassG.computeVertexNormals()
const grass=new T.InstancedMesh(grassG,new T.MeshStandardMaterial({side:T.DoubleSide,color:0xc39c59}),480)
grass.castShadow=true;grass.frustumCulled=false;s.add(grass)
const roots=Array.from({length:480},()=>[rand()*128,rand()*128,rand()])
function shrubs(x,z){roots.forEach(([a,b,k],i)=>{
 let u=a+128*Math.round((x-a)/128),w=b+128*Math.round((z-b)/128)
 obj.position.set(u,h(u,w)-.065,w);obj.rotation.set(0,k*6,0)
 obj.scale.setScalar((.5+1.35*k)*sm((60-Math.hypot(u-x,w-z))/16)*sm(biome(u,w)-.5))
 obj.updateMatrix();grass.setMatrixAt(i,obj.matrix)
});grass.instanceMatrix.needsUpdate=true}

let keys={},x=0,z=0,yaw=0,v=0,t=17.28,look=-.48,pitch=0,dist=0,audio,engine
let gear=0,rpm=780,shift=0
function sound(){
 if(audio)return
 audio=new AudioContext()
 const master=audio.createDynamicsCompressor()
 master.threshold.value=-16;master.ratio.value=5;master.connect(audio.destination)
 function layer(data,type,hz,q){
 let src=audio.createBufferSource(),filter=audio.createBiquadFilter(),volume=audio.createGain()
 src.buffer=data;src.loop=true;filter.type=type;filter.frequency.value=hz;filter.Q.value=q
 volume.gain.value=0;src.connect(filter).connect(volume).connect(master);src.start()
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
 engine=(dt,speed,throttle)=>{
 let ratios=[520,321,221,167,128]
 shift=max(0,shift-dt)
 if(!shift&&gear<4&&speed*ratios[gear]>4950){gear++;shift=.24}
 else if(!shift&&gear&&speed*ratios[gear]<2050){gear--;shift=.15}
 let load=shift?0:throttle
 let target=max(775+load*720,speed*ratios[gear])+21*sin(audio.currentTime*12)+13*sin(audio.currentTime*21)
 rpm+= (target-rpm)*(1-Math.exp(-dt*9))
 let rate=rpm/900,amp=.13+.135*load+.014*rate
 left(rate,amp,185+load*360+rate*38);right(rate,amp*.91,145+load*310+rate*42)
 intake(.91,.018+load*.1,180+rate*82);road(.65+speed*.019,speed*.004,380+speed*8);wind(1.13,speed*speed*.000048,720)
 }
 engine(0,0,0)
}
onkeydown=e=>{if(!e.repeat&&e.code=='KeyG')gi.toggle();keys[e.code]=1;if(!e.repeat&&e.code=='KeyH')document.querySelector('aside').hidden=!document.querySelector('aside').hidden;if(!e.repeat&&e.code=='KeyM'&&audio)audio.state=='running'?audio.suspend():audio.resume();if(e.code!='KeyM')sound()}
onkeyup=e=>keys[e.code]=0;onblur=()=>keys={}
onpointerdown=()=>sound()
onpointermove=e=>{if(e.buttons){look-=e.movementX*.006;pitch=Math.min(.65,max(-.14,pitch+e.movementY*.004))}}

let dust=Array.from({length:90},()=>{let o=new T.Sprite(new T.SpriteMaterial({map:dustTex,transparent:true,depthWrite:false,color:0xe9b178}));s.add(o);o.life=0;return o})
let prev=0,cam=0,cy,cache=999
const $=id=>document.getElementById(id)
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
function frame(now){let dt=min(.05,(now-prev)/1000);prev=now
let go=(keys.KeyW||keys.ArrowUp||0)-(keys.KeyS||keys.ArrowDown||0),turn=(keys.KeyA||keys.ArrowLeft||0)-(keys.KeyD||keys.ArrowRight||0)
v+=dt*(go*(go*v<0?22:10)-v*(go?.25:.46));v=max(-12,v);yaw+=turn*dt*1.26*Math.tanh(v/7);dist+=abs(v)*dt
x-=sin(yaw)*v*dt;z-=cos(yaw)*v*dt;stream(x,z)
if(abs(cache-dist)>1.5){cache=dist;rocks(x,z);shrubs(x,z);lines(x,z)}
let heights=wheels.map(w=>{
 let u=w.position.x,l=w.position.z
 return roadHeight(x+u*cos(yaw)+l*sin(yaw),z-u*sin(yaw)+l*cos(yaw))
})
let [fl,rl,fr,rr]=heights,y=(fl+rl+fr+rr)/4
car.position.set(x,y+.014,z)
car.rotation.set(Math.atan((fl+fr-rl-rr)/6.04),yaw,Math.atan((fr+rr-fl-rl)/3.948)-turn*v*.0015,'YXZ')
let twist=(fl+rr-fr-rl)/4
wheels.forEach((w,i)=>{
 w.position.y=.466+max(-.078,min(.078,(i===0||i===3?1:-1)*twist))
 w.rotation.order="YXZ";w.rotation.x-=v*dt/.47;w.rotation.y+=((w.position.z<0?turn*.35:0)-w.rotation.y)*min(1,dt*9)
})
if(engine)engine(dt,abs(v),go*v>=0?abs(go):0)
if(dist>3)$('help').style.opacity=0
cam+= (yaw-cam)*min(1,dt*5)
if(abs(v)>1){look*=Math.exp(-dt*2);pitch*=Math.exp(-dt*2)}
let A=cam+look,D=7.65-2*pitch,U=x+D*sin(A),W=z+D*cos(A)
cy=mix(cy??y,y,min(1,dt*7))
let eye=max(roadHeight(U,W)+1.4,cy+2.95+pitch*7)
for(let f of [.32,.5,.68,.85]){
 let ridge=roadHeight(mix(x,U,f),mix(z,W,f))
 eye=max(eye,y+1.25+(ridge-y-.92)/f)
}
c.position.set(U,eye,W);c.lookAt(x-sin(A)*4,cy+1.12,z-cos(A)*4)
t=(t+dt*(keys.KeyT?1.8:1/50))%24
let angle=(t-6)*PI/12,e=sin(angle),day=sm((e+.14)/.24),gold=sm((e+.09)/.18)*(1-sm((e-.08)/.54))
let sun=uni.sun.value.set(-.22*cos(angle),e,.93*cos(angle)).normalize()
sky.position.copy(c.position);uni.day.value=day
uni.top.value.set('#02040c').lerp(new C('#2877ae'),day).lerp(new C('#445369'),gold)
s.fog.color.set('#101a2d').lerp(new C('#fae3c2'),day).lerp(new C('#ffc287'),gold)
s.fog.density=.003+gold*.00046+(1-day)*.0015;ambient.intensity=.076+day*1.164;ambient.color.set('#839ee0').lerp(new C('#ccd7ec'),day)
light.color.set('#ffe7bf').lerp(new C('#ffbd79'),gold);car.children.forEach(o=>{if(o.isSpotLight)o.intensity=(1-day)*115});light.intensity=day*3.55;light.target.position.copy(car.position);light.position.copy(car.position).addScaledVector(sun,60)
sampleGround(dt,x,z,sun)
let emit=2
for(let o of dust){o.life-=dt;if(o.life<=0&&emit>0&&v>2){emit--;o.life=1.35;o.position.set(x+sin(yaw)*2+(rand()-.5)*2,y+.38,z+cos(yaw)*2+rand())}
o.visible=o.life>0;if(o.visible){o.position.y+=dt*.48;o.scale.setScalar(.6+(1.35-o.life)*3);o.material.opacity=.012*abs(v)*o.life*(.023+.977*day)}}
$('place').textContent=['THE SALT PAN','AMBER DUNES','COPPER BASIN','RED MESA','CINDER FIELDS'][Math.round(biome(x,z))]
$('speed').textContent=String(Math.round(abs(v)*3.6)).padStart(3,'0')
$('time').textContent=[Math.floor(t),Math.floor(t%1*60)].map(i=>String(i).padStart(2,'0')).join(' : ')
gi.render(s,now*.001,abs(v),day);requestAnimationFrame(frame)}
Promise.all([ground.map,ground.normalMap,iron.map,iron.normalMap,corrosion,iron.roughnessMap].map(t=>new Promise(resolve=>{function ready(){if(t.image)resolve();else requestAnimationFrame(ready)}ready()}))).then(()=>built).then(()=>frame(0))