import * as T from 'three'

// Anchor vortices to world cells. Fade each one before its next life cycle.
export function dustDevils(scene,height,vapor,shade){
 const columns=Array.from({length:9},()=>Array.from({length:16},()=>{
  const puff=new T.Sprite(new T.SpriteMaterial({map:vapor,depthWrite:false,transparent:true}))
  shade?.(puff.material)
  scene.add(puff)
  return puff
 }))
 return (x,z,time,day)=>{
  columns.forEach((column,k)=>{
   const i=Math.round(x/260)+k%3-1,j=Math.round(z/260)+Math.floor(k/3)-1
   const seed=Math.sin(i*37+j*97+4)*811
   const phase=time/73+seed,age=phase-Math.floor(phase)
   const u=i*260+108*(age-.5),w=j*260+57*Math.sin(seed)+29*age
   const distance=Math.hypot(u-x,w-z)
   const fade=T.MathUtils.smoothstep(distance,48,105)*(1-T.MathUtils.smoothstep(distance,245,325))
   const opacity=fade*Math.max(0,Math.sin(age*9))**2*(age<.35?1:0)
   const y=opacity?height(u,w):0
   column.forEach((puff,l)=>{
    puff.visible=opacity>.001
    if(!puff.visible)return
    const h=l/15,a=seed+time*2.7-h*10,r=.48+1.9*h
    puff.position.set(u+4*h*h+r*Math.cos(a),y+23*h,w+r*Math.sin(a))
    puff.scale.set(5+10*h,6+8*h,1)
    puff.material.color.setHex(0xe4c49c).multiplyScalar(.04+.86*day)
    puff.material.opacity=opacity*(1-h)*.16
   })
  })
 }
}

// A travelling pressure wave with slower crosswind variation. Integrate
// displacement so a gust never teleports suspended sand or cloud shadows.
export function windAt(x,z,time,storm){
 const wave=Math.sin(x*.043+z*.013-time*.58)
 const gust=.5+.5*Math.sin(x*.019-z*.031-time*.82+wave)
 const speed=1.15+1.6*gust+5.8*storm
 const bearing=.27+.24*Math.sin(z*.012+time*.29)+.12*wave
 return new T.Vector2(speed*Math.cos(bearing),speed*Math.sin(bearing))
}

// Wind carries loose sand through low saddles. Keep the anchors fixed as
// the camera moves, and fade each sheet before recycling its grid cell.
export function groundDust(scene,height,vapor,shade){
 const sheets=Array.from({length:49},()=>{
  const puff=new T.Sprite(new T.SpriteMaterial({map:vapor,depthWrite:false,transparent:true}))
  shade?.(puff.material)
  scene.add(puff)
  return puff
 })
 const smooth=T.MathUtils.smoothstep
 return (x,z,offset,sun,day,gold,storm)=>{
  sheets.forEach((puff,k)=>{
   const i=Math.round(x/40)+k%7-3,j=Math.round(z/40)+Math.floor(k/7)-3
   const seed=i*73+j*137
   const phase=offset.x/52+Math.sin(seed)*8
   const age=phase-Math.floor(phase)
   const u=i*40+12*Math.sin(seed*3)+32*(age-.5),w=j*40+14*Math.cos(seed)+8*age
   const d=Math.hypot(u-x,w-z)
   const fade=smooth(d,16,40)*(1-smooth(d,86,118))*Math.sin(age*Math.PI)**2
   puff.visible=fade>.01&&day>.02&&storm<.98
   if(!puff.visible)return
   const y=height(u,w)
   const hollow=(height(u-12,w)+height(u+12,w))*.5-y
   const glow=Math.max(0,((u-x)*sun.x+(w-z)*sun.z)/d)**4
   puff.position.set(u,y+.65,w)
   puff.scale.set(48+14*Math.cos(seed),4.6+1.6*Math.sin(seed),1)
   puff.material.color.setHex(0xffd49a).multiplyScalar(day*(.72+glow*.84))
   puff.material.opacity=fade*(1-storm)*(.1+.22*smooth(hollow,-.6,1.3))*(.5+gold+.6*glow)
  })
 }
}
