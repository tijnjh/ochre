const colors={headlight:[1,.8,.55,1],iron:[.38,.13,.048,1],steel:[.37,.32,.25,1],glass:[.035,.069,.094,1],red:[1,.048,.009,1],rubber:[.012,.011,.01,1],black:[.029,.025,.02,1]}
for(let [name,color] of Object.entries(colors)){let m=D.materials.new(name);m.diffuse_color=color}
for(let [id,a] of Object.entries(JSON.parse(fs.read('assembly.json')))){
 let m=D.meshes.new(id),o=D.objects.new(id,m);C.collection.objects.link(o)
 bulk.mesh_upload({object:id,positions:new Float32Array(a.verts),face_vertices:new Int32Array(a.ids),face_sizes:new Int32Array(a.ids.length/3).fill(3)})
 o.data.materials.append(D.materials.get(id.split('_').pop()))
}
let camera=D.cameras.new('Overview'),o=D.objects.new('Overview',camera);C.collection.objects.link(o);C.scene.camera=o
o.location=[9,-37,12];o.rotation_euler=[1.41,0,0];camera.lens=40
let sun=D.lights.new('Sun','SUN'),light=D.objects.new('Sun',sun);C.collection.objects.link(light);sun.energy=3;light.rotation_euler=[.45,-.7,.3]
