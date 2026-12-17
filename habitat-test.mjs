import assert from 'node:assert/strict'
import {catchment,suitability} from './habitat.mjs'
const valley=catchment((x,z)=>Math.abs(x)*.13+z*.035)
const wash=valley.sample(0,0),slope=valley.sample(60,0)
assert(wash.runoff>slope.runoff)
assert(suitability('grass',2,wash,.5)>suitability('grass',2,slope,.5))
for(const plant of ['grass','sage','yucca','snag']){
 assert.equal(suitability(plant,.1,wash,1),0)
 assert.equal(suitability(plant,2,{runoff:4.7,grade:.8},1),0)
 assert.equal(suitability(plant,2,catchment((x,z)=>-Math.abs(x)).sample(0,0),1),0)
}
for(let x=0;x<1000;x+=5)for(let z=0;z<200;z+=5)valley.sample(x,z)
valley.prune(1000,0)
assert.deepEqual(valley.sample(0,0),wash)
console.log('Habitat tests passed',wash,slope)
