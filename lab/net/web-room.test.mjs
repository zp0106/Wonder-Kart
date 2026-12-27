import assert from 'node:assert/strict'
import {test} from 'node:test'
import {raceRooms} from './grand-prix.mjs'
function endpoint(){
 const handlers=new Map(),sent=[]
 return {readyState:1,bufferedAmount:0,sent,on(e,fn){handlers.set(e,fn);return this},send(t){sent.push(JSON.parse(t))},receive(m){handlers.get('message')(JSON.stringify(m),false)},close(){this.readyState=3;handlers.get('close')?.()},terminate(){this.close()}}
}
test('browser room uses the exact six-digit registered invite code',()=>{
 const hub=raceRooms({roomCode:'037192',fixedOwner:true})
 const a=endpoint(),b=endpoint()
 try{
 hub.connect(a);a.receive({type:'create',info:{name:'手机'},settings:{track:'meadow',kind:'pure',ai:0,difficulty:'mixed'}})
 assert.equal(a.sent[0].code,'037192')
 hub.connect(b);b.receive({type:'join',code:'037192',info:{name:'平板'}})
 assert.equal(b.sent[0].code,'037192')
 assert.equal(b.sent.at(-1).roster.length,2)
 a.receive({type:'heartbeat',hidden:true,version:0})
 assert.equal(b.sent.at(-1).roster.find(p=>p.host).id,a.sent[0].id)
 }finally{a.close();b.close();hub.dispose()}
})
