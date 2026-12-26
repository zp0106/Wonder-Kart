// A recovery always returns to a known dry, driveable part of this course.
// Distances are metres, time is in simulation seconds (menus consume none).
export const rescueLimits = Object.freeze({
  belowRoad: 3, outsideFence: 2, uprightY: 0.32, overturnedSeconds: 1.3,
  effortSeconds: 3.4, minimumTravel: 1.5, centreClearance: 2
})

export function createRescue(track, limits = rescueLimits) {
  const behind = (s, point) => (s - point + track.length) % track.length
  const points = track.safePoints.filter(s => {
    const p = track.at(s)
    return p.halfWidth >= limits.centreClearance && !track.obstacles.some(o => {
      const q = track.at(o.s, o.offset)
      return Math.hypot(q.x - p.x, q.z - p.z) < o.radius + limits.centreClearance
    })
  })
  if (!points.length) throw Error('Track has no safe recovery points')
  let safe, overturned, effort, x, z
  // Select the most recent anchor, never a future one around the loop.
  function record(s) {
    safe = points.reduce((a, b) => behind(s, a) <= behind(s, b) ? a : b)
  }
  function clear(s) {
    record(s)
    effort = overturned = 0
  }
  function observe(dt, road, body, grounded, trying) {
    const p = body.position, q = body.quaternion
    if (p.y < road.y - limits.belowRoad || Math.abs(road.offset) > road.rail + limits.outsideFence)
      return '跌落救援'

    const up = 1 - 2 * (q.x ** 2 + q.z ** 2)
    overturned = up < limits.uprightY ? overturned + dt : 0
    if (overturned >= limits.overturnedSeconds) return '翻车救援'

    if (grounded && up > 0.85 && Math.abs(road.offset) < road.halfWidth - limits.centreClearance)
      record(road.s)

    // Measure displacement under sustained effort instead of checking low speed alone.
    if (!trying || !grounded || overturned) effort = 0
    else {
      if (!effort || Math.hypot(p.x - x, p.z - z) >= limits.minimumTravel) {
        effort = 0
        x = p.x
        z = p.z
      }
      effort += dt
      if (effort >= limits.effortSeconds) return '脱困救援'
    }
    return ''
  }
  clear(0)
  return { observe, clear, get safeS() { return safe } }
}
