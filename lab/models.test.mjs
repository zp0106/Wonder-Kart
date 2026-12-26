import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { characters,bodies,colors } from './models.mjs'
import { createKarts } from './kart-view.mjs'
import { createDriver } from './driving.mjs'
import { track } from './track.mjs'

test('all 72 looks carry from menu to moving kart, with shared geometry and unchanged physics',()=>{
  const scene=new Scene()
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
  let pose
  try {pose=createKarts(scene)} finally {delete globalThis.document}
  const driver=createDriver(track)
  for(let i=0;i<100;i++) driver.step({drive:true})
  const start=driver.body.position.clone()
  const chassis=scene.children.find(m=>m.customize===pose.customize)
  const [enamel,trim,head]=chassis.children
  const shells=new Map(),faces=new Map(),looks=new Set()
  let peak=0
  for(const character of characters.keys()) for(const body of bodies.keys()) for(const color of colors.keys()){
    pose.customize({character,body,color})
    if(!faces.has(character)) faces.set(character,head.geometry)
    if(!shells.has(body)) shells.set(body,[enamel.geometry,trim.geometry])
    for(const menu of [true,false]) {
      pose(driver,track,1,0,menu,false)
      assert.equal(enamel.material.color.getHexString(),colors[color].slice(1))
      assert.equal(head.geometry,faces.get(character))
      assert.equal(enamel.geometry,shells.get(body)[0])
      assert.equal(trim.geometry,shells.get(body)[1])
    }
    assert.ok(chassis.position.distanceTo(start)<1e-7)
    assert.ok(driver.body.position.distanceTo(start)<1e-7)
    looks.add([head.geometry.id,enamel.geometry.id,enamel.material.color.getHexString()].join('/'))
    const count=[enamel,trim,head].reduce((n,m)=>n+m.geometry.attributes.position.count/3,0)
    peak=Math.max(peak,count)
  }
  assert.equal(looks.size,72)
  // Different meshes must actually change the silhouettes, not just paint.
  const distinct=geos=>new Set(geos.map(geo=>{
    geo.computeBoundingBox()
    const {min,max}=geo.boundingBox
    return [...min.toArray(),...max.toArray()].map(x=>x.toFixed(3)).join(',')
  })).size
  assert.equal(distinct([...faces.values()]),4)
  assert.equal(distinct([...shells.values()].map(parts=>parts[0])),3)
  console.log('72 looks, peak triangles for body + trim + character',peak)
})
