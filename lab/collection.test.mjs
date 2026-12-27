import test from 'node:test'
import assert from 'node:assert/strict'
import {collection,prices,prize,saveKey,owns} from './collection.mjs'

function storage() {
  const data=new Map()
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
}
function finish(place=1,team=false) {
  const order=Array.from({length:8},(_,i)=>({team:team?i%2:null,score:{time:70+i,completed:3}}))
  return {order,rows:order,me:order[place-1],winner:order[0],kind:team?'team':'pure'}
}
const config={difficulty:'2'}

test('All five rates, mixed, human-only, team victory and non-finishes',()=>{
  const solo=finish()
  for(const [difficulty,amount] of [70,85,100,130,160].entries()) {
    assert.equal(prize(solo,{difficulty:String(difficulty)}),amount)
    assert.equal(prize(finish(7,true),{difficulty}),amount)
  }
  assert.equal(prize(solo,{difficulty:'mixed'}),100)
  assert.equal(prize(solo,{difficulty:'4',humans:solo.rows}),100)
  assert.equal(prize(finish(2,true),config),35)
  assert.equal(prize(finish(8),config),10)
  assert.equal(prize(null,null),0)
  assert.equal(prize({...solo,rows:[solo.me]},config),0)
  assert.equal(prize({...solo,winner:null},config),0)
  for(const score of [{time:null,completed:3},{time:65,completed:2}]) {
    assert.equal(prize({...solo,me:{score}},config),0)
  }
  solo.me.retired=true
  assert.equal(prize(solo,config),0)
})

test('Persistent receipt across reload, concurrent tabs, no free coins on rematch',async()=>{
  const db=storage(),a=collection(db),b=collection(db)
  const pay=wallet=>wallet.settle('round-a',finish(),config)
  const results=await Promise.all([pay(a),pay(b)])
  assert.deepEqual(results.map(r=>r.amount),[100,0])
  const reload=collection(db)
  assert.equal((await pay(reload)).duplicate,true)
  assert.equal(reload.state.coins,100)
  await reload.settle('round-b',null,null)
  assert.equal(reload.state.coins,100)
  await reload.settle('round-b',finish(3,true),config)
  assert.equal(reload.state.coins,200)
})

test('Migration, ownership, prices, equipment, all cosmetics, double buy and insufficient funds',async()=>{
  const db=storage()
  db.setItem('wonder-kart.garage',JSON.stringify({body:2,color:5,character:3}))
  const w=collection(db)
  assert.deepEqual(w.state.look,{body:2,character:3,color:5,skin:0,outfit:0})
  assert.deepEqual(prices.body,[0,0,0,1000,1800,3500,6000,9000,15000,2500,6500,4200,10500,5400,12500,4900,13500])
  assert.deepEqual(prices.character,[0,0,0,0,500,800,1200,1800,800,1200,1000,1500,1300,1700,1200,1600])
  assert.deepEqual(prices.outfit,[0,300,500,800,1200,600,900,800,1100,900,1200,850,1250])
  assert.deepEqual(prices.skin,[0,500,800,1500,2500,900,1600,1300,2000,1400,2100,1500,2200])
  for(const [k,i] of [['body',17],['color',6],['body',3.1],['valueOf',0],['outfit',1]]) {
    assert.ok((await w.select(k,i,true)).error)
  }
  assert.equal(w.state.owned.length,0)
  const total=Object.values(prices).flat().reduce((s,n)=>s+n)
  for(let i=0;i<total/100;i++) await w.settle('race'+i,finish(),config)
  for(const [key,list] of Object.entries(prices)) for(const [i,cost] of list.entries()) {
    const start=w.state.coins
    const oldLook={...w.state.look}
    if(cost) assert.ok((await w.select(key,i)).error)
    assert.ok((await w.select(key,i,true)).purchased)
    assert.ok((await w.select(key,i,true)).purchased)
    assert.equal(w.state.coins,start-cost)
    assert.deepEqual(w.state.look,oldLook)
    assert.ok((await w.select(key,i)).equipped)
    const loaded=collection(db)
    assert.ok(owns(loaded.state,key,i))
    assert.equal(loaded.state.look[key],i)
    if(key==='outfit' && i) assert.equal(loaded.state.look.character,[0,1,3,2,8,9,10,11,12,13,14,15][i-1])
  }
  assert.equal(w.state.coins,Math.ceil(total/100)*100-total)
  assert.equal(w.state.owned.length,56)
  for(let i=0;i<17;i++) {
    await w.select('body',i)
    assert.equal(w.state.look.skin,12)
    assert.equal(w.state.look.outfit,12)
  }
  await w.select('character',7)
  assert.equal(w.state.look.outfit,0)
  assert.equal(w.state.look.skin,12)
})

test('Write error or unreadable wallet does not commit a debit or replace the save',async()=>{
  const db=storage(),w=collection(db)
  for(let i=0;i<3;i++) await w.settle('r'+i,finish(),config)
  const fail=collection({...db,setItem(){throw Error('quota')}})
  assert.ok((await fail.select('outfit',1,true)).error)
  assert.equal(fail.state.coins,300)
  assert.equal(collection(db).state.owned.length,0)
  db.setItem(saveKey,'broken')
  assert.ok((await collection(db).settle('r4',finish(),config)).error)
  assert.equal(db.getItem(saveKey),'broken')
})

import {wishList} from './wish.mjs'
test('心愿独立于旧档，结算进度不扣款、不换装',async()=>{
  const db=storage()
  const look={character:8,body:9,skin:5,color:4,outfit:5}
  const old=JSON.stringify({coins:6400,look,paid:['old'],owned:['body:9','character:8','skin:5','outfit:5']})
  db.setItem(saveKey,old)
  const wallet=collection(db)
  for(const key of ['character','skin','outfit','body']){
    wishList(db).save({key,i:key==='body'?10:key==='character'?9:6})
    assert.equal(wishList(db).read(wallet.state).key,key)
  }
  assert.equal(wishList(db).read(wallet.state).short,100)
  assert.equal(db.getItem(saveKey),old)
  await wallet.settle('new',finish(),config)
  await wallet.settle('new',finish(),config)
  assert.equal(wallet.state.coins,6500)
  assert.deepEqual(wallet.state.paid,['old','new'])
  assert.equal(wishList(db).read(wallet.state).short,0)
  assert.ok(!owns(wallet.state,'body',10))
  await wallet.select('body',10,true)
  assert.equal(wishList(db).read(wallet.state),null)
  assert.deepEqual(collection(db).state.look,look)
  assert.equal(collection(db).state.coins,0)
})
