import {test} from 'node:test'
import assert from 'node:assert/strict'
import {track,bay} from './track.mjs'
import {createDriver} from './driving.mjs'
import {createRace,nitroSpec} from './race.mjs'
import {snapshot,receiveFrame,smooth} from './sync.mjs'

test('pure racing banks drift independently of short boosts and allows consecutive releases',()=>{
  const driver=createDriver(track)
  const race=createRace(track,driver,{opponents:0,kind:'pure',mode:'child'})
  let short=0,chargeDuringBurn=0,spent=0,peak=0
  assert.ok(!race.nitro())
  for(let i=0;i<60*36 && spent<3;i++){
    const before=race.me.nitro
    race.tick()
    if(i===300) assert.equal(race.me.nitro,0)
    if(driver.state.boost>0) short++
    if(driver.state.burn>0 && race.me.nitro>before) chargeDuringBurn++
    if(race.me.nitro>=1) {
      const boost=driver.state.boost
      assert.ok(race.nitro())
      assert.equal(boost,driver.state.boost)
      assert.ok(driver.state.burn>=nitroSpec.duration)
      assert.ok(!race.nitro())
      spent++
    }
    if(driver.state.burn>0) peak=Math.max(peak,driver.state.speed*3.6)
  }
  console.log('nitro uses',spent,'short boost steps',short,'charge during nitro',chargeDuringBurn,'peak km/h',peak)
  assert.ok(spent>=2 && short && chargeDuringBurn && peak>118)
})

test('replicas retain official standings, exact clocks and independent slots on both tracks',()=>{
  const humans=[{name:'A',mode:'expert'},{name:'B',mode:'child'}]
  for(const route of [track,bay]) for(const kind of ['pure','solo','team']){
    const options={humans,opponents:1,kind}
    const host=createRace(route,createDriver(route),options)
    const guest=createRace(route,createDriver(route),{...options,self:1})
    for(let i=0;i<440;i++) host.tick()
    const frame=JSON.parse(JSON.stringify(snapshot(host)))
    assert.ok(receiveFrame(guest,frame,20))
    smooth(guest,35,.015)
    assert.equal(guest.rank,host.order.indexOf(host.rows[1])+1)
    assert.ok(guest.me.score.distance>host.me.score.distance+30)
    assert.deepEqual(guest.order.map(r=>r.id),frame.order)
    if(kind!=='pure') {
      assert.ok(!host.nitro())
      assert.ok(guest.me.slots.some(Boolean))
      assert.deepEqual(guest.me.slots,host.rows[1].slots)
      host.items.swap(1)
      assert.equal(host.rows[1].selected,1)
      assert.equal(host.me.selected,0)
      assert.ok(host.items.boxes.some((b,i)=>b.cooldown && guest.items.boxes[i].cooldown))
    }
    assert.ok(!receiveFrame(guest,{...frame,elapsed:0},100))
  }
})

test('eight human grid on the bay fits a family frame, including recent effects',()=>{
  const humans=Array.from({length:8},(_,id)=>({
    name:'海湾车手'+id,id,mode:'child',look:{character:id%4,body:id%3,color:id%6}
  }))
  const match={track:'bay',humans,opponents:7,kind:'team',round:crypto.randomUUID(),ai:0,difficulty:'mixed'}
  const sounds=[]
  const host=createRace(bay,createDriver(bay),{...match,onEvent:(...args)=>{
    sounds.push([sounds.length+1,host.elapsed,...args])
  }})
  for(let i=0;i<420;i++) host.tick()
  const last=sounds.length
  assert.ok(last>0)
  const data={phase:'race',match,frame:snapshot(host),echoes:humans.map(()=>1234567),
    sounds:Array.from({length:20},(_,i)=>sounds[i%last])}
  const packet=JSON.stringify({type:'data',data})
  console.log('8 seats, 20 recent cues, sample bytes',Buffer.byteLength(packet))
  assert.ok(Buffer.byteLength(JSON.stringify(data))<=24576)
  const guest=createRace(bay,createDriver(bay),{...match,self:7})
  assert.ok(receiveFrame(guest,JSON.parse(packet).data.frame,0))
  assert.equal(guest.me.team,'blue')
  assert.equal(guest.me.driver.look.character,3)
  assert.deepEqual(guest.order.map(r=>r.id),host.order.map(r=>r.id))
  assert.deepEqual(guest.rows.map(r=>r.slots),host.rows.map(r=>r.slots))
})
