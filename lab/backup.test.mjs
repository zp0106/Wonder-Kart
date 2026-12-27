import {test} from 'node:test'
import assert from 'node:assert/strict'
import {capture,restore,validate} from './backup.mjs'
import {saveKey,collection} from './collection.mjs'
import {wishKey} from './wish.mjs'
const wallet={coins:16000,owned:['body:10','character:9','outfit:6','skin:6'],look:{body:10,character:9,outfit:6,skin:6,color:3},paid:['race1']}
function memory(){
 const data=new Map([[saveKey,JSON.stringify(wallet)],[wishKey,'{"key":"body","i":12}'],['wonder-kart.orientation','portrait'],['wonder-kart.settings.v1','{"volume":35,"mute":true}']])
 return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
}
test('V0.9 raw and V1.0 export restore with confirmation, rollback and receipt union',async()=>{
 const db=memory(),raw=JSON.stringify(capture(db))
 assert.deepEqual(validate(wallet).wallet,wallet)
 const w=collection(db)
 await w.select('body',12,true)
 assert.equal(w.state.coins,5500)
 assert.equal(w.state.look.body,10)
 assert.throws(()=>restore(db,wallet,raw))
 const before=JSON.stringify(capture(db))
 restore(db,{...wallet,paid:[]},before)
 assert.deepEqual(collection(db).state,wallet)
 const saved=JSON.parse(db.getItem('wonder-kart.undo.v1'))
 restore(db,saved,JSON.stringify(capture(db)))
 assert.equal(JSON.stringify(capture(db)),before)
 for(let i=0;i<2;i++)restore(db,JSON.parse(raw),JSON.stringify(capture(db)))
 assert.equal(JSON.stringify(capture(db)),raw)
})
test('reject damaged, unknown, stale and partial quota writes',()=>{
 const db=memory(),before=JSON.stringify(capture(db)),base=JSON.parse(before)
 for(const f of [null,{...base,version:2},{...wallet,coins:-1},{...wallet,paid:[1]},{...wallet,owned:[]},{...base,wish:{key:'body',i:13}},{...base,settings:{volume:102}}]){
  assert.throws(()=>restore(db,f,before))
  assert.equal(JSON.stringify(capture(db)),before)
 }
 let fail=true
 assert.throws(()=>restore({...db,setItem(k,v){if(k===saveKey&&fail){fail=false;throw Error('quota')}db.setItem(k,v)}},wallet,before))
 assert.equal(JSON.stringify(capture(db)),before)
})
