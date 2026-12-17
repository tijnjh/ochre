import {Vector4} from 'three'

// Linear soil colour and coverage for FL, RL, FR, RR.
export function deposits(){
 return Array.from({length:4},()=>new Vector4(0,0,0,0))
}

export function collect(layer,tire,soil,distance){
 if(!tire.touch||!distance)return
 const loose=1-.92*tire.compaction
 const pickup=1-Math.exp(-distance*loose*(.002+.003*Math.min(2,Math.abs(tire.slip))))
 const coverage=layer.w+(1-layer.w)*pickup
 if(!coverage)return
 const blend=pickup/coverage
 layer.x+=(soil.r-layer.x)*blend
 layer.y+=(soil.g-layer.y)*blend
 layer.z+=(soil.b-layer.z)*blend
 layer.w=coverage
}
