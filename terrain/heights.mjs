import * as T from 'three'
import { segments, streamRadius, stride, spacing } from './grid.mjs'

// One spare tile keeps opposite edges of the streamed window distinct.
const size = (2 * streamRadius + 2) * segments
export const heightGLSL = `
float terrainHeight(sampler2D heights, vec2 metres) {
 return textureLod(heights,(metres*${1 / spacing}+.5)/${size}.0,0.).r;
}`

export function heightField() {
  const data = new Uint16Array(size * size)
  const heights = new T.DataTexture(data, size, size, T.RedFormat, T.HalfFloatType)
  heights.wrapS = heights.wrapT = T.RepeatWrapping
  heights.magFilter = heights.minFilter = T.LinearFilter
  const wrap = (i) => ((i % size) + size) % size
  function tile(x, z, positions) {
    for (let j = 0; j <= segments; j++) {
      const row = wrap(z * segments + j - segments / 2) * size
      for (let i = 0; i <= segments; i++)
        data[row + wrap(x * segments + i - segments / 2)] = T.DataUtils.toHalfFloat(
          positions.getY(j * stride + i)
        )
    }
    heights.needsUpdate = true
  }
  return { tile, texture: heights }
}
