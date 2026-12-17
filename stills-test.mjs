import {mock} from 'node:test';import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {stills} from './stills.mjs'
let clicks=0
const ctx={drawImage(){},globalAlpha:0}
const canvas={style:{},getContext:()=>ctx,toBlob:fn=>fn(new Blob())}
globalThis.document={body:{appendChild(){}},createElement:t=>t==='canvas'?canvas:{click(){clicks++}}}
mock.method(globalThis,"setTimeout",fn=>fn())
const camera=new PerspectiveCamera(59,1.5,.08,2300)
camera.position.set(3,2,9)
camera.lookAt(0,1,0)
const origin=camera.position.clone()
const subject=camera.getWorldDirection(origin.clone()).multiplyScalar(9.8).add(origin)
const mode=stills({domElement:{width:1200,height:800}},camera)
mode.toggle()
mode.zoom(-200)
assert(camera.fov<39)
mode.save()
const offsets=new Set()
for(let i=0;i<8;i++){
 mode.before()
 camera.updateMatrixWorld()
 const projected=subject.clone().project(camera)
 assert(Math.abs(projected.x*600)<.5&&Math.abs(projected.y*400)<.5)
 offsets.add([camera.view.offsetX,camera.view.offsetY].join())
 mode.after()
 assert(camera.position.equals(origin))
 assert.equal(camera.view.enabled,false)
 assert.equal(ctx.globalAlpha,1/(i+1))
}
assert.equal(offsets.size,8)
assert.equal(clicks,1)
assert(mode.ready)
mode.zoom(200)
assert(!mode.ready)
mode.toggle()
assert.equal(camera.fov,59)
assert(canvas.hidden)
console.log('Photo controls and queued export passed')
