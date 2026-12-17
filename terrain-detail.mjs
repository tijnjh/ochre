import * as T from 'three'
import {catchment} from './habitat.mjs'

// Preserve the coarse triangle edges exactly where high resolution tiles meet
// the horizon mesh. Rainfall is routed on the original, uneroded terrain.
export function detailTerrain(height,noise,shoulder){
 const basin=catchment(height)
 return (mesh,fine)=>{
  if(!!mesh.userData.coarse===fine)return
  if(!fine){
   mesh.geometry.dispose()
   mesh.geometry=mesh.userData.coarse
   delete mesh.userData.coarse
   return
  }
  const base=mesh.userData.coarse=mesh.geometry,N=144
  const g=new T.PlaneGeometry(160,160,N,N)
  g.rotateX(-Math.PI/2)
  const p=g.attributes.position
  const attrs=['uv','color','aeolian','riverBed','routeData']
  for(const name of attrs){
   const size=base.attributes[name].itemSize
   g.setAttribute(name,new T.BufferAttribute(new Float32Array(p.count*size),size))
  }
  basin.prune(mesh.position.x,mesh.position.z)
  for(let k=0;k<p.count;k++){
   const i=k%(N+1),j=Math.floor(k/(N+1)),a=Math.min(47,Math.floor(i/3)),b=Math.min(47,Math.floor(j/3))
   const u=i/3-a,v=j/3-b,l=b*49+a
   const x=p.getX(k)+mesh.position.x,z=p.getZ(k)+mesh.position.z
   const sample=(attr,c)=>{
    const get=q=>attr.getComponent(l+q,c)
    return u+v<=1?get(0)*(1-u-v)+get(1)*u+get(49)*v:get(50)*(u+v-1)+get(1)*(1-v)+get(49)*(1-u)
   }
   for(const name of attrs){
    const target=g.attributes[name]
    for(let c=0;c<target.itemSize;c++)target.setComponent(k,c,sample(base.attributes[name],c))
   }
   const water=basin.sample(x,z)
   const edge=Math.min(1,i/5,j/5,(N-i)/5,(N-j)/5)
   const depth=Math.min(.085,Math.max(0,water.runoff-2.7)*.036)*Math.min(1,water.grade*7)
   const relief=(noise(x*.82,z*.89)-.5)*.064-depth
   p.setY(k,sample(base.attributes.position,1)+edge*relief*(.15+.85*T.MathUtils.smoothstep(Math.abs(shoulder(x,z)),3,7)))
  }
  g.computeVertexNormals()
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
   if(i&&j&&i<N&&j<N)continue
   const index=Math.round(j/3)*49+Math.round(i/3)
   g.attributes.normal.copyAt(j*(N+1)+i,base.attributes.normal,index)
  }
  mesh.geometry=g
 }
}
