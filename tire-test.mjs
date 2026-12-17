import assert from 'node:assert/strict'
import {ShaderLib,Vector4} from 'three'
import {compression,deflection,deformRubber} from './tire.mjs'
const loaded={touch:true,pressure:1,load:1}
const flat={...loaded,pressure:.18,load:1.65}
assert.equal(compression({...flat,touch:false}),0)
assert(compression(loaded)>compression({...loaded,load:.3}))
assert(compression(flat)>compression(loaded))
assert(.4264-compression(flat)>.288*.82)
assert(Math.abs(compression(flat)-deflection(flat)-.104*.82)<1e-8)
for(const material of [ShaderLib.standard,ShaderLib.depth]){
 const shader={...material,uniforms:{}}
 deformRubber(shader,new Vector4(),{value:0})
 assert.match(shader.vertexShader,/transformed\+=axis\*bite/)
}
console.log('Rubber clearance, airborne release and shadow deformation passed')
