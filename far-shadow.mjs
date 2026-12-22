import * as T from 'three'

// The crisp shadow map only follows the car. A second, coarser one lets
// plants, boulders and fences further out cast too. Only objects on this layer
// are drawn into it: ridges already trace their own shade in sunlight.mjs.
export const farLayer=1
const span=84,resolution=2048,distance=190

// The second directional light exists only for its shadow. The first light
// blends between both maps, which costs one extra sampler per material.
const chunk=T.ShaderChunk.lights_fragment_begin
const loop=chunk.indexOf('i < NUM_DIR_LIGHTS')
T.ShaderChunk.lights_fragment_begin=chunk.slice(0,loop)+chunk.slice(loop)
 .replace('#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )',`
  #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX == 0 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
   vec3 nearCoord=abs(vDirectionalShadowCoord[0].xyz-.5);
   float outsideNear=smoothstep(.43,.495,max(nearCoord.x,nearCoord.y));
   if(outsideNear>0.&&receiveShadow){
    vec3 farCoord=abs(vDirectionalShadowCoord[1].xyz-.5);
    float farFade=1.-smoothstep(.42,.495,max(farCoord.x,farCoord.y));
    if(farFade>0.)directLight.color*=mix(1.,getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,
     directionalLightShadows[1].shadowIntensity,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,
     vDirectionalShadowCoord[1]),outsideNear*farFade);
   }
  #endif
  #if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS ) && ( UNROLLED_LOOP_INDEX == 0 )`)
 .replace('RE_Direct(','if( UNROLLED_LOOP_INDEX == 0 ) RE_Direct(')

// Shadow filtering uses a fixed screen pattern. Offset it by the eye position
// so the many lens samples of a still average the pattern away.
T.ShaderChunk.shadowmap_pars_fragment=T.ShaderChunk.shadowmap_pars_fragment
 .replaceAll('interleavedGradientNoise( gl_FragCoord.xy )','interleavedGradientNoise( gl_FragCoord.xy + floor( 64. * fract( cameraPosition.xz * 971. ) ) )')

export function farShadow(scene){
 const light=new T.DirectionalLight(0xffffff,0)
 light.castShadow=true
 Object.assign(light.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:distance*2})
 light.shadow.camera.layers.set(farLayer)
 light.shadow.mapSize.setScalar(resolution)
 light.shadow.normalBias=.06
 light.shadow.bias=-.0002
 light.shadow.radius=1.3
 light.shadow.autoUpdate=false
 scene.add(light,light.target)
 const right=new T.Vector3(),up=new T.Vector3(),texel=2*span/resolution
 let frame=0
 return (position,key,force)=>{
  // Distant shade changes slowly, so redraw it on every third frame.
  if(frame++%3&&!force)return
  // Move in whole texels to stop the edges crawling as the car drives.
  right.set(0,1,0).cross(key).normalize();up.crossVectors(key,right)
  const a=position.dot(right),b=position.dot(up)
  light.target.position.copy(position)
   .addScaledVector(right,Math.round(a/texel)*texel-a)
   .addScaledVector(up,Math.round(b/texel)*texel-b)
  light.position.copy(light.target.position).addScaledVector(key,distance)
  light.shadow.needsUpdate=true
 }
}
