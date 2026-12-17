import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const V=T.Vector3,{cos,sin,PI,min,max,abs}=Math
function sm(x){x=max(0,min(1,x));return x*x*(3-2*x)}

export const car=new T.Group(),wheels=[]
const iron='iron',steel='steel',glass='glass',red='red',rubber='rubber',black='black',headlight='headlight'
function part(g,name,x,y,z,parent=car){
 const o=new T.Mesh(g,null)
 o.name=name
 o.position.set(x,y,z)
 parent.add(o)
 return o
}
function box(m,x,y,z,w,H,d,b=.024,parent){return part(new RoundedBoxGeometry(w,H,d,1,b),m,x,y,z,parent)}
function panel(mat,rows){
 let points=[],uv=[],idx=[],N=rows[0].length
 rows.forEach((row,j)=>row.forEach((p,i)=>{
 let k=j*N+i;points.push(...p);uv.push(i/(N-1),j/(rows.length-1))
 if(i&&j)idx.push(k-N-1,k-N,k,k-N-1,k,k-1)
 }))
 let g=new T.BufferGeometry
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals()
 part(g,mat,0,0,0)
}
function rail(mat,r,pts){
 part(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new V(...p))),Math.max(6,pts.length*2),r,7),mat,0,0,0)
}
box(black,0,.56,0,1.44,.32,4.55)
for(let i of [-1,1]){
 let lip=[],crease=[]
 for(let k=0;k<=200;k++){
 let z=k*.024-2.4,d=abs(abs(z)-1.51),arch=Math.sqrt(max(0,.565**2-d*d)),bulge=Math.exp(-d*d*3),tip=sm((abs(z)-2.15)*4)
 let w=1.006+.105*bulge-.105*tip,lo=.435+arch,hi=1.105+.094*bulge+.045*sm(z)-.037*tip
 let P=(u,y)=>[i*u,y,z]
 if(d<.58)lip.push(P(w+.002,lo+.02))
 crease.push(P(w+.013,hi-.11))
 }
 for(let half of [lip.slice(0,lip.length/2),lip.slice(lip.length/2)])rail(black,.026,half)
 rail(steel,.009,crease)
 rail(black,.009,[[i*1.03,1.06,-.81],[i*1.028,.79,-.83],[i*1.023,.51,-.71],[i*1.012,.5,.56],[i*1.024,.68,.67],[i*1.03,1.09,.69]])
 box(steel,i*1.037,.98,.46,.045,.04,.22)
 box(black,i*1.006,.442,0,.09,.08,1.83)
 let a=[i*.939,1.097,-1.05],b=[i*.741,1.623,-.38],d=[i*.742,1.611,.55],e=[i*.941,1.14,1.65],f=[i*.935,1.12,.99]
 panel(glass,[[a,b],[f,d]])
 panel(iron,[[f,d],[e,[i*.762,1.6,.64]]])
 for(let [u,v,r] of [[a,b,.037],[b,d,.037],[d,f,.041],[d,e,.045],[a,f,.022],[[i*.927,1.12,.31],[i*.746,1.62,.24],.033]])rail(iron,r,[u,v])
 rail(steel,.022,[[i*.94,1.14,-.69],[i*1.107,1.24,-.68]])
 box(iron,i*1.13,1.265,-.68,.22,.115,.145,.05)
 box(glass,i*1.13,1.265,-.609,.187,.083,.012)
 for(let j of [-1,1]){
 let group=new T.Group;car.add(group);group.position.set(i*.987,.466,j*1.51);wheels.push(group)
 function disc(m,r,len,x){part(new T.CylinderGeometry(r,r,len,48),m,i*x,0,0,group).rotation.z=PI/2}
 function ring(m,r,t,x){part(new T.TorusGeometry(r,t,12,56),m,i*x,0,0,group).rotation.y=PI/2}
 disc(rubber,.454,.31,0);ring(rubber,.366,.093,.092);ring(rubber,.366,.093,-.092)
 disc(black,.278,.344,0);ring(steel,.262,.015,.182);ring(steel,.213,.009,.178);disc(steel,.108,.39,0)
 for(let k=0;k<8;k++){let a=k*PI/4
 box(steel,.177*i,.162*cos(a),.162*sin(a),.025,.146,.054,.009,group).rotation.x=a
 part(new T.CylinderGeometry(.014,.014,.028,6),black,i*.202,.076*cos(a),.076*sin(a),group).rotation.z=PI/2}
 for(let k=0;k<42;k++){let a=k*PI/21
 box(rubber,0,.456*cos(a),.456*sin(a),.302,.023,.049,.006,group).rotation.x=a}
 }
 for(let j of [-1,1]){
 let Z=j*2.4
 box(iron,i*.88,.79,Z,.15,.65,.085)
 for(let m of [.546,.795]){
 let lens=j>0?red:headlight
 for(let [r,off,mat] of [[.124,.049,steel],[.109,.064,black],[.09,.078,lens],[.063,.087,lens],[.046,.095,lens]]){
 part(new T.CylinderGeometry(r,r,.018,32),mat,i*m,.914,j*(2.4+off)).rotation.x=PI/2}
 }
 }
 for(let m of [.67,.815]){
 part(new T.CylinderGeometry(.069,.069,.48,28),steel,i*m,.433,2.32).rotation.x=PI/2
 part(new T.CircleGeometry(.056,28),black,i*m,.433,2.561)}
 // Bumper bolts, side markers and window seals
 for(let k of [-1,1]){
  let stud=part(new T.CylinderGeometry(.021,.021,.022,6),steel,i*.84,.64+k*.065,2.56)
  stud.rotation.x=PI/2
 }
 rail(steel,.012,[[i*.94,1.111,-1.035],[i*.94,1.12,.15],[i*.936,1.13,.97]])
 box(black,i*1.029,.837,2.14,.033,.081,.204)
 box(red,i*1.048,.837,2.14,.011,.049,.169)
 box(black,i*.84,.641,2.485,.073,.22,.14)
}
for(let j of [-1,1]){
 box(iron,0,.751,j*2.39,1.87,.609,.085,.04)
 box(black,0,.91,j*2.438,1.82,.285,.035)
 box(steel,0,.627,j*2.447,1.975,.114,.135,.043)
 box(iron,0,1.078,j*2.372,1.89,.079,.185)
}
for(let k=0;k<8;k++)box(steel,0,.794+k*.032,-2.46,.795,.009,.018)
panel(glass,[[[-.93,1.099,-1.06],[.93,1.099,-1.06]],[[-.74,1.621,-.38],[.74,1.621,-.38]]])
panel(glass,[[[-.746,1.61,.55],[.746,1.61,.55]],[[-.925,1.154,1.66],[.925,1.154,1.66]]])
for(let k=0;k<8;k++)box(black,0,1.606-k*.052,.63+k*.126,1.48+k*.039,.018,.105,.007).rotation.x=.19
panel(iron,Array.from({length:16},(_,k)=>Array.from({length:17},(_,j)=>[(j-8)*.094,1.62+.059*(1-((j-8)/8)**4)+.025*sin(k*PI/15),-.404+k*.068])))
rail(iron,.035,[[-.96,1.159,2.33],[0,1.146,2.36],[.96,1.159,2.33]])
box(iron,0,1.143,2.32,1.91,.068,.168).rotation.x=-.19
box(black,0,1.198,-1.53,.76,.105,.77,.048)
box(iron,0,1.25,-1.52,.8,.046,.78)
