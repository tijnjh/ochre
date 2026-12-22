import * as T from 'three'
import {heightGLSL} from './terrain/heights.mjs'

// Measure the exposed face against the terrain, even on a tilted boulder.
function dustStone(shader,heights){
 shader.uniforms.rockGround={value:heights}
 shader.vertexShader='uniform sampler2D rockGround; varying float rockClearance;\n'+heightGLSL+'\n'+
  shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 stonePoint=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
   rockClearance=stonePoint.y-terrainHeight(rockGround,stonePoint.xz);
  `)
 shader.fragmentShader='varying float rockClearance;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  float dustLine=1.-smoothstep(.005,.15,rockClearance);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.35,.19),.38*dustLine);
  diffuseColor.rgb*=.68+.32*smoothstep(-.02,.08,rockClearance);
 `)
}

// Cache short-range contact shade in world space, including objects outside
// the camera frustum. The texels stay aligned when the patch follows the car.
export function grounding(scene,heights){
 for(const mesh of scene.children){
  if(mesh.userData.rock)mesh.material.onBeforeCompile=shader=>dustStone(shader,heights)
 }
 const size=768,scale=8,span=size/scale
 const data=new Uint8Array(size*size*2)
 const map=new T.DataTexture(data,size,size,T.RGFormat)
 map.minFilter=map.magFilter=T.LinearFilter
 const origin=new T.Vector2(Infinity,Infinity)
 function stamp(x,z,r,opacity,drift=false){
  const u=(x-origin.x)*scale+size*.5-.5,v=(z-origin.y)*scale+size*.5-.5
  const radius=Math.max(1.15,r*scale),inv=1/(radius*radius)
  // A pebble smaller than a texel shades only its share of it.
  opacity*=Math.min(1,(r*scale)**2*inv)
  // Red is contact shade. Green is a low sand bank tapering along the
  // prevailing wind (+X, +Z), with a short lip on the windward side.
  const extent=drift?radius*2.35:radius
  if(u < -extent||v < -extent||u>=size+radius||v>=size+radius)return
  for(let j=Math.max(0,Math.ceil(v-radius));j<=Math.min(size-1,v+extent);j++){
   for(let i=Math.max(0,Math.ceil(u-radius));i<=Math.min(size-1,u+extent);i++){
    const t=Math.max(0,1-((u-i)**2+(v-j)**2)*inv),k=2*(j*size+i)
    data[k]=Math.max(data[k],opacity*t*t)
    if(!drift)continue
    const dx=(i-u)/radius,dz=(j-v)/radius
    const along=.965*dx+.265*dz,across=.965*dz-.265*dx
    const bank=Math.max(0,1-((along-.66)/1.62)**2-(across/.81)**2)
    data[k+1]=Math.max(data[k+1],Math.min(255,r*230)*bank*bank)
   }
  }
 }
 function update(x,z){
  const cx=Math.round(x/6)*6,cz=Math.round(z/6)*6
  if(origin.x===cx&&origin.y===cz)return
  origin.set(cx,cz);data.fill(0)
  for(const mesh of scene.children){
   if(!mesh.visible)continue
   if(mesh.name==='Roadside camp'){
    for(const prop of mesh.children){
     const radius=prop.userData.bankRadius
     if(radius)stamp(mesh.position.x+prop.position.x,mesh.position.z+prop.position.z,radius,142,true)
    }
   }
   if(mesh.name==='Salvage'){
    for(let i=-2;i<=2;i++)stamp(mesh.position.x+i*Math.sin(mesh.rotation.y),mesh.position.z+i*Math.cos(mesh.rotation.y),1.85,165)
   }
   if(!mesh.isInstancedMesh||!mesh.userData.footprint)continue
   const m=mesh.instanceMatrix.array
   for(let i=0;i<mesh.count*16;i+=16){
    const r=Math.hypot(m[i],m[i+1],m[i+2])*mesh.userData.footprint
    stamp(m[i+12],m[i+14],r,mesh.userData.rock?145:89,mesh.userData.rock&&r>.3)
   }
  }
  map.needsUpdate=true
 }
 return {map,origin,span,update}
}
