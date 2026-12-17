import assert from 'node:assert/strict'
import {vehicle} from './suspension.mjs'
import {saveLocation,restoreLocation} from './location.mjs'
const data=new Map()
delete globalThis.sessionStorage
globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
const terrain=(x,z)=>.16*x+.09*z
const car=vehicle(terrain)
restoreLocation(car)
car.reset(127,-532,1.3)
for(let i=0;i<180;i++)car.advance(1/60,1,.25)
saveLocation(car)
const fresh=vehicle(terrain)
restoreLocation(fresh)
for(const name of ['centerX','centerZ','yaw'])assert(Math.abs(fresh[name]-car[name])<1e-6)
assert.equal(Math.abs(fresh.v),0)
fresh.recover()
assert.equal(fresh.centerX,car.centerX)
const key=[...data.keys()][0]
for(const bad of ['{','null','{"x":3,"z":null,"yaw":1}']){
 data.set(key,bad)
 const initial=vehicle(terrain)
 restoreLocation(initial)
 assert.equal(initial.centerX,0)
}
delete globalThis.localStorage
restoreLocation(car);saveLocation(car)
console.log('Location tests passed')
assert.equal(saveLocation(car),false)
globalThis.sessionStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('Storage disabled')}})
assert.equal(saveLocation(car),true)
const reloaded=vehicle(terrain)
assert.equal(restoreLocation(reloaded),true)
assert.equal(reloaded.centerZ,car.centerZ)
delete globalThis.sessionStorage
globalThis.history={state:{other:1},replaceState(state){this.state=state}}
car.reset(-410,217,1.5)
assert.equal(saveLocation(car),true)
assert.equal(history.state.other,1)
assert.equal(restoreLocation(reloaded),true)
assert.equal(reloaded.centerX,-410)
assert.equal(reloaded.centerZ,217)
console.log('Fallback tests passed')
