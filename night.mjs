import {smooth} from './noise.mjs'

// Normalized projector coordinates, positive Y above the beam axis.
export function lowBeam(x,y){
 const cutoff=1-smooth((y-.075-.055*Math.tanh(x*6))/.095)
 const hotspot=Math.exp(-7*x*x-49*(y-.025)**2)
 const spill=Math.exp(-2.8*x*x-9*(y+.17)**2)
 return cutoff*(.72*hotspot+.28*spill)*(1-smooth((Math.abs(x)-.76)/.23))
}

export function moonStrength(day,moon,sun){
 const phase=(1-moon.dot(sun))*.5
 return .115*phase*phase*smooth(moon.y/.28)*(1-smooth(day/.32))
}
