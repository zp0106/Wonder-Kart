// Track coordinates use horizontal arc length s in metres. A positive offset is
// to the driver's right. Positive turn angles in the layout turn right.
export const grassland = {
  id: 'grass', name: '欢乐草原', series:'meadow',
  // The right lane trades a longer launch for less steering time on landing.
  strips:[{start:304,end:325,lo:1.5,hi:5.4,surface:'launch'}],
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
  id:'bay', name:'彩虹海湾', series:'coast',
  // Sea spray coats the two inside lines of the downhill chicane.
  strips:[{start:391,end:416,lo:1.4,hi:5.4,surface:'wet'},
    {start:435,end:459,lo:-5.4,hi:-1.4,surface:'wet'}],
  legs:[[105],[51,110],[38,-65],[37,45],[25],[41,90],[26],
    [39,56],[37,-56],[65],[41,90],['toX',40],[40,90],['toZ',0]],
  halfWidth:5.9, rail:15,
  widen:[[223,384,.75],[392,490,.68],[580,660,.48]],
  bridge:{start:17,end:104,height:3.4,foot:11},
  hills:[[231,363,3.7],[458,585,5.1]],
  shortcut:{start:70,split:120,merge:172,end:221,offset:11.1,halfWidth:3.4},
  obstacles:[123,137,151,165].map(s=>({s,offset:6.84,radius:.41})),
  resetSpacing:15, arch:17, boxRows:[40,151,270,390,506,633],
  checkpoints:[.185,.5,.75],
  mills:[[615,-39],[649,-42],[681,-46]]
}

// Turn past the meadow mills, climb around a hay field, descend the ridge and
// crest the washboard before the home straight. The left cut reaches the same
// timing gates over narrower packed earth and skips the main road's item row.
export const windmillRanch = {
  id:'ranch', name:'风车牧场', series:'meadow',
  legs:[[54],[42,102],[31],[49,-106],[27],[39,94],[37,90],[72],
    [37,55],[37,-55],[66],[39,90],['toX',41],[41,90],['toZ',0]],
  halfWidth:5.65, rail:15,
  widen:[[49,143,1.55],[278,415,1.05],[464,559,-.68],[600,806,1.4]],
  hills:[[27,153,4.8],[150,290,6.9],[270,444,8.5],
    [450,540,2.4],[540,632,2.8],[661,813,6.8]],
  shortcut:{start:125,split:173,merge:224,end:281,offset:-10.7,halfWidth:3.5,surface:'dirt'},
  obstacles:[179,193,207].map(s=>({s,offset:-6.45,radius:.4})),
  resetSpacing:15, arch:17, boxRows:[46,196,315,449,581,691,788],
  checkpoints:[.22,.5,.75],
  mills:[[52,21],[96,-22],[175,-21],[205,-24],[243,-22],[315,21],
    [401,-19],[484,21],[531,-20],[595,-27],[680,-19],[733,21],[828,21]]
}

// Past the bay's lighthouse, change direction between container stacks,
// funnel onto a raised timber trestle and turn back around the breakwater.
// Reserve the inside transfer lane for passing or stay wide for the boxes.
export const harborDocks = {
  id:'harbor', name:'海港码头', series:'coast',
  legs:[[60],[43,58],[39,-58],[26],[37,90],[59],[38,90],[85],
    [50,-58],[36,58],[72],[46,135],[49,-45],['toX',43],[43,90],['toZ',0]],
  halfWidth:6, rail:15,
  widen:[[28,92,2.35],[98,160,-1.1],[168,339,2.8],[319,451,-1.65],
    [446,560,1.65],[728,875,1.95]],
  hills:[[115,238,2.4],[458,584,2],[745,867,3.6]],
  bridge:{start:330,end:443,height:4.3,foot:19},
  shortcut:{start:541,split:597,merge:669,end:721,offset:11.1,halfWidth:3.35},
  obstacles:[600,618,636,654,669].map(s=>({s,offset:6.86,radius:.42})),
  resetSpacing:15, arch:17, boxRows:[46,152,249,324,483,642,756,872],
  checkpoints:[.25,.5,.68],
  mills:[]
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

// A broad circular-approximation crown keeps the steering wheels loaded even
// when nitro fires over the bridge. Quadratic abutments meet the deck tangentially.
function bridge(s,{start,end,height,foot}) {
  const x=Math.min(s-start,end-s)
  if(x<=0) return 0
  const half=(end-start)*.5
  return x<foot ? height*x*x/(foot*half) : height*(1-(half-x)**2/(half*(half-foot)))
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
    if(config.bridge) y+=bridge(s,config.bridge)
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
    const onShortcut=pier!==null && Math.abs(offset-pier)<=config.shortcut.halfWidth
    let surface=onShortcut && Math.abs(offset)>halfWidth ? config.shortcut.surface : undefined
    if(config.strips) for(const band of config.strips)
      if(s>=band.start && s<band.end && offset>=band.lo && offset<=band.hi) surface=band.surface
    return {
      pier, onShortcut, surface:surface || 'road',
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
    if (!config.jump || s < config.jump.start - 5 || s > config.jump.end + 10) { if(!config.devices?.some(d=>Math.abs(s-d.s)<6)) safePoints.push(s) }
  }
  return { ...config, legs, length, at, nearest, safePoints }
}

export const track = buildTrack(grassland)
export const bay = buildTrack(rainbowBay)
export const ranch = buildTrack(windmillRanch)
export const harbor = buildTrack(harborDocks)

export const canyon=buildTrack({
  id:'canyon',name:'落日峡谷',series:'desert',
  legs:[[140],[54,180],[65],[62,-48],[62,48],[78],[56,90],["toX",56],[56,90],['toZ',0]],
  halfWidth:6.5,rail:15,widen:[[12,114,1.6],[358,462,-1],[480,630,2]],
  hills:[[54,180,3],[305,450,4.6],[467,605,3.8]],
  shortcut:{start:105,split:166,merge:276,end:340,offset:11,halfWidth:3},
  obstacles:[178,205,232,259].map(s=>({s,offset:7.25,radius:.45})),
  strips:[{start:375,end:431,lo:-5,hi:1.8,surface:'sand'},
    {start:523,end:563,lo:-1,hi:6,surface:'sand'}],
  devices:[
    {kind:'pad',s:67,x:0,w:9},{kind:'rock',s:137,x:-3,w:2.4},
    {kind:'crate',s:210,x:12.6,w:1.5},{kind:'crate',s:350,x:3.5,w:2},
    {kind:'gate',s:507,x:0,w:3,period:6,travel:3.5},
    {kind:'rock',s:606,x:4.7,w:2.6},{kind:'pad',s:674,x:-1,w:8}
  ],
  resetSpacing:14,arch:17,boxRows:[44,120,233,322,411,510,605,715],
  checkpoints:[.24,.51,.76],mills:[]
})

// Leave the canyon by the beacon and jump the first dune before the lake.
export const oasisConfig={
  id:'oasis',name:'绿洲飞跃',series:'desert',
  legs:[[220],[65,90],[85],[62,150],[64,-60],[184],[61,90],['toX',61],[61,90],['toZ',0]],
  halfWidth:7,rail:15,widen:[[30,205,2],[228,344,-1.2],[585,720,1.6],[750,800,-.7],[806,919,1.5]],
  hills:[[15,97,1.7],[191,310,2.5],[573,730,4.4],[796,936,2.5]],
  jump:{start:108,lip:126,end:148,height:1.7,rounding:1.5,stunt:true,rearm:558},
  shortcut:{start:366,split:427,merge:546,end:604,offset:11.2,halfWidth:3},
  obstacles:[438,469,500,531].map(s=>({s,offset:7.75,radius:.42})),
  strips:[{start:274,end:305,lo:-4.8,hi:3.3,surface:'puddle'},
    {start:637,end:683,lo:-3.7,hi:6.6,surface:'quicksand'},
    {start:765,end:784,lo:-6,hi:1.5,surface:'puddle'}],
  devices:[{kind:'pad',s:88,x:0,w:11},{kind:'crate',s:475,x:12.9,w:1.5},
    {kind:'rock',s:735,x:-4,w:2.5},{kind:'pad',s:927,x:1,w:9}],
  resetSpacing:14,arch:17,boxRows:[49,196,326,462,619,713,834,968],
  checkpoints:[.23,.45,.72],mills:[]
}
export const oasis=buildTrack(oasisConfig)
