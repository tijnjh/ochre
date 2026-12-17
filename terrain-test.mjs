import assert from 'node:assert/strict'
import { sandTracks } from './tracks.mjs'
import * as T from 'three'
import { height, mount, groundMaterial, route } from './terrain/index.mjs'

const near = (a, b, epsilon = 1e-4) => assert(Math.abs(a - b) < epsilon, `${a} differs from ${b}`)
// Reference samples include the graded start, the outcrop and a negative tile.
for (const [x, z, y] of [
  [0, 0, 64.99521009077117],
  [-81.3, 79.8, 104.61686748208095],
  [135, -270, 93.20273047004082],
  [672.4, 222.7, 11.83467604376599]
]) {
  near(height(x, z), y, 1e-9)
}

const scene = new T.Scene()
const material = groundMaterial({}, { map: new T.Texture(), normalMap: new T.Texture() })
const land = mount(scene, material)
function tile(x, z) {
  let result
  land.forEachNearby(new T.Vector3(x, 0, z), 1, (geometry) => {
    result = geometry
  })
  assert(result)
  return result
}
land.update(-160, 0)
assert.equal(scene.children.length, 121)
const revision = land.revision
land.update(-239, 0)
assert.equal(land.revision, revision)
const coarse = tile(-480, 0)
const edge = tile(-320, 0)
assert.equal(edge.attributes.position.count, 145 ** 2)
const p = coarse.attributes.position
// Compare actual indexed triangle interiors to the physics query on both diagonals.
for (let i = 0; i < coarse.index.count; i += 3) {
  const centre = new T.Vector3()
  for (let j = 0; j < 3; j++) centre.add(new T.Vector3().fromBufferAttribute(p, coarse.index.getX(i + j)))
  centre.divideScalar(3)
  near(height(centre.x - 480, centre.z), centre.y)
}
for (let j = 0; j <= 144; j++) {
  const fine = edge.attributes.position
  const k = j * 145
  near(fine.getX(k) - 320, -400)
  near(fine.getY(k), height(-400, fine.getZ(k)))
  near(edge.attributes.uv.getX(k), coarse.attributes.uv.getX(48))
}

// Sand texture transforms cannot change the coordinates supplied to tracks and shadows.
sandTracks(null, material, {})
const shader = { ...T.ShaderLib.standard, uniforms: {} }
material.onBeforeCompile(shader)
assert.match(shader.vertexShader, /terrainXZ=terrainPoint\.xz/)
assert.match(shader.fragmentShader, /vec2 metres=terrainXZ/)
assert.match(shader.fragmentShader, /terrainXZ-trackCenter/)
assert.match(shader.fragmentShader, /terrainXZ-farCenter/)
const point = new T.Vector2(-400, 20)
material.map.updateMatrix()
near(point.clone().applyMatrix3(material.map.matrix).x, -80)
material.map.repeat.setScalar(1 / 8)
material.map.updateMatrix()
near(point.clone().applyMatrix3(material.map.matrix).x, -50)
const rescaled = { ...T.ShaderLib.standard, uniforms: {} }
material.onBeforeCompile(rescaled)
assert.equal(rescaled.vertexShader, shader.vertexShader)
assert.equal(rescaled.fragmentShader, shader.fragmentShader)
let disposed = 0
for (const geometry of [edge, coarse]) geometry.addEventListener('dispose', () => disposed++)
land.update(-320, 0)
assert.equal(land.revision, revision + 1)
assert.notEqual(tile(-480, 0), coarse)
land.update(-160, 0)
assert.equal(tile(-480, 0), coarse)
assert.equal(disposed, 0)
land.update(2400, 0)
assert.equal(disposed, 2)
assert.equal(scene.children.length, 121)
// Both new regions use the same heightfield for distant tiles and tires.
for (const [x,z] of [[-1760,480],[-2560,-1760]]) {
  land.update(x+320,z)
  const vertices=tile(x,z).attributes.position
  for(let i=0;i<vertices.count;i+=7)
    near(vertices.getY(i),height(x+vertices.getX(i),z+vertices.getZ(i)))
}
let released = false
land.heights.addEventListener('dispose', () => (released = true))
land.dispose()
assert(released)
assert.equal(scene.children.length, 0)
console.log('Terrain baselines, triangle heights, streaming and disposal passed')

// A salt pan and a volcanic belt, sampled across tile boundaries.
function relief(x,z){
 const profile=Array.from({length:61},(_,i)=>height(x+2*i-60,z))
 return Math.max(...profile)-Math.min(...profile)
}
assert(relief(-1760,500)<.25)
assert(relief(-2500,-1700)>10)
console.log('Salt pan and basalt ridge profiles passed')

const canyonRoad=route(-620,0)
for(const side of [-1,1]){
 assert(height(canyonRoad+65*side,-620)>height(canyonRoad,-620)+25)
}
function crossSection(z){
 const samples=Array.from({length:451},(_,i)=>height(i-225,z))
 return Math.max(...samples)-Math.min(...samples)
}
assert(crossSection(-1340)<.2)
assert(crossSection(-2250)>40)

// Both lanes follow the same grade even where the highway crosses a slope.
for(const z of [0,-65,-150,-300,-620,-1340,-2250]){
 const x=route(z,0),left=height(x-3,z),right=height(x+3,z)
 assert(Math.abs(left-right)<.12)
 assert(Math.abs(height(x,z)-(left+right)/2)<.12)
}
