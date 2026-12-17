import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {moonStrength,lowBeam} from './night.mjs'
const moon=new Vector3(0,1,0),sun=new Vector3(0,-1,0)
assert.equal(moonStrength(1,moon,sun),0)
assert.equal(moonStrength(0,moon,moon),0)
assert(moonStrength(0,moon,sun)>moonStrength(0,moon,new Vector3(1,0,0)))
assert.equal(lowBeam(0,.3),0)
assert(lowBeam(0,.025)>lowBeam(.65,.025))
assert(lowBeam(0,-.2)>0)
assert(lowBeam(.3,.12)>lowBeam(-.3,.12))
console.log('Moon phases, beam cutoff and peripheral spill passed')
assert.equal(lowBeam(1,0),0)
