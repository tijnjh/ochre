import {World,Body,Box,Vec3,Heightfield,RaycastVehicle} from 'cannon-es'
const {abs,min,max,exp,atan2,sin,cos}=Math
const dt=1/120, grid=160/48, radius=.4264, cg=.70
const halfTrack=.92, halfBase=1.373
export function vehicle(terrain,heading=0,compaction=()=>0,softness=()=>0,motor=null){
 const world=new World({gravity:new Vec3(0,-9.81,0)})
 // The only solid contacts here are chassis vs. terrain. Cannon's default
 // friction bound is applied per triangle, so a skim can brake several times.
 // Keep the normal solver and use the actual supported load for skid friction.
 world.defaultContactMaterial.friction=0
 const rigid=new Body({mass:1570,angularDamping:.32,linearDamping:.008})
 rigid.addShape(new Box(new Vec3(.94,.38,2.52)),new Vec3(0,.716-cg,0))
 rigid.addShape(new Box(new Vec3(.78,.32,1.24)),new Vec3(0,1.365-cg,.31))
 const drive=new RaycastVehicle({chassisBody:rigid,indexRightAxis:0,indexUpAxis:1,indexForwardAxis:2})
 // Static sag is .12 m at quarter load, keeping the loaded spring length at .36 m.
 for(const u of [-halfTrack,halfTrack])for(const l of [-halfBase,halfBase]){
  drive.addWheel({radius,directionLocal:new Vec3(0,-1,0),axleLocal:new Vec3(-1,0,0),
   chassisConnectionPointLocal:new Vec3(u,.7864-cg,l),suspensionRestLength:.48,
   suspensionStiffness:20.4375,dampingCompression:2.15,dampingRelaxation:2.85,
   maxSuspensionTravel:.30,maxSuspensionForce:37000,frictionSlip:1.04,rollInfluence:1.04,
   isFrontWheel:l<0})
 }
 drive.addToWorld(world)
 // Heightfield local X,Y,Z map to world Z,X,Y, preserving the rendered triangle diagonal.
 let ground,ox,oz
 function stream(){
  const {x,z}=rigid.position
  if(ground&&abs(x-ox)<32&&abs(z-oz)<32)return
  ox=Math.round(x/grid)*grid;oz=Math.round(z/grid)*grid
  const samples=Array.from({length:33},(_,i)=>Array.from({length:33},(_,j)=>terrain(ox+(j-16)*grid,oz+(i-16)*grid)))
  if(ground)world.removeBody(ground)
  ground=new Body({mass:0,shape:new Heightfield(samples,{elementSize:grid})})
  ground.quaternion.set(-.5,-.5,-.5,.5)
  ground.position.set(ox-16*grid,0,oz-16*grid)
  world.addBody(ground)
 }
 // Cannon builds each heightfield triangle as a solid pillar. Its buried
 // sides are not driveable surfaces. Resolve chassis contacts against the
 // exposed triangle at the chassis point, never against a pillar wall.
 const collide=world.narrowphase.getContacts.bind(world.narrowphase)
 const point=new Vec3(),local=new Vec3(),surfaceNormal=new Vec3()
 world.narrowphase.getContacts=(pairsA,pairsB,simulation,contacts,...rest)=>{
  collide(pairsA,pairsB,simulation,contacts,...rest)
  for(const hit of contacts){
   if(hit.bi!==ground&&hit.bj!==ground)continue
   const first=hit.bi===rigid
   const chassisOffset=first?hit.ri:hit.rj,groundOffset=first?hit.rj:hit.ri
   rigid.position.vadd(chassisOffset,point)
   ground.pointToLocalFrame(point,local)
   const field=ground.shapes[0]
   const height=field.getHeightAt(local.x,local.y,true)
   if(local.z>height+.001){hit.enabled=false;continue}
   field.getNormalAt(local.x,local.y,true,surfaceNormal)
   ground.vectorToWorldFrame(surfaceNormal,hit.ni)
   if(first)hit.ni.negate(hit.ni)
   point.vsub(ground.position,groundOffset)
   groundOffset.y=height
  }
 }
 let hand=0,powerSlide=0,recovery=0
 const state={yaw:heading,impact:0,air:0,steer:0,tires:drive.wheelInfos.map(()=>({grip:1,unloaded:0,slip:0,load:0})),quaternion:rigid.quaternion}
 // Use Cannon suspension contacts with a sand friction budget based on
 // the current ray hit, lateral velocity and time under load.
 const velocity=new Vec3(),axle=new Vec3()
 const along=new Vec3(),offset=new Vec3(),force=new Vec3(),axis=new Vec3(1,0,0)
 drive.updateFriction=step=>{
  const linear=rigid.velocity.clone(),angular=rigid.angularVelocity.clone()
  for(const [i,w] of drive.wheelInfos.entries()){
   const tire=state.tires[i]
   if(!w.isInContact){
    tire.unloaded+=step;tire.slip=0;tire.load=0
    continue
   }
   if(tire.unloaded>.025)tire.grip*=exp(-tire.unloaded*7)
   tire.unloaded=0
   tire.grip+=(1-tire.grip)*(1-exp(-step/.31))
   const hit=w.raycastResult.hitPointWorld
   hit.vsub(rigid.position,offset);angular.cross(offset,velocity);velocity.vadd(linear,velocity)
   w.worldTransform.vectorToWorldFrame(axis,axle)
   const normal=w.raycastResult.hitNormalWorld
   axle.addScaledVector(-axle.dot(normal),normal,axle);axle.normalize()
   normal.cross(axle,along)
   const lateral=velocity.dot(axle),speed=velocity.length()
   tire.slip=lateral
   tire.load=min(1.65,w.suspensionForce/3850)
   tire.hitX=hit.x;tire.hitZ=hit.z;tire.groundNormalY=normal.y;tire.nx=normal.x;tire.nz=normal.z
   const firm=compaction(hit.x,hit.z)
   tire.compaction=firm
   const loose=min(1,speed/7)*(1-.56*firm)
   const rear=i%2===1
   const settle=.16+.84*tire.grip
   const slide=1-.14*Math.tanh(abs(lateral)/3)
   const load=min(5400,w.suspensionForce)
   const depth=min(1,tire.sink/.065)
   const budget=load*settle*(1.02-.27*loose-.19*depth)
   const forwardSpeed=velocity.dot(along)
   const brake=clampForce(-forwardSpeed*rigid.mass/(4*step),w.brake/step)
   const driveForce=clampForce(w.engineForce+brake,budget)
   const limit=Math.sqrt(max(0,budget*budget-.72*driveForce*driveForce))
   const softness=.19+loose*(rear?1.52-.82*recovery:1.15)
   const axleGrip=rear?(1-.78*hand)*(1-.16*powerSlide):1-.29*recovery
   const lateralForce=-limit*axleGrip*slide*Math.tanh(lateral/softness)
   hit.vsub(rigid.position,offset)
   // Buried tires push a wedge of sand ahead in either travel direction.
   const plowing=load*.16*depth*Math.tanh(forwardSpeed*1.6)
   along.scale((driveForce-plowing)*step,force)
   rigid.applyImpulse(force,offset)
   rigid.vectorToLocalFrame(offset,offset);offset.y*=w.rollInfluence
   rigid.vectorToWorldFrame(offset,offset)
   axle.scale(lateralForce*step,force)
   rigid.applyImpulse(force,offset)
   w.sliding=abs(lateral)>1.2
  }
 }
 function clampForce(x,limit){return min(limit,max(-limit,x))}
 const tangent=new Vec3(),normalSum=new Vec3()
 function skidPlate(){
  normalSum.setZero()
  let impulse=0
  for(const hit of world.contacts){
   if(!hit.enabled||hit.multiplier<=0)continue
   const load=hit.multiplier*dt
   normalSum.addScaledVector(load,hit.ni,normalSum)
   impulse+=load
  }
  if(!impulse)return
  normalSum.normalize()
  const v=rigid.velocity
  v.addScaledVector(-v.dot(normalSum),normalSum,tangent)
  const speed=tangent.length()
  if(speed<1e-6)return
  const drag=min(.16*impulse,rigid.mass*speed)
  rigid.applyImpulse(tangent.scale(-drag/speed))
 }
 let carry=0
 const forward=new Vec3(),right=new Vec3(),up=new Vec3(),origin=new Vec3()
 function read(){
  rigid.vectorToWorldFrame(new Vec3(0,0,-1),forward)
  rigid.vectorToWorldFrame(new Vec3(1,0,0),right)
  rigid.vectorToWorldFrame(new Vec3(0,1,0),up)
  rigid.pointToWorldFrame(new Vec3(0,-cg,0),origin)
  state.centerX=rigid.position.x;state.centerZ=rigid.position.z
  state.x=origin.x;state.y=origin.y;state.z=origin.z
  const delta=atan2(-forward.x,-forward.z)-state.yaw
  state.yaw+=atan2(sin(delta),cos(delta))
  state.sideSpeed=right.dot(rigid.velocity)
  state.v=forward.dot(rigid.velocity)
  state.roll=atan2(right.y,up.y);state.pitch=Math.asin(max(-1,min(1,forward.y)))
  state.contacts=0
  drive.wheelInfos.forEach((w,i)=>{
   const tire=state.tires[i]
   tire.length=w.suspensionLength;tire.touch=w.isInContact
   if(tire.touch)state.contacts++
   drive.updateWheelTransform(i)
   const p=w.worldTransform.position
   tire.x=p.x;tire.y=p.y-radius;tire.z=p.z;tire.ground=terrain(p.x,p.z)
   tire.rotation=w.worldTransform.quaternion
   w.isInContact=tire.touch
  })
 }
 let safe
 state.reset=(x=0,z=0,yaw=heading)=>{
  const along=(u,l)=>terrain(x+cos(yaw)*u+sin(yaw)*l,z-sin(yaw)*u+cos(yaw)*l)
  const pitch=Math.atan((along(0,-halfBase)-along(0,halfBase))/(2*halfBase))
  const roll=Math.atan((along(halfTrack,0)-along(-halfTrack,0))/(2*halfTrack))
  rigid.quaternion.setFromEuler(pitch,yaw,roll,'YXZ')
  rigid.position.set(x,terrain(x,z)+cg+.08,z)
  safe=[x,z,yaw]
  rigid.velocity.setZero();rigid.angularVelocity.setZero();rigid.aabbNeedsUpdate=true
  for(const wheel of drive.wheelInfos){wheel.isInContact=false;wheel.radius=radius}
  for(const tire of state.tires){tire.sink=0;tire.touch=false;tire.grip=1;tire.unloaded=0;tire.slip=0}
  hand=powerSlide=recovery=0
  state.steer=0;state.air=0;state.impact=0
  stream();read()
 }
 state.recover=()=>state.reset(...safe)
 state.reset()
 state.advance=(elapsed,gas,turn,handbrake=false)=>{
  carry+=min(.12,elapsed)
  while(carry>=dt){
   stream()
   const speed=abs(state.v),braking=gas*state.v<-.65
   // Rear tires bite again when the lever is released.
   recovery=handbrake?0:max(hand,recovery*exp(-dt*.75))
   hand+=((handbrake?1:0)-hand)*(1-exp(-dt*(handbrake?18:12)))
   const slideDemand=max(0,gas)*min(1,speed/12)*abs(turn)*min(1,.4+abs(state.sideSpeed)/5)
   powerSlide+=(slideDemand-powerSlide)*(1-exp(-dt*5))
   const target=turn*.51/(1+.0043*speed*speed)
   state.steer+=(target-state.steer)*(1-exp(-dt*6))
   // Torque-limited at launch, power-limited at speed. No slope or speed overrides.
   const power=motor?motor.step(dt,speed,gas):1
   const thrust=braking?0:gas*power*min(9250,137000/max(speed,1))*(gas<0?max(0,1-speed/13):1)
   for(let i=0;i<4;i++){
    // Shorten the supported radius as grains yield under the previous load.
    const tire=state.tires[i],wheel=drive.wheelInfos[i]
    const digging=Math.tanh(abs(tire.slip)/2)+.55*abs(gas)/(1+speed*.25)
    const sink=tire.touch ? (.034+.028*digging)*softness(tire.hitX,tire.hitZ)*min(1.35,tire.load) : 0
    tire.sink+=(sink-tire.sink)*(1-exp(-dt*(tire.touch?9:22)))
    wheel.radius=radius-tire.sink
    drive.setSteeringValue(i%2===0?state.steer:0,i)
    const rear=i%2===1
    const split=.25+(rear?1:-1)*.075*powerSlide
    drive.applyEngineForce(thrust*split*(rear?1-hand:1),i)
    drive.setBrake(max(braking?3300:!gas&&speed<.55?2625:0,rear?hand*4100:0)*dt,i)
   }
   const vel=rigid.velocity
   const rolling=state.contacts/4*(gas?360:1300)*Math.tanh(state.v*2)
   rigid.applyForce(forward.scale(-rolling))
   rigid.applyForce(vel.scale(-1.08*vel.length()))
   const vy=vel.y
   world.step(dt)
   skidPlate()
   read()
   if(state.contacts===4&&up.y>.95&&Math.hypot(state.x-safe[0],state.z-safe[1])>9)safe=[state.x,state.z,state.yaw]
   state.onTrack?.(state.tires)
   state.onChassisSound?.(state,dt,vel.y-vy,state.air)
   state.air=state.contacts?0:state.air+dt
   state.impact=max(state.impact*exp(-dt*10),min(1,max(0,vel.y-vy-.22)*1.5))
   carry-=dt
  }
 }
 return state
}
