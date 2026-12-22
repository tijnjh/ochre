import * as T from 'three'

// Adds up finished frames the way film does: in linear light, so a bright
// speck still draws a bright streak when it moves, and in floating point, so
// faint differences between frames are not rounded away.
export function exposure(renderer){
 const type=renderer.extensions.has('EXT_color_buffer_float')?T.FloatType:T.HalfFloatType
 const target=()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
 let sum=target(),next=target(),shot
 const camera=new T.OrthographicCamera(-1,1,1,-1,0,1),scene=new T.Scene
 const pass=body=>new T.ShaderMaterial({
  depthTest:false,depthWrite:false,
  uniforms:{shot:{value:null},sum:{value:null},weight:{value:1}},
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D shot,sum;uniform float weight;void main(){ivec2 p=ivec2(gl_FragCoord.xy);${body}}`
 })
 const add=pass('gl_FragColor=vec4(mix(texelFetch(sum,p,0).rgb,pow(texelFetch(shot,p,0).rgb,vec3(2.2)),weight),1.);')
 const develop=pass(`
  float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  gl_FragColor=vec4(pow(texelFetch(sum,p,0).rgb,vec3(1./2.2))+noise/255.,1.);`)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),add)
 quad.frustumCulled=false
 scene.add(quad)
 const draw=(material,to)=>{
  quad.material=material
  renderer.setRenderTarget(to)
  renderer.render(scene,camera)
  renderer.setRenderTarget(null)
 }
 return {
  // Take the frame now in the drawing buffer as number `index`, from zero.
  add(index){
   const {width,height}=renderer.domElement
   if(shot?.image.width!==width||shot.image.height!==height){
    shot?.dispose()
    shot=new T.FramebufferTexture(width,height)
    sum.setSize(width,height);next.setSize(width,height)
   }
   renderer.setRenderTarget(null)
   renderer.copyFramebufferToTexture(shot)
   add.uniforms.shot.value=shot;add.uniforms.sum.value=sum.texture
   add.uniforms.weight.value=1/(index+1)
   draw(add,next)
   ;[sum,next]=[next,sum]
  },
  // Put the picture so far back in the drawing buffer.
  develop(){
   develop.uniforms.sum.value=sum.texture
   draw(develop,null)
  },
  release(){
   sum.setSize(1,1);next.setSize(1,1)
   shot?.dispose();shot=undefined
  }
 }
}
