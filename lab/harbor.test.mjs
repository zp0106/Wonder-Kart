import test from 'node:test'
import assert from 'node:assert/strict'
import { courses, series } from './courses.mjs'
import { createDriver } from './driving.mjs'
import { createRace } from './race.mjs'
import { assisted } from './pilot.mjs'

const {bay,harbor}=courses
const round=n=>Math.round(100*n)/100
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

test('海港码头 | 同一海岸，独立宽窄变化、连续弯和回头弯近道',()=>{
  assert.equal(harbor.series,bay.series)
  assert.equal(series[harbor.series].music,'coast')
  for(const t of [bay,harbor]) {
    let wide=0,narrow=Infinity,main=0,pass=0,last=t.at(0),fork=last
    const count=Math.ceil(t.length*4)
    for(let i=1;i<=count;i++) {
      const s=t.length*i/count,p=t.at(s),q=t.at(s,p.pier??0)
      main+=distance(p,last)
      pass+=distance(q,fork)
      assert.ok(distance(q,fork)<.35 && distance(q,t.nearest(q.x,q.z))<1e-6)
      assert.ok(q.onShortcut || Math.abs(q.offset)<q.halfWidth)
      last=p; fork=q
      wide=Math.max(wide,2*p.halfWidth)
      narrow=Math.min(narrow,2*p.halfWidth)
    }
    const turns=t.legs.filter((leg,i)=>i && leg.k*t.legs[i-1].k<0).length
    console.log(t.id,{main:round(main),pass:round(pass),narrow:round(narrow),wide:round(wide),turns})
    if(t===harbor) assert.ok(wide-narrow>8 && main-pass>15 && turns>=3)
    else assert.ok(wide-narrow<3)
  }
})

test('海港码头 | 儿童自由驾驶、三圈纯竞速，点右转抄近道可正常通过计时门',()=>{
  const d=createDriver(harbor),k=d.state
  for(let i=0;i<150;i++) d.step(assisted(harbor,d,{},'child'))
  assert.ok(k.s>18 && k.speed>12)
  const race=createRace(harbor,d,{kind:'pure',opponents:0,mode:'child'})
  const lines=new Map(),splits=[]
  let entry=0
  for(let i=0;i<60*121 && !d.finished;i++){
    const lap=race.me.score.completed
    const steer=lap===1 && k.s>=536 && k.s<545 ? -1 : 0
    const s=k.s
    race.tick({steer})
    if(s<535 && k.s>=535) entry=race.elapsed
    if(k.s>=625 && k.s<650) lines.set(lap,k.offset>8?'inside':'main')
    if(s<728 && k.s>=728) splits.push(round(race.elapsed-entry))
    assert.ok(!k.impact && !k.rescue && !k.grass,JSON.stringify(k))
  }
  console.log('harbor three laps s',round(race.elapsed),'main / inside / main s',splits)
  assert.deepEqual([...lines.values()],['main','inside','main'])
  assert.equal(race.me.score.completed,3)
  assert.ok(splits[1]<splits[0] && splits[1]<splits[2])
})

test('海港码头 | 个人、团队道具赛，房间赛制中 AI 与儿童驾驶均能拾取并完赛',()=>{
  for(const kind of ['solo','team']) {
    const d=createDriver(harbor)
    const race=createRace(harbor,d,{kind,opponents:1,difficulty:3,
      humans:[{name:'A',mode:'child'}],random:()=>.99})
    const collected=new Set()
    let aiCut=false
    for(let i=0;i<60*150 && race.phase!=='done';i++){
      race.tick()
      for(const r of race.rows) if(r.slots.some(Boolean)) collected.add(r.id)
      const ai=race.rows[1].driver.state
      aiCut ||= ai.s>625 && ai.s<650 && ai.offset>8 && !ai.grass
    }
    console.log('harbor',kind,'finish s',race.rows.map(r=>round(r.score.time)),'ai cut',aiCut)
    assert.equal(collected.size,2)
    assert.ok(aiCut && race.phase==='done' && race.winner===race.order[0])
    assert.ok(race.rows.every(r=>r.score.completed===3))
  }
})

test('海港码头 | 星辰王座儿童辅助穿过窄栈桥及内线，三圈无卡死',()=>{
  const d=createDriver(harbor),k=d.state
  const race=createRace(harbor,d,{kind:'pure',opponents:0,mode:'child',look:{body:8}})
  assert.equal(d.limit,138/3.6)
  let recoveries=0,inside=0,contacts=0,peak=0
  for(let i=0;i<60*102 && !d.finished;i++) {
    const lap=race.me.score.completed
    race.tick({steer:lap===1 && k.s>=536 && k.s<545 ? -1 : 0})
    if(lap===1 && k.s>624 && k.s<646 && k.offset>8 && !k.grass) inside++
    if(k.rescue) recoveries++
    if(k.impact) contacts++
    peak=Math.max(peak,k.speed)
  }
  console.log('harbor flagship child s',round(race.elapsed),'peak km/h with mini boost',round(peak*3.6),{recoveries,contacts})
  assert.ok(inside>0 && d.finished && !recoveries)
})
