import test from 'node:test'
import assert from 'node:assert/strict'
import { Object3D, PerspectiveCamera, Scene } from 'three'
import { animateImpact, hitProgress } from './hit-view.mjs'
import { createItemView } from './item-view.mjs'
import { itemRules } from './items.mjs'
import { harbor } from './track.mjs'

test('卡丁车和轮胎同步翻转、旋转与打滑，友伤按实际时长播放，物理与镜头锚点不移动',()=>{
  for(const type of ['rocket','water','tornado','banana']) {
    const span=itemRules[type].hit*(itemRules[type].friendly??1)
    const body=new Object3D(),wheel=new Object3D()
    body.position.set(5,1,2)
    wheel.position.set(6,.8,1)
    const row={driver:{body},hit:span/2,hitDuration:span,hitType:type}
    const hull=body.clone()
    const gap=body.position.distanceTo(wheel.position)
    assert.equal(hitProgress(row),.5)
    animateImpact(row,hull)
    animateImpact(row,wheel)
    assert.deepEqual(body.position.toArray(),[5,1,2])
    assert.ok(Math.abs(hull.position.distanceTo(wheel.position)-gap)<1e-6)
    if(type==='rocket') assert.ok(Math.abs(hull.quaternion.x)>.99)
    if(type==='banana') assert.ok(Math.abs(hull.quaternion.y)>.3)
    if(type==='water') assert.ok(hull.position.y>1)
    if(type==='tornado') {
      assert.ok(hull.position.y>3)
      const turning=body.clone()
      animateImpact({...row,hit:span*.875},turning)
      assert.ok(Math.abs(turning.quaternion.y)>.65)
    }
    row.hit=0
    const restored=body.clone()
    animateImpact(row,restored)
    assert.ok(restored.position.equals(body.position) && restored.quaternion.equals(body.quaternion))
  }
})

test('本人和对手的六种受击特效可见，受击结束后清除',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(55,2,.1,250)
  camera.position.set(0,3,7)
  camera.lookAt(0,1,-1)
  const rows=[0,1].map(id=>({id,driver:{body:new Object3D()}}))
  rows[1].driver.body.position.set(0,0,-5)
  const race={me:rows[0],rows,items:{boxes:[],objects:[]}}
  const effects={rocket:'fire',banana:'particle',water:'bubble',cloud:'cloud',ice:'ice',tornado:'tornado'}
  const draw=createItemView(scene,harbor)
  for(const [hitType,object] of Object.entries(effects)) {
    for(const r of rows) Object.assign(r,{hitType,hit:itemRules[hitType].hit*.85})
    draw(race,1,camera)
    const layer=scene.getObjectByName(object)
    assert.ok(layer.visible && layer.count>=2,hitType)
    for(const r of rows) r.hit=0
    draw(race,2,camera)
    assert.ok(scene.children.every(m=>!m.visible))
  }
})
