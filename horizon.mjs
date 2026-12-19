import * as T from 'three'
import {noise, smooth, mix} from './noise.mjs'

// Each channel stores a skyline slope. The sky and the sun sample the same
// circular profile, including across the seam at the negative X axis.
const count=4096, tau=2*Math.PI
const ranges=[2400,5200,11000]
export function horizon(){
 const data=new Uint8Array(count*4)
 const texture=new T.DataTexture(data,count,1)
 texture.wrapS=T.RepeatWrapping
 texture.minFilter=texture.magFilter=T.LinearFilter
 const directions=Array.from({length:count},(_,i)=>{
  const a=tau*(i/count-.5)
  return [Math.cos(a),Math.sin(a)]
 })
 let lastX=Infinity,lastZ=Infinity
 function update(x,z){
  if(Math.hypot(x-lastX,z-lastZ)<2)return
  lastX=x;lastZ=z
  for(let i=0;i<count;i++){
   const [dx,dz]=directions[i]
   for(let j=0;j<3;j++){
    const scale=4+j*1.5
    const u=(dx+x/ranges[j])*scale+71*j,v=(dz+z/ranges[j])*scale
    const crest=smooth(noise(u,v))
    const foothills=noise(u*3,v*3)*.012+noise(u*8,v*8)*.003
    // Eroded spurs break up broad crests at several angular scales.
    const spurs=(noise(u*14,v*14)-.5)*.006+(noise(u*32,v*32)-.5)*.003
      +(noise(u*67,v*67)-.5)*.0015
    const slope=.012+j*.015+crest*(.032+j*.008)+foothills+spurs*(.4+crest)
    data[i*4+j]=Math.round(slope*1020)
   }
  }
  texture.needsUpdate=true
 }
 function sunlight(y,sun){
  const horizontal=Math.hypot(sun.x,sun.z)
  const p=(Math.atan2(sun.z,sun.x)/tau+.5)*count
  const i=Math.floor(p)
  let peak=0
  for(let j=0;j<3;j++){
   const slope=mix(data[4*(i%count)+j],data[4*((i+1)%count)+j],p-i)/1020
   peak=Math.max(peak,slope-y/ranges[j])
  }
  return smooth((sun.y-horizontal*peak+.01)/.02)
 }
 return {texture,update,sunlight}
}

export const mountainsGLSL=`
uniform sampler2D skyline;
vec3 mountains(vec3 col,vec3 d,float glare){
 if(d.y<-.32)return edge; if(d.y>.32)return col;
 float u=atan(d.z,d.x)/6.2831853+.5+.5/${count}.;
 vec3 peaks=texture2D(skyline,vec2(u,.5)).rgb*.25-cameraPosition.y/vec3(${ranges.map(r=>r+'.').join(',')});
 float slope=d.y/length(d.xz);
 float aa=max(.00065,fwidth(slope));
 vec3 flank=(texture2D(skyline,vec2(u+.0008,.5)).rgb-texture2D(skyline,vec2(u-.0008,.5)).rgb)*25.;
 for(int i=2;i>=0;i--){
  float depth=peaks[i]-slope;
  float haze=smoothstep(.0,.09,depth);
  float relief=clamp(flank[i],-1.,1.)*dot(sun,vec3(-d.z,0.,d.x));
  vec3 stone=mix(top,edge,.24)+day*vec3(.11,.065,.037)*(.71+.74*relief);
  vec3 air=edge+vec3(.34,.26,.17)*day*glare;
  vec3 rangeColor=mix(stone,air,.48+.105*float(i)+.26*haze);
  rangeColor=mix(rangeColor,edge,.47*smoothstep(.0,.065,-slope));
  col=mix(col,mix(rangeColor,edge,storm*.96),smoothstep(-aa,aa,depth));
 }
 return col;
}`
