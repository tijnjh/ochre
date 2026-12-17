import assert from 'node:assert/strict'
import { ShaderLib, SpriteMaterial, PointsMaterial, DirectionalLight, SpotLight, Color } from 'three'
import { horizon } from './horizon.mjs'
import { localSun, sunlight, sandLighting } from './sunlight.mjs'

const sky = horizon()
sky.update(0, 0)
const profile = sky.texture.image.data.slice()
const peak = Math.max(...profile.slice(0, 3)) / 1020
for (const z of [0, -0]) {
  const sun = { x: -1, y: peak, z }
  assert.equal(sky.sunlight(0, sun), .5)
  assert.equal(sky.sunlight(150, sun), 1)
  assert.equal(sky.sunlight(0, { ...sun, y: peak - .02 }), 0)
}
sky.update(100, 0)
assert.notDeepEqual(sky.texture.image.data, profile)
sky.update(0, 0)
assert.deepEqual(sky.texture.image.data, profile)

const low = { x: 1, y: .2, z: 0 }
assert.equal(localSun(() => 0, 0, 1, 0, low), 1)
assert.equal(localSun(x => x > 400 ? 140 : 0, 0, 1, 0, low), 0)
const shader = { ...ShaderLib.standard, uniforms: {} }
sunlight(shader, {}, null)
assert.match(shader.fragmentShader, /directionalLight.color = clearSun \* ridgeLight/)
assert.doesNotMatch(shader.fragmentShader, /directDiffuse\s*\*=\s*ridgeLight/)
console.log('Mountain profile, terrain shade and directional lighting passed')

const shadow=new DirectionalLight().shadow
const beams=[new SpotLight(),new SpotLight()],ambient=new Color()
const shade=sandLighting({},null,shadow,ambient,beams)
for(const [material,source] of [[new SpriteMaterial(),ShaderLib.sprite],[new PointsMaterial(),ShaderLib.points]]){
 const particle={...source,uniforms:{}}
 shade(material)
 material.onBeforeCompile(particle)
 assert.match(particle.vertexShader,/sandCoord=\(sandMatrix/)
 assert.match(particle.vertexShader,/terrainHeight\(ridgeHeights/)
 assert.match(particle.fragmentShader,/texture\(sandDepth/)
 assert.match(particle.fragmentShader,/outgoingLight\*=/)
 assert.equal(particle.uniforms.sandMatrix.value,shadow.matrix)
 assert.equal(particle.uniforms.sandAmbient.value,ambient)
 assert.equal(particle.uniforms.sandLeft.value,beams[0].shadow.matrix)
 assert.equal(particle.uniforms.sandRight.value,beams[1].shadow.matrix)
 beams[0].intensity=0
 assert.equal(particle.uniforms.sandPower.value,0)
 assert.doesNotMatch(particle.fragmentShader,/sandDay/)
}
