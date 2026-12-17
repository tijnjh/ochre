import * as T from 'three'

const textureRepeatMetres = 5
export function groundMaterial(
  uni,
  { map, normalMap, cliffColor, cliffNormals, gravelColor, gravelNormals }
) {
  for (const texture of [map, normalMap]) texture.repeat.setScalar(1 / textureRepeatMetres)
  const ground = new T.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new T.Vector2(0.65, 0.65),
    vertexColors: true
  })
  ground.onBeforeCompile = (shader) => {
    const vary =
      'varying vec2 terrainXZ; varying float river; varying float corridor; varying float duneCover; varying vec3 hazeRay; varying vec3 terrainNormal; varying float elevation;\n'
    shader.vertexShader =
      vary +
      'attribute float riverBed; attribute float routeData; attribute float aeolian;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 river=riverBed; duneCover=aeolian; corridor=routeData;
 vec3 terrainPoint=(modelMatrix*vec4(position,1.)).xyz;
 terrainXZ=terrainPoint.xz;
 hazeRay=terrainPoint-cameraPosition;
 terrainNormal=normal;
 elevation=position.y;
 `
      )
    Object.assign(shader.uniforms, {
      hazeTop: uni.top,
      hazeSun: uni.sun,
      hazeDay: uni.day,
      cliffColor: { value: cliffColor },
      cliffNormals: { value: cliffNormals },
      gravelColor: { value: gravelColor },
      gravelNormals: { value: gravelNormals }
    })
    shader.fragmentShader =
      vary +
      `
 uniform sampler2D gravelColor,gravelNormals,cliffColor,cliffNormals;
 uniform vec3 hazeTop,hazeSun;
 uniform float hazeDay;
 float terrainHash(vec2 q){
  vec3 p=fract(q.xyx*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float terrainNoise(vec2 q){
  vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
  return mix(mix(terrainHash(i),terrainHash(i+vec2(1,0)),f.x),mix(terrainHash(i+vec2(0,1)),terrainHash(i+1.),f.x),f.y);
 }
 // Blend three independent, mirrored texture patches on a triangular grid.
 // Explicit gradients keep mip selection continuous at triangle boundaries.
 void rockPatch(vec2 uv,vec2 id,vec2 dx,vec2 dy,float weight,inout vec3 albedo,inout vec2 bump){
  vec2 seed=vec2(terrainHash(id),terrainHash(id+43.1));
  vec2 flip=step(vec2(.5),seed)*2.-1.;
  vec2 p=uv*flip+seed*3.71;
  albedo+=weight*textureGrad(cliffColor,p,dx*flip,dy*flip).rgb;
  bump+=weight*textureGrad(cliffNormals,p,dx*flip,dy*flip).xy*flip*2.-weight*flip;
 }
 void rockWall(vec2 uv,vec2 dx,vec2 dy,out vec3 albedo,out vec2 bump){
  vec2 grid=vec2(uv.x-.57735*uv.y,1.1547*uv.y)*1.32;
  vec2 id=floor(grid),f=fract(grid);
  float upper=step(1.,f.x+f.y);
  vec3 w=vec3(abs(1.-f.x-f.y),mix(f,1.-f.yx,upper));
  w=w*w;w/=dot(w,vec3(1.));

  albedo=vec3(0.);bump=vec2(0.);
  rockPatch(uv,id+upper,dx,dy,w.x,albedo,bump);
  rockPatch(uv,id+vec2(1.,0.),dx,dy,w.y,albedo,bump);
  rockPatch(uv,id+vec2(0.,1.),dx,dy,w.z,albedo,bump);
 }
 ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
 vec2 metres=terrainXZ;
 float sandBank=0.;
 float broad=terrainNoise(metres*.061);
 float wash=terrainNoise(metres*vec2(.17,.39)+broad*2.);
 float breakup=terrainNoise(metres*1.65);
 float gravel=(1.-.96*duneCover)*smoothstep(.48,.74,.38*broad+.42*wash+.2*breakup);
 gravel=max(gravel,smoothstep(.15,.83,river+.18*(breakup-.5))*.94);
 vec2 gravelUV=metres*.39+.12*vec2(broad,wash);
 vec3 fine=texture2D(map,vMapUv).rgb;
 vec3 stones=texture2D(gravelColor,gravelUV).rgb;
 // Sand waves bend around the local slope. A second harmonic makes
 // a narrow lee side and a broad face towards the prevailing wind.
 float wind=dot(metres,vec2(4.08,2.52))+wash*.77+broad*4.4+breakup*.092+elevation*.86;
 float phase=6.283*wind;
 float fineBand=1.-smoothstep(.09,.26,fwidth(wind));
 float ripSlope=cos(phase)+.47*cos(phase*2.+.75)*fineBand;
 float ripple=sin(phase)+.23*sin(phase*2.+.75)*fineBand;
 float strength=(1.-gravel)*(1.-smoothstep(.15,.55,fwidth(wind)))*mix(smoothstep(.16,.66,broad),1.,duneCover);
 vec2 oblique=mat2(.8,.6,-.6,.8)*vMapUv*.673;
 vec3 sand=mix(fine,texture2D(map,oblique).rgb,.17+.62*wash)*2.78;
 sand=mix(sand,vec3(dot(sand,vec3(.3,.56,.14)))*vec3(1.05,1.,.94),.6+.35*duneCover);
 vec3 shingle=stones*vec3(2.48,2.77,3.04);
 diffuseColor.rgb*=mix(sand,shingle,gravel*.91)*(.84+.23*broad+.085*breakup+.083*ripple*strength);
 // Project onto both vertical planes so fractures stay sharp on sheer walls.
 vec3 faceN=normalize(terrainNormal);
 vec2 axes=pow(abs(faceN.xz),vec2(4.));
 float side=axes.x/max(axes.x+axes.y,.000001);
 float bedding=elevation+.95*broad+.18*wash;
 vec2 wallX=vec2(metres.y,bedding)/10.3;
 vec2 wallZ=vec2(metres.x,bedding)/10.3;
 vec2 warp=vec2(terrainNoise(wallX*.7),terrainNoise(wallZ*.83));
 float strata=terrainNoise(vec2(dot(metres,vec2(.048,.031))+warp.x,bedding*.32+warp.y*2.));
 // Fold the beds slowly across the landscape. Thin seams fade at distance.
 float layer=elevation+.026*metres.x-.017*metres.y+4.*terrainNoise(metres*.006)+.11*wash;
 float mineral=terrainNoise(vec2(layer*.31,4.7));
 float seamPhase=layer*.72+.34*mineral;
 float seamWidth=1.-smoothstep(.07,.38,fwidth(seamPhase));
 float seam=(1.-smoothstep(.015,.11,abs(fract(seamPhase)-.5)))*seamWidth;
 float exposure=1.-faceN.y-.16*duneCover+.105*(wash-.5)+.07*(breakup-.5)+.09*(strata-.5);
 float bedrock=smoothstep(.115,.245,exposure);
 wallX+=warp*.37;
 wallZ+=warp.yx*.37+17.3;
 vec2 dxX=dFdx(wallX),dyX=dFdy(wallX),dxZ=dFdx(wallZ),dyZ=dFdy(wallZ);
 vec3 rx=vec3(0.),rz=vec3(0.);
 vec2 nx=vec2(0.),nz=vec2(0.);
 side=smoothstep(.03,.97,side);
 if(bedrock>0.){
  if(side>0.)rockWall(wallX,dxX,dyX,rx,nx);
  if(side<1.)rockWall(wallZ,dxZ,dyZ,rz,nz);
 }
 vec3 rock=mix(rz,rx,side);
 float sector=floor(metres.x/470.+.5);
 float alignment=metres.x-sector*470.-25.*sin(metres.y*.008+sector*3.)-8.*sin(metres.y*.021+sector);
 float lane=abs(alignment+.15*(wash-.5));
 float driftEdge=terrainNoise(metres*.046+7.);
 float road=(1.-smoothstep(3.2,5.9,lane+wash+driftEdge-1.1))*(1.-bedrock)*(1.-.84*duneCover);
 float meander=terrainNoise(vec2(metres.y*.071,sign(alignment)*19.))-.5;
 float pathWear=abs(lane-1.68+.54*meander);
 float rut=(1.-smoothstep(.065,.55,abs(pathWear-.82+.21*(driftEdge-.5))))*(.42+.58*wash);
 float remains=terrainNoise(metres*.027+2.7)*.64+.19*wash+.17*breakup;
 float asphalt=road*smoothstep(.57,.68,remains)*(1.-smoothstep(3.0,3.54,lane+.37*breakup));
 float stripe=(1.-smoothstep(.05,.095,abs(lane-.14)))*smoothstep(.43,.64,breakup);
 float crust=0.;
 float cracks=0.;
 if(corridor>.001||asphalt>.001){
  vec2 lake=metres*1.35+.25*wash;
  float nearest=9.,second=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 cell=vec2(float(i),float(j)),id=floor(lake)+cell;
   vec2 delta=cell+vec2(terrainHash(id),terrainHash(id+21.))-fract(lake);
   float dd=dot(delta,delta);
   second=min(second,max(nearest,dd));nearest=min(nearest,dd);
  }
  cracks=(1.-smoothstep(.0,.065,second-nearest))*(1.-smoothstep(24.,76.,length(hazeRay)));
  crust=cracks*corridor;
 }
 // Pale evaporite islands break up along the edges of the salt pan.
 float salt=corridor*(1.-smoothstep(.5,6.,elevation))*(1.-road);
 float brine=terrainNoise(metres*.025+.17*wash);
 float bloom=smoothstep(.22,.72,brine+.16*breakup);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.98,.96,.91)*(.84+.19*broad),salt*(.32+.54*bloom));
 float talus=smoothstep(.054,.15,exposure)*(1.-bedrock);
 diffuseColor.rgb=mix(diffuseColor.rgb,shingle*.74,talus*.8);
 `
        )
        .replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>
 // Warm, sorted grains collect in the troughs of the dune field.
 float sweep=terrainNoise(metres*vec2(.044,.018)+elevation*.092);
 diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.86,.64,.46),vec3(1.09,.94,.78),sweep),duneCover);
 vec3 stoneTint=mix(vec3(.86,.87,.96),vec3(1.16,.98,.85),smoothstep(.06,.68,vColor.r));
 stoneTint*=mix(vec3(.81,.66,.54),vec3(1.13,1.08,1.02),mineral)*(1.-.26*seam);
 diffuseColor.rgb=mix(diffuseColor.rgb,rock*stoneTint*(.57+.56*strata+.28*broad),bedrock);
 // Wind has filled most of a former trail crossing the current road.
 float oldLane=abs(mod(metres.y-.37*metres.x+5.*sin(metres.x*.053)+115.,230.)-115.);
 float oldRut=1.-smoothstep(.055,.21+fwidth(oldLane),abs(oldLane-.92));
 diffuseColor.rgb*=1.-.17*oldRut*smoothstep(.31,.71,wash)*(1.-road)*(1.-bedrock)*(1.-smoothstep(27.,94.,length(hazeRay)));
 diffuseColor.rgb*=1.-crust*.46;
 diffuseColor.rgb*=1.-road*(.13+.23*rut+.11*broad);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.076,.064,.052)*(.66+stones.r*1.6+breakup*.36)+stripe*vec3(.35,.225,.07),asphalt);
 diffuseColor.rgb*=1.-cracks*asphalt*.52;
 `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 #include <normal_fragment_maps>
 normal=normalize(mix(normal,nonPerturbedNormal,.62*road));
 vec2 stoneSlope=texture2D(gravelNormals,gravelUV).xy*2.-1.;
 vec2 slopeXZ=stoneSlope*max(gravel,talus)*.63+vec2(.174,.108)*(1.-road)*ripSlope*strength;
 normal=normalize(normal+mat3(viewMatrix)*vec3(slopeXZ.x,0.,slopeXZ.y));
 vec3 relief=mix(vec3(nz,0.),vec3(0.,nx.y,nx.x),side);
 relief.y+=.21*seam*sign(fract(seamPhase)-.5);
 relief-=faceN*dot(faceN,relief);
 normal=normalize(mix(normal,mat3(viewMatrix)*(faceN+relief*.92),bedrock));
 `
        )
        .replace(
          '#include <fog_fragment>',
          `
 #ifdef USE_FOG
  // High, distant terrain picks up the sky gradient and forward-scattered sunlight.
  vec3 airRay=normalize(hazeRay);
  float high=1.-exp(-max(0.,airRay.y)*3.3);
  float glare=hazeDay*exp(-length(airRay-hazeSun)*4.8);
  vec3 air=mix(fogColor,hazeTop,.85*high);
  air=mix(air,vec3(.50,.615,.69),.32*hazeDay*smoothstep(.12,.55,hazeSun.y)*smoothstep(40.,245.,vFogDepth))+vec3(.66,.49,.30)*glare;
  // Keep distant crests legible above the heavier dust pooled in hollows.
  float opticalDepth=fogDensity*vFogDepth*mix(1.,.72,duneCover*smoothstep(-6.,15.,hazeRay.y));
  float veil=1.-exp(-opticalDepth*opticalDepth);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,air,veil);
 #endif
 `
        )
  }
  return ground
}
