const clamp=x=>Math.max(0,Math.min(1,x))
const ratios=[520,321,221,167,128]
export function drivetrain(){
 const motor={rpm:780,gear:0,shift:0,temperature:36}
 motor.step=(dt,speed,throttle)=>{
  motor.shift=Math.max(0,motor.shift-dt)
  if(!motor.shift){
   const rpm=speed*ratios[motor.gear]
   if(motor.gear<4&&rpm>4950){motor.gear++;motor.shift=.24}
   else if(motor.gear&&rpm<2050){motor.gear--;motor.shift=.15}
  }
  const load=motor.shift?0:Math.abs(throttle)
  const target=Math.min(6500,Math.max(780+load*780,speed*ratios[motor.gear]))
  motor.rpm+=(target-motor.rpm)*(1-Math.exp(-dt*8))
  motor.temperature+=dt*((.32+load*1.35)-(motor.temperature-32)*(.014+.00023*speed))
  motor.temperature=Math.min(145,motor.temperature)
  const torque=1-.19*((motor.rpm-3300)/3400)**2
  return torque*(motor.shift ? .34 : 1)
 }
 return motor
}
// A bank of dust advects with the prevailing wind. Keep neighbouring
// centres far enough apart that only one can enter the visible terrain.
export function stormCenter(x,z,seconds){
 const u=seconds*7-1180,v=seconds*1.93-325
 return [u+3600*Math.round((x-u)/3600),v+3600*Math.round((z-v)/3600)]
}
export function localStorm(x,z,center){
 const r=Math.hypot((x-center[0])/390,(z-center[1])/680)
 const t=clamp((1-r)/.57)
 return t*t*(3-2*t)
}
export function weather(x,z,seconds,center=stormCenter(x,z,seconds)){
 const front=Math.sin(x*.0014+z*.00053-seconds*.008+2.9)+.16*Math.sin(z*.004-seconds*.017)
 const t=clamp((front-.61)/.42)
 return Math.max(t*t*(3-2*t),localStorm(x,z,center))
}

// Broad clear spells drift across the desert independently of the dust banks.
export function clearSky(x,z,seconds,storm){
 const front=Math.cos(seconds*.019-x*.00072-z*.00035)
 const t=clamp((front-.12)/.56)
 return t*t*(3-2*t)*(1-storm)
}

export const weatherModes=['Auto','Clear','Cloudy','Sandstorm']
export function weatherAt(mode,x,z,seconds){
 if(mode==='Auto'){
  const front=stormCenter(x,z,seconds)
  const storm=weather(x,z,seconds,front)
  return {front,storm,clarity:clearSky(x,z,seconds,storm)}
 }
 // Keep the volumetric dust bank beyond the visible range in fair weather.
 const dusty=mode==='Sandstorm'
 return {front: dusty?[x,z]:[x+3600,z],storm: dusty?1:0,clarity:mode==='Clear'?1:0}
}
