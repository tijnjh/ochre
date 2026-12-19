import {smooth} from './noise.mjs'

// Normalized projector coordinates, positive Y above the beam axis.
export function lowBeam(x,y){
 const cutoff=1-smooth((y-.038-.048*Math.tanh(x*6))/.18)
 const hotspot=Math.exp(-7*x*x-49*(y-.025)**2)
 const spill=Math.exp(-3.2*x*x-6*(y+.17)**2)
 // fade over the outer half so an edge-on view of the cone shows no seam
 const skirt=Math.exp(-3.3*x*x-3.9*(y+.32)**2)*(1-smooth((y+.05)/.35))
 return (cutoff*(.68*hotspot+.22*spill)+.10*skirt)*(1-smooth((Math.abs(x)-.36)/.64))
}

export function moonStrength(day,moon,sun){
 const phase=(1-moon.dot(sun))*.5
 return .115*phase*phase*smooth(moon.y/.28)*(1-smooth(day/.32))
}
