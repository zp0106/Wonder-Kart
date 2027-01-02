import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three'
import { createItemView } from './item-view.mjs'
import { track } from './track.mjs'
import { itemIcon } from './item-ui.mjs'
import { itemRules } from './items.mjs'

test('all ten usable items have distinct pictograms shared by slots and warnings',()=>{
  const art=Object.keys(itemRules).filter(k=>itemRules[k].weights).map(itemIcon)
  assert.equal(art.length,10)
  assert.equal(new Set(art).size,10)
  assert.ok(art.every(icon=>icon.startsWith('<svg') && icon.endsWith('</svg>')))
  assert.equal(itemIcon('unknown'),'')
})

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

test('ice, storm, tornado, shield shards, landing telegraph and super effects use finite instances',()=>{
  const {scene,race,render,batch}=fixture()
  race.items.objects=['ice','cloud','tornado','landing','frost','gust','teamBreak','shieldBreak'].map((type,i)=>({
    type,life:.4,duration:1,s:12+i*2,offset:2
  }))
  Object.assign(race.rows[0],{hit:.4,hitType:'ice'})
  Object.assign(race.rows[1],{hit:.7,hitType:'cloud',boost:1,superBoost:.9})
  render(.3)
  for(const name of ['ice','cloud','tornado','ring','particle','bubble']) assert.ok(batch(name).visible,name)
  assert.equal(batch('ice').count,8)
  assert.equal(batch('cloud').count,2)
  for(const mesh of scene.children) {
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
  }
  race.items.objects=[]
  Object.assign(race.rows[0],{hit:0})
  Object.assign(race.rows[1],{hit:0,boost:0,superBoost:0})
  render(2)
  for(const name of ['ice','cloud','tornado','ring','particle','bubble']) assert.equal(batch(name).visible,false)
})
