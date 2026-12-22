// Visible radius. The physics wheel is larger to clear rough ground.
export const wheelRadius=.38
export function deflection(tire){
 return tire.touch ? Math.min(.044,.029*tire.load) : 0
}

// Shared by the visible tread and its shadow. The contact plane stays
// aligned with the ground while the wheel turns underneath it.
export function deformRubber(shader,plane,slip){
 shader.uniforms.contactPlane={value:plane}
 shader.uniforms.tireSlip=slip
 shader.vertexShader='uniform vec4 contactPlane;uniform float tireSlip;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  if(contactPlane.w>0.){
   vec3 axis=vec3(dot(modelMatrix[0].xyz,contactPlane.xyz),dot(modelMatrix[1].xyz,contactPlane.xyz),dot(modelMatrix[2].xyz,contactPlane.xyz));
   float below=-dot(position,axis);
   float radius=${wheelRadius}-contactPlane.w;
   float patchWeight=smoothstep(radius-.155,radius,below);
   float wall=smoothstep(.212,.29,length(position.yz))*(1.-smoothstep(.335,.376,length(position.yz)));
   transformed.x+=patchWeight*(sign(position.x)*wall*min(.048,.64*contactPlane.w)-.019*tireSlip);
   float bite=max(0.,-dot(transformed,axis)-radius);
   transformed+=axis*bite/dot(axis,axis);
  }
 `)
}
