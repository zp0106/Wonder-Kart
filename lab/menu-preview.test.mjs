import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {createKarts} from './kart-view.mjs'
import {courses} from './courses.mjs'

// Canvas only paints the plate; all geometry/transforms are real Three.js.
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){},fillText(){}})})}
for(const track of Object.values(courses)) for(const portrait of [true,false]) {
  test('menu kart and wheels clear the road: '+track.name+' '+(portrait?'portrait':'landscape'),()=>{
    const scene=new Scene(),pose=createKarts(scene)
    pose.customize({character:3,body:2,color:3})
    pose({body:{},car:{},state:{}}, track, 1, 0, true, portrait)
    const [chassis,...others]=scene.children
    const road=track.nearest(chassis.position.x,chassis.position.z)
    assert.ok(Math.abs(chassis.position.y-road.y-.549)<.003,
      'car center must be 0.549 m above road; got '+(chassis.position.y-road.y).toFixed(3))
    for(const wheel of others.slice(0,4)){
      const ground=track.nearest(wheel.position.x,wheel.position.z).y
      assert.ok(wheel.position.y-ground>.22,'wheel center must not be buried')
    }
  })
}
