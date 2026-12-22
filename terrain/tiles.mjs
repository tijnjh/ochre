import * as T from 'three'
import { noise as n, smooth as sm } from '../noise.mjs'
import { biome, channel, shoulder, height, vertexHeight } from './generation.mjs'
import { detailTerrain } from './detail.mjs'
import { heightField } from './heights.mjs'
import { width, segments, streamRadius, detailRadius } from './grid.mjs'

const { abs, PI } = Math
export const colors = ['#e7deca', '#e1bf90', '#cba176', '#a57655', '#534c42'].map((x) => new T.Color(x))

export function mount(scene, material) {
  const field = heightField()
  const refine = detailTerrain(height, n, shoulder)
  const tiles = new Map()
  let last,
    revision = 0
  function patch(X, Z) {
    let N = segments,
      L = width,
      g = new T.PlaneGeometry(L, L, N, N)
    g.rotateX(-PI / 2)
    let { position: p, uv } = g.attributes,
      col = [],
      cover = [],
      lanes = [],
      beds = []
    for (let i = 0; i < p.count; i++) {
      let x = X * L + p.getX(i),
        z = Z * L + p.getZ(i),
        b = biome(x, z),
        k = Math.floor(b)
      p.setY(i, vertexHeight(x, z))
      uv.setXY(i, x, z)
      beds.push(channel(x, z))
      lanes.push(sm((0.64 - b) * 3.1))
      cover.push(sm(1 - abs(b - 1) * 1.35))
      col.push(
        ...colors[k]
          .clone()
          .lerp(colors[k + 1], sm(b - k))
          .multiplyScalar(0.73 + 0.32 * n(x / 22, z / 22) + 0.19 * n(x / 3.2, z / 3.2))
          .toArray()
      )
    }
    g.setAttribute('riverBed', new T.Float32BufferAttribute(beds, 1))
    g.setAttribute('routeData', new T.Float32BufferAttribute(lanes, 1))
    g.setAttribute('aeolian', new T.Float32BufferAttribute(cover, 1))
    field.tile(X, Z, p)
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    // Match the normal on both sides of each streamed tile boundary.
    const step = L / N,
      normals = g.attributes.normal
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) {
        if (i && j && i < N && j < N) continue
        const u = X * L - L / 2 + i * step,
          w = Z * L - L / 2 + j * step
        const nx = vertexHeight(u - step, w) - vertexHeight(u + step, w),
          nz = vertexHeight(u, w - step) - vertexHeight(u, w + step)
        const inv = 1 / Math.hypot(nx, 2 * step, nz)
        normals.setXYZ(j * (N + 1) + i, nx * inv, 2 * step * inv, nz * inv)
      }
    let m = new T.Mesh(g, material)
    m.position.set(X * L, 0, Z * L)
    m.castShadow = m.receiveShadow = true
    scene.add(m)
    return m
  }

  function remove(key, mesh) {
    scene.remove(mesh)
    mesh.geometry.dispose()
    mesh.userData.coarse?.dispose()
    tiles.delete(key)
  }

  function update(x, z) {
    const X = Math.round(x / width),
      Z = Math.round(z / width)
    const key = X + ',' + Z
    if (last === key) return
    last = key
    const distance = (m) => Math.max(abs(m.position.x - X * width), abs(m.position.z - Z * width))
    for (const [id, m] of tiles) if (distance(m) > streamRadius * width) remove(id, m)
    for (let i = X - streamRadius; i <= X + streamRadius; i++) {
      for (let j = Z - streamRadius; j <= Z + streamRadius; j++) {
        const id = i + ',' + j
        if (!tiles.has(id)) tiles.set(id, patch(i, j))
      }
    }
    for (const m of tiles.values()) refine(m, distance(m) <= detailRadius * width)
    revision++
  }

  // Geometry is borrowed until the next revision.
  function forEachNearby(position, radius, visit) {
    for (const mesh of tiles.values()) {
      if (mesh.position.distanceTo(position) < radius) visit(mesh.geometry, mesh.position)
    }
  }

  // Height of the visible triangle, including the fine relief near the car.
  function surface(x, z) {
    const X = Math.round(x / width),
      Z = Math.round(z / width),
      mesh = tiles.get(X + ',' + Z)
    if (!mesh) return vertexHeight(x, z)
    const p = mesh.geometry.attributes.position,
      row = Math.round(Math.sqrt(p.count)),
      N = row - 1
    const u = ((x - X * width) / width + 0.5) * N,
      v = ((z - Z * width) / width + 0.5) * N
    const i = Math.min(N - 1, Math.floor(u)),
      j = Math.min(N - 1, Math.floor(v)),
      a = u - i,
      b = v - j,
      at = (di, dj) => p.getY((j + dj) * row + i + di)
    return a + b <= 1
      ? at(0, 0) * (1 - a - b) + at(1, 0) * a + at(0, 1) * b
      : at(1, 1) * (a + b - 1) + at(1, 0) * (1 - b) + at(0, 1) * (1 - a)
  }

  function dispose() {
    for (const [key, mesh] of tiles) remove(key, mesh)
    field.texture.dispose()
    last = undefined
    revision++
  }

  return {
    update,
    dispose,
    forEachNearby,
    surface,
    get revision() {
      return revision
    },
    heights: field.texture
  }
}
