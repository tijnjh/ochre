import * as T from 'three'

export function cockpit(car,steel,black,part,box,probe){
 const gauges=[]
 for(const [x,max,label] of [[-.51,220,'KM/H'],[-.325,7,'RPM × 1000'],[-.15,150,'TEMP']]){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#151616';ctx.fillRect(0,0,256,256);ctx.fillStyle='#e7d7ac';ctx.textAlign='center'
  for(let i=0;i<=40;i++){
   const a=-2.32+i*.116
   ctx.save();ctx.translate(128,128);ctx.rotate(a);ctx.fillRect(-1,-114,3,i%5?9:17);ctx.restore()
   if(i%5===0){ctx.font='bold 17px sans-serif';ctx.fillText(Math.round(i*max/40),128+82*Math.sin(a),134-82*Math.cos(a))}
  }
  ctx.font='15px sans-serif';ctx.fillText(label,128,175)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  const face=part(new T.CircleGeometry(.084,48),new T.MeshBasicMaterial({map}),x,1.183,-.415)
  face.rotation.x=-.25
  const rim=part(new T.TorusGeometry(.086,.004,6,36),steel,0,0,0,face)
  rim.castShadow=false
  const pivot=new T.Group();face.add(pivot)
  box(new T.MeshBasicMaterial({color:0xe0562d}),0,.031,.003,.003,.078,.002,.001,pivot)
  gauges.push({pivot,max})
 }
 const mirror=part(new T.PlaneGeometry(.267,.061),new T.MeshBasicMaterial({envMap:probe,reflectivity:1}),0,1.502,-.299)
 const springs=[]
 const points=Array.from({length:85},(_,i)=>new T.Vector3(.08*Math.cos(i*.52),i/84-.5,.08*Math.sin(i*.52)))
 const coil=new T.TubeGeometry(new T.CatmullRomCurve3(points),84,.012,5)
 for(let i=0;i<4;i++){
  const spring=part(coil,steel,0,0,0)
  const rod=part(new T.CylinderGeometry(.017,.017,1,7),black,0,0,0)
  springs.push({spring,rod})
 }
 const up=new T.Vector3(0,1,0),delta=new T.Vector3()
 function span(mesh,start,end){
  mesh.position.lerpVectors(start,end,.5)
  mesh.scale.y=delta.subVectors(end,start).length()
  mesh.quaternion.setFromUnitVectors(up,delta.normalize())
 }
 return {
  linkage(i,base,top,steer){
   span(springs[i].spring,base,top)
   const end=top.clone();end.x*=.46;end.y=.48;end.z+=i%2?.24:.16+steer*.14
   span(springs[i].rod,base,end)
  },
  update(speed,motor,time,impact){
   const values=[speed*3.6,motor.rpm/1000,motor.temperature]
   gauges.forEach(({pivot,max},i)=>pivot.rotation.z=2.32-4.64*Math.min(1,values[i]/max))
   mirror.rotation.set(.08+Math.sin(time*47)*(.003+impact*.035),-.21,.007*Math.sin(time*31))
  }
 }
}
