import * as T from 'three'
import {car,wheels} from './fastback.mjs'
import fs from 'node:fs'
car.updateMatrixWorld()
let data={}
car.traverse(o=>{
 if(!o.isMesh)return
 const wheel=wheels.indexOf(o.parent)
 const name=wheel<0?o.name:'Wheel'+wheel+'_'+o.name
 let m=data[name]??={verts:[],ids:[]},start=m.verts.length/3
 let g=o.geometry.clone().applyMatrix4(o.matrixWorld),p=g.attributes.position

 // Weld only within a part so touching components stay independent.
 let vertices=[],lookup=new Map(),index=[],faces=[],edges=new Map()
 for(let i=0;i<p.count;i++){
  let v=[p.getX(i),-p.getZ(i),p.getY(i)],key=v.map(x=>Math.round(x*1e5)).join(',')
  if(!lookup.has(key)){lookup.set(key,vertices.length);vertices.push(v)}
  index.push(lookup.get(key))
 }
 function edge(a,b){if(!edges.delete(b+','+a))edges.set(a+','+b,[a,b])}
 for(let i=0;i<(g.index?.count??p.count);i+=3){
  let [a,b,c]=[0,1,2].map(j=>index[g.index?g.index.getX(i+j):i+j])
  if(new Set([a,b,c]).size<3)continue
  faces.push([a,b,c]);edge(a,b);edge(b,c);edge(c,a)
 }
 if(g.type==='TubeGeometry'){
  let next=new Map(edges.values())
  while(next.size){
   let a=next.keys().next().value,loop=[]
   while(next.has(a)){loop.push(a);let b=next.get(a);next.delete(a);a=b}
   for(let j=1;j<loop.length-1;j++)faces.push([loop[0],loop[j+1],loop[j]])
  }
 }else if(edges.size){
  let n=vertices.length
  for(let i=0;i<n;i++){
   let normal=new T.Vector3().fromBufferAttribute(g.attributes.normal,index.indexOf(i))
   let [x,y,z]=vertices[i];vertices.push([x-normal.x*.006,y+normal.z*.006,z-normal.y*.006])
  }
  faces.push(...faces.map(([a,b,c])=>[c+n,b+n,a+n]))
  for(let [a,b] of edges.values())faces.push([b,a,a+n],[b,a+n,b+n])
 }
 for(let v of vertices)m.verts.push(...v)
 for(let f of faces)m.ids.push(...f.map(k=>start+k))
})
fs.writeFileSync('assembly.json',JSON.stringify(data))
