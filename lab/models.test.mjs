import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { characters,bodies,colors,skins,outfits,customKart } from './models.mjs'
import { outfitFor } from './net/profile.mjs'
import { createKarts } from './kart-view.mjs'
import { createDriver } from './driving.mjs'
import { track } from './track.mjs'

test('1632 base looks carry from menu to moving kart without moving the physics body',()=>{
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
  assert.deepEqual([characters.length,bodies.length,colors.length,looks.size],[16,17,6,1632])
  // Different meshes must actually change the silhouettes, not just paint.
  const distinct=geos=>new Set(geos.map(geo=>{
    geo.computeBoundingBox()
    const {min,max}=geo.boundingBox
    return [...min.toArray(),...max.toArray()].map(x=>x.toFixed(3)).join(',')
  })).size
  assert.equal(distinct([...faces.values()]),16)
  assert.equal(distinct([...shells.values()].map(parts=>parts[0])),17)
  console.log('1632 looks, peak triangles for body + trim + character',peak)
})

test('twelve exclusive suits, twelve shared wraps, six free paints and no geometry mutation',()=>{
  const model=customKart(),other=customKart()
  const [enamel,trim,head]=model.children
  assert.deepEqual([outfits.length,skins.length],[13,13])
  const tiles=new Set(),suits=new Set()
  for(const body of bodies.keys()) for(const color of colors.keys()) {
    model.customize({body,color})
    const stock=enamel.geometry,parts=trim.geometry
    assert.equal(enamel.material.map,null)
    assert.equal(stock.attributes.uv.count,stock.attributes.position.count)
    for(const [index,character] of outfitFor.entries()){
      const outfit=index+1
      model.customize({body,color,character})
      const normal=head.geometry
      model.customize({body,color,character,outfit:outfit%4+1})
      assert.equal(head.geometry,normal,'another character cannot wear this outfit')
      for(let skin=1;skin<skins.length;skin++) {
        model.customize({body,color,character,outfit,skin})
        assert.equal(enamel.geometry,stock)
        assert.equal(trim.geometry,parts)
        assert.notEqual(head.geometry,normal)
        suits.add(head.geometry)
        tiles.add(enamel.material.map)
        assert.equal(other.children[0].material.map,null)
      }
    }
  }
  assert.equal(suits.size,12)
  assert.equal(tiles.size,72,'one small cached tile for each wrap + paint')
  assert.equal(new Set([...tiles].map(t=>Buffer.from(t.image.data).toString('base64'))).size,72)
})

test('new drivers have distinct poses and switching back to a classic clears motion',()=>{
  const model=customKart(),pilot=model.children[2],poses=new Set()
  for(const character of [4,5,6,7,12,13,14,15]) {
    model.customize({character})
    model.act(.37,{thrust:1})
    poses.add([...pilot.position.toArray(),...pilot.quaternion.toArray()].join())
    assert.deepEqual(model.position.toArray(),[0,0,0])
    assert.deepEqual(model.quaternion.toArray(),[0,0,0,1])
  }
  assert.equal(poses.size,8)
  model.customize({character:0})
  assert.deepEqual(pilot.position.toArray(),[0,0,0])
  assert.deepEqual(pilot.quaternion.toArray(),[0,0,0,1])
})
