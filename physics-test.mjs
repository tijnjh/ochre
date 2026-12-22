import {vehicle} from './suspension.mjs'
import assert from 'node:assert/strict'
const flat=()=>0
const car=vehicle(flat)
function run(body,frames,gas,turn){
 for(let i=0;i<frames;i++)body.advance(1/60,gas,turn)
}
run(car,120,0,0)
assert(Math.abs(car.y)<.001)
run(car,120,1,0)
assert(car.pitch>0)
run(car,60,1,1)
console.log('corner',car.roll,car.contacts)
assert(car.roll<-.045&&car.roll>-.09)
assert.equal(car.contacts,4)
run(car,22,-1,0)
assert(car.pitch<0)
const ramp=vehicle((x,z)=>Math.max(0,Math.min(3,(-z-45)*.23,(z+73)*.23)))
let flight=0,clearance=0,bump=0
for(let i=0;i<540;i++){
 ramp.advance(1/60,1,0)
 flight=Math.max(flight,ramp.air)
 clearance=Math.max(clearance,Math.min(...ramp.tires.map(w=>w.y-w.ground)))
 bump=Math.max(bump,ramp.impact)
}
console.log({flight,clearance,bump,settled:ramp.y})
assert(flight>.1&&clearance>.1&&ramp.contacts===4&&Math.abs(ramp.y)<.01)
import {height as desert} from './terrain/index.mjs'
for(let angle of [0,.45,-.5,1.3]){
 const sim=vehicle(desert,angle)
 let air=0,deep=0,clear=0,attitude=0
 for(let k=0;k<1800;k++){
  sim.advance(1/60,1,0)
  air=Math.max(air,sim.air)
  deep=Math.max(deep,desert(sim.x,sim.z)-sim.y)
  clear=Math.max(clear,sim.y-desert(sim.x,sim.z))
  attitude=Math.max(attitude,Math.abs(sim.pitch))
 }
 assert(air>0&&air<5&&deep<.45&&Number.isFinite(sim.v))
 console.log({angle,air,deep,clear,attitude})
}
function gradeRun(grade,hz){
 const body=vehicle((x,z)=>-grade*z)
 for(let i=0;i<11*hz;i++)body.advance(1/hz,i<hz?0:1,0)
 assert.equal(body.contacts,4)
 let kph=body.v*3.6
 body.recover()
 assert(Math.abs(body.v)<1e-6)
 assert(Number.isFinite(body.y))
 return kph
}
let speeds=[.25,0,-.25].map(g=>gradeRun(g,60))
console.log('10s uphill / flat / downhill km/h',speeds)
assert(speeds[0]<speeds[1]*.8&&speeds[2]>speeds[1]*1.2)
assert(Math.abs(gradeRun(.25,30)-speeds[0])<.1)
// A landing must build traction over time, including on an individual tire.
const jump=vehicle((x,z)=>Math.max(0,Math.min(3,(-z-45)*.23,(z+73)*.23)))
let airborne=false,initialGrip=null,takeoffSpeed=0,landingSpeed=null
for(let k=0;k<1080;k++){
 jump.advance(1/120,1,0)
 if(jump.air>.2&&!airborne){airborne=true;takeoffSpeed=jump.v}
 if(airborne&&jump.contacts===4&&landingSpeed===null)landingSpeed=jump.v
 if(airborne&&jump.contacts&&initialGrip===null)
  initialGrip=jump.tires.find(t=>t.touch).grip
}
// Full suspension compression on this ramp used to catch a triangle edge
// and eliminate nearly all forward speed before the fourth tire landed.
assert(landingSpeed>takeoffSpeed*.85,'skid plate snagged on landing')
console.log({takeoffSpeed,landingSpeed})
assert(initialGrip!==null&&initialGrip<.4)
assert(jump.tires.every(t=>t.grip>.95))
const slide=vehicle(flat)
run(slide,240,1,0)
run(slide,60,1,1)
const side=Math.abs(slide.tires[1].slip)
assert(side>1)
run(slide,150,1,0)
assert(Math.abs(slide.tires[1].slip)<.2)
console.log({initialGrip,side})

for(const softness of [0,1]){
 const settled=vehicle(flat,0,()=>1-softness,()=>softness)
 run(settled,180,0,0)
 assert(Math.abs(settled.y+.034*softness)<.002)
 assert(settled.tires.every(t=>t.touch&&Math.abs(t.sink-.034*softness)<.002))
}
const crossing=vehicle(flat,0,()=>0,(_,z)=>z<0?1:0)
run(crossing,180,0,0)
assert(crossing.tires.every((t,i)=>i%2?t.sink===0:t.sink>.025))
crossing.reset(0,20)
run(crossing,120,0,0)
assert(crossing.tires.every(t=>t.sink===0))

// Isolate yielding ground from the existing compaction-based grip model.
for(const direction of [-1,1]){
 const hard=vehicle(flat),sand=vehicle(flat,0,flat,()=>1)
 for(const body of [hard,sand]){
  run(body,120,0,0)
  run(body,60,direction,0)
 }
 assert(sand.tires.some(t=>t.sink>.038))
 assert(direction*sand.v>0&&Math.abs(sand.v)<Math.abs(hard.v))
 const before=Math.abs(sand.v)
 run(sand,20,0,0)
 assert(Math.abs(sand.v)<before)
}

function cornerEntry(handbrake){
 const body=vehicle(flat)
 run(body,240,1,0)
 for(let i=0;i<30;i++)body.advance(1/60,1,1,handbrake)
 return body
}
const normalTurn=cornerEntry(false),drift=cornerEntry(true)
assert(drift.sideSpeed>normalTurn.sideSpeed*1.5)
assert(drift.v<normalTurn.v&&drift.contacts===4)
assert(drift.yaw>normalTurn.yaw)
run(drift,180,0,0)
assert(Math.abs(drift.sideSpeed)<.5)
