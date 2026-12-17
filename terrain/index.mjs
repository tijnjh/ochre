import { height, biome, route, shoulder, channel, compaction } from './generation.mjs'
import { mount } from './tiles.mjs'
export { colors } from './tiles.mjs'
export { heightGLSL } from './heights.mjs'
export { groundMaterial } from './material.mjs'

export function createTerrain() {
  return { height, biome, route, shoulder, channel, compaction, mount }
}
