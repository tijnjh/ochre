import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshBVH} from 'three-mesh-bvh'
import fs from 'node:fs'
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1})
const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(fs.readFileSync('fastback.glb')).buffer,'')
scene.updateMatrixWorld(true)
const parts=[],positions=[],indices=[]
scene.traverse(o=>{
 if(!o.isMesh)return
 const g=o.geometry.clone().scale(2.92,2.92,2.92)
 const offset=positions.length/3
 for(const x of g.attributes.position.array)positions.push(x)
 for(const i of g.index.array)indices.push(i+offset)
 parts.push(g)
})
const g=new T.BufferGeometry()
g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices)
const tree=new MeshBVH(g),ray=new T.Ray(),n=new T.Vector3(),result=[]
const rays=Array.from({length:64},(_,i)=>{
 const y=(i+.5)/32-1,r=Math.sqrt(1-y*y),a=i*2.39996323
 return new T.Vector3(r*Math.cos(a),y,r*Math.sin(a))
})
for(const part of parts){
 const {position,normal}=part.attributes
 for(let i=0;i<position.count;i++){
  n.fromBufferAttribute(normal,i)
  ray.origin.fromBufferAttribute(position,i).addScaledVector(n,.004)
  let blocked=0,total=0
  for(const d of rays){
   const weight=d.dot(n)
   if(weight<=0)continue
   total+=weight;ray.direction.copy(d)
   const hit=tree.raycastFirst(ray,T.DoubleSide,.001,.72)
   if(hit)blocked+=weight*(1-hit.distance/.72)**2
  }
  result.push(Math.round(255*Math.max(.18,1-.94*blocked/Math.max(.01,total))))
 }
}
fs.writeFileSync('fastback-ao.bin',new Uint8Array(result))
console.log(result.length)
