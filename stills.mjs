// Average eight subpixel views of the frozen scene at the drawing buffer's
// native resolution. Copy directly after rendering, before WebGL discards it.
export function stills(renderer,camera){
 const image=document.createElement('canvas'),ctx=image.getContext('2d',{alpha:false})
 image.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none'
 image.hidden=true
 document.body.appendChild(image)
 const samples=[[0,0],[-3,1],[1,-3],[3,3],[-1,-1],[-4,-3],[2,0],[0,3]]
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
   camera.fov=active?39:59
   camera.clearViewOffset()
   if(!active)image.width=image.height=1
  },
  zoom(delta){
   camera.fov=Math.max(21,Math.min(72,camera.fov*Math.exp(delta*.001)))
   camera.updateProjectionMatrix()
   invalidate()
  },
  save(){if(count===samples.length)download();else pending=true},
  before(){
   const {width:w,height:h}=renderer.domElement
   if(image.width!==w||image.height!==h){image.width=w;image.height=h}
   const [u,v]=samples[count]
   camera.setViewOffset(w,h,u/8,v/8,w,h)
  },
  after(){
   camera.clearViewOffset()
   ctx.globalAlpha=1/(++count)
   ctx.drawImage(renderer.domElement,0,0)
   image.hidden=false
   if(pending&&count===samples.length)download()
  }
 }
}
