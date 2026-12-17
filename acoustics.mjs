import start from './mats/ford-v8.mp3'
import idle from './mats/mustang.mp3'

export function acoustics(ctx,output,layer){
 const cabin=ctx.createBiquadFilter(),delay=ctx.createDelay(1),echo=ctx.createGain(),filter=ctx.createBiquadFilter()
 cabin.frequency.value=18000;filter.frequency.value=1800;echo.gain.value=0
 cabin.connect(output);cabin.connect(delay).connect(filter).connect(echo).connect(output)
 let recording
 ctx.decodeAudioData(start.slice().buffer).then(buffer=>{
  const src=ctx.createBufferSource(),gain=ctx.createGain()
  src.buffer=buffer;gain.gain.value=.45;src.connect(gain).connect(cabin);src.start()
 }).catch(console.warn)
 ctx.decodeAudioData(idle.slice().buffer).then(buffer=>{
  const length=Math.floor(buffer.sampleRate*6),fade=Math.floor(buffer.sampleRate*.12)
  const loop=ctx.createBuffer(buffer.numberOfChannels,length,buffer.sampleRate)
  for(let i=0;i<buffer.numberOfChannels;i++){
   const data=buffer.getChannelData(i),out=loop.getChannelData(i)
   out.set(data.subarray(fade,fade+length))
   for(let j=0;j<fade;j++)out[length-fade+j]+=(data[j]-out[length-fade+j])*j/fade
  }
  recording=layer(loop,'lowpass',2200,.65)
 }).catch(console.warn)
 let previous,elapsed=0,wall=100
 return {cabin,update(dt,inside,rpm,load,distance,measure){
  elapsed+=dt
  if(elapsed>.16){wall=measure();elapsed=0}
  const now=ctx.currentTime,radial=dt&&previous!==undefined?(distance-previous)/dt:0
  previous=distance
  const doppler=inside?1:343/(343+Math.max(-24,Math.min(24,radial)))
  recording?.(Math.min(3.35,rpm/830)*doppler,.35+load*.19,1800+rpm*.5)
  cabin.frequency.setTargetAtTime(inside?1250:18000,now,.08)
  delay.delayTime.setTargetAtTime(wall*2/343,now,.12)
  echo.gain.setTargetAtTime((inside?.08:.32)*Math.max(0,1-wall/95),now,.1)
 }}
}
