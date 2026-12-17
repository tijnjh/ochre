const { max, min } = Math,
  cl = (x) => max(0, min(1, x)),
  mix = (a, b, t) => a + (b - a) * t,
  sm = (x) => cl(x) ** 2 * (3 - 2 * cl(x))
let seed = 82
function rand() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const table = Float32Array.from({ length: 65536 }, rand),
  at = (x, z) => table[(x & 255) + 256 * (z & 255)]
function n(x, z) {
  let a = Math.floor(x),
    b = Math.floor(z),
    u = sm(x - a)
  return mix(mix(at(a, b), at(a + 1, b), u), mix(at(a, b + 1), at(a + 1, b + 1), u), sm(z - b))
}
export { at, n as noise, sm as smooth, mix, cl as clamp }
