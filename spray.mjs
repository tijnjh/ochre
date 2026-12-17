import * as T from 'three'

// Clumps thrown by the tire's trailing edge follow ballistic paths. Airborne
// dust is separate so it can drift and settle after the vehicle stops.
export function spray(scene,body,height,dust,finish,vapor,car){
 const fumes=Array.from({length:24},()=>{
  const o=new T.Sprite(new T.SpriteMaterial({map:vapor,transparent:true,depthWrite:false,color:0x736d67}))
  o.visible=false;o.life=0;scene.add(o);return o
 })
 let exhaust=0,clock=0
 const count=850,g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(count*3),3)
 const speed=new Float32Array(count*3),life=new Float32Array(count)
 g.setAttribute('position',p)
 const grains=new T.Points(g,new T.PointsMaterial({color:0xca874d,size:.018,transparent:true,opacity:.83,depthWrite:false}))
 const sizes=new T.BufferAttribute(Float32Array.from({length:count},(_,i)=>i%9===0?2.45:.48+Math.random()),1)
 const bounces=new Uint8Array(count)
 g.setAttribute('grainSize',sizes)
 grains.material.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float grainSize;\n'+shader.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size*grainSize;')
  shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n if(distance(gl_PointCoord,vec2(.5))>.48)discard;')
 }
 grains.frustumCulled=false;scene.add(grains)
 // Short-lived dense spray is carried forward by the moving tire before
 // gravity drops it. Fine dust below is left behind in the air instead.
 const fans=Array.from({length:44},()=>{
  const o=new T.Sprite(new T.SpriteMaterial({map:vapor,transparent:true,depthWrite:false}))
  o.visible=false;o.life=0;o.velocity=new T.Vector3();scene.add(o);return o
 })
 let cursor=0,budget=0,cloud=0,fanBudget=0
 const toCloud=new T.Vector3(),sunlit=new T.Color(0xffdfad)
 const sand=new T.Color(),clamp=x=>Math.max(0,Math.min(1,x))
 return (dt,day,soil,sun,eye,throttle,wind=new T.Vector2(2,.55))=>{
  clock+=dt;exhaust=Math.min(2,exhaust+dt*(10+throttle*12))
  for(const o of fumes){
   o.life-=dt
   if(o.life<=0&&exhaust>=1){
    exhaust--
    o.life=.55+Math.random()*.36
    o.material.rotation=Math.random()*6
    o.position.set(Math.random()<.5?-.71:.71,.475,2.88).applyMatrix4(car.matrixWorld)
    o.drift=1.1+Math.random()*1.4
   }
   o.visible=o.life>0
   if(!o.visible)continue
   o.position.x+=dt*(Math.sin(body.yaw)*o.drift+.23*wind.x)
   o.position.z+=dt*(Math.cos(body.yaw)*o.drift+.23*wind.y)
   o.position.y+=dt*(.31+.28*(1-o.life))
   o.scale.setScalar(.18+(1-o.life)*.76)
   o.material.opacity=o.life*(.068+throttle*.12)*(.24+.76*day)
  }
  sand.copy(soil).lerp(new T.Color(0xe4b57f),.34)
  const movement=clamp(Math.abs(body.v)/23),dir=Math.sign(body.v)
  const sx=Math.sin(body.yaw),sz=Math.cos(body.yaw)
  const slip=Math.min(1,body.tires.reduce((a,t)=>a+Math.abs(t.slip),0)*.09)
  // Match the broad rock transition used by the terrain material.
  const loose=t=>t.touch?(1-.72*(t.compaction??0))*T.MathUtils.smoothstep(t.groundNormalY??1,.755,.91):0
  const rear=[body.tires[1],body.tires[3]]
  const softness=loose(rear[0])+loose(rear[1])
  const source=()=>rear[Math.random()*softness<loose(rear[0])?0:1]
  const power=movement*(.34+slip+body.impact*.63)
  const exposure=.012+day*.99
  finish.dust.value=Math.min(.91,finish.dust.value+power*dt*softness*.006)
  finish.tint.value.lerp(sand,1-Math.exp(-dt*.34))
  grains.material.color.copy(sand).multiplyScalar(exposure*.81)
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
  fanBudget=Math.min(8,fanBudget+dt*movement*softness*56)
  for(const o of fans){
   o.life-=dt
   if(o.life<=0&&fanBudget>=1&&softness>0){
    fanBudget--
    const tire=source(),side=tire===rear[0]?-1:1
    const force=clamp(.17+slip*.75+throttle*.23+body.impact*.61)
    const lateral=side*(.6+Math.random()*1.7)-tire.slip*.71
    const along=-body.v*.68+dir*(2+3*Math.random())
    o.life=o.duration=.26+force*.23
    o.position.set(tire.hitX+.23*dir*sx,tire.ground+.075,tire.hitZ+.23*dir*sz)
    o.velocity.set(along*sx+lateral*sz,1.15+force*(1.9+Math.random()*2.2),along*sz-lateral*sx)
    o.strength=force*movement*loose(tire)*clamp(tire.load)
    o.material.rotation=Math.random()*2.4
    o.material.color.copy(soil).multiplyScalar((.54+.34*Math.random())*exposure)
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
  budget+=dt*power*575*softness
  while(budget>=1){
   budget--
   const t=source()
   if(!t.touch)continue
   const i=cursor++%count,j=i*3
   const side=Math.random()*.32-.16,back=dir*(1.3+Math.random()*6),cross=side*9-t.slip*.44
   p.setXYZ(i,t.hitX+sz*side+.21*dir*sx,t.ground+.075,t.hitZ-sx*side+.21*dir*sz)
   speed[j]=back*sx+cross*sz;speed[j+1]=.52+Math.random()*(1.85+1.6*slip)
   speed[j+2]=back*sz-cross*sx;life[i]=1.25;bounces[i]=i%9===0?2:0
  }
  p.needsUpdate=true
  cloud+=dt*movement*31*softness
  for(const o of dust){
   o.life-=dt
   if(o.life<=0&&cloud>=1){
    const t=source()
    cloud--
    if(t.touch){
     o.life=o.duration=1.65+Math.random()*3.05
     o.variation=.75+Math.random()*.55;o.strength=power*(.65+.35*t.load)
     const lateral=-t.slip*.32+(Math.random()-.5)*1.6
     o.vx=lateral*sz-dir*sx*movement*3
     o.vz=-lateral*sx-dir*sz*movement*3
     o.spin=(Math.random()-.5)*1.32
     o.soil=sand.clone()
     o.position.set(t.hitX+.35*dir*sx,t.ground+.31,t.hitZ+.35*dir*sz)
     o.material.rotation=(Math.random()-.5)*.44
     o.material.color.copy(sand)
    }
   }
   o.visible=o.life>0
   if(o.visible){
    const age=o.duration-o.life
    const wake=Math.exp(-age*2.7)
    o.material.rotation+=dt*o.spin
    o.position.y+=dt*(.38+o.strength*.55+.25*Math.sin(clock*3+o.variation*9))
    o.position.x+=dt*(wind.x+o.vx*wake+.72*Math.sin(age*3+o.spin*4));o.position.z+=dt*(wind.y+o.vz*wake+.4*Math.cos(age*4+o.spin*6))
    const forward=Math.pow(Math.max(0,toCloud.subVectors(o.position,eye).normalize().dot(sun)),6)*day
    o.material.color.copy(o.soil).lerp(sunlit,.14+.55*forward).multiplyScalar(.69+forward*1.35)
    const width=o.variation*(.86+age*(2.55+o.strength*1.55))
    o.position.y=Math.max(o.position.y,height(o.position.x,o.position.z)+.1)
    if(day<.96){
     const x=o.position.x-body.x,z=o.position.z-body.z,along=-sx*x-sz*z
     const beam=along>2?clamp(1-Math.abs(sz*x-sx*z)/(.44*along+1))*Math.exp(-along*.06):0
     o.material.color.lerp(sunlit,beam*(1-day))
     o.light=beam
    }else o.light=0
    o.scale.set(width,width*.56,1)
    o.material.opacity=.255*o.strength*clamp(age*14)*Math.pow(o.life/o.duration,1.54)*(exposure+.9*o.light)*(1+.9*forward)*clamp(o.position.distanceTo(eye)/1.8)
   }
  }
  cloud=Math.min(2,cloud)
 }
}
