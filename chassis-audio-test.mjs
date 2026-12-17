import assert from 'node:assert/strict'
import {vehicle} from './suspension.mjs'
import {chassisEvents,voice} from './chassis-audio.mjs'
function drive(terrain,hz=60){
 const car=vehicle(terrain),events=[]
 car.onChassisSound=chassisEvents((kind,force,side,delay=0)=>{
  assert(force>0&&force<=1&&Math.abs(side)<=1)
  events.push({kind,force,delay})
 })
 for(let i=0;i<9*hz;i++)car.advance(1/hz,1,0)
 return events
}
assert.deepEqual(drive(()=>0),[])
const ramp=(x,z)=>Math.max(0,Math.min(3,(-z-45)*.23,(z+73)*.23))
for(const hz of [30,60,120]){
 const events=drive(ramp,hz)
 assert.equal(events.filter(e=>e.kind==='impact').length,1)
 assert(events.some(e=>e.kind==='clank'&&e.delay>0))
}
const rough=drive((x,z)=>.16*Math.sin(.85*z)+.1*Math.sin(z*.6+x))
assert(rough.some(e=>e.kind==='creak'))
assert(rough.some(e=>e.kind==='knock'))
for(const kind of ['creak','impact','knock','clank']){
 for(const sr of [44100,48000]){
  const pcm=voice(kind,sr)
  assert(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<=1))
  assert(pcm.some(x=>Math.abs(x)>.9))
  assert(Math.abs(pcm.at(-1))<.01)
 }
}
console.log('Chassis audio tests passed')
