import * as T from 'three'
import assert from 'node:assert/strict'
import {detailTerrain} from './terrain/detail.mjs'
const hill=(x,z)=>x*.13-z*.06
const refine=detailTerrain(hill,()=>.9,()=>12)
const base=new T.PlaneGeometry(160,160,48,48)
base.rotateX(-Math.PI/2)
const p=base.attributes.position
for(let i=0;i<p.count;i++)p.setY(i,hill(p.getX(i),p.getZ(i)))
for(const key of ['color','routeData','aeolian','riverBed']){
 const size=key==='color'?3:1
 base.setAttribute(key,new T.BufferAttribute(new Float32Array(p.count*size).fill(.25),size))
}
const mesh=new T.Mesh(base)
mesh.position.set(160,0,-320)
for(let i=0;i<p.count;i++){
 base.attributes.uv.setXY(i,p.getX(i)+mesh.position.x,p.getZ(i)+mesh.position.z)
}
refine(mesh,true)
const fine=mesh.geometry.attributes.position
assert.equal(fine.count,145**2)
let displaced=0
for(let i=0;i<fine.count;i++){
 // The sand texture must stay continuous across levels of detail.
 const uv=mesh.geometry.attributes.uv
 const miss=Math.hypot(uv.getX(i)-fine.getX(i)-mesh.position.x,uv.getY(i)-fine.getZ(i)-mesh.position.z)
 assert(miss<.0001,`Sand texture lookup missed the ground position by ${miss} m`)
 const error=Math.abs(fine.getY(i)-hill(fine.getX(i),fine.getZ(i)))
 if(i%145===0||i%145===144||i<145||i>=144*145)assert(error<.00001)
 if(error>.005)displaced++
}
assert(displaced>10000)
assert(mesh.geometry.attributes.color.array.every(x=>x===.25))
refine(mesh,false)
assert.equal(mesh.geometry,base)
console.log('Terrain displacement, tile borders and level of detail passed')
