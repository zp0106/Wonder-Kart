// Compile-time compatibility probe. This file is not a browser entry point.
import { sendPose, remotePose } from './link.mjs'
import { makeRig } from './physics.mjs'
import { FrameStats } from './metrics.mjs'

type Pose = { x: number, z: number, yaw: number, speed: number }
type Input = { drive: boolean, brake: boolean, steer: -1 | 0 | 1 }
const rig = makeRig()
const applyInput: (input: Input) => void = rig.step
const publish: (pose: Pose) => void = sendPose
const observe: () => Pose | null = remotePose
const telemetry = new FrameStats()
// JS initializes counters indirectly through reset(); guard the inferred optional values.
function summarize(): { frames: number, durationMs: number } {
  const { frames, durationMs } = telemetry.summary()
  if (frames === undefined || durationMs === undefined) throw new Error('Uninitialized counters')
  return { frames, durationMs }
}

// Negative control for a typed caller. Runtime JS retains its own validation.
// @ts-expect-error Missing speed must fail at a typed call site.
const incomplete: Pose = { x: 0, z: 0, yaw: 0 }
export type { Pose, Input }
