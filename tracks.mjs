import {deflection} from './tire.mjs'
import * as T from 'three'

// Rasterize recent wheel paths into a world-aligned height field. Red is
// compression, green is the displaced shoulder and blue is loose sand.
export function sandTracks(renderer,material,body){
 const resolution=2048,span=36,count=8192
 const target=new T.WebGLRenderTarget(resolution,resolution,{depthBuffer:false})
 // Far field retains the wheel paths without resolving individual tread blocks.
 const farSpan=176,far=new T.WebGLRenderTarget(1024,1024,{depthBuffer:false})
 const farCenter=new T.Vector2(),farGrid=farSpan/far.width
 const center=new T.Vector2(),scene=new T.Scene(),camera=new T.Camera()
 const geometry=new T.BufferGeometry()
 const positions=new T.BufferAttribute(new Float32Array(count*12),3).setUsage(T.DynamicDrawUsage)
 const info=new T.BufferAttribute(new Float32Array(count*16),4).setUsage(T.DynamicDrawUsage)
 const indices=[]
 for(let k=0;k<count*4;k+=4)indices.push(k,k+1,k+2,k+2,k+1,k+3)
 geometry.setAttribute('position',positions);geometry.setAttribute('stamp',info);geometry.setIndex(indices)
 const brush=new T.ShaderMaterial({
  transparent:true,blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
  depthTest:false,depthWrite:false,side:T.DoubleSide,
  uniforms:{center:{value:center},span:{value:span}},
  vertexShader:`
  uniform vec2 center;uniform float span;attribute vec4 stamp;
  varying vec4 imprint;varying vec2 world;
  void main(){
   imprint=stamp;world=position.xz;
   gl_Position=vec4((world-center)*2./span,0.,1.);
  }`,
  fragmentShader:`
  uniform float span;
  varying vec4 imprint;varying vec2 world;
  float noise(vec2 p){
   vec3 t=fract(vec3(p.xyx)*.1031);t+=dot(t,t.yzx+33.33);
   return fract((t.x+t.y)*t.z);
  }
  void main(){
   float grain=noise(floor(world*32.));
   float clumps=noise(floor(world*9.));
   float x=imprint.x+(grain-.5)*.064;
   float slide=abs(imprint.z);
   float across=abs(x);
   float band=1.-smoothstep(.42,.52,across);
   float phase=imprint.y/.176+across*.86+step(0.,x)*.43;
   float lug=1.-smoothstep(.19,.34,abs(fract(phase)-.5));
   float gaps=smoothstep(.018,.062,abs(across-.267))*smoothstep(.005,.048,across);
   float tread=mix(.45+.55*lug*gaps,.73+.16*grain,max(slide,step(100.,span)));
   float ridge=1.-smoothstep(.0,.195,abs(across-.572+(clumps-.5)*.095));
   ridge*=.43+.4*grain+.5*slide+.31*sign(x)*imprint.z;
   gl_FragColor=vec4(band*tread,ridge,band*.77+ridge*.25,1.)*imprint.w;
  }`
 })
 const mesh=new T.Mesh(geometry,brush)
 mesh.frustumCulled=false;brush.forceSinglePass=true;scene.add(mesh)
 let cursor=0,total=0,dirty=false
 const history=[null,null,null,null]
 function sample(w,i){
  if(!w.touch||w.load<.015){history[i]=null;return}
  const x=w.hitX,z=w.hitZ,prev=history[i]
  const slip=Math.tanh(w.slip*.41),load=Math.min(1,.52+w.load*.43)
  if(!prev){history[i]={x,z,d:0,slip,load};return}
  const dx=x-prev.x,dz=z-prev.z,length=Math.hypot(dx,dz)
  if(length<.084)return
  if(length>1.5){history[i]=null;return}
  const width=.34+Math.min(.095,deflection(w))+.155*Math.abs(slip)+1.4*w.sink
  const next={x,z,d:prev.d+length,slip,load,nx:-dz/length*width,nz:dx/length*width}
  if(prev.nx===undefined){prev.nx=next.nx;prev.nz=next.nz}
  const start=cursor*4
  for(let j=0;j<4;j++){
   const a=j<2?prev:next,sign=j%2?1:-1
   positions.setXYZ(start+j,a.x+sign*a.nx,0,a.z+sign*a.nz)
   info.setXYZW(start+j,sign,a.d,a.slip,a.load)
  }
  positions.addUpdateRange(start*3,12);info.addUpdateRange(start*4,16)
  cursor=(cursor+1)%count;total=Math.min(total+1,count);dirty=true
  history[i]=next
 }
 body.onTrack=tires=>tires.forEach(sample)
 const original=material.onBeforeCompile
 material.onBeforeCompile=shader=>{
  original(shader)
  shader.uniforms.trackMap={value:target.texture}
  shader.uniforms.oldTracks={value:far.texture}
  shader.uniforms.farCenter={value:farCenter}
  shader.uniforms.trackCenter={value:center}
  shader.fragmentShader=`
  uniform sampler2D trackMap,oldTracks;
  uniform vec2 trackCenter,farCenter;
  `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec2 trackUV=(terrainXZ-trackCenter)/${span.toFixed(1)}+.5;
   float fade=1.-smoothstep(.39,.496,max(abs(trackUV.x-.5),abs(trackUV.y-.5)));
   vec2 outer=(terrainXZ-farCenter)/${farSpan.toFixed(1)};
   vec3 trail=texture2D(oldTracks,outer+.5).rgb;
   // Its coarse texels thin out the print. Match the near map where they meet.
   trail.b=min(1.,trail.b*1.45);trail.r=trail.b*.72;
   trail*=1.-smoothstep(.28,.49,length(outer));
   vec3 mark=mix(trail,texture2D(trackMap,trackUV).rgb,fade);
   // Use the terrain blend at each tread pixel, even across a single tire.
   float looseGround=(1.-bedrock)*(1.-asphalt)*(1.-.6*road)*(1.-.3*corridor);
   float rubble=max(gravel,talus);
   float imprint=looseGround*mix(1.,.18,rubble)+.38*shoulderRock+.11*asphalt;
   float rutDepth=looseGround*looseGround*mix(1.,.045,rubble);
   float furrow=dot(mark,vec3(-.022,.025,-.012));
   // Scale after differentiation so a sand/rock boundary cannot form a ridge.
   float driftHeight=.085*sandBank*(1.-.7*mark.r);
   vec2 slope=vec2(dFdx(furrow),dFdy(furrow))*rutDepth+vec2(dFdx(driftHeight),dFdy(driftHeight));
   vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
   vec3 r1=cross(py,normal),r2=cross(normal,px);
   float det=dot(px,r1);
   normal=normalize(normal-sign(det)*(slope.x*r1+slope.y*r2)/max(abs(det),.0000001));
   diffuseColor.rgb+=diffuseColor.rgb*imprint*dot(mark,vec3(-.24,.18,-.12));
   // A wheel breaks the dried crust. The cracks fill with crumbs and pale powder.
   float crumbs=terrainNoise(terrainXZ*31.)*.6+terrainNoise(terrainXZ*83.)*.4;
   float broken=smoothstep(.1,.55,mark.b+.6*(crumbs-.5))*scan*smoothstep(.2,.8,salt);
   // Damp hollows take a deep print and hard ground hardly any.
   broken*=.3+.7*smoothstep(.3,.68,.6*terrainNoise(terrainXZ*.9+5.)+.4*terrainNoise(terrainXZ*3.7));
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.88,.84,.78)*(.52+.8*crumbs)*(1.-.22*mark.r),.85*broken);
   // Pale crumbs of crust lie along both edges of the rut.
   float clods=smoothstep(.5,.74,terrainNoise(terrainXZ*17.+3.)*.6+terrainNoise(terrainXZ*41.)*.4);
   float spilled=smoothstep(.12,.5,mark.g)*scan*smoothstep(.2,.8,salt);
   diffuseColor.rgb*=1.+spilled*(.34*clods-.2*(1.-clods)*crumbs);
  `)
 }
 const clear=new T.Color()
 return {
  texture:target.texture,center,span,
  reset(){history.fill(null)},
  draw(){
   const grid=span/resolution
   const x=Math.round(body.x/grid)*grid,z=Math.round(body.z/grid)*grid
   if(!dirty&&x===center.x&&z===center.y&&total)return
   center.set(x,z)
   geometry.setDrawRange(0,total*6)
   if(dirty){positions.needsUpdate=info.needsUpdate=true;dirty=false}
   renderer.getClearColor(clear)
   const alpha=renderer.getClearAlpha()
   renderer.setClearColor(0,0);renderer.setRenderTarget(target);renderer.render(scene,camera)
   // Snap each map independently so distant ruts stay fixed as the car moves.
   farCenter.set(Math.round(x/farGrid)*farGrid,Math.round(z/farGrid)*farGrid)
   brush.uniforms.center.value=farCenter
   brush.uniforms.span.value=farSpan
   renderer.setRenderTarget(far);renderer.render(scene,camera)
   brush.uniforms.center.value=center
   brush.uniforms.span.value=span
   renderer.setRenderTarget(null);renderer.setClearColor(clear,alpha)
  }
 }
}
