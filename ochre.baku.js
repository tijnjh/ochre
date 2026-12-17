const {cos,sin,PI,sqrt,abs,max,min}=Math,tau=2*PI
const palettes={oxide:[.38,.13,.048,1],metal:[.22,.19,.15,1],dark:[.047,.042,.037,1],zinc:[.5,.45,.36,1]}
let assets={},base
function group(name,offset){base=name;assets[name]={offset,parts:{}}}
function mesh(mat,points,faces){
 if(faces.length===2&&points.length===4){
  points.push(...points.map(([x,y,z])=>[x,y,z-.018]))
  faces=[[0,1,2,3],[7,6,5,4],[1,0,4,5],[2,1,5,6],[3,2,6,7],[0,3,7,4]]
 }
 let a=assets[base].parts[mat]??={verts:[],ids:[],sizes:[]},start=a.verts.length/3
 for(let [x,y,z] of points)a.verts.push(x,-z,y)
 for(let f of faces){a.ids.push(...f.map(k=>k+start));a.sizes.push(f.length)}
}
const sub=(a,b)=>a.map((v,k)=>v-b[k]),cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],unit=a=>a.map(v=>v/Math.hypot(...a))
function rod(m,a,b,r,n=10,r2=r){
 let w=unit(sub(b,a)),u=unit(cross(w,abs(w[1])>.9?[1,0,0]:[0,1,0])),v=cross(w,u),p=[],f=[]
 for(let j=0;j<2;j++)for(let i=0;i<n;i++){let t=i*tau/n;p.push((j?b:a).map((x,k)=>x+(j?r2:r)*(u[k]*cos(t)+v[k]*sin(t))))}
 for(let i=0;i<n;i++){let k=(i+1)%n;f.push([i,k,k+n,i+n])}
 f.push(Array.from({length:n},(_,i)=>n-1-i),Array.from({length:n},(_,i)=>i+n));mesh(m,p,f)
}
function hoop(m,x,y,z,r,b,vertical=false){
 function pt(i){let t=i*tau/44;return [x+r*cos(t),y+(vertical?r*sin(t):0),z+(vertical?0:r*sin(t))]}
 for(let i=0;i<44;i++)rod(m,pt(i),pt(i+1),b,6)
}
group('Coupe',0)
const sm=x=>{x=min(1,max(0,x));return x*x*(3-2*x)}
for(let i of [-1,1]){
 let p=[],f=[]
 for(let k=0;k<=240;k++){
 let z=k*.02-2.4,d=abs(abs(z)-1.51),arch=sqrt(max(0,.565**2-d*d)),bulge=Math.exp(-d*d*3),tip=sm((abs(z)-2.15)*4)
 let w=1.006+.105*bulge-.105*tip,lo=.435+arch,hi=1.105+.094*bulge+.045*sm(z)-.037*tip
 let row=[[.68,lo],[w-.035,lo],[w,lo+.026],[w-.012,lo+(hi-lo)*.36],[w-.009,lo+(hi-lo)*.6],[w+.012,hi-.11],[w+.008,hi-.083],[w-.025,hi-.027],[w-.052,hi-.009],[w-.091,hi],[.76,hi-.014],[.58,hi-.012],[.49,hi+.019],[.24,hi+.036],[0,hi+.04]]
 if(i<0)continue
 let section=[...row,...row.slice(0,-1).reverse().map(([x,y])=>[-x,y]),[-.64,hi-.04],[.64,hi-.04]]
 let n=section.length
 for(let [x,y] of section)p.push([x,y,z])
 for(let j=0;k&&j<n;j++){
  let a=k*n+j,b=k*n+(j+1)%n
  f.push([a-n,b-n,b,a])
 }
 if(k===0||k===240){
  let cap=section.map((_,j)=>k*n+j)
  f.push(k?cap:cap.reverse())
 }
 }
 if(i>0)mesh('oxide',p,f)
 for(let j of [-1,1]){let z=j*.38;rod('dark',[i*.645,1.665,z],[i*.645,1.765,z],.034)}
 for(let y of [1.745,1.84])rod('metal',[i*.684,y,-.47],[i*.684,y,.57],.018)
 for(let j=0;j<5;j++)rod('metal',[i*.684,1.746,j*.25-.46],[i*.684,1.84,j*.25-.46],.012)
 for(let j=0;j<8;j++){let z=1.83+j*.048;rod('metal',[i*.43,1.265,z],[i*.84,1.265,z],.012)}
}
for(let j=0;j<7;j++)rod('metal',[-.685,1.744,j*.17-.47],[.685,1.744,j*.17-.47],.019)
for(let z of [-.47,.57])rod('metal',[-.685,1.84,z],[.685,1.84,z],.019)
rod('dark',[0,1.761,.05],[0,1.985,.05],.441,48)
rod('metal',[0,1.984,.05],[0,1.999,.05],.254,36)
rod('dark',[0,2,.05],[0,2.01,.05],.185,36)
for(let j=0;j<40;j++){let t=j*tau/40;rod('dark',[.44*cos(t),1.78,.05+.44*sin(t)],[.44*cos(t),1.968,.05+.44*sin(t)],.021,5)}
for(let i of [-1,1]){
 let z=.05+i*.17
 rod('oxide',[-.42,2.006,z],[.42,2.006,z],.021,4)
 for(let j of [-1,1])rod('oxide',[j*.42,2.006,z],[j*.66,1.76,z],.021,4)
}
function tower(H,W){
 for(let i of [-1,1])for(let j of [-1,1]){
 let pt=(k,s=1)=>[i*s*(W-k*W*.14),k*H/5,j*(W-k*W*.14)]
 rod('metal',[i*W,-2,j*W],pt(5),.09,8,.055)
 for(let k=0;k<5;k++){rod('oxide',pt(k),pt(k+1,-1),.033,5);if(i>0)rod('metal',pt(k),pt(k,-1),.046,6);if(j>0)rod('metal',pt(k),[pt(k)[0],pt(k)[1],-pt(k)[2]],.046,6)}
 }}
group('Wind',9);tower(11,1.55)
rod('metal',[0,10,0],[0,12,0],.19)
rod('oxide',[0,12,-.75],[0,12,1.2],.34,16,.21)
for(let j=0;j<18;j++){
 let t=tau*j/18,P=(r,a,z)=>[r*cos(a),12+r*sin(a),z]
 rod('dark',P(.1,t,1),P(3,t,1),.028,6)
 if(j!==4&&j!==13)mesh(j%4?'zinc':'oxide',[P(.86,t,.97),P(3,t,.97),P(3,t+.26,1.24),P(.86,t+.19,1.09)],[[0,1,2,3],[3,2,1,0]])
}
for(let r of [.88,2.78])hoop('metal',0,12,1,r,.035,true)
group('Tank',19);tower(6,1.67)
rod('oxide',[0,5.83,0],[0,9.48,0],2.08,48)
rod('metal',[0,9.48,0],[0,10.36,0],2.27,48,.21)
for(let k=0;k<=6;k++)hoop('dark',0,5.88+k*.59,0,2.094,.045)
for(let x of [-.29,.29])rod('metal',[x,-1,2.25],[x,10,2.25],.044)
for(let k=0;k<30;k++)rod('zinc',[-.29,k*.33,2.25],[.29,k*.33,2.25],.027)
for(let [name,color] of Object.entries(palettes)){let m=D.materials.new(name);m.diffuse_color=color}
for(let [name,{offset,parts}] of Object.entries(assets))for(let [mat,a] of Object.entries(parts)){
 let id=name+'_'+mat,m=D.meshes.new(id),o=D.objects.new(id,m);C.collection.objects.link(o)
 bulk.mesh_upload({object:id,positions:new Float32Array(a.verts),face_vertices:new Int32Array(a.ids),face_sizes:new Int32Array(a.sizes)})
 o.location=[offset,0,0];o.data.materials.append(D.materials.get(mat))
}
