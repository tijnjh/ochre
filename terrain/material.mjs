import * as T from 'three'

const textureRepeatMetres = 5
export function groundMaterial(
  uni,
  { map, normalMap, groundScans, groundRelief }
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
      sharpness: uni.sharpness,
      hazeTop: uni.top,
      hazeSun: uni.sun,
      hazeDay: uni.day,
      mirageClarity: uni.clarity,
      mirageStorm: uni.storm,
      groundScans: { value: groundScans },
      groundRelief: { value: groundRelief }
    })
    shader.fragmentShader =
      vary +
      `
 // Photo mode averages many subpixel views, so it can resolve detail that a
 // single frame has to fade out. Sharpness scales the pixel footprint.
 uniform float sharpness;
 #define texel(v) (fwidth(v)*sharpness)
 #define mipBias log2(sharpness)
 // Layers: 0 shale, 1 cliff, 2 dried mud, 3 stony desert floor.
 uniform highp sampler2DArray groundScans,groundRelief;
 uniform vec3 hazeTop,hazeSun,campSite;
 uniform float hazeDay,mirageClarity,mirageStorm;
 float terrainHash(vec2 q){
  // The offset keeps lattice points off exact multiples of 1/k. There, rounding
  // could wrap fract() differently per cell and cut a hard edge.
  vec3 p=fract((q.xyx+.37)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float terrainNoise(vec2 q){
  vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
  return mix(mix(terrainHash(i),terrainHash(i+vec2(1,0)),f.x),mix(terrainHash(i+vec2(0,1)),terrainHash(i+1.),f.x),f.y);
 }
 // Haze is smooth enough to show the odd wrapped cell of the hash above, so
 // it takes an integer one.
 float airHash(vec2 q){
  uvec2 u=uvec2(ivec2(q)+8192);
  uint h=u.x*1597334677u^u.y*3812015801u;h=(h^(h>>16))*0x7feb352du;h^=h>>15;
  return float(h&65535u)/65535.;
 }
 float airNoise(vec2 q){
  vec2 i=floor(q),f=fract(q);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(airHash(i),airHash(i+vec2(1,0)),f.x),mix(airHash(i+vec2(0,1)),airHash(i+1.),f.x),f.y);
 }
 // Stripes that run down the slope, jittered per cell so they meet and fork
 // like runoff channels. Returns the height and its gradient.
 vec3 runoff(vec2 q,vec2 across){
  vec2 cell=floor(q),f=fract(q);
  vec3 sum=vec3(0.);float total=0.;
  for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){
   vec2 o=vec2(float(i),float(j)),id=cell+o;
   vec2 d=f-o-(vec2(terrainHash(id+13.),terrainHash(id+47.))-.5)*.9;
   float w=exp(-2.*dot(d,d)),phase=6.2832*dot(d,across);
   sum+=w*vec3(cos(phase),-sin(phase)*across);total+=w;
  }
  return sum/total;
 }
 // One layer of loose stones, at most one per cell. Each lies in its own
 // hollow and throws a short shadow, so gravel keeps its relief at eye level.
 // Returns coverage and writes a tint and a facing slope.
 float pebble(vec2 q,float amount,float blurWidth,out vec2 lean,out float tint){
  vec2 id=floor(q),f=fract(q);
  float pick=terrainHash(id+3.7),big=terrainHash(id+91.3);
  tint=terrainHash(id+57.1);lean=vec2(0.);
  float radius=.09+.27*big*big;
  vec2 d=f-.5-(vec2(terrainHash(id+17.),terrainHash(id+29.))-.5)*(.96-2.*radius);
  float turn=tint*6.283;
  d=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*d*vec2(1.,1.25+.5*pick);
  float a=atan(d.y,d.x);
  float r=length(d)/(radius*(.88+.09*sin(a*3.+turn*5.)+.06*sin(a*5.+big*40.)));
  lean=transpose(mat2(cos(turn),sin(turn),-sin(turn),cos(turn)))*d/radius*smoothstep(.25,.95,r);
  return step(pick,amount)*(1.-smoothstep(1.-blurWidth/radius,1.+blurWidth/radius,r));
 }
 void gravelLayer(vec2 p,float size,float amount,float footprint,vec2 sunward,inout vec3 albedo,inout vec2 slope){
  float w=footprint/size;
  if(w>.45)return;
  float fade=1.-smoothstep(.18,.45,w);
  vec2 lean,skip;float tint,other;
  float cover=pebble(p/size,amount,.02+w*.7,lean,tint)*fade;
  float shade=pebble((p+sunward*size)/size,amount,.05+w*.7,skip,other)*fade*(1.-cover);
  albedo*=1.-.58*shade;
  vec3 mineral=mix(vec3(.30,.20,.14),vec3(.62,.50,.39),tint);
  mineral=mix(mineral,vec3(.24,.22,.21),step(.86,fract(tint*7.3)));
  albedo=mix(albedo,mineral*(.8+.4*terrainNoise(p/size*9.)),cover*.9);
  slope+=lean*cover*1.15;
 }
 // Blend three independent, mirrored texture patches on a triangular grid.
 // Explicit gradients keep mip selection continuous at triangle boundaries.
 void rockPatch(vec2 uv,vec2 id,vec2 dx,vec2 dy,float weight,inout vec3 albedo,inout vec2 bump){
  vec2 seed=vec2(terrainHash(id),terrainHash(id+43.1));
  vec2 flip=step(vec2(.5),seed)*2.-1.;
  vec2 p=uv*flip+seed*3.71;
  albedo+=weight*textureGrad(groundScans,vec3(p,1.),dx*flip,dy*flip).rgb;
  bump+=weight*textureGrad(groundRelief,vec3(p,1.),dx*flip,dy*flip).xy*flip*2.-weight*flip;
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
 // Photoscanned ground, four metres to a repeat. Large patches, each turned
 // and shifted at random, hide the tiling. Its height map throws the small
 // shadows that a normal map leaves out.
 void scanned(vec2 m,float layer,vec2 toSun,float climb,out vec3 albedo,out vec2 slope,out float shade){
  vec2 grid=vec2(m.x-.57735*m.y,1.1547*m.y)/6.3,id=floor(grid),f=fract(grid);
  float upper=step(1.,f.x+f.y);
  vec3 w=vec3(abs(1.-f.x-f.y),mix(f,1.-f.yx,upper));
  w=pow(w,vec3(9.));w/=dot(w,vec3(1.));
  vec2 dx=dFdx(m)*sharpness*.25,dy=dFdy(m)*sharpness*.25;
  float near=1.-smoothstep(.004,.03,length(texel(m)));
  albedo=vec3(0.);slope=vec2(0.);shade=0.;
  for(int k=0;k<3;k++){
   if(w[k]<.02)continue;
   vec2 corner=id+(k==0?vec2(upper):k==1?vec2(1.,0.):vec2(0.,1.));
   float turn=6.2832*terrainHash(corner+5.3);
   mat2 spin=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
   vec2 uv=spin*m*.25+vec2(terrainHash(corner+17.),terrainHash(corner+71.));
   vec2 gx=spin*dx,gy=spin*dy;
   albedo+=w[k]*textureGrad(groundScans,vec3(uv,layer),gx,gy).rgb;
   vec3 relief=textureGrad(groundRelief,vec3(uv,layer),gx,gy).rgb;
   slope+=w[k]*((relief.xy*2.-1.)*spin);
   if(near>0.){
    float covered=0.;
    for(int i=1;i<=4;i++){
     float reach=.011*float(i*i);
     float above=textureGrad(groundRelief,vec3(uv+spin*toSun*reach*.25,layer),gx,gy).b-relief.b;
     covered=max(covered,smoothstep(0.,.05,above*.11-reach*climb));
    }
    shade+=w[k]*covered*near;
   }
  }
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
 vec3 fine=texture2D(map,vMapUv,mipBias).rgb;
 vec3 stones=texture(groundScans,vec3(gravelUV,0.),mipBias).rgb;
 // Sand waves bend around the local slope. A second harmonic makes
 // a narrow lee side and a broad face towards the prevailing wind.
 float shelter=terrainNoise(metres*.115+17.);
 float wind=dot(metres,vec2(3.62,1.94))+wash*.95+broad*3.1+breakup*.13+elevation*.51;
 float crossWind=dot(metres,vec2(2.31,-2.62))+shelter*5.7+wash*1.3;
 float crossWeight=smoothstep(.35,.68,shelter);
 float phase=6.283*wind;
 float fineBand=1.-smoothstep(.09,.26,texel(wind));
 float ripSlope=mix(cos(phase)+.34*cos(phase*2.+.75)*fineBand,cos(6.283*crossWind),crossWeight);
 vec2 rippleDir=mix(vec2(.077,.042),vec2(.056,-.063),crossWeight);
 float ripple=mix(sin(phase),sin(6.283*crossWind),crossWeight);
 float strength=(1.-gravel)*(1.-smoothstep(.15,.55,texel(wind)))*smoothstep(.26,.66,broad*.65+wash*.35)
   *(.35+.65*duneCover)*(1.-.86*river)*(1.-corridor)*(1.-smoothstep(.18,.52,texel(crossWind))*crossWeight);
 vec2 oblique=mat2(.8,.6,-.6,.8)*vMapUv*.673;
 vec3 sand=mix(fine,texture2D(map,oblique,mipBias).rgb,.17+.62*wash)*2.78;
 // Bring back single grains close up, where the base texture runs out.
 vec3 grains=texture2D(map,vMapUv*6.7+.31,mipBias).rgb;
 sand*=mix(1.,.45+1.55*grains.g/.36,.55*(1.-smoothstep(.004,.022,length(texel(metres)))));
 sand=mix(sand,vec3(dot(sand,vec3(.3,.56,.14)))*vec3(1.04,1.,.95),.8+.18*duneCover);
 vec3 shingle=stones*vec3(2.48,2.77,3.04);
 diffuseColor.rgb*=mix(sand,shingle,gravel*.91)*(.84+.23*broad+.085*breakup+.042*ripple*strength);
 // Deflation leaves stones in patches, with bare sand between them.
 vec2 pebbleSlope=vec2(0.);
 float stony=(.25+.75*smoothstep(.28,.72,.55*wash+.45*breakup))*(1.-.82*duneCover);
 vec2 sunward=hazeDay*hazeSun.xz/max(.35,hazeSun.y)*.11;
 float footprint=length(texel(metres))*.7;
 gravelLayer(metres,.026,.55*stony,footprint,sunward,diffuseColor.rgb,pebbleSlope);
 gravelLayer(metres*mat2(.8,.6,-.6,.8)+3.1,.071,.42*stony,footprint,sunward,diffuseColor.rgb,pebbleSlope);
 gravelLayer(metres*mat2(.6,-.8,.8,.6)+7.7,.19,.2*stony,footprint,sunward,diffuseColor.rgb,pebbleSlope);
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
 float seamWidth=1.-smoothstep(.07,.38,texel(seamPhase));
 float seam=(1.-smoothstep(.015,.11,abs(fract(seamPhase)-.5)))*seamWidth*outcrop*smoothstep(.21,.76,warp.x+.23*wash);
 float exposure=1.-faceN.y-.16*duneCover+.105*(wash-.5)+.07*(breakup-.5)+.09*(strata-.5);
 float bedrock=smoothstep(.115,.245,exposure);
 wallX+=warp*.37;
 wallZ+=warp.yx*.37+17.3;
 vec2 dxX=dFdx(wallX)*sharpness,dyX=dFdy(wallX)*sharpness,dxZ=dFdx(wallZ)*sharpness,dyZ=dFdy(wallZ)*sharpness;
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
 float pavementEdge=lane+.18*(breakup-.5)+.22*(wash-.5)+.08*(stones.r-.25)+.13*(terrainNoise(metres*6.1)-.5);
 float asphalt=smoothstep(.12,.29,remains)*(1.-smoothstep(3.45,3.56,pavementEdge))*(1.-bedrock);
 float shoulderRock=1.-smoothstep(.03,.54,abs(pavementEdge-3.69));
 // Faded double yellow, chipped white shoulders and windblown sand.
 float repaint=terrainNoise(vec2(metres.y*.047,sector+sign(alignment)*.2));
 float paintWear=smoothstep(.09,.48,.52*repaint+.33*breakup+.15*wash);
 float paintAA=min(.25,texel(alignment));
 float stripe=(1.-smoothstep(.04,.085+paintAA,abs(lane-.13)))*paintWear;
 float edgePaint=(1.-smoothstep(.045,.095+paintAA,abs(lane-3.04)))*paintWear;
 float tongue=terrainNoise(metres*vec2(.095,.33)+vec2(.06*metres.y,.13*metres.x));
 float burial=smoothstep(.53,.73,.34*driftEdge+.35*tongue+.11*breakup+.07*(terrainNoise(metres*5.3)-.5)+.1*(terrainNoise(metres*19.)-.5)*(1.-smoothstep(.02,.07,length(texel(metres))))+.15*duneCover+.16*smoothstep(1.7,3.7,lane));
 asphalt*=1.-burial;
 // Pavement splits in long, isolated runs.
 float salt=corridor*(1.-smoothstep(.5,6.,elevation))*(1.-road)*smoothstep(.985,.997,normalize(terrainNormal).y);
 float fracture=0.,lip=0.;
 vec2 crackSlope=vec2(0.);
 float pixelWidth=max(length(dFdx(metres)),length(dFdy(metres)))*sharpness;
 float detailFade=1.-smoothstep(.025,.105,pixelWidth);
 if(asphalt>.001&&detailFade>0.){
  vec2 frequency=vec2(.72,.26);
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
  float openSeam=smoothstep(.41,.6,wear)*detailFade;
  float width=mix(.002,.012,wear);
  float aa=.5*pixelWidth;
  fracture=openSeam*(1.-smoothstep(max(0.,width-aa),width+aa,gap))*min(1.,width/max(.001,aa));
  lip=openSeam*(1.-smoothstep(width,width+.023+aa,gap))*(1.-fracture);
  crackSlope=axis/span*lip*.09*asphalt;
 }
 // Old wheel tracks wander over the pan in pairs, crushing the crust to powder.
 float travelled=0.,spoil=0.;vec2 trackSlope=vec2(0.);
 if(salt>.001){
  vec2 e=metres+14.*vec2(terrainNoise(metres*.017+3.),terrainNoise(metres*.017+51.));
  for(int i=0;i<3;i++){
   float turn=.35+float(i)*1.13,gap=23.+9.*float(i);
   float pass=dot(e,vec2(cos(turn),sin(turn)));
   float offset=mod(pass,gap)-.5*gap,side=abs(offset)-.76+.05*(breakup-.5),lateral=abs(side),aa=texel(pass);
   float along=dot(e,vec2(-sin(turn),cos(turn)));
   float worn=terrainNoise(vec2(floor(pass/gap)*7.+float(i),along*.06));
   float kept=smoothstep(.3,.6,worn)*(.25+.75*smoothstep(.3,.65,.5*breakup+.5*terrainNoise(metres*.8+17.)))*min(1.,.2/max(aa,.001));
   // Tread blocks survive only where the crust was damp enough to take them.
   float block=smoothstep(.2,.35,abs(fract(along/.11+lateral*2.6*sign(side))-.5))*(1.-smoothstep(.02,.06,texel(along)));
   float bed=(1.-smoothstep(.06,.1+aa,lateral+.07*(terrainNoise(metres*7.)-.5)));
   float edge=smoothstep(.07,.11,lateral)*(1.-smoothstep(.12,.2+aa,lateral+.08*(terrainNoise(metres*11.)-.5)));
   travelled=max(travelled,bed*kept*(.5+.5*block));
   spoil=max(spoil,edge*kept);
   trackSlope+=vec2(cos(turn),sin(turn))*sign(offset)*sign(side)*(smoothstep(.05,.1,lateral)*(1.-smoothstep(.1,.13,lateral))-1.1*smoothstep(.13,.16,lateral)*(1.-smoothstep(.17,.23,lateral)))*kept*-.3*(1.-smoothstep(.02,.09,aa));
  }
  travelled*=salt*(.65+.35*breakup);
 }
 // Pale evaporite islands break up along the edges of the salt pan.
 float brine=terrainNoise(metres*.025+.17*wash);
 float drainage=terrainNoise(metres*.009+vec2(.34*brine,.17*broad));
 float basin=1.-smoothstep(.17,.48,drainage+.09*wash);
 float bloom=smoothstep(.22,.72,brine+.16*breakup);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.98,.96,.91)*(.84+.19*broad),salt*(.6+.32*bloom));
 diffuseColor.rgb*=mix(vec3(1.),vec3(.58,.68,.72),basin*salt);
 diffuseColor.rgb+=vec3(.065,.057,.044)*salt*(1.-smoothstep(.01,.06,abs(drainage-.32+.05*wash)));
 diffuseColor.rgb*=1.-.15*travelled+.07*spoil*salt;
 // Windblown silt and damp leave the crust blotched at every scale.
 // From afar the pan is still streaked by silt, old water lines and crust.
 float strand=terrainNoise(metres*vec2(.052,.11)+1.7*broad)*.22+terrainNoise(metres*vec2(.37,.61)+9.)*.33+terrainNoise(metres*2.3+31.)*.45;
 diffuseColor.rgb*=1.+salt*.6*(strand-.5)*smoothstep(12.,60.,length(hazeRay));
 float speck=terrainNoise(metres*vec2(7.,8.3)+3.);
 diffuseColor.rgb*=1.-salt*.28*smoothstep(.66,.86,speck)*smoothstep(9.,24.,length(hazeRay))*(1.-smoothstep(.2,.6,length(texel(metres))*.5));
 diffuseColor.rgb*=1.+salt*(.2*(terrainNoise(metres*.21+5.+2.*breakup)-.5)+.1*(terrainNoise(metres*.72+23.)-.5));
 // Clods and pebbles lie scattered over the pan, each with a dark side.
 for(int i=0;i<3;i++){
  float every=i==0?1.15:i==1?.43:.12;
  vec2 plot=metres*every+float(i)*37.,id=floor(plot);
  float size=(.025+.075*pow(terrainHash(id+9.),4.))*(i==0?1.:i==1?1.5:3.2);
  vec2 off=(fract(plot)-.5-.7*(vec2(terrainHash(id+3.),terrainHash(id+71.))-.5))/every;
  float blur=length(texel(metres))*.5,clod=1.-smoothstep(size*.7,size+blur,length(off));
  clod*=min(1.,size*size*7./(blur*blur+.0001))*step(terrainHash(id+23.),.55);
  diffuseColor.rgb*=1.-.62*salt*clod*smoothstep(4.,9.,length(hazeRay));
 }
 float talus=smoothstep(.054,.15,exposure)*(1.-bedrock);
 diffuseColor.rgb=mix(diffuseColor.rgb,shingle*.74,talus*.8);
 // Scanned dried mud covers the pan and a stony crust the open desert.
 vec2 scanSlope=vec2(0.);
 float scan=max(salt,(1.-.8*duneCover)*(1.-.8*road)*(1.-river))*(1.-bedrock)*(1.-talus)*(1.-asphalt);
 if(scan>.01){
  float climb=hazeSun.y/max(.05,length(hazeSun.xz));
  vec2 toSun=normalize(hazeSun.xz);
  vec3 mud=vec3(0.),crust=vec3(0.);vec2 s0=vec2(0.),s1=vec2(0.);float d0=0.,d1=0.;
  float pan=smoothstep(.04,.42,salt+.2*(breakup-.5));
  if(pan>.01)scanned(metres,2.,toSun,climb,mud,s0,d0);
  // Blown silt has filled the cracks in some places and left others open.
  float silted=.28*smoothstep(.42,.74,.6*terrainNoise(metres*.17+41.)+.27*terrainNoise(metres*.63+9.)+.13*breakup);
  mud=mix(mud,vec3(.27,.23,.172),silted);s0*=1.-silted;d0*=1.-silted;
  if(pan<.99)scanned(metres,3.,toSun,climb,crust,s1,d1);
  // Clay dust from the lake dulls the red out of the ground around it.
  vec3 open=mix(vColor.rgb,vec3(dot(vColor.rgb,vec3(.3,.56,.14)))*vec3(1.1,.995,.9),.92*corridor*(1.-smoothstep(1.,9.,elevation)));
  vec3 fresh=mix(crust/vec3(.330,.194,.089)*open*.82,mud/vec3(.251,.209,.153)*mix(diffuseColor.rgb,vec3(.515,.474,.476),.92),pan);
  // Shade in the cracks is warm, lit by the clay around it.
  fresh*=mix(vec3(1.),mix(vec3(1.12,.98,.86),vec3(1.),smoothstep(.05,.3,fresh.g)),pan);
  fresh*=1.-.75*hazeDay*mix(d1,d0,pan);
  diffuseColor.rgb=mix(diffuseColor.rgb,fresh,scan);
  scanSlope=mix(s1,s0,pan);
 }
 `
        )
        .replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>
 // Warm, sorted grains collect in the troughs of the dune field.
 float sweep=terrainNoise(metres*vec2(.044,.018)+elevation*.092);
 diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.86,.64,.46),vec3(1.09,.94,.78),sweep),duneCover);
 // Sunlit sand is paler than its stain suggests.
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.56,.14)))*vec3(1.09,.99,.86),.3);
 vec3 stoneTint=mix(vec3(.86,.87,.96),vec3(1.16,.98,.85),smoothstep(.06,.68,vColor.r));
 stoneTint*=mix(vec3(.81,.66,.54),vec3(1.13,1.08,1.02),mineral)*(1.-.26*seam);
 diffuseColor.rgb=mix(diffuseColor.rgb,rock*stoneTint*(.57+.56*strata+.28*broad),bedrock);
 // Wind has filled most of a former trail crossing the current road.
 float oldLane=abs(mod(metres.y-.37*metres.x+5.*sin(metres.x*.053)+115.,230.)-115.);
 float oldRut=1.-smoothstep(.055,.21+texel(oldLane),abs(oldLane-.92));
 diffuseColor.rgb*=1.-.17*oldRut*smoothstep(.31,.71,wash)*(1.-road)*(1.-bedrock)*(1.-smoothstep(27.,94.,length(hazeRay)));
 // Beyond the planted shrubs, scrub dots the slopes and runoff has cut
 // shallow gullies straight down them.
 float beyond=smoothstep(110.,190.,length(hazeRay))*(1.-corridor)*(1.-road);
 if(beyond>.001){
  float steep=smoothstep(.03,.2,length(terrainNormal.xz));
  float gully=terrainNoise(vec2(elevation*.05+3.,metres.x*.29+metres.y*.17+2.3*broad))*.5+.5*terrainNoise(vec2(elevation*.13,metres.x*.83+metres.y*.47+1.4*wash));
  diffuseColor.rgb*=1.-beyond*steep*.2*smoothstep(.45,.75,gully);
  float cluster=smoothstep(.2,.55,terrainNoise(metres*.013+7.)*.65+.35*gully);
  vec2 skip;float shrub;
  float soft=.5*length(texel(metres));
  float scrub=pebble(metres/2.7,.9*cluster,.12+soft/2.7,skip,shrub)+.8*pebble(metres/5.1+4.,.55*cluster,.12+soft/5.1,skip,shrub);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.105,.065),min(.95,scrub)*beyond*(1.-.6*bedrock));
 }
 // Far slopes lose their colour to weathered, varnished stone.
 vec3 varnish=vec3(dot(diffuseColor.rgb,vec3(.3,.56,.14)))*vec3(1.1,1.,.88);
 float mottled=.5*terrainNoise(metres*.31+elevation*.2)+.3*terrainNoise(metres*.83)+.2*breakup;
 if(beyond>.001){
  // Scanned rock at the scale of outcrops keeps the slopes crisp from afar.
  vec2 a=metres/43.+.15*warp,b=mat2(.8,.6,-.6,.8)*metres/14.3;
  float stone=texture(groundScans,vec3(a,1.),mipBias).g*texture(groundScans,vec3(b,1.),mipBias).g;
  float average=textureLod(groundScans,vec3(a,1.),9.).g;
  // Through a long lens single boulders show, some of them freshly broken.
  float boulders=texture(groundScans,vec3(metres.yx/4.9+.2*warp,1.),mipBias).g/average;
  varnish*=clamp(pow(stone/(average*average),.8)*pow(boulders,.9),.25,2.8);
  float fresh=terrainNoise(metres*1.9+17.)*terrainNoise(metres*.7+3.);
  varnish*=1.+.9*smoothstep(.42,.6,fresh)*(1.-smoothstep(.2,.9,length(texel(metres))*.5));
 }
 diffuseColor.rgb=mix(diffuseColor.rgb,varnish*(.74+.5*smoothstep(.25,.75,mottled)),.85*beyond);
 // The same dust lies over the sand at the foot of the hills round a lake.
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.56,.14)))*vec3(1.1,.99,.9),.85*corridor*(1.-smoothstep(4.,24.,elevation)));
 diffuseColor.rgb*=1.-road*(.048+.21*rut+.039*broad);
 vec3 verge=shingle*vec3(.4,.35,.285);
 verge=mix(verge,vec3(dot(verge,vec3(.3,.56,.14)))*vec3(1.5,1.38,1.24),.85*corridor);
 diffuseColor.rgb=mix(diffuseColor.rgb,verge,.73*shoulderRock);
 float polished=1.-smoothstep(.08,.47,abs(abs(lane-1.6)-.79+.1*meander));
 float repair=smoothstep(.59,.66,terrainNoise(metres*vec2(.48,.14)+.13*wash));
 // Two rotated, small-scale taps read as centimetre aggregate in the binder.
 // Their mips settle to an even grey, as real tarmac does with distance.
 vec2 chipUV=metres*2.3,chipUV2=mat2(.8,.6,-.6,.8)*metres*1.61;
 float aggregate=.5*(texture(groundScans,vec3(chipUV,0.),mipBias).g+texture(groundScans,vec3(chipUV2,0.),mipBias).g)/.21;
 float chip=clamp(aggregate-.45,0.,1.7);
 // Individual pale stones, each fading out before it shrinks below a pixel.
 float grain=(terrainNoise(metres*61.)-.5)*(1.-smoothstep(.006,.02,pixelWidth))
   +.8*(terrainNoise(metres*27.+9.)-.5)*(1.-smoothstep(.014,.045,pixelWidth));
 chip=clamp(chip+grain,0.,1.9);
 // Years of sun have bleached the binder to a warm grey.
 vec3 paving=vec3(.172,.161,.147)*(.42+.62*chip)*(.87+.13*breakup+.26*broad-.14*polished-.2*repair);
 vec3 markings=stripe*vec3(.42,.28,.065)+edgePaint*vec3(.41,.39,.33);
 // Aggregate shows through worn paint. Stretch tar patches along the lane
 // and fade subpixel chips as the road recedes.
 float gritFade=1.-smoothstep(.035,.22,length(texel(metres)));
 float tarPatch=terrainNoise(vec2(alignment*3.1,metres.y*.86)+wash*.72);
 float scuff=smoothstep(.27,.58,.48*tarPatch+.32*breakup+.2*wash);
 paving*=.93+.1*tarPatch+.05*scuff;
 // Traffic drops a soft dark band of oil between the wheel paths.
 paving*=1.-.13*(1.-smoothstep(.1,.75,abs(lane-1.6)))*(.5+.5*tarPatch);
 // Paint clings to the hollows and wears off the crowns of the stones.
 markings*=mix(.42,1.,scuff)*mix(.8,1.-smoothstep(.62,1.2,chip+.75*(1.-scuff)),gritFade);
 diffuseColor.rgb=mix(diffuseColor.rgb,paving+markings*(1.-.88*repair),asphalt);
 // Fine sand thins out from the verge and settles between the stones.
 float dusting=smoothstep(1.2,3.5,lane+.9*(tongue-.5)+.5*(breakup-.5))*(.3+.7*driftEdge);
 dusting*=asphalt*mix(1.,1.-smoothstep(.35,1.35,chip),.65*gritFade);
 vec3 drifted=sand*vColor.rgb*.8;
 drifted=mix(drifted,vec3(dot(drifted,vec3(.3,.56,.14)))*vec3(1.1,.99,.9),.85*corridor);
 diffuseColor.rgb=mix(diffuseColor.rgb,drifted,.75*dusting);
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
          '#include <roughnessmap_fragment>',
          `
 #include <roughnessmap_fragment>
 // Polished binder in the wheel paths catches a low sun and headlights.
 roughnessFactor=mix(roughnessFactor,.9-.1*polished+.12*dusting,asphalt);
 roughnessFactor=mix(roughnessFactor,1.,scan);
 `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 #include <normal_fragment_maps>
 normal=normalize(mix(normal,nonPerturbedNormal,max(.62*road,scan)));
 vec2 stoneSlope=texture(groundRelief,vec3(gravelUV,0.),mipBias).xy*2.-1.;
 // Trodden and wind-scoured lumps, a hand's width to a stride across.
 vec2 hummock=vec2(0.);
 float lumpy=1.-smoothstep(.05,.2,pixelWidth);
 if(lumpy>0.&&road<1.){
  vec2 e=vec2(.09,0.),h=metres*2.7+3.*breakup,k=metres*8.3;
  float a=terrainNoise(h),b=terrainNoise(k);
  hummock=(vec2(terrainNoise(h+e.xy),terrainNoise(h+e.yx))-a)/.09*.13+(vec2(terrainNoise(k+e.xy),terrainNoise(k+e.yx))-b)/.09*.1;
  // Curled, sun-dried crust between the cracks.
  float crusty=1.-smoothstep(.012,.06,pixelWidth);
  if(crusty>0.){
   vec2 m=metres*24.+2.*b,s=vec2(.12,0.);
   float c=terrainNoise(m);
   hummock+=crusty*(vec2(terrainNoise(m+s.xy),terrainNoise(m+s.yx))-c)/.12*.14;
   diffuseColor.rgb*=1.+crusty*(c-.5)*.16;
  }
  hummock*=lumpy*(1.-road)*(1.-bedrock);
 }
 hummock*=1.-.8*scan;pebbleSlope*=1.-scan;
 vec2 slopeXZ=vec2(scanSlope.x,-scanSlope.y)*scan*1.1+hummock+trackSlope+crackSlope+pebbleSlope*(1.-asphalt)*(1.-bedrock)+stoneSlope*max(gravel,talus)*.63*(1.-asphalt)+asphalt*.55*gritFade*(texture(groundRelief,vec3(chipUV,0.),mipBias).xy*2.-1.)+rippleDir*(1.-road)*ripSlope*strength;
 normal=normalize(normal+mat3(viewMatrix)*vec3(slopeXZ.x,0.,slopeXZ.y));
 if(beyond>.001){
  // Runoff has carved the slopes. Each octave branches off the last.
  vec2 fall=terrainNormal.xz/max(.2,terrainNormal.y);
  float incline=length(fall),cut=0.,size=120.,depth=1.;
  vec2 across=vec2(fall.y,-fall.x)/max(incline,.001),carved=vec2(0.);
  float carve=beyond*smoothstep(.05,.32,incline);
  if(carve>.001)for(int k=0;k<5;k++){
   float seen=1.-smoothstep(.12,.45,length(texel(metres))/size);
   if(seen<=0.)break;
   vec3 e=runoff(metres/size,normalize(across+1.1*vec2(carved.y,-carved.x)));
   // Sharp crests between wide, silted channels.
   carved+=e.yz*depth*seen*(.75+.45*e.x);cut+=e.x*depth*seen;
   size*=.47;depth*=.72;
  }
  normal=normalize(normal-carve*.52*mat3(viewMatrix)*vec3(carved.x,0.,carved.y));
  diffuseColor.rgb*=1.+carve*clamp(.16*cut,-.3,.22);
 }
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
  air=mix(air,fogColor,max(mirageStorm,.28*(1.-mirageClarity)));
  float opticalDepth=mix(1.,.315,mirageClarity)*fogDensity*vFogDepth*mix(1.,.72,duneCover*smoothstep(-6.,15.,hazeRay.y));
  float veil=1.-exp(-opticalDepth*opticalDepth);
  veil*=1.-.13*distant*(1.-smoothstep(450.,720.,vFogDepth));
  // Blown dust hangs in drifts, thick over one hollow and thin over the next.
  float bearing=atan(airRay.x,airRay.z);
  vec2 aloft=vec2(bearing*14.,airRay.y*34.)+vec2(60.,20.);
  aloft+=.7*vec2(airNoise(aloft*1.7),airNoise(aloft*1.7+30.));
  float drift=.6*airNoise(aloft)+.28*airNoise(aloft*2.3+11.)+.12*airNoise(aloft*5.1+23.);
  veil=clamp(veil*(1.+.42*(drift-.5)*smoothstep(90.,260.,vFogDepth)),0.,1.);
  // Inferior mirage. A grazing ray through hot air picks up a strip of sky.
  // Anchor the patches to the ground and let the film pass ripple their edges.
  float mirageRange=length(hazeRay);
  float mirage=smoothstep(55.,108.,mirageRange)*(1.-smoothstep(.017,.062,abs(airRay.y)));
  mirage*=smoothstep(.94,.995,faceN.y)*(1.-bedrock);
  mirage*=smoothstep(.17,.61,hazeSun.y)*(1.-mirageStorm)*.5;
  if(mirage>.001){
   float pool=terrainNoise(metres*.025)+.17*(broad-.5)+.07*(wash-.5);
   float rim=smoothstep(.58,.68,pool);
   float water=smoothstep(.62,.72,pool);
   vec3 reflectedSky=mix(fogColor,hazeTop,.37+.12*broad)+vec3(.46,.39,.29)*glare;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,reflectedSky,.34*water*mirage);
   gl_FragColor.rgb+=vec3(.06,.063,.066)*(rim-water)*mirage;
  }
  gl_FragColor.rgb=mix(gl_FragColor.rgb,air,veil);
  // The far plain dissolves into the same dust as the foot of the ranges.
  float rim=smoothstep(260.,620.,vFogDepth)*(1.-smoothstep(.004,.03,airRay.y));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor+vec3(.17,.13,.085)*glare,mix(.9,.04,mirageClarity)*rim);
  // Pale salt crusts the far shore of the lake bed in ragged tongues.
  float shore=smoothstep(170.,560.,vFogDepth+220.*(terrainNoise(metres*vec2(.011,.017))-.5)+60.*(terrainNoise(metres*.06)-.5));
  shore*=mirageClarity*hazeDay*smoothstep(.985,.997,normalize(terrainNormal).y)*(1.-bedrock);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.6,.57,.49),.4*shore);
 #endif
 `
        )
  }
  return ground
}
