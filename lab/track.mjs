// Track coordinates use horizontal arc length s in metres. A positive offset is
// to the driver's right. Positive turn angles in the layout turn right.
export const grassland = {
  id: 'grass', name: '欢乐草原',
  // [straight length] or [radius, turn degrees]. The closing two straights
  // are calculated from the tangent positions, without a gap at the seam.
  legs: [[66], [44, 90], [14], [40, 53], [40, -53], [11], [41, 90],
    [79], [46, 90], ['toX', 46], [46, 90], ['toZ', 0]],
  halfWidth: 6.2,
  widen: [[110, 275, 1.2], [357, 522, 0.95]],
  rail: 11.5,
  hills: [[106, 284, 5.6], [422, 551, 3.1]],
  jump: { start: 325, lip: 339, end: 356, height: 1.35, rounding: 1.35 },
  obstacles: [
    { s: 92, offset: -9.5, radius: 0.75 }, { s: 259, offset: -9.5, radius: 0.75 },
    { s: 400, offset: 9.6, radius: 0.75 }, { s: 513, offset: -9.2, radius: 0.75 }
  ],
  resetSpacing: 15,
  arch: 17,
  boxRows:[52,167,300,409,552],
  checkpoints: [.25,.5,.75], // ordered fractions of a lap after the checkered stripe
  mills: [[39,-23], [163,26], [312,-29], [453,24], [548,-24]]
}

// The inner pier is a second road within the same cross-sections. Its tighter
// radius is shorter in world space but it passes all the normal timing gates.
export const rainbowBay = {
  id:'bay', name:'彩虹海湾',
  legs:[[105],[51,110],[38,-65],[37,45],[25],[41,90],[26],
    [39,56],[37,-56],[65],[41,90],['toX',40],[40,90],['toZ',0]],
  halfWidth:5.9, rail:15,
  widen:[[223,384,.75],[392,490,.68],[580,660,.48]],
  hills:[[34,104,3.55],[231,363,3.7],[458,585,5.1]],
  shortcut:{start:70,split:120,merge:172,end:221,offset:11.1,halfWidth:3.4},
  obstacles:[123,137,151,165].map(s=>({s,offset:6.84,radius:.41})),
  resetSpacing:15, arch:17, boxRows:[40,151,270,390,506,633],
  checkpoints:[.185,.5,.75],
  mills:[[615,-39],[649,-42],[681,-46]]
}

function branch(s, def) {
  if (!def || s < def.start || s > def.end) return null
  const t = Math.min(1,(s-def.start)/(def.split-def.start),(def.end-s)/(def.end-def.merge))
  return def.offset*t*t*(3-2*t)
}

function project(leg, d) {
  const { x, z, yaw, k } = leg
  const angle = yaw + k * d
  return {
    x: x + (k ? (Math.cos(angle) - Math.cos(yaw)) / k : -Math.sin(yaw) * d),
    z: z - (k ? (Math.sin(angle) - Math.sin(yaw)) / k : Math.cos(yaw) * d),
    yaw: angle
  }
}

function bump(s, [start, end, height]) {
  return s > start && s < end ? height * Math.sin(Math.PI * (s - start) / (end - start)) ** 2 : 0
}

// Two parabolic ramps with a short rounded lip. The exit is level again.
function ramp(s, { start, lip, end, height, rounding }) {
  if (s <= start || s >= end) return 0
  const up = 2 * height / (lip - start)
  const down = 2 * height / (end - lip)
  const a = lip - rounding, b = lip + rounding
  const left = t => up * (t - start) ** 2 / (2 * (lip - start))
  const right = t => down * (end - t) ** 2 / (2 * (end - lip))
  if (s <= a) return left(s)
  if (s >= b) return right(s)
  const t = (s - a) / (b - a), u = 1 - t
  return left(a) * u*u * (1 + 2*t) + right(b) * t*t * (1 + 2*u)
    + (b - a) * t*u * (u * up * (a - start) / (lip - start) + t * down * (end - b) / (end - lip))
}

export function buildTrack(config) {
  let length = 0, pose = { x: 0, z: 0, yaw: 0 }
  const legs = config.legs.map(([n, angle = 0]) => {
    if (n === 'toX') { n = (pose.x - angle) / Math.sin(pose.yaw); angle = 0 }
    if (n === 'toZ') { n = (pose.z - angle) / Math.cos(pose.yaw); angle = 0 }
    const yawChange = -angle * Math.PI / 180
    const span = angle ? Math.abs(yawChange) * n : n
    const leg = { ...pose, k: yawChange / span, s: length, span }
    if (!(span > 0) || Math.abs(leg.k) * config.rail >= 1 || Math.abs(angle) > 180)
      throw Error('Invalid leg or radius')
    pose = project(leg, span)
    length += span
    return leg
  })
  if (Math.hypot(pose.x, pose.z, 1 - Math.cos(pose.yaw)) > 1e-6) throw Error('Open track')

  const elevation = s => {
    let y = config.jump ? ramp(s, config.jump) : 0
    for (const hill of config.hills) y += bump(s, hill)
    return y
  }
  function at(distance, offset = 0) {
    const s = ((distance % length) + length) % length
    const leg = legs.find(l => s < l.s + l.span) || legs[0]
    const { x, z, yaw } = project(leg, s - leg.s)
    let halfWidth = config.halfWidth
    for (const extra of config.widen) halfWidth += bump(s, extra)
    const pier=branch(s,config.shortcut)
    return {
      pier, onShortcut:pier!==null && Math.abs(offset-pier)<=config.shortcut.halfWidth,
      s, offset, x: x + offset * Math.cos(yaw), z: z - offset * Math.sin(yaw),
      y: elevation(s), yaw, slope: (elevation(s + 0.01) - elevation(s - 0.01)) / 0.02,
      halfWidth, rail: config.rail, curvature: leg.k
    }
  }

  // Project onto straight lines and circular arcs, checking both arc ends.
  // This is independent of the visual tessellation and frame rate.
  function nearest(x, z) {
    let best = Infinity, closest = 0, offset = 0
    for (const leg of legs) {
      const dx = x - leg.x, dz = z - leg.z
      const side = dx * Math.cos(leg.yaw) - dz * Math.sin(leg.yaw)
      const forward = -dx * Math.sin(leg.yaw) - dz * Math.cos(leg.yaw)
      const { k } = leg
      const d = k ? Math.atan2(forward * k, 1 + side * k) / k : forward
      const p = d > 0 && d < leg.span ? project(leg, d) : leg
      const ex = x - p.x, ez = z - p.z
      const squared = ex * ex + ez * ez
      if (squared < best) {
        best = squared
        closest = leg.s + (p === leg ? 0 : d)
        offset = ex * Math.cos(p.yaw) - ez * Math.sin(p.yaw)
      }
    }
    return at(closest, offset)
  }
  const safePoints = []
  for (let s = 0; s < length; s += config.resetSpacing) {
    if (!config.jump || s < config.jump.start - 5 || s > config.jump.end + 10) safePoints.push(s)
  }
  return { ...config, legs, length, at, nearest, safePoints }
}

export const track = buildTrack(grassland)
export const bay = buildTrack(rainbowBay)
