import { Body, Box, RaycastVehicle, Vec3, World } from 'cannon-es'

// SI units. Local +Y up, -Z along the strip. One configuration for all clients.
export const spec = Object.freeze({
  dt: 1 / 60, mass: 180, radius: 0.34, engine: 630, brake: 10,
  limit: 24, halfWidth: 6, end: 180
})

export function makeRig() {
  const world = new World({ gravity: new Vec3(0, -9.81, 0) })
  const floor = new Body({ shape: new Box(new Vec3(20, 1, 220)), position: new Vec3(0, -1, 0) })
  world.addBody(floor)
  const body = new Body({
    mass: spec.mass, shape: new Box(new Vec3(0.78, 0.19, 1.26)),
    position: new Vec3(0, 0.58, 0), linearDamping: 0.08
  })
  const car = new RaycastVehicle({
    chassisBody: body, indexForwardAxis: 2, indexUpAxis: 1, indexRightAxis: 0
  })
  for (const z of [-0.86, 0.86]) {
    for (const x of [-0.87, 0.87]) {
      car.addWheel({
        radius: spec.radius, directionLocal: new Vec3(0, -1, 0),
        axleLocal: new Vec3(1, 0, 0), chassisConnectionPointLocal: new Vec3(x, 0, z),
        suspensionStiffness: 45, suspensionRestLength: 0.26, maxSuspensionTravel: 0.16,
        dampingRelaxation: 3, dampingCompression: 4, frictionSlip: 4, rollInfluence: 0.08
      })
    }
  }
  car.addToWorld(world)
  let angle = 0
  function step({ drive = false, brake = false, steer = 0 } = {}) {
    const speed = body.velocity.length()
    const force = drive && !brake && speed < spec.limit ? spec.engine : 0
    const target = steer * 0.27 / (1 + 0.013 * speed ** 2)
    angle += (target - angle) * 0.18
    for (let i = 0; i < 4; i++) {
      if (i < 2) car.setSteeringValue(angle, i)
      else car.applyEngineForce(force, i)
      car.setBrake(brake ? Math.min(spec.brake, speed * spec.mass / 8) : 0, i)
    }
    world.step(spec.dt)
  }
  return { body, car, step }
}
