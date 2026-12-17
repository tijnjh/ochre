import assert from 'node:assert/strict'
import {Color} from 'three'
import {collect,deposits} from './deposits.mjs'
const [left,right,split,air]=deposits()
const tire={touch:true,compaction:0,slip:1}
const red=new Color(1,0,0)
collect(left,tire,red,100)
collect(right,{...tire,compaction:1},red,100)
collect(air,{...tire,touch:false},red,100)
assert(left.w>right.w&&right.w>air.w&&air.w===0)
for(let i=0;i<100;i++)collect(split,tire,red,1)
assert(Math.abs(left.w-split.w)<1e-12)
collect(left,tire,new Color(0,0,1),50)
assert(left.x>0&&left.z>0&&right.z===0)
console.log('Wheel sediment coverage and soil mixing passed')
