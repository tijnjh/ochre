import { at, noise as n, smooth as sm, mix } from '../noise.mjs'
import { spacing } from './grid.mjs'
const { abs, min, max, sin, cos } = Math
// Long regions along the highway, with staggered edges between valleys.
function region(x,z,center,width,fade){
  const offset=z+center+65*sin(x*.004)
  return sm((width-abs(offset-4000*Math.round(offset/4000)))/fade)
}
function biome(x, z) {
  const b=4*n(x/740+5.4,z/740+2.3)
  return mix(b,1,region(x,z,2250,540,225))*(1-region(x,z,1340,420,180))
}
// All scatter, road wear and utilities use the same curving alignment.
function route(z, i) {
  return i * 470 + 25 * sin(z * 0.008 + i * 3) + 8 * sin(z * 0.021 + i)
}
function shoulder(x, z) {
  return x - route(z, Math.round(x / 470))
}
// Fixed world-space outcrops. The same surface is sampled by tires, shadows and terrain.
function outcrop(x, z) {
  const i = Math.round((x - 135) / 305),
    j = Math.round((z + 270) / 305)
  const key = i * 7 + j * 19,
    seed = at(i + 41, j + 7)
  if (seed < 0.34 && !(j === 0 && (i === 0 || i === -1))) return 0
  let u = x - 135 - i * 305 - (seed - 0.5) * 53,
    w = z + 270 - j * 305 - (at(i, j) - 0.5) * 50
  if (u * u + w * w > 124 * 124) return 0
  const a = seed * 5.2,
    b = u * cos(a) + w * sin(a),
    d = w * cos(a) - u * sin(a)
  let warp = (n(x / 39 + key, z / 39) - 0.5) * 27 + (n(x / 13, z / 13) - 0.5) * 9
  let spine = Math.hypot(b * 0.74, d * 1.14 + warp)
  let spur = Math.hypot((b - 36) * 1.12, (d + 24) * 1.3 + warp * 0.45)
  let r = min(spine, spur + 12) + warp * 0.48
  // Jointed cap rock breaks away above a more gently eroded apron.
  const gullies = abs(n(b / 8 + key, d / 27) - 0.5)
  const fault = sm((gullies - 0.24) * 5) * 7 + 5 * (n(x / 8, z / 9) - 0.5)
  let crest = sm((43 - r - fault) / 17),
    skirt = sm((91 - r) / 80)
  let cracks = 1 - abs(n(x / 18, z / 18 + key) * 2 - 1)
  return (
    sm((124 - Math.hypot(u, w)) / 30) *
    (skirt * 26 +
      crest * (24 + seed * 25 + 8 * n(b / 32, key) + cracks * 4) -
      skirt * gullies * 6 +
      skirt * (n(x / 7, z / 7) - 0.5) * 4)
  )
}
// Seasonal channels wander across the flats and disappear under dunes.
function channel(x, z) {
  const bank = abs(
    z +
      95 +
      42 * sin(x * 0.009) +
      12 * sin(x * 0.036) +
      8 * n(x / 19, z / 27) -
      310 * Math.round((z + 95) / 310)
  )
  return sm((13 + 9*sm((abs(z)-300)/180) - bank) / (10+3*sm((abs(z)-300)/180))) * sm((abs(shoulder(x, z)) - 4) / 9) * sm(abs(biome(x, z) - 1) * 1.6)
}
function vertexHeight(x, z) {
  let b = biome(x, z),
    d = sm(1 - abs(b - 1)),
    f = sm(b * 1.6),
    a = n(x / 90, z / 90)
  // Shared by the render mesh and Cannon heightfield.
  let wash = n(x / 17 + 8, z / 12),
    roughness = 0.12 + 0.48 * sm((wash - 0.28) * 1.8)
  let relief = roughness * (n(x / 4.7, z / 5.6) - 0.5) + 0.52 * (wash - 0.5)
  // Long windward ramps and a narrower slip face, bent along the crest.
  const belt = sm(1 - abs(b - 1) * 1.65)
  const phase = x * 0.033 + z * 0.024 + 2.25 * a + 1.18 * n(x / 175 + 11, z / 145)
  const crest = 14 * sin(phase) + 2.25 * sin(2 * phase + 0.54) - 0.85 * sin(3 * phase)
  const dunes = mix(10 * sin(x * 0.047 + z * 0.035 + 3 * a), crest, belt)
  const shoulderFade = sm((abs(shoulder(x, z)) - 3) / 14)
  let surface = (
    -0.48 * channel(x, z) +
    relief * (0.23 + 0.77 * f) * (0.16 + 0.84 * shoulderFade) * (1 - 0.8 * belt) +
    outcrop(x, z) * (1 - belt) * (0.15 + 0.85 * sm((abs(shoulder(x, z)) - 6) / 65)) +
    f *
      (18 * a +
        (1 - 0.77 * belt) * (4 * n(x / 31, z / 31) + 0.45 * n(x / 8, z / 8)) +
        d * dunes +
        sm((a - 0.55) * 3) * 16) +
    65 * sm((n(x / 380 + 2, z / 380) - 0.46) * 3) * f
  )
  // Cut the higher wind-scoured faces into alternating ribs and gullies.
  // Leave the apron smoother where eroded material accumulates.
  const exposed=sm((surface-77)/22)*sm((abs(z)-85)/50)*belt
  if(exposed>0){
    const fault=abs(n(x/24+wash*.16,z/46+a)-.5)
    surface+=exposed*(3.4*(wash-.5)-6.5*(1-sm(fault/.19)))
  }
  // Rain cuts branching grooves in the shoulders of exposed hills.
  const offset=shoulder(x,z),lane=abs(offset)
  if(lane>32&&b>1.5){
    const runoff=abs(n(x/36+1.6*a,z/45)-.5)
    surface-=sm((lane-32)/60)*sm((b-1.5)*2)*(1-sm(runoff/.14))*(1.2+3.8*a)
  }
  const canyon=region(x,z,620,340,215)
  const panBelt=region(x,z,1340,420,180)
  const sandSea=region(x,z,2250,540,225)
  const grade=16+9*sin(z*.006)+7*sin(z*.0031)
  if(canyon){
    // Independent side valleys cut through ledges above a sloping debris apron.
    const side=offset>0?17:43
    const fan=n(z/72,side)
    const cut=sm((n(z/28+x*.008,side+3)-.56)*3.2)
    const toe=lane-15-17*fan-15*cut
    const ledge=toe+3*(n(x/12,z/21)-.5)
    const wall=.38*sm(toe/47)+.4*sm((ledge-11)/23)+.22*sm((ledge-30)/22)
    const rim=wall*(34+25*n(x/55,z/85)+5*n(x/9,z/10)-15*cut)
      +sm((lane-8)/28)*(1-wall)*(3+5*fan)*n(x/9,z/14)
    surface=mix(surface,grade+rim+relief,canyon)
  }
  if(sandSea){
    const swell=x*.015+z*.011+1.15*sin(z*.009)+.63*sin(x*.012-z*.014)
    const crestLine=sm((sin(swell)-.52)/.48)
    const sea=grade+32*sin(swell)-4*sin(2*swell)+2.4*sin(phase)+.12*relief
      +crestLine*(4*n(x/56,z/34)-1.5+1.6*sin(swell*4))
    surface=mix(surface,sea,sandSea*sm((lane-6)/135))
  }
  // Wind-carved ribs on high ground, shared by rendering and collision.
  const windward=sm((surface-78)/25)*sm((lane-90)/65)
  if(windward>0){
    const seam=abs(n(x/18+wash*.27,z/33)-.5)
    surface+=windward*(3.1*(wash-.5)+1.2*(n(x/7,z/8)-.5)-3.4*(1-sm(seam/.16)))
  }
  // Grade the highway, then cut broad gravel washes across the backcountry.
  const graded=sm((abs(z)-300)/210)
  // The central pass descends gradually from the starting plateau. Sample
  // one grade across both lanes, with a shallow crown and gravel lip.
  const approach=mix(65,grade,sm(abs(z)/540))
  const roadLevel=mix(approach,.24,panBelt)
  const crown=.019*min(lane,5)
  const berm=.12*sm((lane-3)/2)*(1-sm((lane-5)/4))
  const blend=mix(82,18,canyon*canyon)
  surface=mix(surface,roadLevel-crown+berm+.03*relief,1-sm((lane-7)/blend))
  surface-=2.2*channel(x,z)*(1-panBelt)*sm((lane-8)/18)*graded
  surface=mix(surface,.23+.08*a+.035*wash,panBelt)
  // Keep the road and shoulders intact as the surrounding country changes.
  if (b >= .52 && b <= 2.85) return surface
  const offRoad = sm((lane - 10) / 88)
  if (b < .52) {
    // Mineral pans collect in low basins, leaving raised islands intact.
    const pan = sm((.52 - b) / .34) * (1 - sm((surface - 1) / 14))
    return mix(surface, .16 + .14 * a + .04 * wash, offRoad * pan)
  }
  // Parallel lava ridges broken by cross-cutting ravines.
  const basalt = sm((b - 2.85) / .8)*(1-canyon)
  const fold = .009 * x + .004 * z + .68 * a
  const ridge = sm((.37 - abs(fold - Math.round(fold))) / .32)
  const breach = sm((n(x / 133, z / 95) - .18) / .54)
  return surface + offRoad * basalt * breach * (21 * ridge + 5 * sm((ridge - .65) / .2))
}
function compaction(x, z) {
  const b = biome(x, z),
    dune = sm(1 - abs(b - 1) * 1.35)
  return max(.91*sm((5-abs(shoulder(x,z)))/1.6),0.54 * sm((0.64 - b) * 3.1), sm((5.5 - abs(shoulder(x, z))) / 2.4) * (0.81 - 0.69 * dune))
}
function height(x, z) {
  let d = spacing,
    u = Math.floor(x / d) * d,
    w = Math.floor(z / d) * d,
    a = (x - u) / d,
    b = (z - w) / d
  let r = vertexHeight(u + d, w),
    l = vertexHeight(u, w + d)
  return a + b <= 1
    ? vertexHeight(u, w) * (1 - a - b) + r * a + l * b
    : vertexHeight(u + d, w + d) * (a + b - 1) + r * (1 - b) + l * (1 - a)
}

export { biome, route, shoulder, channel, compaction, vertexHeight, height }
