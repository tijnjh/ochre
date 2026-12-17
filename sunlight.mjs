import * as T from 'three'

// Cache the rendered height grid in a wrapping texture. Its period exceeds
// the 11 streamed tiles, so a new tile never overwrites a visible neighbour.
const size=576
export function sunlight(){
 const data=new Uint16Array(size*size)
 const heights=new T.DataTexture(data,size,size,T.RedFormat,T.HalfFloatType)
 heights.wrapS=heights.wrapT=T.RepeatWrapping
 heights.magFilter=heights.minFilter=T.LinearFilter
 const wrap=i=>((i%size)+size)%size
 function tile(x,z,positions){
  for(let j=0;j<=48;j++){
   const row=wrap(z*48+j-24)*size
   for(let i=0;i<=48;i++)data[row+wrap(x*48+i-24)]=T.DataUtils.toHalfFloat(positions.getY(j*49+i))
  }
  heights.needsUpdate=true
 }
 function apply(shader,{sun,cloudField,windOffset,sunTransmission}){
  Object.assign(shader.uniforms,{cloudField,windOffset,sunTransmission})
  shader.uniforms.ridgeHeights={value:heights}
  shader.uniforms.ridgeSun=sun
  const vary='varying float ridgeLight;\n'
  shader.vertexShader=vary+'uniform float sunTransmission;uniform sampler2D ridgeHeights,cloudField;uniform vec2 windOffset;uniform vec3 ridgeSun;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 worldPoint=(modelMatrix*vec4(position,1.)).xyz;
   vec2 shadowUV=(worldPoint.xz+ridgeSun.xz*(310.-worldPoint.y)/max(.04,ridgeSun.y)-windOffset)/1750.;
   float cover=smoothstep(.496,.677,textureLod(cloudField,shadowUV,1.).r);
   ridgeLight=1.;
   if(ridgeSun.y>.001&&ridgeSun.y<.98&&distance(cameraPosition,worldPoint)<390.){
    float reach=4.;
    for(int k=0;k<23;k++){
     vec3 probePoint=worldPoint+ridgeSun*reach;
     float hill=textureLod(ridgeHeights,(probePoint.xz*.3+.5)/576.,0.).r;
     float penumbra=.09+reach*.012;
     ridgeLight=min(ridgeLight,smoothstep(-penumbra,penumbra,probePoint.y+.24-hill));
     reach=reach*1.155+1.55;
    }
    ridgeLight=mix(1.,ridgeLight,smoothstep(.001,.04,ridgeSun.y)*(1.-smoothstep(.88,.98,ridgeSun.y)));
   }
   ridgeLight*=(1.-.53*cover*smoothstep(.05,.29,ridgeSun.y))/sunTransmission;
  `)
  shader.fragmentShader=vary+shader.fragmentShader.replace('#include <lights_fragment_end>',`
   #include <lights_fragment_end>
   reflectedLight.directDiffuse*=ridgeLight;
   reflectedLight.directSpecular*=ridgeLight;
  `)
 }
 return {tile,apply,heights}
}
