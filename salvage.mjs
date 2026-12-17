import * as T from 'three'

// Reuse the donor car before its factory wheels are removed. Distort in
// local space so the lighting, buried edges and cast shadow all agree.
export function salvage(geometry,material,rust){
 const variants=[]
 for(let k=0;k<3;k++){
  const g=geometry.clone(),p=g.attributes.position
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const hood=Math.max(0,-z-1.6),roof=Math.max(0,y-1.14)
   const buckle=Math.sin(z*12+x*9)*.053+Math.sin(z*5-y*7)*.09
   p.setXYZ(i,x*(1-.055*k)+hood*buckle,
    y-roof*(.32+.25*k)+hood*(buckle-.14*k)+.042*Math.sin(x*5+z*2),
    z*(.86+.06*k)+hood*.21)
  }
  g.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({map:material.map,roughness:.99,side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
   shader.uniforms.decay={value:rust}
   shader.vertexShader='varying vec3 localShell;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalShell=position;')
   shader.fragmentShader='varying vec3 localShell;uniform sampler2D decay;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 corrosion=texture2D(decay,localShell.zy*.92+localShell.x*vec2(.33,.63)).rgb;
    float rim=smoothstep(.71,.91,localShell.y);
    float tyre=(1.-smoothstep(.32,.44,length(vec2(abs(localShell.z)-1.48,localShell.y-.42))))*(1.-rim);
    vec3 paint=mix(vec3(.038,.027,.02),corrosion*vec3(.77,.51,.36),.79);
    diffuseColor.rgb=mix(paint,vec3(.022,.019,.016),tyre)+diffuseColor.rgb*.14;
   `)
  }
  variants.push([g,mat])
 }
 return variants
}
