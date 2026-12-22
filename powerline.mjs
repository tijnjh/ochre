import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {farLayer} from './far-shadow.mjs'

const spacing=52,reach=10,tall=8.6
// Where the insulators sit along the crossarm.
const pins=[-1.02,-.58,.58,1.02]

function pole(){
 const tone=(g,shade)=>{
  g=g.index?g.toNonIndexed():g
  g.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:g.attributes.position.count*3},(_,i)=>shade[i%3]),3))
  return g
 }
 const wood=[.23,.19,.15],glass=[.12,.2,.19]
 const parts=[
  tone(new T.CylinderGeometry(.1,.155,tall+1.2,9).translate(0,(tall-1.2)/2,0),wood),
  tone(new T.BoxGeometry(2.3,.12,.09).translate(0,tall-.45,.12),wood)
 ]
 for(const side of [-1,1]){
  parts.push(tone(new T.BoxGeometry(.78,.035,.02).rotateZ(side*.72).translate(side*.32,tall-.72,.18),[.16,.15,.14]))
 }
 for(const x of pins)parts.push(tone(new T.CylinderGeometry(.035,.05,.15,7).translate(x,tall-.31,.12),glass))
 return mergeGeometries(parts)
}

// An old power line follows each road at a distance: weathered poles, none of
// them quite straight, and four sagging wires.
export function powerline(scene,height,route,noise){
 const count=2*reach+1
 const poles=new T.InstancedMesh(pole(),new T.MeshStandardMaterial({vertexColors:true,roughness:.95}),count)
 poles.name='Power poles';poles.castShadow=poles.receiveShadow=true;poles.frustumCulled=false;poles.layers.enable(farLayer)
 const steps=14,quads=2*reach*pins.length*steps
 const geometry=new T.BufferGeometry()
 const points=new Float32Array(quads*4*3),along=new Float32Array(quads*4*3),sides=new Float32Array(quads*4),order=[]
 for(let q=0;q<quads;q++){
  sides.set([-1,1,-1,1],q*4)
  order.push(q*4,q*4+1,q*4+2,q*4+2,q*4+1,q*4+3)
 }
 geometry.setAttribute('position',new T.BufferAttribute(points,3))
 geometry.setAttribute('along',new T.BufferAttribute(along,3))
 geometry.setAttribute('side',new T.BufferAttribute(sides,1))
 geometry.setIndex(order)
 // A wire is thinner than a pixel at almost any distance. Draw it a pixel
 // wide and let it fade by as much as it was widened.
 const wires=new T.Mesh(geometry,new T.ShaderMaterial({
  transparent:true,depthWrite:false,fog:true,side:T.DoubleSide,
  uniforms:T.UniformsUtils.merge([T.UniformsLib.fog,{lines:{value:1000},daylight:{value:1}}]),
  vertexShader:`
   attribute vec3 along;attribute float side;uniform float lines;varying float solid;
   #include <fog_pars_vertex>
   void main(){
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    vec3 run=normalize((modelViewMatrix*vec4(along,0.)).xyz);
    vec3 across=normalize(cross(run,mvPosition.xyz));
    float pixel=-mvPosition.z*2./(projectionMatrix[1][1]*lines),wide=max(.022,1.3*pixel);
    solid=.022/wide;
    mvPosition.xyz+=across*side*wide*.5;
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
   }`,
  fragmentShader:`
   uniform float daylight;varying float solid;
   #include <fog_pars_fragment>
   void main(){gl_FragColor=vec4(vec3(.05,.047,.044)*(.03+daylight),solid);
    #include <fog_fragment>
   }`
 }))
 wires.name='Power wires';wires.frustumCulled=false
 wires.onBeforeRender=(renderer,_,camera)=>{wires.material.uniforms.lines.value=renderer.getRenderTarget()?.height??renderer.domElement.height}
 scene.add(poles,wires)
 const place=new T.Object3D(),tops=[]
 let key=''
 return (x,z,day)=>{
  wires.material.uniforms.daylight.value=day
  const road=Math.round(x/470),middle=Math.round(z/spacing),next=road+','+middle
  if(key===next)return
  key=next
  for(let i=0;i<count;i++){
   const j=middle+i-reach,Z=j*spacing+(noise(j,road+5)-.5)*5
   const ahead=route(Z+3,road)-route(Z-3,road)
   const X=route(Z,road)+46+(noise(road+3,j)-.5)*1.4
   place.position.set(X,height(X,Z),Z)
   place.rotation.set((noise(j+9,road)-.5)*.07,Math.atan2(ahead,6),(noise(j,road+17)-.5)*.09)
   place.updateMatrix();poles.setMatrixAt(i,place.matrix)
   tops[i]=pins.map(pin=>new T.Vector3(pin,tall-.24,.12).applyMatrix4(place.matrix))
  }
  let at=0
  for(let i=0;i+1<count;i++)pins.forEach((_,pin)=>{
   const from=tops[i][pin],to=tops[i+1][pin],sag=1.05+.25*noise(i+middle,pin+road)
   const point=t=>new T.Vector3().lerpVectors(from,to,t).setY(from.y+(to.y-from.y)*t-4*sag*t*(1-t))
   for(let s=0;s<steps;s++){
    const a=point(s/steps),b=point((s+1)/steps),run=b.clone().sub(a)
    for(const p of [a,a,b,b]){p.toArray(points,at);run.toArray(along,at);at+=3}
   }
  })
  poles.instanceMatrix.needsUpdate=geometry.attributes.position.needsUpdate=geometry.attributes.along.needsUpdate=true
 }
}
