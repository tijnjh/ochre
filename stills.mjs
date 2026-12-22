// Average many subpixel views of the frozen scene at the drawing buffer's
// native resolution. Copy directly after rendering, before WebGL discards it.
export function stills(renderer,camera,film){
 const image=document.createElement('canvas'),ctx=image.getContext('2d',{alpha:false})
 image.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none'
 image.hidden=true
 document.body.appendChild(image)
 // Low-discrepancy subpixel offsets. Too few lens positions would show thin
 // grass outside the focus plane as separate ghosts instead of a smooth blur.
 const halton=(i,b)=>{let f=1,r=0;for(;i;i=Math.floor(i/b))r+=(f/=b)*(i%b);return r}
 const spots=amount=>Array.from({length:amount},(_,i)=>[16*halton(i+1,2)-8,16*halton(i+1,3)-8])
 let samples=spots(64)
 const origin=camera.position.clone()
 let count=0,pending=false,active=false,spread=1,stop=8
 function invalidate(){count=0;image.hidden=true}
 function download(){
  pending=false
  image.toBlob(blob=>{
   if(!blob)return
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob)
   a.download='Ochre-'+new Date().toISOString().replaceAll(':','-')+'.png'
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
 }
 return {
  get active(){return active},
  get ready(){return count===samples.length},
  // Moment of this sample within the exposure, about -.5 to .5. A shutter takes
  // time to open and close, so streaks fade out at both ends.
  get moment(){const u=(count+.5)/samples.length-.5;return .6*u+1.6*u**3},
  // The same moment at an even pace, for wheels: easing would freeze their spokes.
  get spin(){return (count+.5)/samples.length-.5},
  invalidate,
  // Softness of the film and lens, the f-number the lens is opened to and how
  // many frames to add up. Movement needs more, or streaks fall apart.
  lens(softness,aperture,frames=64){
   spread=softness;stop=aperture
   if(frames!==samples.length)samples=spots(frames)
   invalidate()
  },
  toggle(){
   active=!active
   pending=false
   invalidate()
   camera.fov=active?32:59
   camera.clearViewOffset()
   if(!active){image.width=image.height=1;film.release()}
  },
  zoom(delta){
   camera.fov=Math.max(5,Math.min(72,camera.fov*Math.exp(delta*.001)))
   camera.updateProjectionMatrix()
   invalidate()
  },
  save(){if(count===samples.length)download();else pending=true},
  before(focus=9.8){
   const {width:w,height:h}=renderer.domElement
   if(image.width!==w||image.height!==h){image.width=w;image.height=h}
   const [u,v]=samples[count]
   // Sample a circular aperture in metres. Shift the projection
   // so each ray through the focus plane lands on the same pixel.
   origin.copy(camera.position)
   const focal=camera.getFocalLength(),pixels=h*focal/camera.getFilmHeight()
   const radius=focal/(2000*stop)*Math.sqrt(((count*27)%samples.length+.5)/samples.length)
   const dx=radius*Math.cos(count*2.4),dy=radius*Math.sin(count*2.4)
   camera.translateX(dx)
   camera.translateY(dy)
   // A second offset turns the box filter into the softer rolloff of a lens.
   const [a,b]=samples[(count*37+11)%samples.length]
   camera.setViewOffset(w,h,spread*(u+.8*a)/16-dx*pixels/focus,spread*(v+.8*b)/16+dy*pixels/focus,w,h)
  },
  after(){
   camera.position.copy(origin)
   camera.clearViewOffset()
   film.add(count)
   count++
   if(count===1||count%8===0){
    film.develop()
    ctx.drawImage(renderer.domElement,0,0)
   }
   image.hidden=false
   if(pending&&count===samples.length)download()
  }
 }
}
