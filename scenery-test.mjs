import assert from 'node:assert/strict'
import * as T from 'three'
import {ruins} from './ruins.mjs'
import {spray} from './spray.mjs'
import {vehicle} from './suspension.mjs'
import {height as h,route,shoulder} from './terrain/index.mjs'
import {noise as n} from './noise.mjs'
const scene=new T.Scene(),vapor=new T.Texture(),iron=new T.MeshStandardMaterial()
const update=ruins(scene,h,route,n,vapor)
for(let j=-5;j<=6;j++){
 const z=j*340-110,x=route(z,0)
 assert(Math.abs(shoulder(x,z))<.001)
 update(x,z)
 for(const mesh of scene.children){
  if(mesh.isInstancedMesh){
   assert(mesh.count<mesh.instanceMatrix.count)
   assert(mesh.instanceMatrix.array.subarray(0,mesh.count*16).every(Number.isFinite))
  }
  assert.equal(mesh.name,"Talus")
 }
}
assert.equal(scene.children.length,3)
const packed=vehicle(()=>0,0,()=>.8)
packed.advance(.1,1,0)
packed.advance(.1,1,0)
assert(packed.tires.some(t=>t.compaction===.8))
const car=new T.Group(),body=vehicle(()=>0),dust=Array.from({length:192},()=>Object.assign(new T.Sprite(),{life:0}))
const sprayStart=scene.children.length
const plumeStep=spray(scene,body,()=>0,dust,{dust:{value:0},tint:{value:new T.Color()}},vapor,car)
const tick=()=>plumeStep(1/60,.8,new T.Color(0xe1bf90),new T.Vector3(0,1,0),new T.Vector3(0,3,7),1)
for(let i=0;i<30;i++)tick()
const smoke=scene.children.slice(sprayStart).filter(o=>o.isSprite&&o.visible&&o.material.opacity>0)
assert(smoke.length>0)
assert(smoke.every(o=>o.position.z>2.4))
for(let i=0;i<240;i++){body.advance(1/60,1,.1);tick()}
assert(dust.some(o=>o.visible))
assert(dust.every(o=>!o.visible||Number.isFinite(o.position.y+o.material.opacity)))
const sprayFans=scene.children.filter(o=>o.isSprite&&o.velocity)
assert(sprayFans.some(o=>o.visible&&o.material.opacity>0))
for(const tire of body.tires)tire.touch=false
for(let i=0;i<45;i++)tick()
assert(sprayFans.every(o=>!o.visible))
body.v=0
for(let i=0;i<360;i++)tick()
assert(dust.every(o=>!o.visible))
console.log('Route placement, streamed rocks and dust passed')
// A shallow apron ending in a steep cliff. All fragments must sit in
// the apron and penetrate the surface, even on the opposite hillside.
for(const sign of [-1,1]){
 const slope=x=>sign*x*.24+Math.max(0,sign*x-80)*1.6
 const area=new T.Scene()
 ruins(area,slope,()=>0,n,vapor)(0,0)
 let total=0
 const matrix=new T.Matrix4(),point=new T.Vector3()
 for(const mesh of area.children.filter(o=>o.name==='Talus')){
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix)
   assert(sign*point.x<80)
   assert(point.y<slope(point.x))
   assert(point.y>slope(point.x)-.5)
   total++
  }
 }
 assert(total>0)
}
console.log('Cliff placement passed')
import {grounding} from './grounding.mjs'
import {salvage} from './salvage.mjs'
const props=new T.Scene()
const rock=new T.InstancedMesh(new T.BoxGeometry(),iron,1)
rock.userData.footprint=1.5;rock.userData.rock=true
rock.setMatrixAt(0,new T.Matrix4().makeTranslation(3,0,-2))
props.add(rock)
const shade=grounding(props)
const contact=(dx=0,dz=0,channel=0)=>{
 const {data,width}=shade.map.image
 return data[2*((width/2+(-2+dz-shade.origin.y)*8)*width+width/2+(3+dx-shade.origin.x)*8)+channel]
}
shade.update(0,0)
const first=contact()
assert(first>100)
const lee=contact(2,.5,1)
assert(lee>100)
assert.equal(contact(-2,-.5,1),0)
assert.equal(contact(2,.5),0)
shade.update(12,-6)
assert.equal(contact(),first)
assert.equal(contact(2,.5,1),lee)
shade.update(200,100)
assert(!shade.map.image.data.some(Boolean))
const base=new T.BoxGeometry(2,1.5,5)
const original=base.attributes.position.array.slice()
const shells=salvage(base,iron,vapor)
assert.deepEqual(base.attributes.position.array,original)
assert.notDeepEqual(shells[0][0].attributes.position.array,shells[2][0].attributes.position.array)
console.log('Contact alignment and wreck variants passed')

import {groundDust} from './wind.mjs'
const airScene=new T.Scene()
const drift=groundDust(airScene,(x,z)=>x*.1-z*.05,vapor)
const breeze=new T.Vector2(14,3),sunset=new T.Vector3(0,.1,-1).normalize()
drift(0,0,breeze,sunset,1,1,0)
const visible=airScene.children.filter(p=>p.visible)
assert(visible.length>0)
for(const sheet of visible){
 const {x,y,z}=sheet.position
 assert(Math.abs(y-(x*.1-z*.05+.65))<1e-6)
 assert(sheet.material.opacity>0&&sheet.material.opacity<1)
}
for(const [day,storm] of [[0,0],[1,1]]){
 drift(0,0,breeze,sunset,day,0,storm)
 assert(airScene.children.every(p=>!p.visible))
}

import {cascades} from './spray.mjs'
const desertScene=new T.Scene()
const spill=cascades(desertScene,x=>-.4*x,vapor)
const tire={touch:true,sink:.03,groundNormalY:.93,hitX:0,hitZ:0,ground:0}
const downhill={v:14,tires:[tire]}
const stepSand=()=>spill(1/60,downhill,new T.Color(),1)
for(let i=0;i<30;i++)stepSand()
assert(desertScene.children.some(o=>o.isSprite&&o.visible&&o.position.x>.4&&o.position.y<0))
tire.touch=false
for(let i=0;i<135;i++)stepSand()
assert(!desertScene.children.some(o=>o.isSprite&&o.visible))
