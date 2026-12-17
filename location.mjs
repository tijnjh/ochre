const key='ochre.location.v1'
function valid(p){
 return p&&[p.x,p.z,p.yaw].every(Number.isFinite)&&Math.max(Math.abs(p.x),Math.abs(p.z))<=1e7&&Math.abs(p.yaw)<=Math.PI
}
export function restoreLocation(car){
 let newest
 function consider(p){
  if(valid(p)&&(!newest||(p.time||0)>(newest.time||0)))newest=p
 }
 for(const name of ['localStorage','sessionStorage']){
  try{consider(JSON.parse(globalThis[name].getItem(key)))}catch{}
 }
 try{consider(history.state?.[key])}catch{}
 if(!newest)return false
 car.reset(newest.x,newest.z,newest.yaw)
 return true
}

export function saveLocation(car){
 const {centerX:x,centerZ:z,yaw}=car
 const p={x,z,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),time:Date.now()}
 if(!valid(p))return false
 const value=JSON.stringify(p)
 let saved=false
 for(const name of ['localStorage','sessionStorage']){
  try{
   const store=globalThis[name]
   store.setItem(key,value)
   if(store.getItem(key)===value)saved=true
  }catch{}
 }
 // The current navigation entry can survive reload even without web storage.
 if(!saved){
  try{
   history.replaceState({...history.state,[key]:p},'')
   saved=history.state?.[key]?.time===p.time
  }catch{}
 }
 return saved
}
