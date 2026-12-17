import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import rocks from './mats/rocks.glb'
import bushes from './mats/rooibos.glb'

export async function field(scene,height,route,shoulder,hash,iron){
 const loader=new GLTFLoader()
 const models=await Promise.all([rocks,bushes].map(bytes=>loader.parseAsync(bytes.buffer,'')))
 const patches=models.map(({scene:root},kind)=>{
  root.updateMatrixWorld(true)
  const source=root.children[kind?2:0],bounds=new T.Box3().setFromObject(source)
  const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
  center.y=bounds.min.y
  const parts=[]
  source.traverse(o=>{
   if(!o.isMesh)return
   const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld).translate(-center.x,-center.y,-center.z)
   const scale=1/Math.max(size.x,size.y,size.z)
   geometry.scale(scale,scale,scale)
   const mat=o.material
   mat.side=T.DoubleSide
   if(mat.transparent){mat.transparent=false;mat.alphaTest=.44}
   mat.color.multiply(new T.Color(kind?0xbb935c:0xe6c19a))
   const mesh=new T.InstancedMesh(geometry,mat,121)
   mesh.receiveShadow=mesh.castShadow=true
   mesh.userData.footprint=.68;mesh.userData.rock=!kind
   scene.add(mesh);parts.push(mesh)
  })
  return parts
 })
 const dummy=new T.Object3D()
 const grit=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshStandardMaterial({roughness:1}),1300)
 grit.receiveShadow=true;scene.add(grit)
 const timber=new T.MeshStandardMaterial({color:0x634331}),cloth=new T.MeshStandardMaterial({color:0x897457,side:T.DoubleSide})
 const camp=new T.Group()
 function item(g,m,x,y,z){
  const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;camp.add(o);return o
 }
 for(let i=0;i<8;i++){
  item(new T.BoxGeometry(.11,1.35,.13),timber,i*1.7,.54,3).rotation.z=.15*Math.sin(i*7)
  if(i!==3&&i!==7)for(const y of [.5,.92])item(new T.BoxGeometry(1.82,.095,.07),timber,i*1.7+.85,y,3)
 }
 for(let i=0;i<3;i++){
  const barrel=item(new T.CylinderGeometry(.31,.31,.9,16),iron,3+i*.72,.45,1)
  for(const y of [-.26,.26]){
   const hoop=new T.Mesh(new T.TorusGeometry(.31,.018,6,16),iron)
   hoop.rotation.x=Math.PI/2;hoop.position.y=y;barrel.add(hoop)
  }
 }
 for(const sign of [-1,1])item(new T.PlaneGeometry(1.86,2.7),cloth,sign*.59,.66,0).rotation.set(-Math.PI/2,sign*.86,0)
 for(let i=0;i<16;i++)item(new T.BoxGeometry(.12,.08,.28),i%2?iron:timber,hash(i,8)*6,.05,-hash(i,3)*3).rotation.y=i
 scene.add(camp)
 const birds=[],wing=new T.ConeGeometry(.15,1.3,3),dark=new T.MeshBasicMaterial({color:0x302c25})
 for(let i=0;i<6;i++){
  const bird=new T.Group()
  for(const sign of [-1,1]){
   const mesh=new T.Mesh(wing,dark);mesh.position.x=sign*.55;mesh.rotation.z=-sign*1.45;bird.add(mesh)
  }
  scene.add(bird);birds.push(bird)
 }
 // A small ground lizard darts for cover as the car approaches.
 const lizard=new T.Group(),hide=new T.MeshStandardMaterial({color:0x735636})
 const limbs=[]
 function segment(x,y,z,w,h,d){
  const piece=new T.Mesh(new T.SphereGeometry(1,8,5),hide)
  piece.position.set(x,y,z);piece.scale.set(w,h,d);piece.castShadow=true;lizard.add(piece)
  return piece
 }
 segment(0,.034,0,.038,.03,.096)
 segment(0,.038,-.105,.032,.024,.044)
 const tail=segment(0,.025,.166,.017,.015,.11)
 for(const x of [-.048,.048])for(const z of [-.05,.05])limbs.push(segment(x,.017,z,.047,.012,.014))
 scene.add(lizard)
 let burrow,escape=0
 const insects=new T.InstancedMesh(new T.SphereGeometry(.009,4,3),dark,32)
 scene.add(insects)
 let cell='',last=''
 return (x,z,time,day)=>{
  const X=Math.round(x/12),Z=Math.round(z/12)
  if(cell!==X+','+Z){
   cell=X+','+Z
   patches.forEach((parts,kind)=>{
    let count=0
    for(let i=X-5;i<=X+5;i++)for(let j=Z-5;j<=Z+5;j++){
     const seed=hash(i+kind*39,j+3),u=i*12+10*hash(i+kind*9,j),w=j*12+10*hash(i,j+14+kind)
     if(seed<.74||Math.abs(shoulder(u,w))<5)continue
     const scale=(kind?.44:.32)+hash(i+5,j+7)**3*(kind?1.1:2.2)
     dummy.position.set(u,height(u,w)-scale*(kind?.06:.22),w)
     dummy.rotation.set(0,seed*43,0);dummy.scale.setScalar(scale);dummy.updateMatrix()
     for(const m of parts)m.setMatrixAt(count,dummy.matrix)
     count++
    }
    for(const m of parts){m.count=count;m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere()}
   })
   const j=Math.round((z+65)/390),w=j*390-65,u=route(w,Math.round(x/470))+11
   camp.position.set(u,height(u,w),w)
   for(const o of camp.children){
    o.userData.base??=o.position.y
    o.position.y=o.userData.base+height(u+o.position.x,w+o.position.z)-camp.position.y
   }
  }
  const a=Math.round(x/3),b=Math.round(z/3)
  if(last!==a+','+b){
   last=a+','+b
   let k=0
   for(let i=a-5;i<=a+5;i++)for(let j=b-5;j<=b+5;j++)for(let l=0;l<10;l++){
    const u=i*3+3*hash(i+l*19,j),w=j*3+3*hash(i,j+l*23),r=.007+.042*hash(i+l,j-l)**4
    dummy.position.set(u,height(u,w),w);dummy.scale.set(r,r*.62,r*1.4);dummy.rotation.y=u;dummy.updateMatrix()
    grit.setMatrixAt(k,dummy.matrix);grit.setColorAt(k++,new T.Color(0xa08263).multiplyScalar(.42+hash(i+l,j)))
   }
   grit.count=k;grit.instanceMatrix.needsUpdate=grit.instanceColor.needsUpdate=true;grit.computeBoundingSphere()
  }
  birds.forEach((bird,i)=>{
   const angle=time*.11+i*.32,r=33+i*3
   bird.visible=day>.25
   bird.position.set(camp.position.x+r*Math.cos(angle),camp.position.y+26+i*1.7+Math.sin(angle),camp.position.z+r*Math.sin(angle))
   bird.rotation.set(.14, -angle,.21)
   bird.children.forEach((o,j)=>o.rotation.z=(j?-1:1)*(1.37+.35*Math.sin(time*8+i)*Math.max(0,Math.sin(time+i))))
  })
  const den=Math.round((z+17)/64)
  if(den!==burrow){burrow=den;escape=0}
  const habitatZ=64*den-17,habitatX=route(habitatZ,Math.round(x/470))+3.9
  if(!escape&&Math.hypot(x-habitatX,z-habitatZ)<14)escape=time
  const run=escape?Math.min(1,(time-escape)/2):0
  lizard.visible=day>.42&&run<1
  const lx=habitatX+run*5,lz=habitatZ-run*2
  lizard.position.set(lx,height(lx,lz)+.005,lz);lizard.rotation.y=-1.19
  tail.rotation.y=.27*Math.sin(time*(run?29:3))
  limbs.forEach((leg,i)=>leg.rotation.y=run?.61*Math.sin(time*29+i*3):.45)
  insects.visible=day>.12
  for(let i=0;i<32;i++){
   const u=a*3+hash(i+a,b)*14-7+Math.sin(time*2+i),w=b*3+hash(a,i+b)*14-7+Math.cos(time*2+i)
   dummy.position.set(u,height(u,w)+.55+.33*Math.sin(time*5+i),w);dummy.scale.setScalar(1);dummy.updateMatrix();insects.setMatrixAt(i,dummy.matrix)
  }
  insects.instanceMatrix.needsUpdate=true;insects.frustumCulled=false
 }
}
