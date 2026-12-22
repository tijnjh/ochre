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

function ridgeLighting(shader, { keyDirection, cloudField, windOffset, clarity, clearSun }, heights, marker, point, extra='') {
  Object.assign(shader.uniforms, { cloudField, windOffset, clarity, clearSun })
  shader.uniforms.ridgeHeights = { value: heights }
  shader.uniforms.ridgeSun = keyDirection
  const vary = 'varying float ridgeLight;\n'
  shader.vertexShader =
    vary +
    'uniform sampler2D ridgeHeights,cloudField;uniform vec2 windOffset;uniform vec3 ridgeSun;uniform float clarity;\n' +
    heightGLSL +
    shader.vertexShader.replace(
      marker,
      `
   ${marker}
   vec3 worldPoint=${point};
   ${extra}
   vec2 shadowUV=(worldPoint.xz+ridgeSun.xz*(310.-worldPoint.y)/max(.04,ridgeSun.y)-windOffset)/1750.;
   float cover=(1.-clarity)*smoothstep(.496,.677,textureLod(cloudField,shadowUV,1.).r);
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
  shader.fragmentShader = vary + shader.fragmentShader
}

export function sunlight(shader, uni, heights) {
  ridgeLighting(shader,uni,heights,'#include <begin_vertex>','(modelMatrix*vec4(position,1.)).xyz')
  // Override only the directional light. Headlights still illuminate shaded ground.
  shader.fragmentShader = 'uniform vec3 clearSun;\n' +
    shader.fragmentShader.replace('#include <lights_fragment_begin>',
      ShaderChunk.lights_fragment_begin
        // On the ground, broaden the shadow away from the contact patch.
        .replace('directionalLightShadow.shadowRadius,', 'directionalLightShadow.shadowRadius*(1.+3.6*smoothstep(1.6,6.,length(terrainXZ-underbody.xy))),')
        .replace('directionalLight = directionalLights[ i ];',
        'directionalLight = directionalLights[ i ]; directionalLight.color = clearSun * ridgeLight;'))
}

// Billboards and grit have no surface normal. Keep ambient skylight in shade
// and attenuate just the direct component, before fog and color conversion.
export function sandLighting(uni,heights,shadow,ambient,beams){
 const depth={get value(){return shadow.map?.depthTexture}}
 return material=>{
  const compile=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
   compile.call(material,shader)
   const point=material.isSpriteMaterial
    ? 'cameraPosition+mvPosition.xyz*mat3(viewMatrix)'
    : '(modelMatrix*vec4(position,1.)).xyz'
   const marker='#include <fog_vertex>'
   ridgeLighting(shader,uni,heights,marker,point,'sandWorld=worldPoint; sandCoord=(sandMatrix*vec4(worldPoint,1.)).xyz;')
   Object.assign(shader.uniforms,{sandDepth:depth,sandMatrix:{value:shadow.matrix},sandAmbient:{value:ambient},sandBeam:{value:beams[0].map},
    sandLeft:{value:beams[0].shadow.matrix},sandRight:{value:beams[1].shadow.matrix},
    sandPower:{get value(){return beams[0].intensity}}})
   const vary='varying vec3 sandCoord,sandWorld;\n'
   shader.vertexShader=vary+'uniform mat4 sandMatrix;\n'+shader.vertexShader
   shader.fragmentShader=vary+`
    uniform highp sampler2DShadow sandDepth;
    ${material.isSpriteMaterial?'uniform mat4 sandMatrix;':''}
    uniform vec3 clearSun;
    uniform vec3 sandAmbient;
    uniform mat4 sandLeft,sandRight;
    uniform sampler2D sandBeam;
    uniform float sandPower;
    float beamLight(mat4 projector){
     vec4 p=projector*vec4(sandWorld,1.);
     if(p.w<=0.||p.w>=65.)return 0.;
     vec2 uv=p.xy/p.w;
     if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return 0.;
     float falloff=1.-smoothstep(.42,1.,length(uv*2.-1.));
     return textureLod(sandBeam,uv,0.).r*falloff*pow(max(p.w,1.),-1.45)*(1.-smoothstep(42.,65.,p.w));
    }
   `+shader.fragmentShader.replace('#include <opaque_fragment>',`
    float visibility=ridgeLight;
    if(all(greaterThan(sandCoord,vec3(0.)))&&all(lessThan(sandCoord,vec3(1.)))){
     float edge=max(abs(sandCoord.x-.5),abs(sandCoord.y-.5));
     ${material.isSpriteMaterial?`// A puff has depth and scatters light within itself. Gather shade
     // through that volume, or hard shadows slice the flat sprite into strips.
     float shade=0.;
     for(int i=0;i<16;i++){
      float k=(float(i)+.5)/16.,a=2.4*float(i),up=1.-2.*k;
      vec3 away=vec3(cos(a)*sqrt(1.-up*up),up,sin(a)*sqrt(1.-up*up))*1.25*fract(k*6.18+.3);
      shade+=.0625*texture(sandDepth,(sandMatrix*vec4(sandWorld+away,1.)).xyz-vec3(0.,0.,.00024));
     }
     // Light bounces from grain to grain, so shade never goes deep in a cloud.
     shade=.5+.5*shade;`:'float shade=texture(sandDepth,sandCoord-vec3(0.,0.,.00024));'}
     visibility*=mix(shade,1.,smoothstep(.44,.5,edge));
    }
    vec3 lighting=.78*sandAmbient+.165*clearSun*visibility;
    if(sandPower>0.)lighting+=vec3(1.,.74,.42)*(.036*sandPower)*(beamLight(sandLeft)+beamLight(sandRight));
    outgoingLight*=lighting;
    #include <opaque_fragment>
   `)
  }
 }
}
