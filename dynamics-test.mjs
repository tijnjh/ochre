import assert from 'node:assert/strict'
import {drivetrain,weather,clearSky,weatherAt} from './dynamics.mjs'
import {vehicle} from './suspension.mjs'

const engine=drivetrain()
engine.step(1/120,25,1)
assert(engine.gear===1&&engine.rpm>780&&engine.rpm<1500)
for(let i=0;i<120*140;i++)assert(engine.step(1/120,16,1)>0)
assert(engine.temperature>36)
const hot=engine.temperature
for(let i=0;i<120*60;i++)engine.step(1/120,0,0)
assert(engine.temperature<hot)
const front=Array.from({length:1000},(_,i)=>weather(0,0,i))
assert(Math.max(...front)===1&&Math.min(...front)===0)
assert(front.every((v,i)=>!i||Math.abs(front[i-1]-v)<.05))
for(const height of [0,7]){
 const motor=drivetrain()
 const car=vehicle((x,z)=>Math.max(0,Math.min(height,(-z-45)*.34,(z+73)*.34)),0,()=>0,()=>0,motor)
 for(let i=0;i<1200;i++)car.advance(1/120,1,0)
 assert(car.tires.every(t=>t.touch))
 assert.equal(motor.damage,undefined)
 assert(car.tires.every(t=>t.leak===undefined))
 assert(car.v>15)
}
console.log('Drivetrain, landings and weather passed')
import {windAt} from './wind.mjs'
const breeze=windAt(12,30,18,0)
assert(breeze.equals(windAt(12,30,18,0)))
assert(breeze.distanceTo(windAt(120,30,18,0))>.1)
assert(windAt(12,30,18,1).length()>breeze.length()+5)
import {stormCenter,localStorm} from './dynamics.mjs'
const bank=stormCenter(0,0,170)
assert.equal(localStorm(...bank,bank),1)
assert.equal(localStorm(bank[0]+400,bank[1],bank),0)
assert(localStorm(bank[0]+300,bank[1],bank)>0)
assert.equal(stormCenter(0,0,171)[0]-bank[0],7)
assert.equal(localStorm(0,0,stormCenter(0,0,0)),0)

assert.equal(clearSky(0,0,0,weather(0,0,0)),1)
assert.equal(clearSky(0,0,100,0),0)
assert.equal(clearSky(0,0,0,1),0)
assert.equal(clearSky(0,0,330,0),1)

for(const [mode,storm,clarity] of [['Clear',0,1],['Cloudy',0,0],['Sandstorm',1,0],['Auto',1,0]]){
 const preset=weatherAt(mode,...bank,170)
 assert.equal(preset.storm,storm)
 assert.equal(preset.clarity,clarity)
 assert.equal(localStorm(...bank,preset.front),storm)
}
