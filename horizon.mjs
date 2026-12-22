import * as T from 'three'
import {smooth, mix} from './noise.mjs'

// The skyline is the real one around Badwater Basin in Death Valley: USGS
// elevation data draped with USGS aerial photographs, projected onto a
// cylinder of azimuth by slope. The sky and the sun share its profile.
const {toHalfFloat}=T.DataUtils
const low=-.004,span=.168,tau=2*Math.PI
export function horizon(bytes){
 const stored=new Uint16Array(bytes.slice().buffer),count=stored.length
 const profile=Float32Array.from(stored,v=>low+span*v/65535)
 // Two rows of half a turn each, to stay within the texture size limit.
 const texture=new T.DataTexture(Uint16Array.from(profile,toHalfFloat),count/2,2,T.RedFormat,T.HalfFloatType)
 texture.needsUpdate=true
 function sunlight(y,sun){
  const p=(Math.atan2(sun.z,sun.x)/tau+.5)*count,i=Math.floor(p)
  const peak=mix(profile[i%count],profile[(i+1)%count],p-i)-y/9000
  return smooth((sun.y-Math.hypot(sun.x,sun.z)*peak+.01)/.02)
 }
 return {texture,sunlight}
}

export const mountainsGLSL=`
uniform sampler2D skyline,rangeColour,rangeRelief;uniform vec3 clearSun;
float spurHash(vec2 q){vec3 p=fract((q.xyx+.37)*vec3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float spurNoise(vec2 q){
 vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(spurHash(i),spurHash(i+vec2(1,0)),f.x),mix(spurHash(i+vec2(0,1)),spurHash(i+1.),f.x),f.y);
}
float ridge(float turn){
 ivec2 size=textureSize(skyline,0);int count=size.x*2;
 float at=turn*float(count)-.5;int i=int(floor(at))+count;
 int a=i%count,b=(i+1)%count;
 return mix(texelFetch(skyline,ivec2(a%size.x,a/size.x),0).r,texelFetch(skyline,ivec2(b%size.x,b/size.x),0).r,fract(at));
}
vec3 mountains(vec3 col,vec3 d,float glare){
 float slope=d.y/max(.0001,length(d.xz));
 if(slope>.2)return col;
 vec2 uv=vec2(atan(d.z,d.x)*.15915494+.5,(slope-(${low}))/${span});
 vec2 gx=dFdx(uv),gy=dFdy(uv);gx.x-=round(gx.x);gy.x-=round(gy.x);
 float crest=ridge(uv.x)-slope,aa=max(.00004,.6*fwidth(slope));
 float cover=smoothstep(-aa,aa,crest);
 if(cover<=0.)return col;
 float turn=uv.x,footing=length(vec2(length(vec2(gx.x,gy.x))*6.28318531,length(vec2(gx.y,gy.y))*${span}))*.7;
 // The photographs hold two half turns, one above the other, each with 32
 // spare columns at both ends.
 float turned=floor(fract(uv.x)*2.);
 uv=vec2(((fract(uv.x)*2.-turned)*8128.+32.)/8192.,.5*(clamp(uv.y,.003,.997)+1.-turned));
 gx*=vec2(1.984375,.5);gy*=vec2(1.984375,.5);
 vec3 rock=textureGrad(rangeColour,uv,gx,gy).rgb;
 // Seen from above, haze flattens the rock. Restore its contrast, mostly in
 // the finest detail.
 vec3 fine=textureGrad(rangeColour,uv,gx*4.,gy*4.).rgb,around=textureGrad(rangeColour,uv,gx*24.,gy*24.).rgb;
 const vec3 third=vec3(.333);
 rock*=clamp(pow(dot(rock,third)/max(.01,dot(fine,third)),1.7)*pow(dot(fine,third)/max(.01,dot(around,third)),.2),.3,2.2);
 vec3 relief=textureGrad(rangeRelief,uv,gx,gy).rgb;
 vec3 face=vec3(relief.r*2.-1.,0.,relief.g*2.-1.);
 face.y=sqrt(max(.02,1.-dot(face,face)));
 // Pools and shaded banks photographed on the flats read as holes from here.
 float level=smoothstep(.9,.97,face.y);
 rock=mix(rock,max(rock,around*.78),level);
 // Creosote scrub on the fans and broken rock above are both finer than the
 // photographs. Bushes stand upright, so they keep their shape at a glancing
 // view. Each octave fades out before it aliases.
 float away=max(.6,42.*relief.b*relief.b),octave=log2(away*330.),low0=floor(octave);
 float bushy=smoothstep(.88,.975,face.y);
 vec2 view=vec2(turn*6.28318531,slope);
 for(int k=0;k<3;k++){
  float size=exp2(low0+float(k)),seen=(1.-smoothstep(.5,1.4,footing*size))*(k==0?1.-(octave-low0):k==1?1.:octave-low0);
  if(seen<=0.)continue;
  vec2 q=mat2(.8,.6,-.6,.8)*view*size*1.12+float(k)*17.3+low0*5.1;
  float n=spurNoise(q),lumps=spurNoise(q*.13+3.);
  rock*=1.+(1.-bushy)*.9*(n-.5)*seen;
  // Gullies and ribs run down the bare slopes.
  vec2 g=view*size*vec2(.8,.42)+vec2(.5*view.y*size*sign(face.x),0.)+float(k)*31.7;g.x+=.7*spurNoise(g*.45);
  float rib=spurNoise(g),beside=spurNoise(g+vec2(.3,0.));
  face.x+=1.5*(rib-beside)*seen*(1.-bushy);
  rock*=1.-.5*(1.-bushy)*seen*smoothstep(.4,.15,rib);
  // One jittered bush per cell, sparser where the ground is pale and salty.
  vec2 plot=view*size*.9+float(k)*9.7+low0*3.3;plot.x+=spurHash(vec2(floor(plot.y),7.))*9.;
  vec2 id=floor(plot),off=fract(plot)-.5-.55*(vec2(spurHash(id+3.),spurHash(id+61.))-.5);
  float girth=.16+.24*spurHash(id+17.),bush=1.-smoothstep(girth*.55,girth,length(off*vec2(.85,1.15)));
  bush*=step(spurHash(id+29.),.08+.95*smoothstep(.3,.7,lumps));
  rock=mix(rock,rock*vec3(.36,.38,.31),bushy*seen*.8*bush);
 }
 face=normalize(face);
 vec3 key=day<.32?moon:sun;
 // Desert varnish: bare slopes read darker and greyer from the valley floor.
 rock=mix(rock,vec3(dot(rock,third)),.3)*mix(.5,.72,bushy);
 vec3 lit=rock*(clearSun*(.37*max(0.,dot(face,key))+.2*pow(max(0.,dot(face,key)),1.6))+mix(edge,top,.5)*day*(.17+.12*face.y));
 // Kilometres of air. Blue light scatters in first, dust greys the rest.
 float far=42.*relief.b*relief.b;
 vec3 through=exp(-far*mix(vec3(.075,.085,.1),vec3(.03,.036,.047),clarity));
 vec3 air=mix(edge,top,.22*clarity)*mix(1.,.86,clarity)+vec3(.34,.26,.17)*day*glare;
 // Fine dust hangs in that air and takes most of the blue out of it.
 air=mix(air,dot(air,third)*vec3(1.03,1.,.98),.5*day);
 lit=lit*through+air*(1.-through);
 lit=mix(lit,edge,.22*exp(-max(0.,slope)*260.));
 // Without sunlight the far ranges sink into the same haze as the ground.
 lit=mix(lit,edge,max(.7*(1.-day),storm*.96));
 return mix(col,lit,cover);
}`
