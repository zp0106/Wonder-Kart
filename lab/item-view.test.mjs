import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three'
import { createItemView } from './item-view.mjs'
import { track } from './track.mjs'

function fixture() {
  const scene=new Scene()
  const camera=new PerspectiveCamera(51,844/390,.12,300)
  camera.position.set(0,3,6.55)
  camera.lookAt(0,1,-2.25)
  const draw=createItemView(scene,track)
  const rows=['red','blue'].map((team,id)=>({
    id,team,driver:{body:{position:new Vector3(id*2,.55,-id*8), quaternion:new Quaternion()}}
  }))
  const boxes=[8,10,-4,201].map(s=>({s,offset:0,cooldown:0}))
  const race={rows,items:{boxes,objects:[]}}
  return {scene,race,render:(time=0)=>draw(race,time,camera),batch:name=>scene.getObjectByName(name)}
}

test('item prop batches handle occlusion, independent respawn, team signs and exit',()=>{
  const {scene,race,render,batch}=fixture()
  const items=race.items
  race.items=null
  render()
  assert.equal(scene.children.length,0)
  race.items=items
  render()
  const parcel=batch('parcel')
  assert.equal(parcel.count,2)
  assert.equal(batch('red').count,1)
  assert.equal(batch('blue').count,1)
  items.boxes[0].cooldown=1
  race.rows[1].driver.finished=true
  render(.1)
  assert.equal(parcel.count,1)
  assert.equal(parcel.instanceMatrix.array[14],-10)
  assert.equal(batch('blue').visible,false)
  items.boxes[0].cooldown=0
  race.rows[0].team=null
  render(.2)
  assert.equal(batch('parcel'),parcel)
  assert.equal(parcel.count,2)
  assert.equal(batch('red').visible,false)
  race.items=null
  render()
  assert.ok(scene.children.every(mesh=>!mesh.visible))
})

test('item animations pause with race time and clear when the effect expires',()=>{
  const {scene,race,render,batch}=fixture()
  race.items.objects=['rocket','water','banana','splash','spark'].map((type,i)=>({
    type,life:.3,duration:.6,s:9+i,offset:2
  }))
  const player=race.rows[0]
  Object.assign(player,{shield:3,hit:.4,boost:.7})
  render(.1)
  for(const name of ['rocket','water','banana','splash','particle','bubble','ring'])
    assert.ok(batch(name).visible,name)
  for(const mesh of scene.children) {
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
  }
  const particles=batch('particle').instanceMatrix.array.slice()
  render(.1)
  assert.deepEqual(batch('particle').instanceMatrix.array,particles)
  const personal=batch('bubble').instanceColor.array.slice()
  player.teamShield=true
  render(.3)
  assert.notDeepEqual(batch('particle').instanceMatrix.array,particles)
  assert.notDeepEqual(batch('bubble').instanceColor.array,personal)
  Object.assign(player,{shield:0,hit:0,boost:0})
  race.items.objects=[]
  render(5)
  for(const name of ['rocket','water','banana','splash','particle','bubble','ring'])
    assert.equal(batch(name).visible,false,name)
})
