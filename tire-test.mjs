import assert from 'node:assert/strict'
import {ShaderLib,Vector4} from 'three'
import {deflection,deformRubber,wheelRadius} from './tire.mjs'
const loaded={touch:true,load:1}
const heavy={...loaded,load:1.65}
assert.equal(deflection({...heavy,touch:false}),0)
assert(deflection(loaded)>deflection({...loaded,load:.3}))
assert(deflection(heavy)>deflection(loaded))
assert(wheelRadius-deflection(heavy)>.23)
assert.equal(deflection(heavy),.044)
for(const material of [ShaderLib.standard,ShaderLib.depth]){
 const shader={...material,uniforms:{}}
 deformRubber(shader,new Vector4(),{value:0})
 assert.match(shader.vertexShader,/transformed\+=axis\*bite/)
}
console.log('Rubber clearance, airborne release and shadow deformation passed')
