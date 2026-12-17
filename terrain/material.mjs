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
      campSite: uni.campSite,
      hazeTop: uni.top,
      hazeSun: uni.sun,
      hazeDay: uni.day,
      mirageClarity: uni.clarity,
      mirageStorm: uni.storm,
      cliffColor: { value: cliffColor },
      cliffNormals: { value: cliffNormals },
      gravelColor: { value: gravelColor },
      gravelNormals: { value: gravelNormals }
    })
    shader.fragmentShader =
      vary +
      `
 uniform sampler2D gravelColor,gravelNormals,cliffColor,cliffNormals;
 uniform vec3 hazeTop,hazeSun,campSite;
 uniform float hazeDay,mirageClarity,mirageStorm;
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
 float shelter=terrainNoise(metres*.115+17.);
 float wind=dot(metres,vec2(3.62,1.94))+wash*.95+broad*3.1+breakup*.13+elevation*.51;
 float crossWind=dot(metres,vec2(2.31,-2.62))+shelter*5.7+wash*1.3;
 float crossWeight=smoothstep(.35,.68,shelter);
 float phase=6.283*wind;
 float fineBand=1.-smoothstep(.09,.26,fwidth(wind));
 float ripSlope=mix(cos(phase)+.34*cos(phase*2.+.75)*fineBand,cos(6.283*crossWind),crossWeight);
 vec2 rippleDir=mix(vec2(.077,.042),vec2(.056,-.063),crossWeight);
 float ripple=mix(sin(phase),sin(6.283*crossWind),crossWeight);
 float strength=(1.-gravel)*(1.-smoothstep(.15,.55,fwidth(wind)))*smoothstep(.26,.66,broad*.65+wash*.35)
   *(.35+.65*duneCover)*(1.-.86*river)*(1.-corridor)*(1.-smoothstep(.18,.52,fwidth(crossWind))*crossWeight);
 vec2 oblique=mat2(.8,.6,-.6,.8)*vMapUv*.673;
 vec3 sand=mix(fine,texture2D(map,oblique).rgb,.17+.62*wash)*2.78;
 sand=mix(sand,vec3(dot(sand,vec3(.3,.56,.14)))*vec3(1.05,1.,.94),.6+.35*duneCover);
 vec3 shingle=stones*vec3(2.48,2.77,3.04);
 diffuseColor.rgb*=mix(sand,shingle,gravel*.91)*(.84+.23*broad+.085*breakup+.042*ripple*strength);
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
 float fold=terrainNoise(vec2(dot(metres,vec2(.093,.076)),elevation*.089));
 float seamPhase=layer*.31+.52*mineral+.36*strata+.23*broad+.62*fold;
 float outcrop=smoothstep(.28,.71,fold*.6+strata*.4);
 float seamWidth=1.-smoothstep(.07,.38,fwidth(seamPhase));
 float seam=(1.-smoothstep(.015,.11,abs(fract(seamPhase)-.5)))*seamWidth*outcrop*smoothstep(.21,.76,warp.x+.23*wash);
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
 float lane=abs(alignment+.04*(wash-.5));
 float driftEdge=terrainNoise(metres*.046+7.);
 float road=(1.-smoothstep(3.2,5.9,lane+wash+driftEdge-1.1))*(1.-bedrock)*(1.-.26*duneCover);
 float meander=terrainNoise(vec2(metres.y*.071,sign(alignment)*19.))-.5;
 float pathWear=abs(lane-1.68+.54*meander);
 float rut=(1.-smoothstep(.065,.55,abs(pathWear-.82+.21*(driftEdge-.5))))*(.42+.58*wash);
 float remains=terrainNoise(metres*.027+2.7)*.64+.19*wash+.17*breakup;
 float pavementEdge=lane+.18*(breakup-.5)+.22*(wash-.5)+.08*(stones.r-.25);
 float asphalt=smoothstep(.12,.29,remains)*(1.-smoothstep(3.45,3.56,pavementEdge))*(1.-bedrock);
 float shoulderRock=1.-smoothstep(.03,.54,abs(pavementEdge-3.69));
 // Faded double yellow, chipped white shoulders and windblown sand.
 float repaint=terrainNoise(vec2(metres.y*.047,sector+sign(alignment)*.2));
 float paintWear=smoothstep(.09,.48,.52*repaint+.33*breakup+.15*wash);
 float paintAA=min(.25,fwidth(alignment));
 float stripe=(1.-smoothstep(.04,.085+paintAA,abs(lane-.13)))*paintWear;
 float edgePaint=(1.-smoothstep(.045,.095+paintAA,abs(lane-3.04)))*paintWear;
 float tongue=terrainNoise(metres*vec2(.095,.33)+vec2(.06*metres.y,.13*metres.x));
 float burial=smoothstep(.53,.73,.34*driftEdge+.35*tongue+.11*breakup+.15*duneCover+.16*smoothstep(1.7,3.7,lane));
 asphalt*=1.-burial;
 // Dry salt fractures in plates. Pavement splits in longer, isolated runs.
 float salt=corridor*(1.-smoothstep(.5,6.,elevation))*(1.-road);
 float fracture=0.,lip=0.;
 vec2 crackSlope=vec2(0.);
 float pixelWidth=max(length(dFdx(metres)),length(dFdy(metres)));
 float detailFade=1.-smoothstep(.025,.105,pixelWidth);
 if(max(salt,asphalt)>.001&&detailFade>0.){
  vec2 frequency=road>.5?vec2(.72,.26):vec2(1.18,1.04);
  vec2 warpFine=vec2(terrainNoise(metres*5.7),terrainNoise(metres*6.3+31.))-.5;
  vec2 wander=vec2(breakup,terrainNoise(metres*1.3+9.))-.5;
  vec2 patchUV=(metres+.135*wander+.038*warpFine)*frequency;
  float nearest=9.,second=9.;
  vec2 firstSeed=vec2(0.),nextSeed=vec2(0.);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 cell=vec2(float(i),float(j)),id=floor(patchUV)+cell;
   vec2 delta=cell+.09+.82*vec2(terrainHash(id),terrainHash(id+21.))-fract(patchUV);
   float dd=dot(delta,delta);
   if(dd<nearest){
    second=nearest;nextSeed=firstSeed;
    nearest=dd;firstSeed=delta;
   }else if(dd<second){second=dd;nextSeed=delta;}
  }
  // Measure distance in metres so thin seams stay thin at cell corners.
  vec2 axis=(nextSeed-firstSeed)*frequency;
  float span=max(.001,length(axis));
  float gap=(second-nearest)/2./span;
  float wear=.54*breakup+.28*wash+.18*warpFine.x+.09;
  float openSeam=smoothstep(road>.5?.41:.23,.68,wear)*detailFade;
  float width=mix(.002,.012,wear);
  float aa=.5*pixelWidth;
  fracture=openSeam*(1.-smoothstep(max(0.,width-aa),width+aa,gap))*min(1.,width/max(.001,aa));
  lip=openSeam*(1.-smoothstep(width,width+.023+aa,gap))*(1.-fracture);
  crackSlope=axis/span*lip*(.06*salt+.09*asphalt);
 }
 // Pale evaporite islands break up along the edges of the salt pan.
 float brine=terrainNoise(metres*.025+.17*wash);
 float drainage=terrainNoise(metres*.009+vec2(.34*brine,.17*broad));
 float basin=1.-smoothstep(.17,.48,drainage+.09*wash);
 float bloom=smoothstep(.22,.72,brine+.16*breakup);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.98,.96,.91)*(.84+.19*broad),salt*(.32+.54*bloom));
 diffuseColor.rgb*=mix(vec3(1.),vec3(.58,.68,.72),basin*salt);
 diffuseColor.rgb+=vec3(.065,.057,.044)*salt*(1.-smoothstep(.01,.06,abs(drainage-.32+.05*wash)));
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
 diffuseColor.rgb*=1.+salt*(.055*lip-.32*fracture);
 diffuseColor.rgb*=1.-road*(.048+.21*rut+.039*broad);
 diffuseColor.rgb=mix(diffuseColor.rgb,shingle*vec3(.43,.32,.195),.73*shoulderRock);
 float polished=1.-smoothstep(.08,.47,abs(abs(lane-1.6)-.79+.1*meander));
 float repair=smoothstep(.59,.66,terrainNoise(metres*vec2(.48,.14)+.13*wash));
 vec3 paving=vec3(.076,.069,.061)*(.7+stones.r*1.55+breakup*.28+.21*broad-.17*polished-.23*repair);
 vec3 markings=stripe*vec3(.42,.28,.065)+edgePaint*vec3(.41,.39,.33);
 // Aggregate shows through worn paint. Stretch tar patches along the lane
 // and fade subpixel chips as the road recedes.
 float gritFade=1.-smoothstep(.035,.22,length(fwidth(metres)));
 float chips=terrainNoise(metres*18.7);
 float tarPatch=terrainNoise(vec2(alignment*3.1,metres.y*.86)+wash*.72);
 float scuff=smoothstep(.27,.58,.48*tarPatch+.32*breakup+.2*wash);
 paving*=.84+.26*tarPatch+.08*scuff+.58*(chips-.5)*gritFade;
 markings*=mix(.45,1.,scuff)*mix(1.,smoothstep(.15,.55,chips),gritFade);
 diffuseColor.rgb=mix(diffuseColor.rgb,paving+markings*(1.-.88*repair),asphalt);
 // Paired faded wheel paths turn off at the camp entrance.
 vec2 yard=metres-campSite.xy;
 // Curve into the gap between posts at local x = 5.95 m.
 float gateTurn=clamp((yard.x+9.)/15.,0.,1.);
 vec2 arc=vec2((yard.x+9.)/15.,(yard.y-4.)/8.);
 float access=abs((length(arc)-1.)*mix(8.,15.,gateTurn*gateTurn)+.16*wash);
 access=abs(access-.82);
 float turnoff=(1.-smoothstep(.08,.33,access))*smoothstep(-10.,-6.,yard.x)*(1.-smoothstep(4.,6.,yard.y));
 float trampled=1.-smoothstep(1.,5.,length((yard-vec2(3.2,1.8))*vec2(.67,1.))+.72*broad);
 diffuseColor.rgb*=1.-campSite.z*(.34*turnoff+.32*trampled)*(.54+.61*breakup);
 diffuseColor.rgb*=1.-asphalt*(.38*fracture+.05*lip);
 `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 #include <normal_fragment_maps>
 normal=normalize(mix(normal,nonPerturbedNormal,.62*road));
 vec2 stoneSlope=texture2D(gravelNormals,gravelUV).xy*2.-1.;
 vec2 slopeXZ=crackSlope+stoneSlope*mix(max(gravel,talus)*.63,.19+.15*gritFade,asphalt)+rippleDir*(1.-road)*ripSlope*strength;
 normal=normalize(normal+mat3(viewMatrix)*vec3(slopeXZ.x,0.,slopeXZ.y));
 vec3 relief=mix(vec3(nz,0.),vec3(0.,nx.y,nx.x),side);
 relief.y+=.085*seam*sign(fract(seamPhase)-.5);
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
  air=mix(air,vec3(.50,.615,.69),.32*hazeDay*smoothstep(.12,.55,hazeSun.y)*smoothstep(40.,245.,vFogDepth))+vec3(.38,.28,.17)*glare;
  // Keep distant crests legible above the heavier dust pooled in hollows.
  // Match the far ground to the lower skyline without losing lit rock faces.
  float distant=smoothstep(115.,420.,vFogDepth)*hazeDay*(1.-mirageStorm);
  float facing=dot(faceN,hazeSun);
  air=mix(air,mix(hazeTop,air,.7)+vec3(.088,.064,.043)*facing,distant);
  air=mix(air,fogColor,mirageStorm);
  float opticalDepth=fogDensity*vFogDepth*mix(1.,.72,duneCover*smoothstep(-6.,15.,hazeRay.y));
  float veil=1.-exp(-opticalDepth*opticalDepth);
  veil*=1.-.13*distant*(1.-smoothstep(450.,720.,vFogDepth));
  // Inferior mirage. A grazing ray through hot air picks up a strip of sky.
  // Anchor the patches to the ground and let the film pass ripple their edges.
  float mirageRange=length(hazeRay);
  float mirage=smoothstep(55.,108.,mirageRange)*(1.-smoothstep(.017,.062,abs(airRay.y)));
  mirage*=smoothstep(.94,.995,faceN.y)*(1.-bedrock);
  mirage*=smoothstep(.17,.61,hazeSun.y)*(1.-mirageStorm)*mix(.55,1.,mirageClarity);
  if(mirage>.001){
   float pool=terrainNoise(metres*.025)+.17*(broad-.5)+.07*(wash-.5);
   float rim=smoothstep(.58,.68,pool);
   float water=smoothstep(.62,.72,pool);
   vec3 reflectedSky=mix(fogColor,hazeTop,.37+.12*broad)+vec3(.46,.39,.29)*glare;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,reflectedSky,.57*water*mirage);
   gl_FragColor.rgb+=vec3(.17,.18,.19)*(rim-water)*mirage;
  }
  gl_FragColor.rgb=mix(gl_FragColor.rgb,air,veil);
 #endif
 `
        )
  }
  return ground
}
