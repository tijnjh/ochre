import { width, segments, refinement, stride } from './grid.mjs'
import * as T from 'three'
import { catchment } from '../habitat.mjs'

// Preserve the coarse triangle edges exactly where high resolution tiles meet
// the horizon mesh. Rainfall is routed on the original, uneroded terrain.
export function detailTerrain(height, noise, shoulder) {
  const basin = catchment(height)
  return (mesh, fine) => {
    if (!!mesh.userData.coarse === fine) return
    if (!fine) {
      mesh.geometry.dispose()
      mesh.geometry = mesh.userData.coarse
      delete mesh.userData.coarse
      return
    }
    const base = (mesh.userData.coarse = mesh.geometry),
      N = segments * refinement
    const g = new T.PlaneGeometry(width, width, N, N)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position
    const attrs = ['uv', 'color', 'aeolian', 'riverBed', 'routeData']
    for (const name of attrs) {
      const size = base.attributes[name].itemSize
      g.setAttribute(name, new T.BufferAttribute(new Float32Array(p.count * size), size))
    }
    basin.prune(mesh.position.x, mesh.position.z)
    for (let k = 0; k < p.count; k++) {
      const i = k % (N + 1),
        j = Math.floor(k / (N + 1)),
        a = Math.min(segments - 1, Math.floor(i / refinement)),
        b = Math.min(segments - 1, Math.floor(j / refinement))
      const u = i / refinement - a,
        v = j / refinement - b,
        l = b * stride + a
      const x = p.getX(k) + mesh.position.x,
        z = p.getZ(k) + mesh.position.z
      const sample = (attr, c) => {
        const get = (q) => attr.getComponent(l + q, c)
        return u + v <= 1
          ? get(0) * (1 - u - v) + get(1) * u + get(stride) * v
          : get(stride + 1) * (u + v - 1) + get(1) * (1 - v) + get(stride) * (1 - u)
      }
      for (const name of attrs) {
        const target = g.attributes[name]
        for (let c = 0; c < target.itemSize; c++) target.setComponent(k, c, sample(base.attributes[name], c))
      }
      const water = basin.sample(x, z)
      const edge = Math.min(1, i / 5, j / 5, (N - i) / 5, (N - j) / 5)
      const depth = Math.min(0.085, Math.max(0, water.runoff - 2.7) * 0.036) * Math.min(1, water.grade * 7)
      // Scour channels and expose gravel in the same drainage paths.
      const scour = T.MathUtils.smoothstep(water.runoff, 2.7, 5.4) * edge * (1 - g.attributes.aeolian.getX(k))
      const river = g.attributes.riverBed
      river.setX(k, Math.max(river.getX(k), scour))
      const relief = (noise(x * 0.82, z * 0.89) - 0.5) * 0.064 - depth * (1 + 0.45 * scour)
      p.setY(
        k,
        sample(base.attributes.position, 1) +
          edge * relief * (0.15 + 0.85 * T.MathUtils.smoothstep(Math.abs(shoulder(x, z)), 3, 7))
      )
    }
    g.computeVertexNormals()
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        if (i && j && i < N && j < N) continue
        const index = Math.round(j / refinement) * stride + Math.round(i / refinement)
        g.attributes.normal.copyAt(j * (N + 1) + i, base.attributes.normal, index)
      }
    mesh.geometry = g
  }
}
