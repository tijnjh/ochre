import * as T from 'three'
import {farLayer} from './far-shadow.mjs'

// Reuse a few draw calls for the entire streamed district.
export function ruins(scene,height,route,noise,stoneMap,wrecks=[]){
 const transform=new T.Object3D(),color=new T.Color(),up=new T.Vector3(0,1,0)
 // Broken cap rock has the cliff texture and darkens where it meets the soil.
 const rubble=new T.MeshStandardMaterial({map:stoneMap,roughness:1,vertexColors:true})
 const shapes=[0,1,2].map(seed=>{
  const g=new T.IcosahedronGeometry(1,1),p=g.attributes.position,tones=[]
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const r=.93+.15*Math.sin(5*x+seed*3)*Math.cos(6*z+2*y)+.09*Math.sin(8*y+seed)
   const top=Math.min(y,.55+seed*.09+.18*x-.13*z)
   p.setXYZ(i,x*r+.21*y,top*r,z*r+.15*x)
   const shade=.46+.54*T.MathUtils.smoothstep(y,-.28,.45)
   tones.push(shade,shade,shade)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  g.computeVertexNormals()
  return g
 })
 const batches=shapes.map(g=>{
  const mesh=new T.InstancedMesh(g,rubble,512)
  mesh.name='Talus';mesh.userData.rock=true;mesh.userData.footprint=1.44
  mesh.count=0;mesh.castShadow=mesh.receiveShadow=true;mesh.layers.enable(farLayer);mesh.frustumCulled=false
  scene.add(mesh);return mesh
 })
 const shells=[]
 let key=''
 function put(id,tint){
  const m=batches[id]
  if(m.count>=m.instanceMatrix.count)return
  transform.updateMatrix();m.setColorAt(m.count,color.set(tint));m.setMatrixAt(m.count++,transform.matrix)
 }
 function update(x,z){
  const a=Math.round(x/470),b=Math.round((z+110)/340),cx=Math.round(x/70),cz=Math.round(z/70)
  const next=[a,b,cx,cz].join()
  if(key!==next){
   key=next
   let shellIndex=0
   for(const shell of shells)shell.visible=false
   for(const m of batches)m.count=0
   for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
    const seed=noise(i*13+2,j*19+13)
    const Z=j*340-110+(seed-.5)*68,X=route(Z,i)
    if(Math.hypot(X-x,Z-z)>490)continue
    const side=seed>.48?1:-1
    const Y=height(X,Z)
    const floor=(u,v)=>height(X+u,Z+v)-Y
    const v=21,u=route(Z+v,i)-X-side*8,H=floor(u,v)
    if(wrecks.length&&seed>.58){
     const [g,m]=wrecks[Math.floor(seed*wrecks.length)%wrecks.length]
     let shell=shells[shellIndex++]
     if(!shell){
      shell=new T.Mesh(g,m);shell.name='Salvage';shell.castShadow=shell.receiveShadow=true;shell.layers.enable(farLayer)
      shells.push(shell);scene.add(shell)
     }
     shell.visible=true;shell.geometry=g;shell.material=m
     const angle=seed*5.7,dx=Math.sin(angle),dz=Math.cos(angle)
     const pitch=Math.atan((floor(u-dx*1.6,v-dz*1.6)-floor(u+dx*1.6,v+dz*1.6))/3.2)
     const roll=Math.atan((floor(u+dz,v-dx)-floor(u-dz,v+dx))*.5)
     shell.rotation.set(pitch+.13*side,angle,roll+.19*side,'YXZ')
     shell.position.set(X+u,Y+H-.33-.38*noise(i+2,j+4),Z+v)
    }
   }
   // Only deposit talus on a gentle shelf with a steeper face uphill.
   const normal=new T.Vector3(),spin=new T.Quaternion()
   for(let i=cx*7-23;i<=cx*7+23;i++)for(let j=cz*7-23;j<=cz*7+23;j++){
    const X=i*10+noise(i,j)*9,Z=j*10+noise(j,i)*9
    if(Math.abs(X-route(Z,Math.round(X/470)))<16)continue
    const y=height(X,Z),dx=height(X+3,Z)-y,dz=height(X,Z+3)-y
    const rise=Math.hypot(dx,dz)
    if(rise<.26||rise>1.82)continue
    const ux=dx/rise,uz=dz/rise
    if(height(X+ux*12,Z+uz*12)-y<8.6)continue
    const count=2+Math.floor(noise(i+71,j)*5)
    for(let k=0;k<count;k++){
     const along=k?noise(i+9*k,j)*7:0
     const across=k?(noise(i,j+13*k)-.5)*9:0
     const u=X-ux*along+uz*across,v=Z-uz*along-ux*across
     const q=noise(i+k,j-8),r=k?(.19+.89*q)*(1-along*.062):.68+q*1.52
     const h=height(u,v),d=Math.max(.85,r)
     const gx=(height(u+d,v)-height(u-d,v))/(2*d)
     const gz=(height(u,v+d)-height(u,v-d))/(2*d)
     if(Math.hypot(gx,gz)>.58)continue
     normal.set(-gx,1,-gz).normalize()
     const thick=r*(.53+.32*noise(i+3*k+6,j))
     transform.position.set(u,h-thick*.23,v)
     transform.quaternion.setFromUnitVectors(up,normal)
     transform.quaternion.multiply(spin.setFromAxisAngle(up,noise(i-7,j+k)*6.28))
     transform.scale.set(r*1.16,thick,r*(.58+.39*q))
     put(Math.abs(i*3+j+k)%3,q<.33?0xd4c0ac:0xf1dfc8)
    }
   }
   for(const m of batches){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
  }

 }
 return update
}
