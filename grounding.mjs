import * as T from 'three'

// Cache short-range contact shade in world space, including objects outside
// the camera frustum. The texels stay aligned when the patch follows the car.
export function grounding(scene){
 const size=768,scale=8,span=size/scale
 const data=new Uint8Array(size*size)
 const map=new T.DataTexture(data,size,size,T.RedFormat)
 map.minFilter=map.magFilter=T.LinearFilter
 const origin=new T.Vector2(Infinity,Infinity)
 function stamp(x,z,r,opacity){
  const u=(x-origin.x)*scale+size*.5-.5,v=(z-origin.y)*scale+size*.5-.5
  const radius=Math.max(1.15,r*scale),inv=1/(radius*radius)
  if(u < -radius||v < -radius||u>=size+radius||v>=size+radius)return
  for(let j=Math.max(0,Math.ceil(v-radius));j<=Math.min(size-1,v+radius);j++){
   for(let i=Math.max(0,Math.ceil(u-radius));i<=Math.min(size-1,u+radius);i++){
    const t=Math.max(0,1-((u-i)**2+(v-j)**2)*inv),k=j*size+i
    data[k]=Math.max(data[k],opacity*t*t)
   }
  }
 }
 function update(x,z){
  const cx=Math.round(x/6)*6,cz=Math.round(z/6)*6
  if(origin.x===cx&&origin.y===cz)return
  origin.set(cx,cz);data.fill(0)
  for(const mesh of scene.children){
   if(!mesh.visible)continue
   if(mesh.name==='Salvage'){
    for(let i=-2;i<=2;i++)stamp(mesh.position.x+i*Math.sin(mesh.rotation.y),mesh.position.z+i*Math.cos(mesh.rotation.y),1.85,165)
   }
   if(!mesh.isInstancedMesh||!mesh.userData.footprint)continue
   const m=mesh.instanceMatrix.array
   for(let i=0;i<mesh.count*16;i+=16){
    const r=Math.hypot(m[i],m[i+1],m[i+2])*mesh.userData.footprint
    stamp(m[i+12],m[i+14],r,mesh.userData.rock?145:89)
   }
  }
  map.needsUpdate=true
 }
 return {map,origin,span,update}
}
