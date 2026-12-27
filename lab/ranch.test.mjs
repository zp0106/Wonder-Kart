import test from 'node:test'
import assert from 'node:assert/strict'
import { track, bay, ranch } from './track.mjs'
import { createDriver, tuning } from './driving.mjs'
import { createRace } from './race.mjs'
import { assisted } from './pilot.mjs'

const round=n=>Math.round(100*n)/100
const dist=(a,b)=>Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z)

test('three connected courses have distinct main lines and legal ribbons',()=>{
  assert.equal(track.series,ranch.series)
  assert.notEqual(bay.series,ranch.series)
  const sizes=[]
  for(const t of [track,bay,ranch]) {
    let p=t.at(0), q=p, road=0, cut=0, height=0
    const n=Math.ceil(t.length*4)
    for(let i=1;i<=n;i++) {
      const s=i*t.length/n, a=t.at(s), b=t.at(s,a.pier??0)
      road+=dist(p,a)
      cut+=dist(q,b)
      height=Math.max(height,a.y)
      assert.ok(dist(p,a)<.27 && dist(q,b)<.34)
      assert.ok(dist(t.nearest(b.x,b.z),b)<1e-6)
      assert.ok(b.onShortcut || Math.abs(b.offset)<b.halfWidth)
      p=a;q=b
    }
    sizes.push(road)
    if(t.shortcut) assert.ok(cut<road-10)
    console.log(t.id,'main m',round(road),'best branch m',round(cut),'peak m',round(height))
  }
  assert.ok(sizes[2]>sizes[1] && sizes[1]>sizes[0])
  assert.ok(ranch.at(200,-10).surface==='dirt' && tuning.dirt.highSpeedGrip<tuning.road.highSpeedGrip)
})

test('grassland | ramp approach lane changes real speed and landing, super stays upright',()=>{
  function launch(offset,superTurbo=false) {
    const d=createDriver(track), k=d.state
    d.reset(302,offset)
    d.body.velocity.set(0,0,31.5)
    let air=false,landing=0,peak=0
    for(let i=0;i<350 && k.s<413;i++) {
      const c=k.s<356?{drive:true}:assisted(track,d,{},'child')
      d.step({...c,turbo:superTurbo && k.s<345,superTurbo})
      if(!k.grounded) air=true
      else if(air && !landing) landing=k.s
      assert.ok(!k.impact && !k.rescue && !k.grass)
      peak=Math.max(peak,k.speed)
    }
    assert.ok(k.s>=413 && landing>340 && landing<378 && k.grounded)
    return {kmh:round(peak*3.6),landing:round(landing)}
  }
  const normal=launch(0), right=launch(3.25), superBoost=launch(0,true)
  console.log('grass jump, normal, right lane, super',normal,right,superBoost)
  assert.ok(right.kmh>normal.kmh+10 && right.landing>normal.landing+1)
})

test('bay | boosted turn-in over the arch retains front-wheel steering and reaches the pier',()=>{
  const d=createDriver(bay), k=d.state
  let onPier=false
  for(let i=0;i<700 && k.s<245;i++) {
    const input=assisted(bay,d,{steer:k.s>=65 && k.s<74 ? -1 : 0},'child')
    const jet=k.s>65 && k.s<158
    d.step({...input,turbo:jet,superTurbo:jet})
    if(k.s>=70 && k.s<100) assert.ok(d.car.wheelInfos.slice(0,2).some(w=>w.isInContact))
    if(k.s>138 && k.s<154 && k.offset>8) onPier=true
    assert.ok(!k.impact && !k.rescue)
  }
  assert.ok(k.s>=245 && onPier)
  const wet=createDriver(bay), dry=createDriver(bay)
  for(const [d,lateral] of [[wet,3],[dry,-3]]) {
    d.reset(400,lateral)
    for(let i=0;i<55;i++) d.step({drive:true})
  }
  assert.equal(wet.state.surface,'wet')
  assert.ok(wet.state.speed<dry.state.speed && wet.car.wheelInfos[0].frictionSlip<dry.car.wheelInfos[0].frictionSlip)
  console.log('bay chicane entry, wet/dry kmh',round(wet.state.speed*3.6),round(dry.state.speed*3.6))
})

test('ranch | child free drive, left steering chooses the shortcut in lap 2, normal input completes three laps',()=>{
  const d=createDriver(ranch), k=d.state
  for(let i=0;i<140;i++) d.step(assisted(ranch,d,{},'child'))
  assert.ok(k.s>18 && k.speed>12)
  const race=createRace(ranch,d,{kind:'pure',opponents:0,mode:'child'})
  const routes=new Set(), times=[]
  for(let i=0;i<60*120 && !d.finished;i++) {
    const lap=race.me.score.completed
    race.tick({steer:lap===1 && k.s>=120 && k.s<129 ? 1 : 0})
    if(k.s>191 && k.s<200) routes.add(lap+' '+k.surface)
    if(race.me.score.completed>lap) times.push(round(race.elapsed))
    assert.ok(!k.impact && !k.rescue)
  }
  assert.deepEqual([...routes],['0 road','1 dirt','2 road'])
  assert.equal(race.me.score.completed,3)
  console.log('ranch road/cut/road cumulative s',times)
})

test('ranch | AI use of the cut and item play with independent human and AI standings',()=>{
  for(const kind of ['solo','team']){
    const d=createDriver(ranch)
    const race=createRace(ranch,d,{kind,opponents:1,difficulty:3,
      humans:[{name:'A',mode:'child'}],random:()=>.99})
    let pickup=false,aiCut=false
    const target=kind==='solo'?1:3
    for(let i=0;i<60*target*55 && race.rows.some(row=>row.score.completed<target);i++){
      race.tick()
      pickup ||= race.me.slots.some(Boolean)
      const ai=race.rows[1].driver.state
      aiCut ||= ai.s>189 && ai.s<205 && ai.surface==='dirt'
    }
    console.log('ranch',kind,'laps',race.rows.map(r=>r.score.completed),'simulation s',round(race.elapsed),'ai cut',aiCut)
    assert.ok(pickup && aiCut)
    assert.ok(race.rows.every(r=>r.score.completed>=target))
    if(kind==='team') assert.ok(race.phase==='done' && race.winner===race.order[0])
  }
})
