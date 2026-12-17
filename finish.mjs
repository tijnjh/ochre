import {deposits} from './deposits.mjs'
import * as T from 'three'
import occlusion from './rally-ao.bin'

// A small local reflection probe, refreshed a face at a time. Only landscape
// and sky are reflected so the car never samples its own paint.
export function finish(renderer,sky,landscape,light,ambient,uni,iron,height){
 const target=new T.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const probe=new T.CubeCamera(.15,2100,target),scene=new T.Scene()
 const dome=sky.clone(),sun=light.clone(),fill=ambient.clone(),land=new T.Group()
 // Share live uniforms. ShaderMaterial.clone alone freezes the sky at startup.
 dome.material=sky.material
 const distantGround=new T.MeshLambertMaterial({vertexColors:true,color:0xbbaba0})
 sun.castShadow=false
 scene.add(dome,sun,sun.target,fill,land)
 let face=-1,lastRevision=-1,lastTime=-1,lastPos=new T.Vector3(),lastSun=new T.Vector3()
 function reflect(car,fog,now){
  if(face>=0&&now-lastTime<32||lastPos.distanceTo(car.position)<.2&&lastSun.distanceTo(uni.sun.value)<.003&&face===0)return
  const p=car.position
  if(landscape.revision!==lastRevision){
   land.clear()
   landscape.forEachNearby(p,530,(geometry,position)=>{
    // Reflections need the horizon and albedo, not the full terrain shader.
    const copy=new T.Mesh(geometry,distantGround)
    copy.position.copy(position);land.add(copy)
   })
   lastRevision=landscape.revision
  }
  scene.fog=fog
  probe.position.copy(p);probe.position.y+=1.38;dome.position.copy(probe.position)
  sun.position.copy(uni.sun.value);sun.color.copy(light.color);sun.intensity=light.intensity
  fill.color.copy(ambient.color);fill.groundColor.copy(ambient.groundColor);fill.intensity=ambient.intensity
  lastTime=now
  if(face<0||lastPos.distanceTo(p)>80){
   probe.update(renderer,scene);face=0
  }else{
   probe.updateMatrixWorld()
   renderer.setRenderTarget(target,face);renderer.render(scene,probe.children[face])
   renderer.setRenderTarget(null);face=(face+1)%6
  }
  if(face===0){lastPos.copy(p);lastSun.copy(uni.sun.value)}
 }
 const damage={value:new T.Vector4(0,0,0,0)},airflow={value:0}
 const dust={value:.21},tint={value:new T.Color('#c88e54')}
 const depositsByWheel=deposits()
 const materials={}
 let offset=0
 function apply(mesh,kind,baked){
  const g=mesh.geometry,p=g.attributes.position
  g.setAttribute('cavity',new T.BufferAttribute(baked||occlusion.subarray(offset,offset+p.count),1,true))
  if(!baked)offset+=p.count
  if(materials[kind]){mesh.material=materials[kind];return}
  const mat=mesh.material=materials[kind]=mesh.material.clone()
  const pane=kind==='pane',painted=kind==='paint'||pane,glass=kind==='glass',rubber=kind==='rubber'
  if(painted){mat.color.set(0xffffff);mat.metalness=0;mat.roughness=.92;mat.roughnessMap=null;mat.normalScale.set(.55,.55)}
  if(pane){mat.transparent=true;mat.depthWrite=false;mat.side=T.FrontSide;mat.opacity=.58}
  if(glass){mat.color.set(0x0b1216);mat.emissive.set(0);mat.roughness=.13}
  if(rubber)mat.color.set(0x201e1c)
  mat.customProgramCacheKey=()=>kind
  mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{damage,airflow,soilLayers:{value:depositsByWheel},envLocal:{value:target.texture},grime:dust,earth:tint,rust:{value:iron.map},wearMap:{value:height},sunDir:uni.sun,daytime:uni.day})
   const vary='varying vec3 panelPos,panelNormal; varying float ao;\n'
   shader.vertexShader=vary+'uniform vec4 damage,contactPlane;attribute float cavity;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    panelPos=position;panelNormal=normal;ao=cavity;
    ${painted?`
     vec2 ends=mix(damage.xy,damage.zw,smoothstep(-.4,.4,position.x));
     float crush=mix(ends.x,ends.y,smoothstep(-1.,1.,position.z));
     float crease=smoothstep(1.48,2.77,abs(position.z))*(1.-smoothstep(.85,1.42,position.y));
     transformed.z-=sign(position.z)*crush*crease*(.22+.055*sin(position.y*33.+position.x*9.));
     transformed.y+=crush*crease*.08*sin(position.x*11.);
    `:''}
    ${rubber?`
     // Flatten the rotating tread along the actual ground normal.
     vec3 axis=normalize(vec3(dot(modelMatrix[0].xyz,contactPlane.xyz),dot(modelMatrix[1].xyz,contactPlane.xyz),dot(modelMatrix[2].xyz,contactPlane.xyz)));
     float bite=max(0.,-.465-dot(position,axis))*contactPlane.w;
     transformed+=axis*bite;
     transformed.x*=1.+bite*1.43;
    `:''}`)
   shader.fragmentShader=vary+`
    uniform samplerCube envLocal;
    uniform sampler2D rust,wearMap;
    uniform float grime,daytime,airflow;uniform vec4 damage;
    uniform vec3 earth,sunDir;uniform vec4 soilLayers[4];
    vec3 projectSurface(sampler2D tex,vec3 p,vec3 w){
     return texture2D(tex,p.yz).rgb*w.x+texture2D(tex,p.xz).rgb*w.y+texture2D(tex,p.xy).rgb*w.z;
    }
   `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 weights=pow(abs(panelNormal),vec3(5.));
    weights/=max(dot(weights,vec3(1.)),.001);
    vec3 q=panelPos;
    vec3 stain=projectSurface(rust,q*1.65,weights);
    float grain=projectSurface(wearMap,q*4.8,weights).r;
    float flakes=projectSurface(wearMap,q*.59+vec3(.31,.67,.11),weights).r;
    grain=clamp(.5+(grain-.247)*8.,0.,1.);
    flakes=clamp(.5+(flakes-.247)*9.,0.,1.);
    float grit=clamp(.65+stain.r*1.35+(grain-.5)*.8,0.,1.4);
    float powder=clamp((1.-smoothstep(.38,1.56,q.y))*.28+grime*.36+(.98-ao)*.23,0.,.74)*grit;
    vec3 dustColor=earth;
    float chip=0.,glazing=0.,veil=0.,heater=0.;
    ${painted?`
    float wheelZone=1.-smoothstep(.5,.91,length(vec2(abs(q.z)-1.62,q.y-.52)));
    float edge=1.-smoothstep(.53,1.07,q.y);
    vec3 factory=diffuseColor.rgb;
    // The coupe is a single opaque shell. Bound each pane in body space
    // and leave painted pillars and a narrow seal around the glass.
    float ax=abs(q.x),rise=q.y-1.2;
    float sideEdge=min(min(q.y-1.196,1.59-q.y),min(q.z+.725-rise*1.14,1.48-rise*1.25-q.z));
    sideEdge=min(sideEdge,abs(q.z-.58)-.024);
    float paneEdge=mix(min(q.y-1.21,1.605-q.y),min(q.y-1.29,1.604-q.y),step(.6,q.z));
    paneEdge=min(paneEdge,.82-.26*rise-ax);
    float sidePane=smoothstep(.57,.82,abs(normalize(panelNormal).x));
    float border=mix(paneEdge,sideEdge,sidePane);
    float cutout=1.-smoothstep(.013,.05,factory.g-factory.b);
    glazing=smoothstep(.002,.021,border)*cutout;
    ${pane?'if(glazing<.5)discard;diffuseColor.a=.49+.23*(1.-smoothstep(.01,.08,border));':'if(glazing>=.5)discard;'}
    float gasket=smoothstep(-.014,.002,border)*cutout*(1.-glazing);
    // Narrow panel gaps with a wider band of trapped oxide. Filter by
    // pixel footprint so the seams fade instead of sparkling at distance.
    float flank=smoothstep(.86,.99,ax)*(1.-smoothstep(1.13,1.21,q.y));
    float door=max(abs(q.z+.06)-.858,abs(q.y-.867)-.30);
    float trunk=max(ax-.788,abs(q.z-2.37)-.42);
    float bonnet=max(ax-.74,abs(q.z+1.65)-.72);
    float deck=smoothstep(.48,.86,panelNormal.y)*smoothstep(.9,1.05,q.y);
    float seamDist=min(mix(1.,abs(door),flank),mix(1.,min(abs(trunk),abs(bonnet)),deck));
    float aa=max(.001,fwidth(seamDist)*.65);
    float seam=1.-smoothstep(.0,.0055+aa,seamDist);
    seam*=min(1.,.006/aa);
    float scar=abs(q.y-.878-.042*q.z-.006*sin(q.z*37.));
    float scrape=flank*smoothstep(.15,.43,q.z)*(1.-smoothstep(1.05,1.26,q.z))*step(0.,q.x)*(1.-smoothstep(.002,.016+aa,scar));
    float crust=1.-smoothstep(.004,.045,seamDist);
    float bloom=projectSurface(rust,q*.38+vec3(.2,.6,.1),weights).r;
    float wear=.54*flakes+.29*grain+.17*clamp(bloom*3.,0.,1.)-.18*edge-.14*wheelZone-.28*(1.-ao)-.13*crust-.31*scrape;
    float scab=projectSurface(wearMap,q*.225+vec3(.12,.42,.71),weights).r;
    wear+=clamp((scab-.247)*4.,-.18,.18)-.066;
    float tail=smoothstep(1.95,2.77,q.z);
    float drip=texture2D(wearMap,q.xy*vec2(2.45,.21)+.13).r;
    float runoff=clamp(.5+(drip-.247)*9.,0.,1.);
    wear-=tail*(.052+.11*crust+.059*runoff);
    chip=(1.-smoothstep(.315,.398,wear))*(1.-glazing);
    vec3 enamel=vec3(.046,.083,.061)+factory*vec3(.45,.55,.42);
    enamel*=.55+.47*flakes+.18*clamp(bloom*3.,0.,1.);
    vec3 patina=stain*vec3(.88,.52,.32)+vec3(.041,.013,.005);
    diffuseColor.rgb=mix(enamel,patina,chip);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.011,.01),gasket);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.005,.009,.011),glazing);
    powder*=1.+.32*airflow*clamp(q.z*.55,-1.,1.);
    powder*=(.55+wheelZone*1.46)*(1.-.97*glazing);
    // Carry fine sediment rearward from each arch, along the lower doors.
    vec2 sideWeights=smoothstep(-.42,.42,q.x)*vec2(-1.,1.)+vec2(1.,0.);
    vec4 frontSoil=soilLayers[0]*sideWeights.x+soilLayers[2]*sideWeights.y;
    vec4 rearSoil=soilLayers[1]*sideWeights.x+soilLayers[3]*sideWeights.y;
    vec4 sediment=mix(frontSoil,rearSoil,smoothstep(.62,1.56,q.z));
    float streak=texture2D(wearMap,q.zy*vec2(.18,4.2)+.04*flakes).r;
    float apron=(1.-smoothstep(.47,1.2,q.y))*(.36+.64*flank);
    float coat=sediment.w*max(wheelZone,apron)*clamp(.65+4.*(streak-.25),.12,1.)*(1.-glazing);
    powder+=coat*(.32+.25*grit);
    dustColor=mix(earth,sediment.rgb,min(1.,coat*1.7));
    float dustRim=(1.-smoothstep(.015,.083,border))*glazing;
    powder+=dustRim*(.06+.21*flakes+.24*grime)+grime*(.18*seam+.11*tail)*grit+tail*(.04+.085*runoff)*grit;
    // The seams collect a fine veil of dust. Filter the rear heater
    // filaments out once the camera is too far to resolve their spacing.
    veil=glazing*(dustRim*(.07+.21*flakes)+.035*grime*grit);
    vec2 printUV=(q.xy-vec2(-.34,1.36))*vec2(1.,.73);
    float radiusPrint=length(printUV);
    float finger=(.5+.5*sin(radiusPrint*2200.+4.*sin(printUV.x*130.)))*(1.-smoothstep(.009,.021,radiusPrint));
    float scratch=abs(fract(q.y*147.+q.x*8.+.16*sin(q.x*19.))-.5);
    veil+=glazing*(finger*.17+.06*(1.-smoothstep(.005,.029,scratch))*smoothstep(.64,.95,grain))*(1.-smoothstep(.001,.007,fwidth(q.x)));
    vec2 broken=q.xy-vec2(q.x<0.?-.51:.51,1.34);
    float angleCrack=atan(broken.y,broken.x);
    float fracture=abs(sin(angleCrack*6.+.42*sin(length(broken)*73.)+.12*grain));
    vec2 ends=mix(damage.xy,damage.zw,step(0.,q.x));
    float hit=mix(ends.x,ends.y,step(0.,q.z));
    veil+=glazing*(1.-smoothstep(.02,.105,fracture))*(1.-smoothstep(.01,.38*hit+.011,length(broken)))*smoothstep(.1,.45,hit);
    float row=(q.y-1.305+.012*q.x*q.x)*26.;
    float footprint=max(.012,fwidth(row));
    float filament=1.-smoothstep(.0,.015+.5*footprint,abs(fract(row)-.5));
    heater=glazing*step(1.,q.z)*filament*min(1.,.049/footprint)*(1.-smoothstep(.55,1.,footprint));
    diffuseColor.rgb*=1.-.83*seam;
    diffuseColor.rgb+=vec3(.155,.126,.097)*scrape;
    `:rubber?`
     float checking=1.-smoothstep(.008,.035,abs(grain-.23)+.032*flakes);
     diffuseColor.rgb*=1.-.36*checking;
     powder=(.16+.44*grime)*grit*(1.15-.62*ao);
    `:glass?'powder*=.19;':`
     float oxide=metalness*smoothstep(.21,.41,flakes+.14*(1.-ao))*(1.-.48*ao);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.069,.027),oxide*.56);
     powder+=oxide*.12;
    `}
    diffuseColor.rgb=mix(diffuseColor.rgb,dustColor*vec3(.68,.6,.51),min(.75,powder));
    diffuseColor.rgb*=ao*(.9+.2*grain);
   `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    ${painted?'roughnessFactor=mix(clamp(roughnessFactor+.11*powder+.06*(grain-.5),.89,.99),1.,chip);roughnessFactor=mix(roughnessFactor,.085+.09*flakes,glazing);':'roughnessFactor=clamp(roughnessFactor+.47*powder+(grain-.5)*.11,.1,1.);'}
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=normalize(mix(normal,nonPerturbedNormal,glazing));
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 a=cross(dy,normal),b=cross(normal,dx);
    float det=dot(dx,a),relief=(grain-.5)*.00063-chip*.0011+flakes*.0006;
    normal=normalize(normal-(1.-glazing)*sign(det)*(dFdx(relief)*a+dFdy(relief)*b)/max(abs(det),1e-8));
   `).replace('#include <opaque_fragment>',`
    vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    vec3 reflected=textureLod(envLocal,ray,roughnessFactor*4.3).rgb;
    float fres=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
    float shine=${glass?'(.27+.6*fres)':painted?'(.006+.025*fres)*(1.-chip)':rubber?'(.013+.048*fres)':'(.055+.25*fres)'};
    // Dark cabin behind dielectric glass, with stronger sky at grazing angles.
    float glassF=.076+.85*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),5.);
    outgoingLight=mix(outgoingLight,outgoingLight*.22+vec3(.002,.003,.004)*daytime,glazing);
    outgoingLight+=daytime*(veil*vec3(.21,.152,.096)+heater*vec3(.067,.029,.012));
    shine=mix(shine,glassF*2.15*(1.-veil),glazing);
    outgoingLight+=ao*shine*(1.-roughnessFactor*.84)*reflected;
    ${painted?`
    float underSeal=(1.-smoothstep(.38,.655,q.y))*smoothstep(.08,.72,abs(panelNormal.y));
    outgoingLight=mix(outgoingLight,outgoingLight*vec3(.076,.082,.09),underSeal);
    `:''}
    #include <opaque_fragment>
`)
  }
 }
 return {depositsByWheel,apply,skip(count){offset+=count},reflect,dust,tint,damage,airflow,probe:target.texture}
}
