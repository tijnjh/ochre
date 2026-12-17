import {bake} from './occlusion.mjs'
await bake('rally',(g,matrix)=>g.applyMatrix4(matrix))
