import {deposits} from './deposits.mjs'
import * as T from 'three'

const paintColour=0xb4b2a9

// Broken, seamless blotches at every scale, from hand-wide patches to grit.
// Held in half floats: the masks below stretch it far past what 8 bits carry.
function wearField(size=512){
 const field=new Float32Array(size*size)
 let seed=20011
 const random=()=>(seed=seed*16807%2147483647)/2147483647
 for(let cells=4,strength=1;cells<=256;cells*=2,strength*=.76){
  const knots=Float32Array.from({length:cells*cells},random)
  for(let y=0;y<size;y++){
   const v=y*cells/size,j=Math.floor(v),fy=v-j,sy=fy*fy*(3-2*fy),near=j*cells,far=(j+1)%cells*cells
   for(let x=0;x<size;x++){
    const u=x*cells/size,i=Math.floor(u),fx=u-i,sx=fx*fx*(3-2*fx),k=(i+1)%cells
    const a=knots[near+i]+(knots[near+k]-knots[near+i])*sx,b=knots[far+i]+(knots[far+k]-knots[far+i])*sx
    field[y*size+x]+=strength*(a+(b-a)*sy-.5)
   }
  }
 }
 const spread=Math.sqrt(field.reduce((sum,value)=>sum+value*value,0)/field.length)
 const data=Uint16Array.from(field,value=>T.DataUtils.toHalfFloat(.247+.019*value/spread))
 const texture=new T.DataTexture(data,size,size,T.RedFormat,T.HalfFloatType)
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.generateMipmaps=true
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.anisotropy=8;texture.needsUpdate=true
 return texture
}

// What gathers on the glass of a car that has been driven for decades: a club
// roundel, a faded shop sticker and a parking permit.
function decals(){
 const sheet=document.createElement('canvas')
 sheet.width=768;sheet.height=256
 const pen=sheet.getContext('2d')
 const write=(words,x,y,size,colour)=>{pen.font=`700 ${size}px Arial,"Liberation Sans",sans-serif`;pen.textAlign='center';pen.fillStyle=colour;pen.fillText(words,x,y)}
 for(const [radius,colour] of [[120,'#e6e0cf'],[110,'#7d2a20'],[72,'#e6e0cf'],[64,'#27406b']]){pen.fillStyle=colour;pen.beginPath();pen.arc(128,128,radius,0,7);pen.fill()}
 for(const [i,letter] of [...'MOJAVE TOURING · 1983 · '].entries()){pen.save();pen.translate(128,128);pen.rotate(i*Math.PI/12);write(letter,0,-83,24,'#e6e0cf');pen.restore()}
 write('MT',128,150,60,'#e6e0cf')
 pen.fillStyle='#d8d2c0';pen.fillRect(264,40,240,150)
 write('BARSTOW',384,96,46,'#a8452c');write('SPEED & MACHINE',384,136,24,'#33312d');write('256-0148',384,170,24,'#33312d')
 pen.fillStyle='#c9cfc6';pen.fillRect(560,20,150,210)
 write('PERMIT',635,66,32,'#2c5a44');write('B',635,160,96,'#2c5a44');write('0417',635,212,36,'#333')
 // Sun and scrapers have taken bits off them.
 pen.globalCompositeOperation='destination-out'
 for(let i=0,a=11;i<70;i++){a=a*16807%2147483647;pen.beginPath();pen.arc(a%768,(a>>8)%256,1+a%5,0,7);pen.fill()}
 const texture=new T.CanvasTexture(sheet)
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8
 return texture
}

// The number sheet from a classic rally, stuck on the door by hand, with the
// bonnet plate and two sponsors' stickers that came in the same envelope.
function entryNumber(){
 const sheet=document.createElement('canvas')
 sheet.width=2048;sheet.height=1024
 const pen=sheet.getContext('2d')
 const write=(words,x,y,size,colour,width)=>{pen.font=`700 ${size}px "Arial Narrow","Liberation Sans Narrow",Arial,"Liberation Sans",sans-serif`;pen.textAlign='center';pen.fillStyle=colour;pen.save();pen.translate(x,y);if(width)pen.scale(width/pen.measureText(words).width,1);pen.fillText(words,0,0);pen.restore()}
 pen.fillStyle='#dcdad2';pen.fillRect(24,24,976,976)
 pen.fillStyle='#24406e';pen.fillRect(24,24,976,150)
 write('CHOLLA CLASSIC',512,132,104,'#dcdad2',860)
 write('48',512,820,790,'#121212',720)
 pen.fillStyle='#a63b26';pen.fillRect(24,868,976,8)
 write('REGULARITY RUN  ·  BARSTOW – BAKER – BEATTY  ·  OCT 1994',512,936,46,'#2a2a28',900)
 write('Officials only. Do not cover or remove before the finish.',512,978,28,'#55544f',620)
 pen.fillStyle='#dcdad2';pen.fillRect(1064,24,944,464)
 pen.fillStyle='#24406e';pen.fillRect(1064,24,944,110)
 write('CHOLLA CLASSIC',1536,108,84,'#dcdad2',780);write('48',1300,440,340,'#121212',330);write('OCT 1994',1720,330,120,'#a63b26',430);write('ENTRANT',1720,430,64,'#2a2a28',300)
 pen.fillStyle='#b8402a';pen.fillRect(1064,540,944,200);write('DESERT LUBE CO.',1536,695,150,'#e4dfcf',860)
 pen.fillStyle='#d9a92f';pen.fillRect(1064,780,944,200);write('AMBOY TIRE & AXLE',1536,935,150,'#1d1c1a',860)
 // Strips of tape across the corners that would not stay down.
 for(const [x,y,turn] of [[60,70,-.7],[965,60,.8],[968,960,-.75]]){pen.save();pen.translate(x,y);pen.rotate(turn);pen.fillStyle='#c6bfa8';pen.fillRect(-105,-26,210,52);pen.restore()}
 const texture=new T.CanvasTexture(sheet)
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=16
 return texture
}

// A small local reflection probe, refreshed a face at a time. Only landscape
// and sky are reflected so the car never samples its own paint.
export function finish(renderer,sky,landscape,light,ambient,uni,groundScans){
 const target=new T.WebGLCubeRenderTarget(1024,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const probe=new T.CubeCamera(.15,2100,target),scene=new T.Scene()
 const dome=sky.clone(),sun=light.clone(),fill=ambient.clone(),land=new T.Group()
 // Share live uniforms. ShaderMaterial.clone alone freezes the sky at startup.
 dome.material=sky.material
 const distantGround=new T.MeshLambertMaterial({vertexColors:true,color:0xbbaba0})
 sun.castShadow=false
 scene.add(dome,sun,sun.target,fill,land)
 let face=-1,lastRevision=-1,lastTime=-1,lastPos=new T.Vector3(),lastSun=new T.Vector3()
 function reflect(car,fog,now){
  if(face>=0&&now-lastTime<32||lastPos.distanceTo(car.position)<.2&&lastSun.distanceTo(uni.keyDirection.value)<.003&&face===0)return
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
  sun.position.copy(uni.keyDirection.value);sun.color.copy(light.color);sun.intensity=light.intensity
  fill.color.copy(ambient.color);fill.groundColor.copy(ambient.groundColor);fill.intensity=ambient.intensity
  lastTime=now
  if(face<0||lastPos.distanceTo(p)>80){
   probe.update(renderer,scene);face=0
  }else{
   probe.updateMatrixWorld()
   renderer.setRenderTarget(target,face);renderer.render(scene,probe.children[face])
   renderer.setRenderTarget(null);face=(face+1)%6
  }
  if(face===0){lastPos.copy(p);lastSun.copy(uni.keyDirection.value)}
 }
 const airflow={value:0},lakebed={value:0}
 const dust={value:.75},tint={value:new T.Color('#c88e54')}
 const depositsByWheel=deposits()
 const wear=wearField(),onGlass={value:decals()},onDoor={value:entryNumber()}
 // Lamp output, set by the frame loop.
 // How far the aerial is through its swing, from -1 to 1.
 const flutter={value:0}
 const lamps={head:{value:0},tail:{value:0}}
 function apply(source){
  const name=source.name,wheel=name==='930_rim'||name==='930_tire'
  const paint=name==='paint',glass=name==='glass',lens=name==='930_lights'
  const mat=source.clone()
  mat.transparent=glass||lens||name==='930_stickers'
  if(paint){
   mat.color.set(paintColour);mat.metalness=0;mat.metalnessMap=null;mat.roughness=.4;mat.roughnessMap=null;mat.specularIntensity=.3
   mat.clearcoat=1;mat.clearcoatMap=null
   mat.clearcoatRoughness=.045;mat.clearcoatRoughnessMap=null
   mat.clearcoatNormalMap=null
  }
  if(name==='930_lights_refraction'){mat.transmission=0;mat.transparent=true;mat.opacity=.12;mat.depthWrite=false}
  if(glass){mat.depthWrite=false;mat.map=null;mat.color.set(0x0c1110)}
  // Trim lies flush on the paint. Bias it so the two never fight for depth.
  if(name==='930_plastics'||name==='930_chromes'){mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-6}
  // Underseal and arch liners, grey with old road dirt.
  if(name==='black'){mat.color.setRGB(.06,.052,.044);mat.roughness=.95;mat.metalness=0}
  if(lens){mat.metalness=.15;mat.roughness=.35;mat.opacity=.93}
  // The model's plate is bare metal under its print. Real ones are painted.
  if(name==='plate'){mat.color.setScalar(.86);mat.aoMap=null;mat.metalness=0;mat.metalnessMap=null;mat.roughness=.55;mat.roughnessMap=null;mat.polygonOffset=true;mat.polygonOffsetFactor=-2;mat.polygonOffsetUnits=-30}
  if(name==='930_rim'){mat.metalness=.8;mat.color.setScalar(1.5)}
  // Weathered rubber is grey, and its moulded lettering stands proud.
  if(name==='930_tire'){mat.metalness=0;mat.metalnessMap=null;mat.roughness=.85;mat.normalScale.setScalar(2.4)}
  mat.customProgramCacheKey=()=>'porsche-'+name
  mat.onBeforeCompile=shader=>{
   if(glass||paint)shader.uniforms.decals=glass?onGlass:onDoor
   Object.assign(shader.uniforms,{airflow,flutter,lakebed,groundScans:{value:groundScans},soilLayers:{value:depositsByWheel},surroundings:{value:target.texture},grime:dust,earth:tint,wearMap:{value:wear},sunDir:uni.sun,daytime:uni.day,headGlow:lamps.head,tailGlow:lamps.tail})
   shader.vertexShader=(name==='930_rim'?'attribute float outward;varying float tucked;':'')+'uniform float airflow,flutter;varying vec3 bodyPoint,bodyNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbodyPoint=position;bodyNormal=normal;'+(name==='930_rim'?'tucked=smoothstep(.05,-.3,normal.x*outward);':'')+(name==='930_chromes'||name==='930_plastics'?`
// The aerial slides up as the car gets going and leans back in the airflow.
if(position.x>.8&&position.y>${name==='930_chromes'?'1.05':'1.3'}&&position.z<-.86){
 transformed.y=mix(1.04,position.y,smoothstep(.0,.35,airflow));
 float bend=pow(max(0.,transformed.y-1.),2.);
 transformed.xz+=bend*vec2(.02*flutter,.3+.025*flutter)*airflow;
}`:''))
   shader.fragmentShader=`
    ${name==='930_rim'?'varying float tucked;':''}
    varying vec3 bodyPoint,bodyNormal;
    uniform samplerCube surroundings;
    ${glass||paint?`uniform sampler2D decals;
    // Everything here is given as centre, half size and part of the sheet.
    void stick(inout vec4 found,vec2 at,vec2 centre,vec2 extent,float tilt,vec2 left,vec2 span){
     vec2 p=at-centre;p=vec2(p.x+tilt*p.y,p.y-tilt*p.x)/extent*.5+.5;
     vec4 ink=textureGrad(decals,left+p*span,dFdx(p)*span,dFdy(p)*span);
     if(p==clamp(p,0.,1.))found=mix(found,vec4(ink.rgb/max(ink.a,.01),1.),ink.a);
    }`:''}
    ${paint?`// A parking dent, as the slope of a shallow bowl.
    vec2 dent(vec2 p,vec2 radius){p/=radius;return p*exp(-dot(p,p)*2.);}`:''}
    uniform sampler2D wearMap;
    uniform mat4 modelMatrix;
    uniform float grime,daytime,airflow,headGlow,tailGlow,lakebed;
    uniform highp sampler2DArray groundScans;
    uniform vec3 earth,sunDir;uniform vec4 soilLayers[4];
    float projectSurface(vec3 p,vec3 w){
     return texture2D(wearMap,p.yz).r*w.x+texture2D(wearMap,p.xz).r*w.y+texture2D(wearMap,p.xy).r*w.z;
    }
    float mottle(vec2 p){
     vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
     vec4 h=fract(sin(vec4(i.x,i.x+1.,i.x,i.x+1.)*127.1+vec4(i.y,i.y,i.y+1.,i.y+1.)*311.7)*43758.5453);
     return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
    }
    // Does a ray from this ground point meet the car?
    float coveredByCar(vec2 at){
     vec2 beyond=max(abs(at)-vec2(.82,2.1),vec2(0.));
     return 1.-smoothstep(.0,.34,length(beyond));
    }
   `+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    vec3 q=bodyPoint,weights=pow(abs(bodyNormal),vec3(5.));
    weights/=max(dot(weights,vec3(1.)),.001);
    float grain=clamp(.5+(projectSurface(q*4.8,weights)-.247)*8.,0.,1.);
    float flakes=clamp(.5+(projectSurface(q*.59+vec3(.31,.67,.11),weights)-.247)*9.,0.,1.);
    float grit=.55+.6*grain;
    vec3 soil=earth;
    float powder=0.;
    ${name==='930_tire'?`
     // Sun-greyed rubber. The scan is very dark, so its moulding is stretched.
     float mould=dot(sampledDiffuseColor.rgb,vec3(.333));
     diffuseColor.rgb=vec3(.05,.048,.045)+vec3(1.,.96,.9)*clamp((mould-.018)*2.6,-.032,.12);
     // Tread blocks and grooves, with clay packed into the grooves.
     float across=abs(q.x),lug=atan(q.y,q.z)*46.;
     float treadBand=smoothstep(.355,.362,length(q.yz));
     float channel=max(smoothstep(.42,.49,abs(fract(q.x*26.)-.5)),smoothstep(.36,.44,abs(fract(lug+q.x*9.)-.5)));
     diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.055,.052,.048),vec3(.012,.011,.01),channel),treadBand);
    `:''}
    ${wheel?`
     // The tread and shoulder pick up dust. The wall keeps scuffed black
     // rubber, with dust caught in patches and around the rim.
     float around=length(q.yz),blot=clamp(.5+(texture2D(wearMap,q.zy*1.7+.3).r-.247)*11.,0.,1.);
     float crown=smoothstep(.315,.365,around);
     powder=grit*(.01+.02*grime+crown*(.02+.13*grime)*(.2+1.*grain)*(.4+blot)+.22*smoothstep(.55,1.,blot*.75+flakes*.35)*(.2+grime)+.3*grime*(.4+.6*grain)*(1.-smoothstep(.0,.045,abs(around-.24))));
    `:`
     // Fine dust lies on what faces the sky and climbs the flanks from the
     // sills. Each wheel throws its own soil along the panels behind it.
     float low=1.-smoothstep(.24,.62+.42*flakes,q.y+.1*(grain-.5));
     vec2 fling=vec2(q.z-(q.z>1.05?1.373:-1.373),q.y-.42);
     float fan=(1.-smoothstep(.3,1.05,length(fling*vec2(.75,1.25))))*smoothstep(-.12,.35,fling.x);
     float side=smoothstep(-.3,.3,q.x);
     vec4 sediment=mix(mix(soilLayers[0],soilLayers[2],side),mix(soilLayers[1],soilLayers[3],side),smoothstep(.6,1.4,q.z));
     float streak=texture2D(wearMap,q.zy*vec2(.18,4.2)+.04*flakes).r;
     float smear=clamp(.6+4.*(streak-.247),.1,1.);
     // Dew runs down the flanks and leaves the dust in vertical streaks.
     float spots0=clamp(.5+(projectSurface(q*3.3+.13,weights)-.247)*10.,0.,1.);
     float runs=clamp(.5+(texture2D(wearMap,vec2(q.z*1.9,q.y*.16+.4)).r-.247)*9.,0.,1.);
     low*=(.6+.45*flakes)*(.65+.6*runs)*(1.-.6*abs(normalize(bodyNormal).y));
     // The valance and the sills take the worst of it.
     low+=.62*(1.-smoothstep(.16,.42+.12*flakes,q.y))*(.25+.85*spots0);
     float lee=smoothstep(1.6,2.4,q.z);
     float sky=smoothstep(.35,.95,normalize(bodyNormal).y);
     // Spray leaves the wheel in radial streaks.
     float bearing=atan(fling.y,fling.x),reach=length(fling);
     float spokes=clamp(.5+(texture2D(wearMap,vec2(bearing*1.6+.2,reach*.22)).r-.247)*13.,0.,1.);
     fan*=.2+1.1*spokes*(.4+.8*flakes);
     // Rain spots and old wipes break up the film on the upper panels.
     float spots=clamp(.5+(projectSurface(q*2.1+.71,weights)-.247)*13.,0.,1.);
     float handled=exp(-dot(vec2(q.z-.42,q.y-.79),vec2(q.z-.42,q.y-.79))*38.);
     // Splashes and drips break up the edge of the film.
     float splash=texture2D(wearMap,q.zy*vec2(1.3,2.1)+q.xx*.7).r+.6*texture2D(wearMap,q.zy*vec2(5.1,6.7)+q.xx*2.3).r;
     low*=.5+.95*smoothstep(.33,.47,splash);
     powder=grit*(low*(.03+1.05*grime)+sky*(.03+.62*grime)*(.3+1.*spots*flakes+.45*runs)+lee*(.02+.3*grime)*(.3+spots)*(1.+.4*airflow));
     powder+=(fan*.85+low*.05)*max(sediment.w,.3+grime)*smear*grit;
     powder*=1.-.8*handled*smoothstep(.2,.6,spots+.3);
     // Clods burst against the panels behind each wheel, and splashes run
     // up the flanks in uneven tongues that dry a lighter colour.
     vec2 flank=vec2(q.z+.37*sign(q.x),q.y);
     float reachUp=clamp(.5+(texture2D(wearMap,vec2(flank.x*.31+.2,flank.y*.12)).r-.247)*10.,0.,1.);
     float tongue=.16+.5*pow(reachUp,1.5)+.13*(flakes-.5)+.1*(grain-.5);
     float wall=1.-smoothstep(.5,.85,abs(normalize(bodyNormal).y));
     float dried=(1.-smoothstep(tongue-.06,tongue+.24,q.y))*(.3+.4*flakes+.3*grain);
     float clods=0.;
     for(int i=0;i<3;i++){
      float every=i==0?9.:i==1?17.:34.;
      vec2 cell=vec2(bearing*reach,reach*.55)*every,id=floor(cell);
      vec2 miss=fract(cell)-.5-.6*(vec2(mottle(id*1.7),mottle(id*1.7+31.))-.5);
      clods=max(clods,(1.-smoothstep(.07,.2,length(miss*vec2(1.3,.8))+.12*mottle(cell*4.)))*step(.45+.35*reach,mottle(id*2.3+9.)));
     }
     clods*=(1.-smoothstep(.75,1.25,reach))*smoothstep(-.05,.2,fling.x);
     powder=max(powder*(.55+.8*mottle(flank*vec2(2.7,4.3))),wall*min(1.,grime)*max(1.05*dried,.8*clods)*(.75+.25*grain));
     // Mud spatters in separate drops, thickest behind the wheels and along
     // the sills. The heavy ones run before they dry.
     float splashed=clamp(1.3*fan*(.4+1.2*spokes)+1.-smoothstep(.2,.72+.25*mottle(vec2(flank.x*1.9,4.)),q.y),0.,1.);
     float drops=0.;
     for(int i=0;i<3;i++){
      float every=i==0?11.:i==1?23.:47.;
      vec2 cell=flank*every+vec2(.6*mottle(flank*3.)+float(i)*17.,0.),id=floor(cell);
      vec2 miss=fract(cell)-.5-.5*(vec2(mottle(id*1.3+5.),mottle(id*1.9+47.))-.5);
      float size=.1+.24*pow(mottle(id*2.7+3.),2.);
      // A drop is drawn out along the airflow and trails a thin run below it.
      float drop=1.-smoothstep(size*.6,size,length(vec2(miss.x-.5*miss.y,miss.y)*vec2(.5,1.05)));
      float run=(1.-smoothstep(size*.2,size*.4,abs(miss.x)))*step(0.,-miss.y)*step(.7,mottle(id*3.1+11.));
      drops=max(drops,max(drop,.6*run)*step(1.-.42*splashed*splashed*(.35+.65*smoothstep(.2,.7,mottle(flank*vec2(3.1,2.3)+7.))),mottle(id*2.1+23.))*(.45+.55*mottle(id*4.7+9.)));
     }
     powder*=.78+.3*mottle(flank*vec2(6.,17.));
     powder=max(powder,wall*drops*min(1.,1.2*grime)*1.05);
     float specks=projectSurface(q*vec3(2.7,3.6,2.1)+.37,weights);
     powder+=(.12+fan)*.55*smoothstep(.275,.3,specks+.03*(flakes-.5))*(1.-smoothstep(.55,.95,q.y));
     soil=mix(earth,sediment.rgb,min(1.,sediment.w*(fan+low)))*(1.+.45*wall*dried*min(1.,grime))*(1.-.38*drops);
    `}
    ${glass?`
     // A dry film with clean arcs where the wipers have swept the screen.
     float up=length(vec2(q.y-.9,q.z+.98));
     float arc=min(length(vec2(q.x+.42,up)),length(vec2(q.x-.18,up)));
     float swept=(1.-smoothstep(.5,.515,arc))*smoothstep(.12,.14,arc)*step(q.z,-.25)*step(abs(q.x),.62);
     powder=(.12+.1*flakes*runs+.1*grain*flakes+.05*spots0*step(q.z,-.25))*(.45+1.7*grime)*(1.-.88*swept)*(1.-.6*step(.5,abs(q.x))*step(q.z,.75));
    `:lens?'powder*=.5;':''}
    ${paint?`
     vec4 entry=vec4(0.);
     if(abs(bodyNormal.x)>.6)stick(entry,vec2(q.x<0.?q.z:-q.z,q.y),vec2(q.x<0.?-.08:.08,.625),vec2(.205),.022,vec2(0.),vec2(.5,1.));
     if(abs(bodyNormal.x)>.6){
      vec2 fender=vec2(q.x<0.?q.z:-q.z,q.y);float hand=q.x<0.?-1.:1.;
      stick(entry,fender,vec2(hand*.775,.7),vec2(.085,.019),.03,vec2(.519,.277),vec2(.461,.196));
      stick(entry,fender,vec2(hand*.772,.645),vec2(.085,.019),-.02,vec2(.519,.043),vec2(.461,.196));
     }
     if(bodyNormal.y>.6)stick(entry,vec2(-q.x,q.z),vec2(-.02,-1.6),vec2(.21,.105),-.03,vec2(.519,.523),vec2(.461,.453));
     // The sheet never went on quite flat.
     diffuseColor.rgb=mix(diffuseColor.rgb,entry.rgb*(.8+.16*mottle(q.zy*vec2(9.,5.))+.08*mottle(q.zy*vec2(31.,14.))),entry.a);
     // Stone chips down to the primer on the nose, the arch lips and behind
     // the wheels, and one long scratch somebody left along each door.
     float exposed=smoothstep(-1.45,-2.05,q.z)*smoothstep(.35,.6,q.y)+.8*(1.-smoothstep(.36,.47,length(fling+vec2(0.,.1))))*step(.33,length(fling+vec2(0.,.1)));
     vec2 chipCell=(abs(bodyNormal.x)>.6?q.zy:q.xz+q.yy*vec2(0.,1.))*58.,chipId=floor(chipCell);
     float chip=(.25+.6*mottle(chipId*5.1+2.))*step(1.-.1*min(1.,exposed)*smoothstep(.3,.7,flakes),mottle(chipId*3.7+.5))*(1.-smoothstep(.03,.09+.12*mottle(chipId*4.3),length(fract(chipCell)-.5-.3*(vec2(mottle(chipId*1.9+3.),mottle(chipId*2.3+8.))-.5))));
     float along=q.z*sign(-q.x),mark=q.y-.735-.035*along-.012*sin(along*5.);
     chip=max(chip,.55*step(.6,abs(bodyNormal.x))*(1.-smoothstep(.0012,.0032,abs(mark)))*smoothstep(-.42,-.3,along)*(1.-smoothstep(.2,.5,along))*(.5+.5*flakes));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.34,.31),chip);
     powder*=1.-.6*chip;
    `:''}
    powder=clamp(powder*${glass?'1.':paint?'1.15':wheel?'.95':name==='plate'?'.16':'.5'},0.,.8);
    ${name==='plate'?'powder=min(powder,.22+.2*flakes);':''}
    ${glass?`
     vec4 stuck=vec4(0.);
     if(abs(bodyNormal.x)>.45){
      vec2 at=vec2(q.x<0.?q.z:-q.z,q.y);float s=q.x<0.?1.:-1.;
      stick(stuck,at,vec2(s*.95,1.205),vec2(.036),.06,vec2(0.),vec2(.333,1.));
      stick(stuck,at,vec2(s*.845,1.18),vec2(.04,.025),-.03,vec2(.344,.258),vec2(.3125,.586));
     }else if(q.z<-.25)stick(stuck,vec2(-q.x,q.y),vec2(-.5,1.1),vec2(.024,.03),.02,vec2(.729,.1),vec2(.195,.82));
     diffuseColor.rgb=mix(diffuseColor.rgb,stuck.rgb*.8,stuck.a);
    `:''}
    diffuseColor.rgb=mix(diffuseColor.rgb,soil*vec3(.68,.6,.51),powder);
    roughnessFactor=mix(roughnessFactor,1.,powder*.85);
    ${name==='930_rim'?`
     // Black enamelled petals inside a polished lip.
     float lip=smoothstep(.163,.172,around);
     diffuseColor.rgb=mix(vec3(.022,.021,.02),mix(diffuseColor.rgb*1.1,vec3(.55,.535,.505),.8*(1.-powder)),lip);
     metalnessFactor=.95*lip;roughnessFactor=mix(.4,.2+.3*blot,lip);
     // Brake dust and clay settle over the bright metal.
     float film=min(.8,(.03+.2*grime)*(.6+.7*blot))*(.45+.55*lip);
     // The slots between the petals open onto the dark of the brakes.
     float dish=dot(sampledDiffuseColor.rgb,vec3(.333));
     diffuseColor.rgb*=mix(.35+.65*smoothstep(.05,.4,dish),1.,lip);
     diffuseColor.rgb=mix(diffuseColor.rgb,soil*vec3(.8,.75,.68),film);
     metalnessFactor*=1.-film;
    `:''}
    metalnessFactor*=1.-powder;
    ${glass||lens||wheel?'':`
     // Seats, dash and headlining, seen through the glass.
     float roofward=max(0.,q.y-.88);
     float cabin=step(abs(q.x),.61-.42*roofward)*step(-.86+1.75*roofward,q.z)*step(q.z,1.15-1.6*roofward)*step(.42,q.y);
     ${paint?'cabin*=gl_FrontFacing?0.:1.;':''}
     vec3 hide=${paint?'vec3(.3,.27,.22)':'vec3(.15,.095,.06)'};
     diffuseColor.rgb=mix(diffuseColor.rgb,hide*(.7+.5*flakes),cabin*.85);
     roughnessFactor=mix(roughnessFactor,.75,cabin);
     metalnessFactor*=1.-cabin;
     totalEmissiveRadiance+=cabin*daytime*diffuseColor.rgb*vec3(1.,.93,.82)*.62*smoothstep(0.,.4,sunDir.y);
    `}
    ${lens?`
     float lampRadius=length(vec2(abs(q.x)-.765,q.y-.87));
     float bulb=(1.-smoothstep(.05,.16,lampRadius))*step(q.z,-1.9);
     totalEmissiveRadiance+=headGlow*vec3(1.,.83,.56)*bulb*(.35+2.6*exp(-lampRadius*lampRadius*340.));
     // Front indicators are amber.
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.3,.02)*(.5+dot(sampledDiffuseColor.rgb,vec3(1.))),step(q.z,-1.4)*step(q.y,.75)*smoothstep(.02,.1,sampledDiffuseColor.r-sampledDiffuseColor.g)*(1.-.6*powder));
     float ruby=smoothstep(.02,.12,sampledDiffuseColor.r-sampledDiffuseColor.g);
     totalEmissiveRadiance+=tailGlow*vec3(1.,.035,.012)*ruby*step(2.,q.z)*step(.5,abs(q.x))*.8;
    `:''}
   `).replace('#include <lights_physical_fragment>',`
    #include <lights_physical_fragment>
    ${paint?'material.clearcoat*=(1.-.85*powder)*(1.-.9*chip)*(1.-.75*entry.a);':''}
   `).replace('#include <opaque_fragment>',`
    {
     vec3 sight=normalize(vViewPosition);
     vec3 ray=inverseTransformDirection(reflect(-sight,normal),viewMatrix);
     ${paint?`
      // Pressed steel is never quite flat, so the horizon wavers in it.
      vec2 sheet=abs(bodyNormal.x)>.6?q.zy:q.xz;
      ray=normalize(ray+(vec3(textureLod(wearMap,sheet*vec2(.33,.21),4.).r,textureLod(wearMap,sheet*vec2(.37,.8)+.37,4.).r,textureLod(wearMap,sheet*.41+.71,4.).r)-.247)*vec3(.9,.5,.9));
     `:''}
     ${paint?`
      if(abs(bodyNormal.x)>.6){
       vec2 at=vec2(q.z+.23*step(0.,q.x),q.y);
       vec2 slope=.09*dent(at-vec2(.31,.66),vec2(.075,.06))+.08*dent(at-vec2(-.33,.6),vec2(.06,.08))+.1*dent(at-vec2(1.02,.86),vec2(.06,.04))+.07*dent(at-vec2(-.98,.93),vec2(.07,.05));
       ray=normalize(ray+mat3(modelMatrix)*vec3(0.,slope.y,slope.x));
      }
     `:''}
     float facing=clamp(dot(normal,sight),0.,1.);
     float cavity=1.;
     #ifdef USE_AOMAP
      cavity=ambientOcclusion;
     #endif
     // Low panels mirror the ground beside the car, with its own shadow on it.
     vec3 shaded=vec3(1.);
     ${name==='930_rim'?'shaded*=1.-.93*tucked;':''}
     ${wheel?'':`
      mat3 toCar=transpose(mat3(modelMatrix));
      vec3 localRay=toCar*ray,localSun=toCar*sunDir;
      if(localRay.y<-.01){
       vec2 hit=q.xz+localRay.xz*(q.y-.1)/-localRay.y;
       float dark=.92*coveredByCar(hit);
       if(localSun.y>.03){
        dark=max(dark,.72*daytime*coveredByCar(hit+localSun.xz/localSun.y*.45));
        dark=max(dark,.72*daytime*coveredByCar((hit+localSun.xz/localSun.y*1.05)*vec2(1.25,1.5)));
       }
       shaded=vec3(1.-dark*smoothstep(-.01,-.09,localRay.y));
       // The probe holds only broad ground colours. Lay the cracked bed over it.
       vec2 spot=(modelMatrix*vec4(hit.x,0.,hit.y,1.)).xz;
       float away=length(hit-q.xz)+.3,lod=log2(1.+away*away*1.1/max(.05,q.y+.1))+roughnessFactor*3.;
       vec3 bed=textureLod(groundScans,vec3(spot*.25,2.),lod).rgb/vec3(.251,.209,.153);
       vec3 stony=textureLod(groundScans,vec3(spot*.25,3.),lod).rgb/vec3(.330,.194,.089);
       shaded*=mix(vec3(1.),mix(stony,bed,lakebed),.35);
       // Nor does it hold the road. Lay the asphalt and its paint in too, on
       // the same line the ground follows.
       float sector=floor(spot.x/470.+.5),soft=.04+.03*away;
       float lane=abs(spot.x-sector*470.-25.*sin(spot.y*.008+sector*3.)-8.*sin(spot.y*.021+sector));
       float worn=.5+.5*mottle(spot*vec2(3.,1.3));
       vec3 paved=vec3(.5,.5,.54)*(.85+.3*worn);
       paved+=worn*(1.-smoothstep(.05,.05+soft,abs(lane-3.04)))*vec3(1.2,1.3,1.4)*.09/(.05+soft);
       paved+=worn*(1.-smoothstep(.05,.05+soft,abs(lane-.13)))*vec3(1.3,.95,.2)*.08/(.05+soft);
       shaded*=mix(paved,vec3(1.),smoothstep(3.4,3.6+soft,lane+.3*(mottle(spot*.9)-.5)));
      }`}
     vec3 f0=mix(vec3(${paint?'.012':'.04'}),diffuseColor.rgb,metalnessFactor);
     vec4 fit=roughnessFactor*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);
     float rim=min(fit.x*fit.x,exp2(-9.28*facing))*fit.x+fit.y;
     vec2 response=vec2(-1.04,1.04)*rim+fit.zw;
     vec3 mirrored=textureLod(surroundings,ray,roughnessFactor*7.).rgb*shaded;
     vec3 gloss=mirrored*(f0*response.x+response.y)*cavity;
     ${paint?`
      // Pale enamel hides the mirror in it. Over dark paint it carries the car.
      // Forty desert summers have chalked the lacquer, worst on top.
      float oxidised=smoothstep(.3,.75,flakes*.6+.4*mottle(q.zy*vec2(2.3,3.1)+q.x*2.7))*(.35+.65*abs(normalize(bodyNormal).y));
      float mirror=(1.-.3*oxidised)*mix(.13,.055,smoothstep(.02,.3,dot(diffuseColor.rgb,vec3(.2,.7,.1))));
      float coatFresnel=mirror+(1.-mirror)*.85*pow(1.-facing,5.);
      gloss=gloss*(1.-coatFresnel)+textureLod(surroundings,ray,.05+1.6*powder+.5*oxidised).rgb*shaded*coatFresnel*material.clearcoat*mix(1.,cavity,.5);
      // The sun itself, far brighter than the probe can store.
      float glint=max(0.,dot(ray,sunDir));
      gloss+=daytime*coatFresnel*material.clearcoat*shaded*vec3(1.,.93,.8)*(46.*smoothstep(.9992,.9998,glint)+14.*pow(glint,1400.)*(1.-powder)+1.6*pow(glint,220.)+.25*pow(glint,40.))*smoothstep(0.,.08,sunDir.y);
     `:''}
     ${paint||wheel&&name!=='930_rim'?'':`
      // Chrome, glass and lamp rims each catch the sun in a burnt-out point.
      float spark=max(0.,dot(ray,sunDir)),clean=1.-powder;
      vec3 dazzle=daytime*shaded*vec3(1.,.95,.85)*(${glass?'.09+.9*pow(1.-facing,5.)':name==='930_chromes'||name==='930_rim'?'.75':lens?'.22':'.035+.4*pow(1.-facing,5.)'})*clean*clean*(${name==='930_plastics'?'3.*pow(spark,120.)':'60.*pow(spark,1800.)+3.*pow(spark,160.)'})*smoothstep(0.,.08,sunDir.y);
     `}
     ${glass||lens?`
      // Reflections stay at full strength however clear the pane is.
      float pane=${glass?'.12+.88':'.04+.96'}*pow(1.-facing,5.);
      vec3 sheen=textureLod(surroundings,ray,.6).rgb*shaded*pane;
      float clear=diffuseColor.a,bowlMask=(1.-smoothstep(.82,1.,length(vec2(abs(q.x)-.765,q.y-.87))/.115))*step(q.z,-1.75);
      diffuseColor.a=max(${lens?'bowlMask*.97+(1.-bowlMask)*':''}${glass?'1.-(1.-mix(.2,1.,pane))*(1.-powder)*(1.-stuck.a)':'clear'},powder);
      ${lens?`
       // A concave silver bowl behind fluted glass turns the horizon over.
       vec2 face=vec2(abs(q.x)-.765,q.y-.87)/.115;
       float bowl=(1.-smoothstep(.82,1.,length(face)))*step(q.z,-1.75);
       // The lens is moulded in blocks of flutes around a plainer centre.
       float radius=length(face),row=floor(face.y*3.2+.5);
       float ribs=.35+.65*smoothstep(.12,.45,abs(face.x)+.25*abs(row));
       float flute=.5+.5*ribs*cos(face.x*(row==0.?78.:62.)+row*1.7);
       vec3 bowlNormal=normalize(vec3(-sign(q.x)*face.x*.8+.1*(flute-.5),-face.y*.8,-1.));
       vec3 bowlRay=mat3(modelMatrix)*reflect(toCar*-inverseTransformDirection(sight,viewMatrix),bowlNormal);
       vec3 silver=(textureLod(surroundings,bowlRay,3.2).rgb*.8+textureLod(surroundings,bowlRay,8.).rgb*.25)*(.7+.42*flute);
       silver=mix(vec3(dot(silver,vec3(.3,.56,.14))),silver,.08);
       // The bulb sits behind a dark shield, and the bowl ends in a bright bead.
       silver*=1.-.3*(1.-smoothstep(.08,.3,length(face*vec2(1.,.85))));
       // The upper half of the bowl throws the lake back, the lower half the
       // dark of its own housing, split along a wavering line.
       silver*=mix(.85,1.9,smoothstep(-.3,.25,face.y+.16*sin(face.x*4.1+1.)+.1*(flute-.5)));
       silver*=1.-.25*smoothstep(.62,.8,radius)*(1.-smoothstep(.84,.9,radius));
       silver*=1.+.5*smoothstep(.86,.92,radius);
       silver+=daytime*vec3(7.,6.6,5.8)*(.15+flute*flute)*pow(max(0.,dot(bowlRay,sunDir)),22.);
       outgoingLight=mix(outgoingLight,silver*(1.-.35*powder),bowl*.94);
      `:''}
      outgoingLight=${glass?'(outgoingLight+sheen)/diffuseColor.a':'outgoingLight+sheen/max(diffuseColor.a,.05)'};
     `:'outgoingLight+=gloss;'}
     ${paint?`
      // A shut line is a dark slot. Its rolled edges are too thin to draw, and
      // would only glitter.
      outgoingLight*=1.-.85*smoothstep(.2,.8,length(fwidth(normal)))*step(.05,facing);
     `:''}
     ${paint||wheel&&name!=='930_rim'?'':'outgoingLight+=dazzle'+(glass||lens?'/max(diffuseColor.a,.05)':'')+';'}
     #if NUM_DIR_LIGHTS > 0
      // Sunlit sand lights the lower bodywork from below.
      float skyward=inverseTransformDirection(normal,viewMatrix).y;
      outgoingLight+=cavity*diffuseColor.rgb*(1.-metalnessFactor)*vec3(1.,.9,.77)*directionalLights[0].color*max(0.,sunDir.y)*(.5-.5*skyward)*.125*daytime;
     #endif
    }
    #include <opaque_fragment>
   `)
  }
  return mat
 }
 return {depositsByWheel,lakebed,apply,lamps,reflect,dust,tint,airflow,flutter,probe:target.texture}
}
