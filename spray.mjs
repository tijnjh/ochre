import * as T from 'three'

// Clumps thrown by the tire's trailing edge follow ballistic paths. Airborne
// dust is separate so it can drift and settle after the vehicle stops.
export function spray(scene,body,height,dust,finish,vapor,car,shade){
 for(const puff of dust)shade?.(puff.material)
 const fumes=Array.from({length:64},()=>{
  const o=new T.Sprite(new T.SpriteMaterial({map:vapor,transparent:true,depthWrite:false,color:0x514d48}))
  shade?.(o.material)
  o.visible=false;o.life=0;scene.add(o);return o
 })
 let exhaust=0,clock=0
 const count=1500,g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(count*3),3)
 const speed=new Float32Array(count*3),life=new Float32Array(count)
 g.setAttribute('position',p)
 const grains=new T.Points(g,new T.PointsMaterial({color:0xca874d,size:.023,transparent:true,opacity:.83,depthWrite:false}))
 const sizes=new T.BufferAttribute(Float32Array.from({length:count},(_,i)=>i%9===0?2.45:.48+Math.random()),1)
 const bounces=new Uint8Array(count)
 g.setAttribute('grainSize',sizes)
 grains.material.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float grainSize;\n'+shader.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size*grainSize;')
  shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n if(distance(gl_PointCoord,vec2(.5))>.48)discard;')
 }
 shade?.(grains.material)
 grains.frustumCulled=false;scene.add(grains)
 // Short-lived dense spray is carried forward by the moving tire before
 // gravity drops it. Fine dust below is left behind in the air instead.
 const fans=Array.from({length:68},()=>{
  const o=new T.Sprite(new T.SpriteMaterial({map:vapor,transparent:true,depthWrite:false}))
  shade?.(o.material)
  o.visible=false;o.life=0;o.velocity=new T.Vector3();scene.add(o);return o
 })
 let cursor=0,budget=0,cloud=0,fanBudget=0
 const toCloud=new T.Vector3(),sunlit=new T.Color(0xffdfad),paleLight=new T.Color(1,.945,.9),haze=new T.Color()
 const sand=new T.Color(),clamp=x=>Math.max(0,Math.min(1,x))
 return (dt,day,soil,sun,eye,throttle,wind=new T.Vector2(2,.55),silt=0)=>{
  clock+=dt
  const pulse=.5+.5*Math.sin(clock*5.7+Math.sin(clock*2.1)*2)
  exhaust=Math.min(5,exhaust+dt*(16+throttle*17+6*pulse))
  for(const o of fumes){
   o.life-=dt
   if(o.life<=0&&exhaust>=1){
    exhaust--
    o.position.set(-.56,.36,2.55)
    o.stretch=1+Math.random()*.54+Math.min(.6,Math.abs(body.v)*.04)
    // A warm engine only smokes under load.
    o.strength=(.008+.09*throttle)*(.7+.6*pulse)
    o.duration=1+Math.random()*.48
    o.position.applyMatrix4(car.matrixWorld)
    o.life=o.duration
    o.material.rotation=Math.random()*6
    // Smoke initially travels with the car, then disperses into the wind.
    const along=1.6+Math.random()*1.8-.38*body.v
    const cross=(Math.random()-.5)*.8
    o.vx=Math.sin(body.yaw)*along+Math.cos(body.yaw)*cross
    o.vz=Math.cos(body.yaw)*along-Math.sin(body.yaw)*cross
   }
   o.visible=o.life>0
   if(!o.visible)continue
   const age=o.duration-o.life,wake=Math.exp(-age*3.4)
   o.position.x+=dt*(o.vx*wake+.44*wind.x*(1-wake))
   o.position.z+=dt*(o.vz*wake+.44*wind.y*(1-wake))
   o.position.y+=dt*(.35+.3*age)
   o.material.rotation+=dt*.65
   const radius=.19+age*1.22
   o.scale.set(radius*o.stretch,radius*(.81+.16*Math.sin(age*5+o.material.rotation)),1)
   o.material.opacity=o.strength*clamp(age*18)*(o.life/o.duration)**1.4*(.19+.81*day)
  }
  sand.copy(soil).lerp(new T.Color(0xe4b57f),.34*(1-silt)**.5*(1-silt))
  const movement=clamp(Math.abs(body.v)/23),dir=Math.sign(body.v)
  const sx=Math.sin(body.yaw),sz=Math.cos(body.yaw)
  const slip=Math.min(1,body.tires.reduce((a,t)=>a+Math.abs(t.slip),0)*.09)
  // Match the broad rock transition used by the terrain material.
  // Silt lies loose even where the crust under it is hard.
  const loose=t=>t.touch?Math.max(.85*silt,1-.62*(t.compaction??0))*T.MathUtils.smoothstep(t.groundNormalY??1,.755,.91):0
  const rear=[body.tires[1],body.tires[3]]
  const softness=loose(rear[0])+loose(rear[1])
  const source=()=>rear[Math.random()*softness<loose(rear[0])?0:1]
  const power=movement*(.34+slip+body.impact*.63)
  finish.dust.value=Math.min(.91,finish.dust.value+power*dt*softness*.006)
  finish.tint.value.lerp(sand,1-Math.exp(-dt*.34))
  grains.material.color.copy(sand).multiplyScalar(.65)
  for(let i=0;i<count;i++){
   if(life[i]<=0){p.setXYZ(i,0,-1e4,0);continue}
   life[i]-=dt
   const j=i*3,x=p.getX(i)+speed[j]*dt,z=p.getZ(i)+speed[j+2]*dt
   speed[j+1]-=9.81*dt
   let y=p.getY(i)+speed[j+1]*dt
   if(speed[j+1]<0){
    const floor=height(x,z)
    if(y<floor){
     if(!bounces[i]){life[i]=0;continue}
     bounces[i]--;y=floor+.012;speed[j+1]*=-.44;speed[j]*=.62;speed[j+2]*=.62
    }
   }
   p.setXYZ(i,x,y,z)
  }
  fanBudget=Math.min(8,fanBudget+dt*movement*softness*(85+70*silt))
  for(const o of fans){
   o.life-=dt
   if(o.life<=0&&fanBudget>=1&&softness>0){
    fanBudget--
    const tire=source(),side=tire===rear[0]?-1:1
    const force=clamp(.17+slip*.75+throttle*.23+body.impact*.61)
    const lateral=side*(.6+Math.random()*1.7)-tire.slip*.71
    const along=-body.v*.68+dir*(2+3*Math.random())
    o.life=o.duration=(.26+force*.23)*(1+.7*silt)
    o.position.set(tire.hitX+.23*dir*sx,tire.ground+.075,tire.hitZ+.23*dir*sz)
    o.velocity.set(along*sx+lateral*sz,1.15+force*(1.9+Math.random()*2.2),along*sz-lateral*sx)
    o.strength=force*movement*loose(tire)*clamp(tire.load)*(1+1.2*silt)
    o.material.rotation=Math.random()*2.4
    o.material.color.copy(soil).multiplyScalar(.54+.34*Math.random()+.3*silt)
   }
   o.visible=o.life>0
   if(!o.visible)continue
   const age=o.duration-o.life
   o.velocity.y-=13*dt
   o.velocity.x*=Math.exp(-dt*2);o.velocity.z*=Math.exp(-dt*2)
   o.position.addScaledVector(o.velocity,dt)
   if(o.velocity.y<0&&o.position.y<height(o.position.x,o.position.z)){o.life=0;o.visible=false;continue}
   const radius=.49+age*3.2
   o.scale.set(radius,radius*.84,1)
   o.material.opacity=o.strength*.83*(o.life/o.duration)**1.35
  }
  budget+=dt*power*990*softness
  while(budget>=1){
   budget--
   const t=source()
   if(!t.touch)continue
   const i=cursor++%count,j=i*3
   const side=Math.random()*.32-.16,back=dir*(1.3+Math.random()*6),cross=side*9-t.slip*.44
   p.setXYZ(i,t.hitX+sz*side+.21*dir*sx,t.ground+.075,t.hitZ-sx*side+.21*dir*sz)
   speed[j]=back*sx+cross*sz;speed[j+1]=.52+Math.random()*(2.35+2*slip)
   speed[j+2]=back*sz-cross*sx;life[i]=1.25;bounces[i]=i%9===0?2:0
  }
  p.needsUpdate=true
  cloud+=dt*movement*(44+190*silt)*softness
  for(const o of dust){
   o.life-=dt
   if(o.life<=0&&cloud>=1){
    const t=Math.random()<.16*silt?body.tires[Math.random()<.5?0:2]:source()
    cloud--
    if(t.touch){
     o.life=o.duration=1.65+Math.random()*3.05
     o.variation=(.75+Math.random()*.55)*(1-.35*silt*Math.random());o.tone=.74+.46*Math.random();o.strength=power*(.65+.35*t.load)*(1+1.5*silt)*(1-.4*silt*(.5+.5*Math.sin(clock*9+1.7*Math.sin(clock*4.3))))*(1+silt*(.5*Math.random()-.3));o.silt=silt;o.loft=(1.5+3.4*movement)*Math.random()**1.5
     // Part of the clay never lifts, and creeps out flat over the crust.
     o.creeping=Math.random()<.34*silt
     if(o.creeping){o.loft=.12;o.strength*=.62}
     const lateral=-t.slip*.32+(Math.random()-.5)*1.6
     o.vx=lateral*sz-dir*sx*movement*3
     o.vz=-lateral*sx-dir*sz*movement*3
     o.spin=(Math.random()-.5)*(1.32-.9*silt)
     o.soil=sand.clone()
     o.position.set(t.hitX+.35*dir*sx,t.ground+(o.creeping?.1:.31),t.hitZ+.35*dir*sz)
     o.material.rotation=(Math.random()-.5)*(o.creeping?.1:.44+5.8*silt)
     if(o.creeping)o.spin*=.05
     o.material.color.copy(sand)
    }
   }
   o.visible=o.life>0
   if(o.visible){
    const age=o.duration-o.life
    const wake=Math.exp(-age*2.7)
    o.material.rotation+=dt*o.spin
    o.position.y+=dt*(o.creeping?.08:.38+o.strength*.55+(o.loft??1.5)*(o.silt||0)*wake+.25*Math.sin(clock*3+o.variation*9))
    o.position.x+=dt*(wind.x+o.vx*wake+.72*Math.sin(age*3+o.spin*4));o.position.z+=dt*(wind.y+o.vz*wake+.4*Math.cos(age*4+o.spin*6))
    const forward=Math.pow(Math.max(0,toCloud.subVectors(o.position,eye).normalize().dot(sun)),6)*day
    // The cloud shades its own underside, and clay dust is paler than sand.
    const lofted=clamp((o.position.y-height(o.position.x,o.position.z)-.1)/2.4)
    o.material.color.copy(o.soil).lerp(haze.copy(sunlit).lerp(paleLight,o.silt||0),.14+.55*forward).multiplyScalar((1-(o.silt||0)*(.4-.52*lofted))*(1+((o.tone||1)-1)*(o.silt||0))).multiplyScalar(.69+.36*(o.silt||0)+forward*1.35)
    const width=o.variation*(.86+age*(2.55+o.strength*1.55)+(o.silt||0)*2.2*(1-wake))
    o.position.y=Math.max(o.position.y,height(o.position.x,o.position.z)+.1)
    o.scale.set(width,width*(o.creeping?.24:.56+.3*(o.silt||0)),1)
    o.material.opacity=(.31+.85*(o.silt||0))*o.strength*clamp(age*(14-4*(o.silt||0)))*Math.pow(o.life/o.duration,1.54)*(1+.9*forward)*clamp(o.position.distanceTo(eye)/1.8)
   }
  }
  cloud=Math.min(2,cloud)
 }
}

// A passing wheel loosens a ribbon of grains on the slip face. Follow the
// local gradient as the ribbon descends, including after the car moves on.
export function cascades(scene,height,vapor,shade){
 const ribbons=Array.from({length:48},()=>{
  const puff=new T.Sprite(new T.SpriteMaterial({map:vapor,depthWrite:false,transparent:true}))
  shade?.(puff.material)
  puff.visible=false
  scene.add(puff)
  return puff
 })
 let cursor=0,budget=0
 return (dt,body,soil)=>{
  budget=Math.min(2,budget+dt*Math.min(22,Math.abs(body.v)*2))
  for(const tire of body.tires){
   if(budget<1)break
   if(!tire.touch||tire.sink<.009||tire.groundNormalY>.966)continue
   const puff=ribbons[cursor++%ribbons.length]
   puff.position.set(tire.hitX,tire.ground,tire.hitZ)
   puff.visible=true;puff.age=0;puff.speed=1
   puff.material.color.copy(soil).multiplyScalar(.78)
   puff.material.rotation=Math.random()*Math.PI
   budget--
  }
  for(const puff of ribbons){
   if(!puff.visible)continue
   const p=puff.position
   puff.age+=dt
   if(puff.age>=2.1){puff.visible=false;continue}
   const dx=height(p.x-.5,p.z)-height(p.x+.5,p.z)
   const dz=height(p.x,p.z-.5)-height(p.x,p.z+.5)
   const slope=Math.hypot(dx,dz)
   puff.speed=T.MathUtils.clamp(puff.speed+dt*(9.81*(slope-.21)-.6*puff.speed),0,6)
   const step=dt*puff.speed/Math.max(.01,slope)
   p.x+=dx*step;p.z+=dz*step;p.y=height(p.x,p.z)+.09
   puff.scale.set(.55+puff.age*1.4,.33+.38*puff.age,1)
   puff.material.opacity=.52*(1-puff.age/2.1)
  }
 }
}
