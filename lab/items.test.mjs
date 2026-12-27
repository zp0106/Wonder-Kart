import test from 'node:test'
import assert from 'node:assert/strict'
import { itemRules,rollItem } from './items.mjs'
import { createRace } from './race.mjs'
import { track } from './track.mjs'
import { createDriver,tuning } from './driving.mjs'

function setup(kind='team',opponents=3,seed=234,mode='child') {
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const events=[]
  const race=createRace(track,createDriver(track),{kind,opponents,mode,difficulty:'mixed',random,
    onEvent:(...event)=>events.push(event)})
  const {rows,items}=race
  return {race,rows,items,events}
}

// Fixtures isolate contact geometry and timing. The full races below use only actual pickups.
function fixture(kind='team') {
  const {race,items,events,rows}=setup(kind)
  race.phase='racing'
  for(const r of rows) r.pilot=null
  function place(i,s,offset=0) {
    rows[i].driver.reset(s,offset)
    rows[i].score.distance=s-track.arch
  }
  function step(n=1) {for(let i=0;i<n;i++) items.step(tuning.dt)}
  const [me,enemy,ally,other]=rows
  function fire(type) {
    me.slots[me.selected]=type
    assert.ok(items.use())
  }
  return {race,items,me,enemy,ally,other,place,fire,step,events}
}
test('item pools interpolate by rank and exclude team shields outside teams',()=>{
  function sample(rank,team) {
    const result={}
    for(let i=0;i<10000;i++) {
      const key=rollItem(rank,team,()=>i/10000)
      result[key]=(result[key]||0)+1
    }
    return result
  }
  for(const team of [false,true]) {
    const first=sample(0,team), last=sample(1,team)
    assert.equal(!!first.team,team)
    assert.equal(!!last.team,team)
    assert.ok(first.shield>last.shield && first.banana>last.banana)
    const middle=sample(.5,team)
    assert.ok(Object.keys(first).every(k=>["shield","banana","team"].includes(k)))
    assert.ok(middle.rocket>last.rocket && middle.cloud>last.cloud && last.boost>middle.boost && last.super>middle.super)
  }
})
test('equal grids 1v1 through 4v4, isolated pure mode, no pre-start items',()=>{
  for(let n=1;n<=4;n++) {
    const {rows,items}=setup('team',2*n-1)
    assert.equal(rows.filter(r=>r.team==='red').length,n)
    assert.equal(rows.filter(r=>r.team==='blue').length,n)
    assert.ok(rows.every(r=>r.slots.every(v=>!v)))
    items.swap()
    assert.equal(rows[0].selected,0)
    assert.equal(items.use(),false)
  }
  assert.throws(()=>setup('team',2))
  assert.throws(()=>setup('solo',0))
  assert.equal(setup('pure',0).items,undefined)
})
test('two slots, independent consumption and refresh, full slots spare boxes for rivals',()=>{
  const {items,me,enemy,place,step}=fixture()
  const [first,second,third]=track.boxRows
  const center=s=>items.boxes.find(b=>b.s===s && !b.offset)
  place(0,first);step()
  const before=me.slots[0]
  assert.ok(before && center(first).cooldown>0)
  assert.equal(items.boxes.filter(b=>b.cooldown>0).length,1)
  place(1,first);step()
  assert.deepEqual(enemy.slots,[null,null])
  place(0,second);step()
  assert.ok(me.slots.every(Boolean))
  const full=me.slots.slice()
  place(0,third);step()
  assert.deepEqual(me.slots,full)
  assert.equal(center(third).cooldown,0)
  place(1,third);step()
  assert.ok(enemy.slots[0])
  items.swap()
  assert.equal(me.selected,1)
  assert.ok(items.use())
  assert.deepEqual(me.slots,[before,null])
  assert.equal(me.selected,0)
  place(1,10);place(0,10);step(155)
  assert.equal(center(first).cooldown,0)
  place(0,first);step()
  assert.equal(me.slots[0],before)
  assert.ok(me.slots[1])
})
test('tracking follows an enemy across the seam, skips allies, shield absorbs exactly one hit',()=>{
  const {items,enemy,ally,place,fire,step,events}=fixture()
  place(0,track.length-6)
  place(2,track.length-4)
  place(1,track.length+9)
  enemy.shield=2
  fire('rocket')
  assert.equal(items.objects[0].target,enemy)
  assert.ok(events.some(e=>e[1]==='warning' && e[0]===enemy.id))
  enemy.shield=0
  step(96)
  assert.equal(enemy.hit,0)
  enemy.shield=2 // The defender can still react 1.6 s after lock-on.
  step(10)
  assert.equal(enemy.shield,0)
  assert.equal(enemy.hit,0)
  assert.ok(events.some(e=>e[1]==='block'))
  fire('rocket');step(105)
  assert.ok(enemy.hit>0)
  assert.equal(ally.hit,0)
  place(0,30); place(1,20);fire('rocket')
  assert.equal(items.objects.find(o=>o.type==='rocket').target,enemy)
  step(110)
  place(0,220);place(1,120);fire('rocket')
  assert.equal(items.objects.find(o=>o.type==='rocket').target,null)
  step(60)
  assert.ok(!items.objects.some(o=>o.type==='rocket'))
})
test('water is an area hit with partial friendly fire. Banana hits an ally and induces a skid',()=>{
  const {items,me,enemy,ally,other,place,fire,step}=fixture()
  place(0,110);place(1,119);place(2,119,3);place(3,150)
  fire('water')
  for(let i=0;i<90 && !enemy.hit;i++) step()
  console.log('impact duration enemy, ally',enemy.hit,ally.hit)
  assert.ok(enemy.hit>0 && ally.hit===enemy.hit*itemRules.water.friendly)
  assert.equal(me.hit+other.hit,0)
  assert.ok(items.objects.some(o=>o.type==='splash'))
  step(90)
  place(2,107.5)
  fire('banana');step()
  assert.equal(ally.hit,0)
  step(52)
  assert.ok(ally.hit && items.apply(ally,{}).slide)
  assert.ok(!items.objects.some(o=>o.type==='banana'))
  step(Math.ceil(itemRules.banana.hit/tuning.dt))
  assert.equal(ally.hit,0)
})
test('team protection includes allies only, personal protection expires, booster changes speed temporarily',()=>{
  const {me,ally,enemy,place,fire,items,step}=fixture()
  fire('team')
  assert.ok(me.shield && ally.shield && ally.teamShield)
  assert.equal(enemy.shield,0)
  step(310)
  assert.equal(ally.shield,0)
  fire('shield')
  assert.ok(me.shield && !ally.shield)
  place(0,20)
  const v=me.driver.body.velocity
  v.z=-31
  me.driver.state.speed=31
  fire('boost')
  for(let i=0;i<45;i++) {
    me.driver.step(items.apply(me,{drive:true}))
    step()
  }
  assert.ok(me.driver.state.speed>tuning.limit)
  console.log('accelerator km/h after .75s',me.driver.state.speed*3.6)
  step(400)
  assert.equal(me.boost+me.shield,0)
  assert.ok(!items.apply(me,{}).turbo)
})
test('three-lap 4v4: independent inventories, attacks, teammates, locked winner and all eight finishes',()=>{
  const {race,rows,events,items}=setup('team',7)
  let winner,playerAt,remaining,afterWinner=0
  for(let i=0;i<60*125 && race.phase!=='done';i++){
    race.tick()
    if(i%60===0) items.use()
    if(race.winner) {
      winner??=race.winner
      assert.equal(race.winner,winner)
      afterWinner++
    }
    if(!playerAt && rows[0].driver.finished) {
      playerAt=race.elapsed
      remaining=rows.filter(r=>!r.driver.finished).length
    }
  }
  assert.equal(race.phase,'done')
  assert.equal(race.order[0],winner)
  assert.ok(remaining>0 && afterWinner>60 && race.elapsed>playerAt)
  for(const r of rows) {
    const inventory=[]
    for(const [id,event,item] of events) if(id===r.id) {
      if(event==='pickup') {
        inventory.push(item)
        assert.ok(inventory.length<=2)
      } else if(event==='use') {
        const index=inventory.indexOf(item)
        assert.ok(index>=0)
        inventory.splice(index,1)
      }
    }
    assert.deepEqual(inventory.sort(),r.slots.filter(Boolean).sort())
    assert.equal(r.score.completed,3)
  }
  const usage=rows.map(r=>events.filter(e=>e[0]===r.id && e[1]==='use').length)
  const actions=events.filter(e=>e[1]==='use')
  console.log('winner',winner.id,winner.team,'player at',playerAt,'then remaining',remaining,'all finished at',race.elapsed,
    'uses by car',usage,'hits',events.filter(e=>e[1]==='hit').length,'blocks',events.filter(e=>e[1]==='block').length)
  assert.ok(usage.every(Boolean))
  assert.ok(events.some(e=>e[1]==='protect' && e[3]>0))
  const usedByAI=[...new Set(actions.filter(e=>e[0]!==0).map(e=>e[2]))].sort()
  console.log('AI used from collected boxes',usedByAI)
  assert.deepEqual(usedByAI,Object.keys(itemRules).filter(k=>itemRules[k].weights).sort())
})
test('solo three laps: an AI can lock the win before the player and no team-only drop appears',()=>{
  const {race,events,rows}=setup('solo',1)
  let first
  for(let i=0;i<60*140 && race.phase!=='done';i++) {
    race.tick({brake:i<60*57})
    if(race.winner) first??=race.winner
  }
  console.log('solo finish order',race.order.map(r=>[r.name,r.score.time]))
  assert.equal(first,rows[1])
  assert.equal(first,race.winner)
  assert.equal(race.rank,2)
  assert.ok(rows.every(r=>r.score.completed===3 && !r.team))
  assert.ok(!events.some(e=>e[2]==='team'))
})

test('blue AI wins 1v1, the red player keeps racing and cannot change the winner',()=>{
  const {race,rows}=setup('team',1)
  for(let i=0;i<60*135 && race.phase!=='done';i++){
    race.tick({brake:i<60*48})
    if(race.winner && !rows[0].driver.finished) {
      assert.equal(race.phase,'racing')
      assert.equal(race.winner.team,'blue')
    }
  }
  assert.ok(rows.every(r=>r.driver.finished))
  assert.equal(race.winner,rows[1])
  assert.equal(race.winner.team,'blue')
  assert.ok(rows[1].score.time<rows[0].score.time)
  console.log('1v1, blue AI and red player finish times',rows[1].score.time,rows[0].score.time)
})

test('the six offensive items respect warning, shield and team rules',()=>{
  for(const type of ['ice','cloud','tornado','rocket','water','banana']) {
    const {enemy,ally,place,fire,step,events,items}=fixture()
    place(0,100)
    place(1,type==='banana'?97.5:109)
    place(2,125)
    place(3,35)
    fire(type)
    const duration=itemRules[type].flight||itemRules[type].arm
    step(Math.floor((duration-.1)/tuning.dt))
    assert.equal(enemy.hit,0,type)
    assert.equal(events.filter(([id,event,key])=>id===1 && key===type && event==='warning').length,1,type)
    enemy.slots[0]='shield'
    assert.ok(items.use(enemy.id),type)
    step(10)
    assert.equal(enemy.hit,0,type)
    assert.equal(enemy.shield,0,type)
    assert.equal(ally.hit,0,type)
    assert.ok(items.objects.some(o=>o.type==='shieldBreak'),type)
    assert.ok(events.some(([id,event,key,owner])=>id===1 && key===type && event==='block' && owner===0),type)
  }
})

test('tornado splash spins neighbours at half strength for allies; team shield breaks once',()=>{
  const {enemy,ally,other,place,fire,step,items}=fixture()
  place(0,125);place(1,147);place(2,148,2);place(3,161)
  fire('tornado')
  step(105)
  assert.equal(enemy.hitType,'tornado')
  assert.equal(ally.hit,enemy.hit*.5)
  assert.equal(Math.abs(ally.slip),Math.abs(enemy.slip)*.5)
  assert.ok(items.apply(enemy,{}).slide)
  assert.equal(other.hit,0)
  step(90)
  fire('team')
  fire('tornado')
  step(105)
  assert.equal(ally.hit,0)
  assert.equal(ally.shield,0)
  assert.ok(items.objects.some(o=>o.type==='teamBreak'))
})

test('cloud blocks drift of leading opponent, ice briefly limits steering of a closer opponent',()=>{
  const {race,enemy,ally,other,place,fire,step,items}=fixture()
  place(0,101);place(1,148);place(2,183);place(3,165)
  race.order.sort((a,b)=>b.score.distance-a.score.distance)
  fire('cloud');fire('ice')
  assert.equal(items.objects.find(o=>o.type==='cloud').target,other)
  assert.equal(items.objects.find(o=>o.type==='ice').target,enemy)
  step(118)
  assert.equal(ally.hit,0)
  assert.equal(enemy.hitType,'ice')
  assert.equal(other.hitType,'cloud')
  const command={drive:true,steer:1,drift:true}
  const cold=items.apply(enemy,command)
  assert.equal(cold.drive,false)
  assert.ok(cold.steer>0 && cold.steer<1)
  step(Math.ceil(itemRules.ice.hit/tuning.dt))
  assert.equal(items.apply(enemy,command),command)
  assert.equal(items.apply(other,command).drive,true)
  assert.equal(items.apply(other,command).drift,false)
  step(Math.ceil(itemRules.cloud.hit/tuning.dt))
  assert.equal(items.apply(other,command),command)
})

test('stationary water landing can be escaped, absent and retired cars neither collect nor attract attacks',()=>{
  const {enemy,other,place,fire,step,items}=fixture()
  place(0,98);place(1,106);place(2,125);place(3,141)
  fire('water')
  step(8)
  assert.ok(items.objects.some(o=>o.type==='landing' && o.s===106))
  place(1,118)
  step(70)
  assert.equal(enemy.hit,0)
  enemy.absent=true
  other.retired=true
  place(1,track.boxRows[1]);place(3,track.boxRows[1],2.4)
  step()
  assert.deepEqual(enemy.slots,[null,null])
  assert.deepEqual(other.slots,[null,null])
  fire('ice')
  assert.equal(items.objects.find(o=>o.type==='ice').target,null)
})

test('super reserves longer thrust, then resumes remaining normal boost without erasing it',()=>{
  const {me,place,fire,step,items}=fixture()
  place(0,20)
  fire('boost');fire('super')
  const standard=createDriver(track)
  standard.reset(20)
  for(const driver of [me.driver,standard]) {
    driver.body.velocity.z=-31
    driver.state.speed=31
  }
  assert.ok(items.apply(me,{}).superTurbo)
  for(let i=0;i<45;i++) {
    me.driver.step(items.apply(me,{drive:true}))
    standard.step({drive:true,turbo:true})
    step()
  }
  console.log('normal / super km/h after .75s',standard.state.speed*3.6,me.driver.state.speed*3.6)
  assert.ok(me.driver.state.speed>standard.state.speed && standard.state.speed>tuning.limit)
  step(Math.ceil(itemRules.super.life/tuning.dt)-44)
  assert.ok(items.apply(me,{}).turbo)
  assert.ok(!items.apply(me,{}).superTurbo)
  step(Math.ceil(itemRules.boost.life/tuning.dt))
  assert.ok(!items.apply(me,{}).turbo)
})
