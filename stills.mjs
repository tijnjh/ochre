// Average eight subpixel views of the frozen scene at the drawing buffer's
// native resolution. Copy directly after rendering, before WebGL discards it.
export function stills(renderer,camera){
 const image=document.createElement('canvas'),ctx=image.getContext('2d',{alpha:false})
 image.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none'
 image.hidden=true
 document.body.appendChild(image)
 const samples=[[1,-3],[-1,3],[5,1],[-5,-1],[-3,-7],[3,7],[-7,5],[7,-5]]
 const origin=camera.position.clone()
 let count=0,pending=false,active=false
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
  invalidate,
  toggle(){
   active=!active
   pending=false
   invalidate()
   camera.fov=active?32:59
   camera.clearViewOffset()
   if(!active)image.width=image.height=1
  },
  zoom(delta){
   camera.fov=Math.max(21,Math.min(72,camera.fov*Math.exp(delta*.001)))
   camera.updateProjectionMatrix()
   invalidate()
  },
  save(){if(count===samples.length)download();else pending=true},
  before(focus=9.8){
   const {width:w,height:h}=renderer.domElement
   if(image.width!==w||image.height!==h){image.width=w;image.height=h}
   const [u,v]=samples[count]
   // Sample a circular f/2 aperture in metres. Shift the projection
   // so each ray through the focus plane lands on the same pixel.
   origin.copy(camera.position)
   const focal=camera.getFocalLength(),pixels=h*focal/camera.getFilmHeight()
   const radius=focal/4000*Math.sqrt(((count*3)%8+.5)/8)
   const dx=radius*Math.cos(count*2.4),dy=radius*Math.sin(count*2.4)
   camera.translateX(dx)
   camera.translateY(dy)
   camera.setViewOffset(w,h,u/16-dx*pixels/focus,v/16+dy*pixels/focus,w,h)
  },
  after(){
   camera.position.copy(origin)
   camera.clearViewOffset()
   ctx.globalAlpha=1/(++count)
   ctx.drawImage(renderer.domElement,0,0)
   image.hidden=false
   if(pending&&count===samples.length)download()
  }
 }
}
