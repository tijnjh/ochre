const clamp=x=>Math.min(1,Math.max(0,x))

// Sample at the suspension rate so even a short landing between frames counts.
export function chassisEvents(play){
 const last=[0,0,0,0]
 let initialized=false,knock=0,impactLock=0,groan=0,travel=0,twist=0,previousRoll=0
 return (body,dt,impulse,flight)=>{
  const tires=body.tires
  const diagonal=tires[0].length+tires[3].length-tires[1].length-tires[2].length
  let compression=0,side=0
  tires.forEach((t,i)=>{
   const speed=(last[i]-t.length)/dt
   if(t.touch&&speed>compression){compression=speed;side=i<2?-1:1}
   last[i]=t.length
  })
  const strain=Math.abs(diagonal-twist)+.82*Math.abs(body.roll-previousRoll)
  previousRoll=body.roll;twist=diagonal
  if(!initialized){initialized=true;return}
  knock-=dt;groan-=dt;impactLock-=dt
  const landing=flight>.065&&body.contacts>0
  // Chassis strikes can precede wheel contact on a sharp crest.
  const strike=clamp((impulse-.35)/3.3)
  if(landing||strike>.03){
   if(impactLock<=0){
    const force=Math.max(strike,landing?clamp(.13+flight*.91):0)
    play('impact',force,side*.25)
    if(force>.21)play('clank',force*.69,-side*.36,.044)
    impactLock=.18;knock=.22;groan=.13;travel=0
   }
  }
  if(!body.contacts){travel=0;return}
  const moving=clamp(Math.abs(body.v)/2)
  if(knock<=0&&compression>.72&&moving>.15){
   play('knock',clamp((compression-.34)*.47)*moving,side*.48)
   knock=.19+Math.random()*.1
  }
  // Accumulate flex rather than triggering at fixed intervals.
  travel+=moving*(Math.min(strain,.024)+Math.min(compression,2)*dt*.42)
  if(groan<=0&&travel>.083){
   play('creak',.22+.78*clamp(strain*42+compression*.22),side*.4,0,compression)
   travel=0;groan=.46+Math.random()*.46
  }
 }
}

// Excite damped resonances with rubber friction, sheet metal chatter or a
// single heavy impulse. Build variations once, outside the physics loop.
export function voice(kind,sr,random=Math.random){
 const creak=kind==='creak',heavy=kind==='impact',metal=kind==='clank'
 const duration=creak?.29+random()*.23:heavy?.46:metal?.26:.17
 const samples=new Float32Array(Math.ceil(sr*duration))
 const tones=creak?[142,253,421,784]:heavy?[47,78,123,238]:metal?[219,482,865,1515]:[87,169,318,610]
 const modes=tones.map((freq,i)=>{
  const r=Math.exp(-1/(sr*(heavy?.102:metal?.055:creak?.014:.031))*(1+i*.36))
  return {a:2*r*Math.cos(2*Math.PI*freq*(.9+.2*random())/sr),b:r*r,y:0,z:0}
 })
 let peak=0,next=0,pulse=0,low=0
 for(let i=0;i<samples.length;i++){
  const t=i/sr,u=t/duration
  if(t>=next){
   pulse=.34+random()*.66
   next+=creak?(.005+.017*u+.009*random()):metal&&t<.082?.018+.041*random():duration
  }
  const hiss=random()*2-1
  low+=.27*(hiss-low)
  const input=pulse*(creak?low:hiss)
  pulse*=Math.exp(-1/(sr*(heavy?.021:creak?.003:.005)))
  let sum=0
  for(let k=0;k<modes.length;k++){
   const m=modes[k],y=input+m.a*m.y-m.b*m.z
   m.z=m.y;m.y=y
   sum+=y*(1+.35*k)
  }
  const envelope=creak?Math.sin(Math.PI*u)**.76:Math.min(1,t*900,(1-u)*10)
  samples[i]=sum*envelope
  peak=Math.max(peak,Math.abs(samples[i]))
 }
 for(let i=0;i<samples.length;i++)samples[i]/=peak||1
 return samples
}

export function chassisAudio(ctx,master){
 const levels={impact:.51,knock:.145,clank:.21,creak:.128}
 const bank={}
 for(const kind of Object.keys(levels)){
  bank[kind]=Array.from({length:4},()=>{
   const data=voice(kind,ctx.sampleRate)
   const buf=ctx.createBuffer(1,data.length,ctx.sampleRate)
   buf.copyToChannel(data,0)
   return buf
  })
 }
 return chassisEvents((kind,force,side,delay=0,compression=0)=>{
  if(ctx.state!=='running')return
  const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner()
  source.buffer=bank[kind][Math.floor(Math.random()*4)]
  source.playbackRate.value=1.09+.15*clamp(compression)-.18*force+.12*(Math.random()-.5)
  gain.gain.value=levels[kind]*force
  pan.pan.value=side
  source.connect(gain).connect(pan).connect(master)
  source.onended=()=>{source.disconnect();gain.disconnect();pan.disconnect()}
  source.start(ctx.currentTime+delay)
 })
}
