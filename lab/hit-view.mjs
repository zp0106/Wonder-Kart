// Presentation follows the authoritative hit clock, including shorter team hits.
// Keep tyre suspension, collision and the chase camera free of visual rotation.
import { Euler, Quaternion } from 'three'
import { itemRules } from './items.mjs'

export function hitProgress(row) {
  const span=row.hitDuration || itemRules[row.hitType]?.hit
  return span ? Math.min(1,Math.max(0,1-row.hit/span)) : 1
}

const angles=new Euler()
const twist=new Quaternion()
const turn=Math.PI*2

// The same transform moves the chassis and all four wheels around its centre.
export function animateImpact(row,mesh,driver=row?.driver) {
  if(driver?.state?.flight && !row?.hit){
    const u=Math.min(1,driver.state.flight/.54)
    const p=driver.body.position
    // Quick spin about the vertical axis. Leave suspension and camera untouched.
    angles.set(0,turn*u*u*(3-2*u),.2*Math.sin(Math.PI*2*u))
    twist.setFromEuler(angles)
    mesh.position.sub(p).applyQuaternion(twist).add(p)
    mesh.quaternion.premultiply(twist)
    return
  }
  if(!(row?.hit>0)) return
  const u=hitProgress(row), arc=4*u*(1-u)
  let lift=0
  switch(row.hitType) {
    case 'rocket':
      // One full end-over-end somersault above the burst.
      lift=2.15*arc
      angles.set(-turn*u,0,0)
      break
    case 'tornado':
      lift=2.55*arc
      angles.set(0,2*turn*u,.23*arc,'YXZ')
      break
    case 'banana':
      angles.set(0,.83*Math.sin(1.5*turn*u)*arc,.08*Math.sin(3*turn*u)*arc,'YXZ')
      break
    case 'water':
      lift=(.28+.12*Math.sin(2*turn*u))*arc
      angles.set(0,0,.14*Math.sin(2*turn*u)*arc)
      break
    default: return
  }
  const p=row.driver.body.position
  twist.setFromEuler(angles)
  mesh.position.sub(p).applyQuaternion(twist).add(p)
  mesh.position.y+=lift
  mesh.quaternion.premultiply(twist)
}
