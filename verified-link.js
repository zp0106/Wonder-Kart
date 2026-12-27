// A verified PeerJS DataConnection stays owned by the lightweight parent page.
// Only game messages are queued while the game loads; no second negotiation.
export function createVerifiedLink(c,{rtt=null,route='direct'}={}){
 if(!c?.open)throw Error('Unverified data channel')
 let message,closed=false,reason='',pending=[]
 const closeListeners=new Set()
 function ended(why='link-lost'){
  if(closed)return;closed=true;reason=why
  pending=[]
  for(const fn of closeListeners)fn(reason)
  closeListeners.clear()
 }
 c.on('data',d=>{
  if(closed||!d)return
  if(d.kind==='game-close'){ended(typeof d.reason==='string'?d.reason:'link-lost');c.close();return}
  if(d.kind!=='game'||typeof d.text!=='string'||d.text.length>64000)return
  if(message)message(d.text)
  else if(pending.length<64)pending.push(d.text)
  else{ended('queue-overflow');c.close()}
 })
 c.on('close',()=>ended());c.on('error',()=>{ended();c.close()})
 return {get open(){return !closed&&c.open},get bufferedAmount(){return c.dataChannel?.bufferedAmount||0},rtt,route,
  send(text){if(!closed&&c.open&&typeof text==='string')c.send({kind:'game',text})},
  onMessage(fn){message=fn;const queued=pending;pending=[];for(const text of queued)if(!closed)fn(text);return()=>{if(message===fn)message=null}},
  onClose(fn){if(closed)fn(reason);else closeListeners.add(fn);return()=>closeListeners.delete(fn)},
  close(why='link-lost'){if(closed)return;if(c.open)try{c.send({kind:'game-close',reason:why})}catch{};ended(why);setTimeout(()=>c.close(),80)}
 }
}
