import {bake} from './occlusion.mjs'
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1})
await bake('fastback',g=>g.scale(2.92,2.92,2.92))
