import { ShaderChunk } from 'three'
import { smooth } from './noise.mjs'
import { heightGLSL } from './terrain/index.mjs'

// Nearby subjects share the car's horizon. Ground vertices trace their own.
export function localSun(height,x,y,z,sun) {
  if (sun.y <= 0) return 0
  if (sun.y >= .98) return 1
  let visibility = 1
  for (let r=4; r<640; r=r*1.155+1.55) {
    const gap = y + sun.y*r + .24 - height(x+sun.x*r,z+sun.z*r)
    visibility = Math.min(visibility,smooth(.5+.5*gap/(.09+r*.012)))
    if (!visibility) break
  }
  return visibility
}

export function sunlight(shader, { keyDirection, cloudField, windOffset, clearSun }, heights) {
  Object.assign(shader.uniforms, { cloudField, windOffset, clearSun })
  shader.uniforms.ridgeHeights = { value: heights }
  shader.uniforms.ridgeSun = keyDirection
  const vary = 'varying float ridgeLight;\n'
  shader.vertexShader =
    vary +
    'uniform sampler2D ridgeHeights,cloudField;uniform vec2 windOffset;uniform vec3 ridgeSun;\n' +
    heightGLSL +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
   #include <begin_vertex>
   vec3 worldPoint=(modelMatrix*vec4(position,1.)).xyz;
   vec2 shadowUV=(worldPoint.xz+ridgeSun.xz*(310.-worldPoint.y)/max(.04,ridgeSun.y)-windOffset)/1750.;
   float cover=smoothstep(.496,.677,textureLod(cloudField,shadowUV,1.).r);
   ridgeLight=1.;
   if(ridgeSun.y>.001&&ridgeSun.y<.98&&distance(cameraPosition,worldPoint)<390.){
    float reach=4.;
    for(int k=0;k<28;k++){
     vec3 probePoint=worldPoint+ridgeSun*reach;
     if(distance(probePoint.xz,cameraPosition.xz)>730.)break;
     float hill=terrainHeight(ridgeHeights,probePoint.xz);
     float penumbra=.09+reach*.012;
     ridgeLight=min(ridgeLight,smoothstep(-penumbra,penumbra,probePoint.y+.24-hill));
     if(ridgeLight<=0.)break;
     reach=reach*1.155+1.55;
    }
    ridgeLight=mix(1.,ridgeLight,smoothstep(.001,.04,ridgeSun.y)*(1.-smoothstep(.88,.98,ridgeSun.y)));
   }
   ridgeLight*=(1.-.53*cover*smoothstep(.05,.29,ridgeSun.y));
  `
    )
  // Override only the directional light. Headlights still illuminate shaded ground.
  shader.fragmentShader = vary + 'uniform vec3 clearSun;\n' +
    shader.fragmentShader.replace('#include <lights_fragment_begin>',
      ShaderChunk.lights_fragment_begin.replace('directionalLight = directionalLights[ i ];',
        'directionalLight = directionalLights[ i ]; directionalLight.color = clearSun * ridgeLight;'))
}
