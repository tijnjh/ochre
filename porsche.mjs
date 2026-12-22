import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {deformRubber,wheelRadius} from './tire.mjs'
import glb from './porsche.glb'

// The model by Karol Miklas is credited in CREDITS.md. Its nose points along
// +z and the game drives toward -z. Turn it, centre it between the axles and
// match its tyres to the game's wheel radius.
const scale=wheelRadius/.359, axleMiddle=.312, lift=.02
// Front left, rear left, front right and rear right.
const tyres={Object_89:0,Object_118:1,Object_12:2,Object_9:3}
const rims={Object_88:0,Object_117:1,Object_11:2,Object_8:3,Object_120:0}

// The car lives in the American desert, so it wears an old blue and yellow
// plate instead of the model's German one. The model reads its image from the bottom up.
function reissue(plate){
 const copy=document.createElement('canvas')
 copy.width=1024;copy.height=512
 const pen=copy.getContext('2d')
 pen.translate(0,512);pen.scale(1,-1)
 pen.fillStyle='#2b4a9c';pen.fillRect(0,0,1024,512)
 const stamp=(words,x,y,height,width)=>{
  pen.font=`700 ${height}px "Arial Narrow","Liberation Sans Narrow",Arial,"Liberation Sans",sans-serif`
  pen.textAlign='center';pen.textBaseline='alphabetic'
  pen.save();pen.translate(x,y);pen.scale(width/pen.measureText(words).width,1)
  // Pressed letters: a dark edge below, the worn paint on top.
  pen.fillStyle='#101a38';pen.fillText(words,3,6)
  pen.fillStyle='#f0bd35';pen.fillText(words,0,0);pen.restore()
 }
 pen.strokeStyle='#f0bd35';pen.lineWidth=7;pen.beginPath();pen.roundRect(34,44,956,424,34);pen.stroke()
 stamp('CALIFORNIA',512,142,92,470)
 stamp('617 KRV',512,414,300,840)
 for(const [x,colour] of [[84,'#b7452c'],[828,'#cfd0c6']]){pen.fillStyle=colour;pen.fillRect(x,68,112,66)}
 for(const x of [230,794])for(const y of [62,452]){pen.fillStyle='#77787a';pen.beginPath();pen.arc(x,y,13,0,7);pen.fill()}
 const texture=new T.CanvasTexture(copy)
 texture.colorSpace=plate.colorSpace;texture.flipY=plate.flipY;texture.anisotropy=8
 return texture
}
// From the wide European format to twelve by six inches.
const american=new T.Matrix4().makeScale(.49,.94,1)

export async function porsche(car,wheels,bodywork,tirePlanes,tireSlip){
 const {scene}=await new GLTFLoader().parseAsync(glb.buffer,'')
 scene.updateMatrixWorld(true)
 scene.traverse(o=>{if(o.material?.name==='plate'&&!o.material.userData.reissued){o.material.map=reissue(o.material.map);o.material.userData.reissued=true}})
 const intoCar=new T.Matrix4().makeScale(-scale,scale,-scale).setPosition(0,lift,axleMiddle*scale)
 // The model stands with its front wheels turned. Straighten each wheel
 // about its own axle, which is local x.
 const hubs=Object.keys(tyres).map(name=>{
  const tyre=scene.getObjectByName(name)
  tyre.geometry.computeBoundingBox()
  const centre=tyre.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(tyre.matrixWorld)
  const axle=new T.Vector3(1,0,0).transformDirection(tyre.matrixWorld)
  if(axle.x<0)axle.negate()
  const straight=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(axle,new T.Vector3(1,0,0)))
  return new T.Matrix4().makeScale(-scale,scale,-scale).multiply(straight).multiply(new T.Matrix4().makeTranslation(-centre.x,-centre.y,-centre.z))
 })
 const batches=new Map()
 scene.traverse(o=>{
  // The coat repeats every painted panel as a second transparent shell, and
  // the rear heater's filaments are too fine to resolve.
  if(!o.isMesh||o.material.name==='coat'||o.name==='Object_91')return
  const wheel=tyres[o.name]??rims[o.name]
  const matrix=(wheel===undefined?intoCar:hubs[wheel]).clone().multiply(o.matrixWorld)
  if(o.material.name==='plate')matrix.multiply(american)
  const g=plain(o.geometry).applyMatrix4(matrix)
  if(matrix.determinant()<0)for(let i=0,a=g.index.array;i<a.length;i+=3)[a[i],a[i+1]]=[a[i+1],a[i]]
  const key=o.material.name+'/'+(wheel??'body')
  if(!batches.has(key))batches.set(key,{material:o.material,wheel,parts:[]})
  batches.get(key).parts.push(g)
 })
 const finished=new Map()
 for(const {material,wheel,parts} of batches.values()){
  if(!finished.has(material))finished.set(material,bodywork.apply(material))
  const mesh=new T.Mesh(mergeGeometries(parts),finished.get(material))
  // Tells the rim which of its faces look in under the car.
  if(material.name==='930_rim')mesh.geometry.setAttribute('outward',new T.BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count).fill(wheel>1?1:-1),1))
  mesh.name=material.name
  mesh.receiveShadow=true
  mesh.castShadow=!mesh.material.transparent
  if(material.name==='930_tire')rubber(mesh,tirePlanes[wheel],tireSlip[wheel])
  ;(wheel===undefined?car:wheels[wheel]).add(mesh)
 }
 crew(car)
}

// A head, 24 cm tall, lofted between its profile, the back of the skull and
// its width. Heights run from the chin at -1 to the crown at 1.
function head(){
 const curve=points=>y=>{
  let i=1;while(i<points.length-1&&y>points[i][0])i++
  const [a,from]=points[i-1],[b,to]=points[i]
  return from+(to-from)*T.MathUtils.smoothstep(y,a,b)
 }
 const face=curve([[-1,.018],[-.92,.064],[-.78,.082],[-.67,.074],[-.58,.082],[-.52,.079],[-.46,.084],[-.32,.083],[-.02,.081],[.1,.09],[.38,.091],[.62,.077],[.82,.05],[1,0]])
 const skull=curve([[-1,.004],[-.7,.046],[-.35,.074],[.05,.1],[.42,.101],[.72,.077],[.9,.045],[1,0]])
 const breadth=curve([[-1,.018],[-.88,.04],[-.62,.057],[-.3,.067],[.05,.074],[.42,.077],[.72,.061],[.9,.036],[1,0]])
 const g=new T.SphereGeometry(1,72,64),p=g.attributes.position,tones=[]
 const near=(v,at,width)=>Math.exp(-(((v-at)/width)**2))
 for(let i=0;i<p.count;i++){
  const y=p.getY(i),round=Math.hypot(p.getX(i),p.getZ(i))||1,across=p.getX(i)/round,forward=-p.getZ(i)/round
  const x=breadth(y)*Math.sign(across)*Math.abs(across)**.86
  let depth=forward>0?face(y)*forward**.8:-skull(y)*(-forward)**.8
  if(forward>0){
   depth+=near(x,0,.012)*.025*T.MathUtils.smoothstep(-y,-.06,.27)*(1-T.MathUtils.smoothstep(-y,.29,.38))
   depth-=.009*(near(x,.032,.016)+near(x,-.032,.016))*near(y,-.02,.1)
  }
  p.setXYZ(i,x,y*.119,-depth)
  const hairline=.4-.5*Math.max(0,.35-forward)
  const hair=T.MathUtils.smoothstep(y,hairline-.05,hairline+.04)*(forward<-.15||y>-.05?1:0)*(y>-.62?1:0)
  const brow=forward>.3?near(y,.1,.035)*near(Math.abs(x),.034,.018):0
  const lips=forward>.6?near(y,-.53,.05)*near(x,0,.022)*.5:0
  const tone=new T.Color(.42,.235,.16).multiplyScalar(1-.16*T.MathUtils.smoothstep(-y,.35,.6))
  tone.lerp(new T.Color(.3,.1,.08),lips).lerp(new T.Color(.055,.036,.024),Math.max(hair,.8*brow))
  tones.push(tone.r,tone.g,tone.b)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(tones,3))
 g.computeVertexNormals()
 return g
}

// Someone has to drive, and someone has to read the road book.
function crew(car){
 const figure=new T.Group()
 figure.name='crew'
 figure.add(person(-.36,0x8b97a3,true),person(.36,0x6d2f26,false))
 car.add(figure)
}

function person(seat,cotton,driving){
 const figure=new T.Group()
 const skin=new T.MeshStandardMaterial({color:new T.Color(.4,.225,.155),roughness:.6}),shirt=new T.MeshStandardMaterial({color:cotton,roughness:.95})
 const add=(geometry,material,x,y,z,sx=1,sy=1,sz=1)=>{
  const mesh=new T.Mesh(geometry,material)
  mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.receiveShadow=true
  figure.add(mesh);return mesh
 }
 const limb=(a,b,material,width)=>add(new T.CapsuleGeometry(width,a.distanceTo(b),6,14),material,...a.clone().add(b).multiplyScalar(.5)).quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize())
 const at=(x,y,z)=>new T.Vector3(x,y,z)
 add(head(),new T.MeshStandardMaterial({vertexColors:true,roughness:.62}),0,1.035,-.005)
 const ball=new T.SphereGeometry(.1,18,14),frame=new T.MeshStandardMaterial({color:0x15120f,roughness:.25})
 for(const side of [-1,1]){
  add(ball,skin,side*.077,1.025,.012,.1,.3,.17)
  // Sunglasses: two lenses and the arms that hold them.
  add(ball,frame,side*.031,1.03,-.09,.25,.21,.06).rotation.y=side*-.22
  limb(at(side*.056,1.036,-.086),at(side*.08,1.034,.006),frame,.0025)
 }
 limb(at(0,.86,.045),at(0,.96,.02),skin,.052)
 add(new T.CapsuleGeometry(.14,.28,10,24),shirt,0,.68,.08,1.18,1,.74).rotation.x=.16
 limb(at(-.16,.84,.05),at(.16,.84,.05),shirt,.062)
 if(!driving){
  // A sun-bleached cap, and the road book held up to the light.
  const cap=new T.MeshStandardMaterial({color:0xb9b2a0,roughness:.95})
  add(new T.SphereGeometry(.1,24,12,0,Math.PI*2,0,Math.PI/2),cap,0,1.075,.008,.88,.92,1.1)
  add(new T.CylinderGeometry(.075,.075,.006,24),cap,0,1.078,-.1,.95,1,1).rotation.x=.16
  add(new T.BoxGeometry(.3,.21,.012),new T.MeshStandardMaterial({color:0xcfcabb,roughness:.9}),0,.83,-.33).rotation.x=-.75
 }
 // Short sleeves, and both hands near the top of the wheel.
 for(const side of [-1,1]){
  const shoulder=at(side*.2,.83,.04),elbow=at(side*.27,.68,-.17),hand=at(side*.15,driving?.87:.79,driving?-.4:-.32),cuff=shoulder.clone().lerp(elbow,.75)
  limb(shoulder,cuff,shirt,.052);limb(cuff,elbow,skin,.041);limb(elbow,hand,skin,.032)
  add(ball,skin,hand.x,hand.y+.01,hand.z-.02,.4,.42,.46)
 }
 figure.position.set(seat,.255,.16)
 if(!driving)figure.rotation.y=.06
 return figure
}

// Expand quantized or interleaved attributes so that parts can be merged.
function plain(source){
 const g=new T.BufferGeometry(),count=source.attributes.position.count
 for(const [name,size] of [['position',3],['normal',3],['uv',2]]){
  const from=source.attributes[name],to=new Float32Array(count*size)
  if(from)for(let i=0;i<count;i++)for(let k=0;k<size;k++)to[i*size+k]=from.getComponent(i,k)
  g.setAttribute(name,new T.BufferAttribute(to,size))
 }
 return g.setIndex(new T.BufferAttribute(Uint32Array.from(source.index.array),1))
}

function rubber(mesh,plane,slip){
 const base=mesh.material
 mesh.material=base.clone()
 mesh.material.customProgramCacheKey=()=>base.customProgramCacheKey()
 mesh.material.onBeforeCompile=shader=>{base.onBeforeCompile(shader);deformRubber(shader,plane,slip)}
 mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
 mesh.customDepthMaterial.onBeforeCompile=shader=>deformRubber(shader,plane,slip)
}
