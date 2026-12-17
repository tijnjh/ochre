import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import fs from 'node:fs'
const src=fs.readFileSync('fastback.js','utf8')
const model=src.slice(src.indexOf('const car=new'),src.indexOf('let dustTex='))
const car=new Function('T','RoundedBoxGeometry',`
const s=new T.Scene,V=T.Vector3,{cos,sin,PI,min,max,abs}=Math,sm=x=>{x=max(0,min(1,x));return x*x*(3-2*x)},surface=()=>null,oxide=null,pits=null
${model}
return {car,iron,steel,glass,red,rubber,wheels}
`)(T,RoundedBoxGeometry)
car.car.updateMatrixWorld()
let data={}
car.car.traverse(o=>{
 if(!o.isMesh)return
 let name=Object.keys(car).find(k=>car[k]===o.material)||(o.material.isMeshBasicMaterial?'headlight':'black')
 if(car.wheels.includes(o.parent))name='Wheel'+car.wheels.indexOf(o.parent)+'_'+name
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
