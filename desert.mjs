import {catchment,suitability} from './habitat.mjs'
import * as T from 'three'
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {farLayer} from './far-shadow.mjs'
const {cos,sin,PI,floor,max,min}=Math
const TAU=2*PI,V=T.Vector3
function randomAt(x,z,s){
 let v=Math.imul(x,1597334677)^Math.imul(z,3812015801)^Math.imul(s,2798796415)
 v=Math.imul(v^(v>>>16),0x7feb352d);v=Math.imul(v^(v>>>15),0x846ca68b)
 return ((v^(v>>>16))>>>0)/4294967296
}
function plant(kind,seed){
 let index=0
 const rand=()=>randomAt(seed,index++,49)
 const verts=[],colors=[]
 function tri(a,b,c,color,shade=1){
  const rgb=new T.Color(color)
  for(const p of [a,b,c]){
   verts.push(...p)
   const tint=shade*(.38+.62*min(1,max(0,p.y)*2.7))
   colors.push(rgb.r*tint,rgb.g*tint,rgb.b*tint)
  }
 }
 function stem(a,b,r,s,color,sides=5){
  const axis=b.clone().sub(a).normalize()
  const u=new V().crossVectors(axis,new V(1,0,.1)).normalize(),v=new V().crossVectors(u,axis)
  function dir(j){return u.clone().multiplyScalar(cos(j*TAU/sides)).addScaledVector(v,sin(j*TAU/sides))}
  for(let j=0;j<sides;j++){
   const k=dir(j),l=dir(j+1),A=a.clone().addScaledVector(k,r),B=a.clone().addScaledVector(l,r),C=b.clone().addScaledVector(k,s),D=b.clone().addScaledVector(l,s)
   tri(A,B,C,color);tri(C,B,D,color)
  }
 }
 function leaf(base,angle,rise,reach,width,color,bend){
  const side=new V(-sin(angle),0,cos(angle)),out=new V(cos(angle),0,sin(angle))
  if(kind==='grass'){
   // A narrow tapered blade curves outward and folds under its own weight.
   let l=base,r=base
   const twist=rand()-.5
   for(let j=1;j<=4;j++){
    const t=j/4
    const center=base.clone().addScaledVector(out,reach*t*t).addScaledVector(side,twist*t*t*.11)
    center.y+=rise*t+bend*3*t*(1-t)
    const w=width*(1-t*t)
    const left=center.clone().addScaledVector(side,w)
    const right=center.clone().addScaledVector(side,-w)
    if(j>1)tri(l,left,r,color,.88+.15*t)
    if(j<4)tri(r,left,right,color,.86+.18*t)
    l=left;r=right
   }
   return
  }
  const shrub=kind!=='yucca'
  if(shrub){width*=.24+.25*rand();reach*=.64+.47*rand()}
  const mid=base.clone().addScaledVector(out,reach*.38);mid.y+=rise*.63+bend
  const tip=base.clone().addScaledVector(out,reach);tip.y+=rise
  let a=mid.clone().addScaledVector(side,width),b=mid.clone().addScaledVector(side,-width)
  mid.y+=width*.44
  tri(base,a,mid,color);tri(base,mid,b,color,.74);if(shrub){
   const curve=mid.clone().lerp(tip,.63)
   curve.y+=bend*.52
   const left=curve.clone().addScaledVector(side,width*.53)
   const right=curve.clone().addScaledVector(side,-width*.53)
   tip.y-=bend*.38
   tri(a,left,mid,color);tri(mid,right,b,color,.82)
   tri(mid,left,tip,color,1.08);tri(mid,tip,right,color,.86)
  }else{
   tri(mid,a,tip,color,1.15);tri(mid,tip,b,color,.87)
  }
 }
 if(kind==='grass'||kind==='yucca'){
  const yucca=kind==='yucca'
  const blades=yucca?53:46+floor(rand()*46)
  const spread=yucca?1:.5+rand()*.95
  const lean=yucca?0:(rand()-.5)*.8
  for(let i=0;i<blades;i++){
   const a=i*2.39996+rand()*.16,k=rand(),r=yucca?.065:k*.21*spread
   const color=yucca?(k>.78?0xb78a45:rand()<.5?0x7b863f:0x9ca665):(rand()<.45?0xd8bd84:rand()<.6?0xb99a62:0x8f7a55)
   leaf(new V(r*cos(a),-.03,r*sin(a)),a+lean,(1-k)*(yucca?.88:.38)+rand()*.15+.04,k*(yucca?.65:spread*(.18+.29*rand())),yucca?.034:.0026+.0026*rand(),color,k*.135)
  }
  if(!yucca){
   // Loose straw and short shoots fringe the taller crown.
   for(let j=0;j<26;j++){
    const a=rand()*TAU,r=(.12+.31*rand())*spread
    leaf(new V(r*cos(a),-.014,r*sin(a)),a+rand()-.5,.04+.08*rand(),.04+.15*rand(),.003,0xb79157,.03)
   }
  }
  if(yucca&&seed%2){
   stem(new V(),new V(.06,1.45,.02),.019,.009,0x96632d)
   for(let j=0;j<21;j++)leaf(new V(.05,1+j*.021,.02),j*2.4,.09,.08+rand()*.09,.021,0xe2c285,.03)
  }
 }else{
  const bare=kind==='snag'
  for(let i=0;i<(bare?5:12);i++){
   const a=rand()*TAU,r=.19+rand()*.36
   const start=new V(0,-.055,0),joint=new V(r*cos(a)*.5,.18+rand()*.19,r*sin(a)*.5)
   const end=new V(r*cos(a),joint.y+.035+rand()*.25,r*sin(a))
   if(!bare)for(let k=0;k<16;k++){
    const th=k*2.4+a
    leaf(joint.clone().lerp(end,rand()),th,rand()*.17,.08+rand()*.17,.045,k%2?0x92975a:0x70723b,.036)
   }
   stem(start,joint,bare?.052:.021,.015,0x755137)
   stem(joint,end,.016,.006,0x92704a)
   for(let j=0;j<3;j++){
    const th=a+rand()*3-1.5
    const tip=end.clone().add(new V(cos(th)*.16,rand()*.24,sin(th)*.16))
    stem(end,tip,.008,.002,0xb39767,3)
    if(!bare)for(let k=0;k<14;k++){
     const origin=end.clone().lerp(tip,rand())
     const c=rand()<.35?0xbdae65:rand()<.5?0x747c47:0x8d995d
     leaf(origin,rand()*TAU,rand()*.135,.065+rand()*.108,.04,c,.014)
    }
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
 return g
}
function rock(seed){
 // Weld the sphere first so normals stay smooth across shared edges.
 const ball=new T.IcosahedronGeometry(1,seed<10?1:seed<20?2:5);ball.deleteAttribute('uv');ball.deleteAttribute('normal')
 const g=mergeVertices(ball),p=g.attributes.position,v=new V()
 // Chop with a few random planes for broken faces, then roughen them.
 const cuts=Array.from({length:15},(_,k)=>({
  n:new V(randomAt(seed,k,1)-.5,(randomAt(seed,k,2)-.5)*.9,randomAt(seed,k,3)-.5).normalize(),d:.5+.32*randomAt(seed,k,4)}))
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i)
  for(const {n,d} of cuts){const over=v.dot(n)-d;if(over>0)v.addScaledVector(n,-.9*over)}
  const {x,y,z}=v
  const r=1+.05*sin(4*x+seed)*cos(5*z+2*y)+.028*sin(13*x+7*y+seed)*sin(11*z-5*y)+.014*sin(29*y+17*x)*sin(23*z+seed)
  p.setXYZ(i,x*r+y*.14,y*r*.66,z*r*.8)
 }
 g.computeVertexNormals()
 return g
}
export function desertFlora(scene,height,n,biome,shoulder,channel=()=>0,rockMap,surface=height){
 const drainage=catchment(height)
 const path={value:null},trackOrigin={value:null},span={value:0},vehicle={value:new T.Vector4()},wind={value:0},gust={value:new T.Vector2()},dummy=new T.Object3D(),color=new T.Color(),groups=[]
 const foliage=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.93,vertexColors:true})
 foliage.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{windTime:wind,gust,path,trackOrigin,span,vehicle})
  // Thin straw transmits warm light most strongly when viewed toward the sun.
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
  #if NUM_DIR_LIGHTS > 0
   float forwardLight=max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction));
   outgoingLight+=diffuseColor.rgb*directionalLights[0].color*vec3(.16,.15,.095)*pow(forwardLight,5.);
  #endif
  #include <opaque_fragment>
  `)
  shader.vertexShader='uniform vec2 gust;uniform float windTime,span;uniform sampler2D path;uniform vec2 trackOrigin;uniform vec4 vehicle;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  vec2 root=instanceMatrix[3].xz,uvMark=(root-trackOrigin)/span+.5;
  float pressure=0.;
  if(all(lessThan(abs(uvMark-.5),vec2(.495))))pressure=texture2D(path,uvMark).b;
  vec2 delta=root-vehicle.xy;
  vec2 local=mat2(cos(vehicle.z),sin(vehicle.z),-sin(vehicle.z),cos(vehicle.z))*delta;
  float under=1.-smoothstep(.85,1.3,max(abs(local.x),abs(local.y)*.45));
  float bend=max(smoothstep(.04,.44,pressure),under*vehicle.w);
  transformed.y*=1.-bend*.89;
  transformed.x+=.28*bend*max(0.,position.y);
  float phase=instanceMatrix[3].x*.47+instanceMatrix[3].z*.22-windTime*1.6;
  // Convert the shared world wind into each randomly rotated plant frame.
  vec3 flow=vec3(gust.x,0.,gust.y);
  vec2 lean=vec2(dot(flow,normalize(instanceMatrix[0].xyz)),dot(flow,normalize(instanceMatrix[2].xyz)));
  transformed.xz+=lean*max(0.,position.y)*(1.-bend)*(.029+.013*sin(phase)+.007*sin(phase*2.86));
  `)
 }
 const lava=new T.Color(0x474346),clod=new T.Color(0xd8c6a4)
 const stone=new T.MeshStandardMaterial({roughness:1})
 const rockTexture={value:rockMap}
 stone.onBeforeCompile=shader=>{
  shader.uniforms.rockTexture=rockTexture
  shader.vertexShader='varying vec3 rockCoord,rockFace;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrockCoord=position;rockFace=normal;')
  shader.fragmentShader='uniform sampler2D rockTexture;varying vec3 rockCoord,rockFace;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 q=rockCoord*vec3(9.,19.,8.);
   float seam=sin(q.y+1.4*sin(q.x)+.8*sin(q.z));
   vec3 cell=floor(rockCoord*85.);
   float grit=fract(sin(dot(cell,vec3(12.99,78.23,31.8)))*43758.54);
   float nearDetail=1.-smoothstep(.007,.03,length(fwidth(rockCoord)));
   diffuseColor.rgb*=.95+.05*seam+.2*(grit-.5)*nearDetail;
   vec3 side=pow(abs(rockFace),vec3(4.));side/=dot(side,vec3(1.));
   vec3 skin=texture2D(rockTexture,rockCoord.yz*.83).rgb*side.x+texture2D(rockTexture,rockCoord.xz*.83).rgb*side.y+texture2D(rockTexture,rockCoord.xy*.83).rgb*side.z;
   diffuseColor.rgb*=pow(skin/.24,vec3(1.45));
   // Blown sand rests on the flat tops and packs around the base.
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.31,.18),.22*smoothstep(.55,.95,rockFace.y)*smoothstep(.2,.32,skin.g)+.4*(1.-smoothstep(-.25,.12,rockCoord.y)));
  `)
 }
 function scatter(kind,spacing,radius,variants,scale,prob,seed){
  const rocky=kind==='stone',tiny=spacing<.3
  const capacity=Math.ceil((radius*2/spacing+3)**2/variants*.72)
  const meshes=Array.from({length:variants},(_,i)=>{
   const m=new T.InstancedMesh(rocky?rock(seed+i):plant(kind,seed+i),rocky?stone:foliage,capacity)
   m.userData.footprint=rocky?1.57:kind==='grass'?.43:.83
   m.userData.rock=rocky
   // The smallest stones end before the coarse shadow map takes over.
   if(radius>30)m.layers.enable(farLayer)
   m.frustumCulled=false;m.castShadow=true;m.receiveShadow=true;m.count=0;scene.add(m);return m
  })
  let lastX,lastZ
  groups.push((px,pz)=>{
   const step=max(2,radius*.075),cx=Math.round(px/step)*step,cz=Math.round(pz/step)*step
   if(cx===lastX&&cz===lastZ)return
   lastX=cx;lastZ=cz
   for(const m of meshes)m.count=0
   for(let i=floor((cx-radius)/spacing);i<=(cx+radius)/spacing;i++)for(let j=floor((cz-radius)/spacing);j<=(cz+radius)/spacing;j++){
    const hash=k=>randomAt(i,j,seed*31+k)
    const x=(i+hash(0))*spacing,z=(j+hash(1))*spacing
    const dist=Math.hypot(x-cx,z-cz)
    if(dist>radius||tiny&&hash(2)>prob)continue
    const verge=Math.abs(shoulder(x,z))
    if(verge<4.6&&(!rocky||spacing>1||hash(8)>.06))continue
    const density=kind==='grass'
     ?n((x+.42*z)/24,(z-.42*x)/8)*.72+n(x/4,z/5)*.28
     :n(x/19+7,z/13)*.61+n(x/4,z/5)*.39
    const b=biome(x,z)
    // Mobile sand buries larger fragments. Exposed stones follow gravel
    // pockets and banks instead of appearing as dots across open dunes.
    const dune=1-T.MathUtils.smoothstep(Math.abs(b-1),.18,.88)
    const pocket=T.MathUtils.smoothstep(density,.32,.76)
    const stoneCover=1.35*channel(x,z)+(verge<6.4?.1+.95*pocket*pocket:.062+1.06*pocket)*(1-.91*dune)
    const basalt=T.MathUtils.smoothstep(b,2.85,3.65)
    const pan=(tiny?.88:1)*(1-T.MathUtils.smoothstep(b,.42,.68))
    const cover=rocky?stoneCover*(1+.65*basalt)*(1-pan):suitability(kind,b,drainage.sample(x,z),density)
    const colony=rocky?1:(.14+1.15*pocket)*(1-.9*dune)
    if(hash(2)>=prob*cover*colony)continue
    const m=meshes[floor(hash(3)*variants)]
    if(m.count>=capacity)continue
    const size=scale*(rocky&&spacing>1?1+.42*basalt:1)*(rocky?.3+hash(4)**4*1.5:.44+hash(4)**2*1.04)*min(1,(radius-dist)/(radius*.24))
    const y=(tiny?surface:height)(x,z)
    if(!rocky||spacing>1){
     const grade=Math.hypot(height(x+1,z)-y,height(x,z+1)-y)
     if(grade>(rocky?.56:.4))continue
    }
    dummy.position.set(x,y-size*(tiny?.1+.3*hash(11):rocky?.32+.36*hash(11):.029),z)
    dummy.rotation.set(rocky?hash(6)*.5:.02,TAU*hash(5),rocky?.26*hash(7):.35*(hash(6)-.42))
    dummy.scale.set(size*(.76+.48*hash(12)),size*(.68+hash(8)*.68),size)
    dummy.updateMatrix()
    if(rocky)color.set(hash(9)<.33?0xc6a688:0x987860).lerp(lava,basalt).lerp(clod,tiny?1-T.MathUtils.smoothstep(b,.42,.68):0).multiplyScalar(.73+hash(6)*.47)
    else color.set(0xffffff).lerp(new T.Color(0xf3b670),hash(9)*.74).multiplyScalar(.67+hash(6)*.65)
    m.setColorAt(m.count,color);m.setMatrixAt(m.count++,dummy.matrix)
   }
   for(const m of meshes){
    m.instanceMatrix.needsUpdate=true
    if(m.instanceColor)m.instanceColor.needsUpdate=true
   }
  })
 }
 scatter('stone',.2,19,3,.024,.8,5)
 scatter('stone',.53,30,4,.082,.64,10)
 scatter('stone',2.45,99,3,.32,.49,20)
 scatter('stone',10,195,3,.78,.32,30)
 scatter('grass',.91,70,16,.98,.79,40)
 scatter('yucca',6.3,101,2,1.14,.39,61)
 scatter('sage',4.6,90,3,1.04,.34,70)
 scatter('snag',10,118,2,2.55,.56,82)
 return (x,z,now,tracks,body,air)=>{
  drainage.prune(x,z)
  path.value=tracks.texture;trackOrigin.value=tracks.center;span.value=tracks.span
  vehicle.value.set(x,z,body.yaw,Math.max(0,1-Math.max(0,body.y-height(x,z))*1.6))
  if(air)gust.value.copy(air)
  wind.value=now*.001;for(const refresh of groups)refresh(x,z)}
}
