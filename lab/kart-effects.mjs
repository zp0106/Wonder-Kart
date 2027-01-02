// One reusable batch, clocked by simulation time so pause freezes the sparks.
import { Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, OctahedronGeometry } from 'three'
import { driftSpec } from './drift.mjs'

export function createEffects(scene) {
  const dots=new InstancedMesh(new OctahedronGeometry(1),new MeshBasicMaterial(),8*2*(8+3))
  dots.instanceMatrix.setUsage(DynamicDrawUsage)
  dots.frustumCulled=false
  dots.visible=false
  scene.add(dots)
  const spark=new Object3D()
  const blue=new Color(0x00b6ff), ice=new Color(0x94faff), hot=new Color(0xff8f00)
  const gold=new Color(0xffdf36), white=new Color(0xfffee3)
  let count=0

  function emit(hull,state,t) {
    const sliding=state.drifting && state.grounded && Math.abs(state.slip)>driftSpec.minimumSlip
    const boost=Math.max(state.boost,state.thrust>1?.25:0)
    if(!sliding && !boost) return
    hull.updateMatrix()
    function shard(x,y,z,r,length,pitch,yaw,color) {
      spark.position.set(x,y,z)
      spark.scale.set(r,r,length)
      spark.rotation.set(pitch,yaw,0)
      spark.updateMatrix()
      dots.setMatrixAt(count,spark.matrix.premultiply(hull.matrix))
      dots.setColorAt(count++,color)
    }
    for(const side of [-1,1]) {
      if(sliding) {
        const charged=state.charge>=driftSpec.ready
        for(let j=0;j<8;j++) {
          const u=(j*.377+t*(4+j*.23))%1
          const h=.1+(j%4)*.145
          const glow=j%2 ? white : charged ? gold : ice
          const r=(1-u)*.044+.009
          shard(side*(.99+u*(.25+j*.065)), -.44+4*h*u*(1-u),1.03+u*1.65,
            r,.08+(1-u)*.19,h*(2*u-1),side*.3,j%3?glow:charged?hot:blue)
        }
      }
      if(boost>0) {
        const x=side*.41
        const size=Math.min(1,boost*5)*(.94+.06*Math.sin(45*t+side))*(1+(state.thrust||0)*.16)
        shard(x,-.305,1.67+.54*size,.175*size,.92*size,0,0,state.thrust===4?hot:blue)
        shard(x,-.265,1.67+.33*size,.16*size,.61*size,0,0,state.thrust===4?gold:ice)
        shard(x,-.235,1.68+.21*size,.13*size,.39*size,0,0,white)
      }
    }
  }
  function flush() {
    dots.count=count
    dots.visible=!!count
    if(count) dots.instanceMatrix.needsUpdate=dots.instanceColor.needsUpdate=true
    count=0
  }
  return {emit,flush}
}
