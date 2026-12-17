import fs from 'node:fs'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
let {scene}=await new GLTFLoader().parseAsync(new Uint8Array(fs.readFileSync('Ochre.glb')).buffer,'')
scene.traverse(o=>{
 if(!o.isMesh)return
 let g=o.geometry,p=g.attributes.position,m=new Map(),d=new Map()
 for(let i=0;i<g.index.count;i++){
 let key=j=>[0,1,2].map(k=>p.getComponent(g.index.getX(j),k).toFixed(5)).join(',')
 let a=key(i),b=key(i%3==2?i-2:i+1),e=[a,b].sort().join('/')
 m.set(e,(m.get(e)||0)+1);d.set(e,(d.get(e)||0)+(a<b?1:-1))
 }
 let bad=[...m].filter(([k,v])=>v!==2),rev=[...d.values()].filter(x=>x).length
 if(bad.length||rev)console.log(o.name,bad.length,rev,bad[0])
})
