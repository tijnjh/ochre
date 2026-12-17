import * as T from 'three'

// Reuse a few draw calls for the entire streamed district.
export function ruins(scene,height,route,noise,iron,stoneMap,vapor,wrecks=[]){
 const transform=new T.Object3D(),color=new T.Color(),up=new T.Vector3(0,1,0)
 const metal=iron.clone()
 metal.color.set(0xe4c6a9)
 const concrete=new T.MeshStandardMaterial({map:stoneMap,roughness:1})
 const plain=new T.MeshStandardMaterial({roughness:.83})
 // Broken cap rock has the cliff texture and darkens where it meets the soil.
 const rubble=new T.MeshStandardMaterial({map:stoneMap,roughness:1,vertexColors:true})
 const shapes=[0,1,2].map(seed=>{
  const g=new T.IcosahedronGeometry(1,1),p=g.attributes.position,tones=[]
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const r=.93+.15*Math.sin(5*x+seed*3)*Math.cos(6*z+2*y)+.09*Math.sin(8*y+seed)
   const top=Math.min(y,.55+seed*.09+.18*x-.13*z)
   p.setXYZ(i,x*r+.21*y,top*r,z*r+.15*x)
   const shade=.46+.54*T.MathUtils.smoothstep(y,-.28,.45)
   tones.push(shade,shade,shade)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  g.computeVertexNormals()
  return g
 })
 const batches=[new T.BoxGeometry(),new T.CylinderGeometry(.5,.5,1,12),new T.BoxGeometry(),new T.BoxGeometry(),...shapes].map((g,i)=>{
  const mesh=new T.InstancedMesh(g,[metal,metal,concrete,plain][i]||rubble,i<4?1800:512)
  if(i>=4){mesh.name='Talus';mesh.userData.rock=true;mesh.userData.footprint=1.44}
  mesh.count=0;mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false
  scene.add(mesh);return mesh
 })
 const plumes=Array.from({length:3},()=>Array.from({length:14},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:vapor,transparent:true,depthWrite:false,color:0x514b43}))
  scene.add(sprite);sprite.visible=false;return sprite
 }))
 const shells=[]
 let sources=[],key=''
 function put(id,tint){
  const m=batches[id]
  if(m.count>=m.instanceMatrix.count)return
  transform.updateMatrix();m.setColorAt(m.count,color.set(tint));m.setMatrixAt(m.count++,transform.matrix)
 }
 function update(x,z,time,day){
  const a=Math.round(x/470),b=Math.round((z+110)/340),cx=Math.round(x/70),cz=Math.round(z/70)
  const next=[a,b,cx,cz].join()
  if(key!==next){
   key=next;sources=[]
   let shellIndex=0
   for(const shell of shells)shell.visible=false
   for(const m of batches)m.count=0
   for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
    const seed=noise(i*13+2,j*19+13),kind=((i*3+j)%6+6)%6
    const Z=j*340-110+(seed-.5)*68,X=route(Z,i)
    if(Math.hypot(X-x,Z-z)>490)continue
    const side=seed>.48?1:-1
    const Y=height(X,Z)
    function box(u,y,v,w,h,d,id=0,tint=0xffffff,tilt=0,turn=0){
     transform.position.set(X+u,Y+y,Z+v);transform.rotation.set(0,turn,tilt)
     transform.scale.set(w,h,d);put(id,tint)
    }
    function beam(u,y,v,U,H,V,r,id=1,tint=0xffffff){
     const dir=new T.Vector3(U-u,H-y,V-v)
     transform.position.set(X+(u+U)/2,Y+(y+H)/2,Z+(v+V)/2)
     transform.scale.set(r,dir.length(),r)
     transform.quaternion.setFromUnitVectors(up,dir.normalize());put(id,tint)
    }
    const floor=(u,v)=>height(X+u,Z+v)-Y
    const offset=side*(15+seed*9),base=floor(offset,0)
    if(kind===0){
     // Broken viaduct with missing centre span, bent rails and rebar.
     for(const sign of [-1,1]){
      const high=Math.max(9,floor(26,0)+5,floor(-26,0)+5)
      for(const u of [13,28]){
       const low=Math.min(floor(sign*u,-3),floor(sign*u,3))-4
       for(const v of [-2.7,2.7])box(sign*u,(high+low)/2,v,1.9,high-low,1.8,2,0xe3d6c6)
       box(sign*u,high,0,3,1.4,10,2)
      }
      box(sign*23,high+1,0,29,1.2,9,2,0xd4cab8)
      for(const v of [-3.65,0,3.65]){
       box(sign*23,high+.11,v,29,.72,.28,0)
       box(sign*23,high-.22,v,29,.09,.58,0)
      }
      for(const v of [-4,4]){
       for(let k=9;k<38;k+=3)box(sign*k,high+2,v,.2,1.3,.2)
       beam(sign*9,high+2.55,v,sign*37,high+2.55,v,.21)
      }
      for(let k=-4;k<=4;k++)beam(sign*9,high+1,k,sign*(6+noise(k,j)),high-2*noise(k,i),k+.2,.08)
     }
    }else if(kind===1){
     // Filling station, sun canopy and stripped pumps.
     for(const u of [-5,5])for(const v of [-3,3]){
      const foot=floor(offset+u,v)-.6
      box(offset+u,(foot+base+4.4)/2,v,.26,Math.max(.5,base+4.4-foot),.26)
     }
     box(offset,base+4.4,0,14,.46,9,3,0x985139,-.04)
     box(offset,base+4.1,0,13.7,.18,8.8,3,0xe0c599,-.04)
     for(const v of [-2,1.8]){
      box(offset,base+.86,v,.76,1.8,.65,3,0x924e34)
      box(offset,base+1.33,v,.8,.42,.49,3,0x292928)
     }
     box(offset+side*11,base,0,7,6,12,2)
     for(const v of [-3,2])box(offset+side*7.45,base+1,v,.12,1.4,3.8,3,0x302a28)
    }else if(kind===2){
     // Tank farm and stack.
     for(const v of [-9,0,9]){
      beam(offset,base-6,v,offset,base+8,v,7)
      for(const h of [2,6,8])beam(offset,base+h,v,offset,base+h+.16,v,7.23,1,0x756453)
     }
     beam(offset+5,base-4,0,offset+5,base+28,0,1.8)
     sources.push([X+offset+5,Y+base+28,Z])
    }else if(kind===3){
     // Stranded hull, sloping prow, exposed ribs, bridge and mast.
     for(let k=-8;k<=8;k++){
      const width=5.8-.061*k*k
      for(const sign of [-1,1]){
       box(offset+sign*width,base+.3,k*2.7,.48,8,2.85,0,0xeda37a,-sign*.23)
       beam(offset,base-2,k*2.7,offset+sign*(width+1),base+5,k*2.7,.21)
      }
      box(offset,base+3,k*2.7,width*2,.36,2.83)
     }
     box(offset,base+6,10,8,6,7,3,0xb6a58b)
     box(offset,base+8,10,8.1,1,7.1,3,0x302822)
     beam(offset,base+9,10,offset+.7,base+19,10,.26)
     beam(offset-3,base+16,10,offset+4,base+16,10,.19)
    }else if(kind===4){
     for(let k=-4;k<=4;k++){
      const v=k*9,h=floor(offset,v)
      beam(offset,h-3,v,offset,h+3,v,.49)
      beam(offset,h+3,v,offset,floor(offset,v+9)+3,v+9,1.35)
     }
    }else{
     for(let tier=0;tier<7;tier++){
      const h=base+tier*5,r=5-tier*.61,R=r-.61
      for(const sign of [-1,1])for(const v of [-1,1]){
       beam(offset+r*sign,h-3,r*v,offset+R*sign,h+5,R*v,.29)
       beam(offset+r*sign,h,r*v,offset-R*sign,h+5,R*v,.15)
      }
      if(tier===4||tier===6)box(offset,h,0,17,.4,1)
     }
    }
    // Sunken wreck and tilted highway marker on opposite shoulders.
    const v=21,u=route(Z+v,i)-X-side*8,H=floor(u,v)
    if(wrecks.length&&seed>.17){
     const [g,m]=wrecks[Math.floor(seed*wrecks.length)%wrecks.length]
     let shell=shells[shellIndex++]
     if(!shell){
      shell=new T.Mesh(g,m);shell.name='Salvage';shell.castShadow=shell.receiveShadow=true
      shells.push(shell);scene.add(shell)
     }
     shell.visible=true;shell.geometry=g;shell.material=m
     const angle=seed*5.7,dx=Math.sin(angle),dz=Math.cos(angle)
     const pitch=Math.atan((floor(u-dx*1.6,v-dz*1.6)-floor(u+dx*1.6,v+dz*1.6))/3.2)
     const roll=Math.atan((floor(u+dz,v-dx)-floor(u-dz,v+dx))*.5)
     shell.rotation.set(pitch+.13*side,angle,roll+.19*side,'YXZ')
     shell.position.set(X+u,Y+H-.33-.38*noise(i+2,j+4),Z+v)
    }
    const post=route(Z+28,i)-X+side*7.3,baseSign=floor(post,28)
    beam(post,baseSign-.4,28,post+.5,baseSign+3.1,28,.12)
    box(post+.43,baseSign+2.54,28,2.3,1,.1,0,0xffe6be,-.14)
    for(const dir of [-1,1])box(post+.44,baseSign+2.54+dir*.123,28.066,.51,.071,.024,3,0xe3c7a2,-dir*.49)
    for(let k=0;k<34;k++){
     const U=u+(noise(k+8,j)-.5)*5,V=v+(noise(i,k+7)-.5)*8
     box(U,floor(U,V),V,.15+noise(k,3),.15,.42,0,0xcbb692,k,k*3.1)
    }
   }
   // Only deposit talus on a gentle shelf with a steeper face uphill.
   const normal=new T.Vector3(),spin=new T.Quaternion()
   for(let i=cx*7-23;i<=cx*7+23;i++)for(let j=cz*7-23;j<=cz*7+23;j++){
    const X=i*10+noise(i,j)*9,Z=j*10+noise(j,i)*9
    if(Math.abs(X-route(Z,Math.round(X/470)))<16)continue
    const y=height(X,Z),dx=height(X+3,Z)-y,dz=height(X,Z+3)-y
    const rise=Math.hypot(dx,dz)
    if(rise<.26||rise>1.82)continue
    const ux=dx/rise,uz=dz/rise
    if(height(X+ux*12,Z+uz*12)-y<8.6)continue
    const count=2+Math.floor(noise(i+71,j)*5)
    for(let k=0;k<count;k++){
     const along=k?noise(i+9*k,j)*7:0
     const across=k?(noise(i,j+13*k)-.5)*9:0
     const u=X-ux*along+uz*across,v=Z-uz*along-ux*across
     const q=noise(i+k,j-8),r=k?(.19+.89*q)*(1-along*.062):.68+q*1.52
     const h=height(u,v),d=Math.max(.85,r)
     const gx=(height(u+d,v)-height(u-d,v))/(2*d)
     const gz=(height(u,v+d)-height(u,v-d))/(2*d)
     if(Math.hypot(gx,gz)>.58)continue
     normal.set(-gx,1,-gz).normalize()
     const thick=r*(.53+.32*noise(i+3*k+6,j))
     transform.position.set(u,h-thick*.23,v)
     transform.quaternion.setFromUnitVectors(up,normal)
     transform.quaternion.multiply(spin.setFromAxisAngle(up,noise(i-7,j+k)*6.28))
     transform.scale.set(r*1.16,thick,r*(.58+.39*q))
     put(4+(Math.abs(i*3+j+k)%3),q<.33?0xd4c0ac:0xf1dfc8)
    }
   }
   for(const m of batches){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
  }
  plumes.forEach((sprites,i)=>sprites.forEach((o,j)=>{
   const src=sources[i];o.visible=!!src
   if(!src)return
   const age=(j+time*.86)%14
   o.position.set(src[0]+age*age*.19,src[1]+age*2,src[2]+Math.sin(age)*1.5)
   o.scale.setScalar(4+age*1.6);o.material.opacity=.52*(1-age/14)*Math.min(1,age)*day
  }))
 }
 return update
}
