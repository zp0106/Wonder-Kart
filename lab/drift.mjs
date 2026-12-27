// Drift inputs are common to all drivers. Slip and steering are positive left.
// A changing slip target needs extra yaw on entry and opposite yaw on exit.
export const driftSpec = Object.freeze({
  enter: 11, sustain: 8, steering: .16, angle: .18, response: 6,
  turnFactor: 1.1, rearGrip: .68, minimumSlip: .06, minimumYawRate: .2,
  chargeTime: 1.1, cancelImpact: 4, speedDecay: 7,
  ready: .14, boostMin: .34, boostExtra: .32, extraSpeed: 5.6, power: 2.15
})

export function driftControl(state, steer, drift, braking, t, manual, drive) {
  const spec = t.drift
  const { speed, grounded, grass } = state
  const cancel = braking || grass || speed < spec.sustain || state.impact > spec.cancelImpact
  const tap=drive&&!state.gas
  state.gas=drive
  state.jetWindow=Math.max(0,state.jetWindow-t.dt)
  if (cancel) {
    state.jetWindow=0
    state.boost = 0
  } else {
    state.boost = Math.max(0,state.boost-t.dt)
    if (grounded && !drift && state.drifting && state.charge >= spec.ready){
      state.jetPower=spec.boostMin+state.charge*spec.boostExtra
      state.jetWindow=.62
    }
    if(state.jetWindow>0 && grounded && (!manual||tap)){
      state.boost=Math.max(state.boost,state.jetPower)
      state.jetWindow=0
    }
  }
  if (cancel || !drift || !grounded) {
    state.drifting = false
    state.charge = 0
  } else if (Math.abs(steer) >= spec.steering && speed >= spec.enter) {
    state.drifting = true
  }
  const aim = state.drifting ? spec.angle * Math.max(-1,Math.min(1,steer*1.5)) : 0
  const delta = (aim-state.bias) * (1 - Math.exp(-spec.response*t.dt))
  state.bias += delta
  return delta / t.dt * 2*t.halfBase / Math.max(speed,spec.sustain)
}

export function measureSlip(state, sideways, yawRate, t) {
  const spec = t.drift
  state.slip = state.speed > 1 ? Math.atan2(sideways,state.speed) : 0
  state.charging=false
  // A straight run or simply holding the button earns no energy.
  if (state.drifting && state.grounded && !state.grass && state.speed >= spec.sustain &&
      Math.abs(state.slip)>spec.minimumSlip && Math.abs(yawRate)>spec.minimumYawRate && state.slip*yawRate>0) {
    state.charging=true
    state.charge = Math.min(1,state.charge + t.dt/spec.chargeTime)
  }
}
