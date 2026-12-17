const clamp=x=>Math.max(0,Math.min(1,x))
const ratios=[520,321,221,167,128]
export function drivetrain(){
 const motor={rpm:780,gear:0,shift:0,temperature:36,damage:0,miss:0,clock:0}
 motor.step=(dt,speed,throttle)=>{
  motor.clock+=dt
  motor.shift=Math.max(0,motor.shift-dt)
  if(!motor.shift){
   const rpm=speed*ratios[motor.gear]
   if(motor.gear<4&&rpm>4950){motor.gear++;motor.shift=.24}
   else if(motor.gear&&rpm<2050){motor.gear--;motor.shift=.15}
  }
  const load=motor.shift?0:Math.abs(throttle)
  const target=Math.min(6500,Math.max(780+load*780,speed*ratios[motor.gear]))
  motor.rpm+=(target-motor.rpm)*(1-Math.exp(-dt*8))
  motor.temperature+=dt*((.32+load*1.35)*(1+motor.damage*.6)-(motor.temperature-32)*(.014+.00023*speed)*(1-.55*motor.damage))
  motor.temperature=Math.min(145,motor.temperature)
  const hot=clamp((motor.temperature-112)/24)
  motor.miss=hot>.1&&Math.sin(motor.clock*31+Math.sin(motor.clock*8))>1-hot*.55 ? .68 : 0
  const torque=1-.19*((motor.rpm-3300)/3400)**2
  return torque*(motor.shift ? .34 : 1)*(1-.42*hot)*(1-motor.miss)
 }
 return motor
}
export function weather(x,z,seconds){
 const front=Math.sin(x*.0014+z*.00053-seconds*.008+2.9)+.16*Math.sin(z*.004-seconds*.017)
 const t=clamp((front-.61)/.42)
 return t*t*(3-2*t)
}
