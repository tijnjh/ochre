import { heightGLSL } from './terrain/index.mjs'

export function sunlight(shader, { sun, cloudField, windOffset, sunTransmission }, heights) {
  Object.assign(shader.uniforms, { cloudField, windOffset, sunTransmission })
  shader.uniforms.ridgeHeights = { value: heights }
  shader.uniforms.ridgeSun = sun
  const vary = 'varying float ridgeLight;\n'
  shader.vertexShader =
    vary +
    'uniform float sunTransmission;uniform sampler2D ridgeHeights,cloudField;uniform vec2 windOffset;uniform vec3 ridgeSun;\n' +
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
    for(int k=0;k<23;k++){
     vec3 probePoint=worldPoint+ridgeSun*reach;
     float hill=terrainHeight(ridgeHeights,probePoint.xz);
     float penumbra=.09+reach*.012;
     ridgeLight=min(ridgeLight,smoothstep(-penumbra,penumbra,probePoint.y+.24-hill));
     reach=reach*1.155+1.55;
    }
    ridgeLight=mix(1.,ridgeLight,smoothstep(.001,.04,ridgeSun.y)*(1.-smoothstep(.88,.98,ridgeSun.y)));
   }
   ridgeLight*=(1.-.53*cover*smoothstep(.05,.29,ridgeSun.y))/sunTransmission;
  `
    )
  shader.fragmentShader =
    vary +
    shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `
   #include <lights_fragment_end>
   reflectedLight.directDiffuse*=ridgeLight;
   reflectedLight.directSpecular*=ridgeLight;
  `
    )
}
