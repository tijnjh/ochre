// Route rainfall down the terrain. Each sample represents a 5 m square.
// A fixed upstream limit keeps catchments identical as the car moves.
const step=5, reach=8
function ramp(a,b,x){
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
 return t*t*(3-2*t)
}
export function catchment(height){
 const cells=new Map()
 function cell(i,j){
  const key=i+','+j
  let c=cells.get(key)
  if(!c){
   c={i,j,y:height(i*step,j*step),water:[1]}
   cells.set(key,c)
  }
  return c
 }
 function slopes(c){
  if(c.edges)return
  const {i,j,y}=c
  c.edges=[]
  let total=0,grade=0
  for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
   if(!u&&!v)continue
   const other=cell(i+u,j+v),drop=(y-other.y)/(step*Math.hypot(u,v))
   grade=Math.max(grade,Math.abs(drop))
   if(drop>0)total+=drop*drop
   else if(drop<0)c.edges.push({other,weight:drop*drop})
  }
  c.total=total
  c.grade=grade
 }
 function water(c,depth){
  if(c.water[depth]!==undefined)return c.water[depth]
  slopes(c)
  let amount=1
  for(const {other,weight} of c.edges){
   slopes(other)
   amount+=weight/other.total*water(other,depth-1)
  }
  return c.water[depth]=amount
 }
 function sample(x,z){
  const u=x/step,v=z/step,i=Math.floor(u),j=Math.floor(v)
  let runoff=0,grade=0
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){
   const c=cell(i+a,j+b),w=(a?u-i:1-u+i)*(b?v-j:1-v+j)
   runoff+=w*Math.log2(water(c,reach))
   grade+=w*c.grade
  }
  return {runoff,grade}
 }
 let lastX=Infinity,lastZ=Infinity
 function prune(x,z){
  if(Math.abs(x-lastX)<24&&Math.abs(z-lastZ)<24)return
  lastX=x;lastZ=z
  if(cells.size<6400)return
  for(const [key,c] of cells)if(Math.abs(c.i*step-x)>180||Math.abs(c.j*step-z)>180)cells.delete(key)
 }
 return {sample,prune}
}

export function suitability(kind,b,{runoff,grade},patch){
 const basin=ramp(1.05,1.9,b)*(1-.83*ramp(2.7,3.8,b))
 const soil=ramp(.48,.81,b)*(.2+.8*basin)
 const moisture=runoff+.95*(patch-.5)
 const stable=1-ramp(.34,.62,grade)
 const bank=ramp(3.15,4.35,moisture)*(1-ramp(5,6.6,runoff))
 if(kind==='yucca')return soil*stable*bank*ramp(.065,.19,grade)*2.1
 if(kind==='sage')return soil*stable*bank*2
 if(kind==='snag')return soil*stable*ramp(4.4,5.6,moisture)*1.3
 // Dry tussocks persist above the wetter channel banks in broken bands.
 const tussocks=.78*ramp(.36,.64,patch)*ramp(1.25,2.85,runoff)
 return soil*stable*Math.max(tussocks,ramp(3.52,4.75,moisture)*(1-.74*ramp(5.5,6.8,runoff))*2)
}
