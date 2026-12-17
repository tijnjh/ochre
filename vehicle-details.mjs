import * as T from 'three'

export function vehicleDetails(steel,black,part,probe){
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
  updateMirror(time,impact){
   mirror.rotation.set(.08+Math.sin(time*47)*(.003+impact*.035),-.21,.007*Math.sin(time*31))
  }
 }
}
