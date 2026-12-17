import assert from 'node:assert/strict'
import { ShaderLib } from 'three'
import { horizon } from './horizon.mjs'
import { localSun, sunlight } from './sunlight.mjs'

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
