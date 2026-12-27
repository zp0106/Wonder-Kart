// Adapter from an already verified parent-page link to the existing race engine.
import {raceRooms} from './grand-prix.mjs'
import {validCode} from './core.mjs'
export {createVerifiedLink} from './verified-link.mjs'
const soon=fn=>queueMicrotask(fn)
function serverEndpoint(send,close,buffered=()=>0){
 const handlers=new Map()
 return {readyState:1,get bufferedAmount(){return buffered()},on(event,fn){handlers.set(event,fn);return this},
  send(text){if(this.readyState===1)send(text)},
  receive(text){if(this.readyState===1)handlers.get('message')?.(text,typeof text!=='string')},
  closed(){if(this.readyState===3)return;this.readyState=3;handlers.get('close')?.()},
  close(code,reason){if(this.readyState===3)return;this.closed();close(reason||'')},
  terminate(){this.close(1008,'rate')}
 }
}
export function createPairedSocket(session,type,room){
 const hosting=type==='create',link=session?.guestLink
 if(!session||!validCode(session.room)||hosting!==session.hosting||
   (!hosting&&(room!==session.room||!link?.open))||hosting&&typeof session.subscribe!=='function')throw Error('No verified link')
 let done=false,hub,local,unsubscribe,offData,offClose
 const links=new Map()
 const socket={readyState:0,isBrowserHost:hosting,phase:'connected',rtt:link?.rtt??null,route:link?.route||'direct',
  get bufferedAmount(){return link?.bufferedAmount||0},
  send(text){if(socket.readyState!==1||typeof text!=='string')return
   if(hosting)soon(()=>local?.receive(text));else try{link.send(text)}catch{finish('link-lost')}},
  close(){finish(hosting?'host-ended':'link-lost')}
 }
 function finish(reason){
  if(done)return;done=true;socket.readyState=3
  unsubscribe?.();offData?.();offClose?.()
  if(hosting){local?.closed();for(const [l,s] of links){s.closed();l.close('host-ended')}hub?.dispose()}
  else if(link?.open)link.close(reason)
  soon(()=>socket.onclose?.({reason,code:reason?1008:1000}))
 }
 function receive(text){if(!done&&typeof text==='string')socket.onmessage?.({data:text})}
 function accept(l){
  if(done||!l?.open||links.has(l))return
  const server=serverEndpoint(text=>{if(l.open)try{l.send(text)}catch{l.close('link-lost')}},reason=>l.close(reason),()=>l.bufferedAmount)
  links.set(l,server);hub.connect(server)
  l.onMessage(text=>server.receive(text))
  l.onClose(()=>{server.closed();links.delete(l)})
 }
 soon(()=>{
  if(done)return
  if(hosting){
   hub=raceRooms({roomCode:session.room,fixedOwner:true})
   local=serverEndpoint(text=>soon(()=>receive(text)),finish);hub.connect(local)
  }else{
   offData=link.onMessage(receive);offClose=link.onClose(finish)
  }
  if(done)return
  socket.readyState=1;socket.onopen?.()
  // The create message is queued first; then attach already joined guests.
  if(hosting)soon(()=>{if(!done)unsubscribe=session.subscribe(accept)})
 })
 return socket
}
