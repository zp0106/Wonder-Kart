// Pure browser family rooms: only signaling uses the public service.
// The creating browser owns an in-memory copy of the existing race authority.
import {raceRooms} from './grand-prix.mjs'
import {newCode,validCode} from './core.mjs'
const prefix='wonder-kart-family-v063-'
const options={host:'0.peerjs.com',port:443,path:'/',secure:true,key:'peerjs',config:{iceServers:[],sdpSemantics:'unified-plan'}}
const defaultPeer=async()=>{await import('../vendor/peerjs.min.js');return globalThis.Peer}
function codeFactory(){return newCode(new Map())}
const soon=fn=>queueMicrotask(fn)
const closeData=(c,reason)=>{if(c.open)try{c.send({wkClose:reason})}catch{};setTimeout(()=>c.close(),120)}

export function createBrowserSocket(type,number,{loadPeer=defaultPeer,roomCodeFactory=codeFactory}={}) {
  const hosting=type==='create'
  let peer,remote,hub,localServer,done=false,attempts=0,room,signalRetry
  const clients=new Set()
  const socket={readyState:0,isBrowserHost:hosting,get bufferedAmount(){return remote?.dataChannel?.bufferedAmount||0},
    send(text){
      if(socket.readyState!==1 || typeof text!=='string')return
      if(hosting)soon(()=>localServer?.receive(text))
      else if(remote?.open)try{remote.send(text)}catch{finish('')}
    },
    close(){finish(hosting?'host-ended':'')}
  }
  function deliver(text){if(!done&&typeof text==='string')socket.onmessage?.({data:text})}
  function opened(){if(done||socket.readyState===1)return;socket.readyState=1;socket.onopen?.()}
  function finish(reason=''){
    if(done)return
    done=true;socket.readyState=3;clearTimeout(signalRetry)
    if(hosting){
      localServer?.closed()
      hub?.dispose()
      for(const c of clients)closeData(c,'host-ended')
      setTimeout(()=>peer?.destroy(),150)
    }else{remote?.close();peer?.destroy()}
    soon(()=>socket.onclose?.({reason,code:reason?1008:1000}))
  }
  function serverEndpoint(send,close,buffered=()=>0){
    const handlers=new Map()
    const server={readyState:1,get bufferedAmount(){return buffered()},
      on(event,fn){handlers.set(event,fn);return server},
      send(text){if(server.readyState===1)send(text)},
      receive(text){if(server.readyState===1)handlers.get('message')?.(text,typeof text!=='string')},
      closed(){if(server.readyState===3)return;server.readyState=3;handlers.get('close')?.()},
      close(code,reason){if(server.readyState===3)return;server.closed();close(reason||'')},
      terminate(){server.close(1008,'rate')}
    }
    return server
  }
  function accept(c){
    if(done||clients.size>=12){c.close();return}
    clients.add(c)
    let server
    const close=()=>{clients.delete(c);server?.closed()}
    c.on('open',()=>{
      if(done){c.close();return}
      server=serverEndpoint(text=>{if(c.open)try{c.send(text)}catch{c.close()}},
        reason=>closeData(c,reason),()=>c.dataChannel?.bufferedAmount||0)
      hub.connect(server)
    })
    c.on('data',text=>server?.receive(text))
    c.on('close',close);c.on('error',()=>{close();c.close()})
  }
  function create(Peer){
    if(done)return
    let instance
    if(hosting){room=roomCodeFactory();if(!validCode(room))return finish('invalid')
      instance=new Peer(prefix+room,options)
    }else{
      if(!validCode(number))return finish('invalid')
      instance=new Peer(options)
    }
    peer=instance
    if(hosting)instance.on('connection',c=>{if(!done&&peer===instance&&hub)accept(c);else c.close()})
    instance.on('open',()=>{
      if(done||peer!==instance)return
      if(hosting){
        if(!hub){
          hub=raceRooms({roomCode:room,fixedOwner:true})
          localServer=serverEndpoint(text=>soon(()=>deliver(text)),finish)
          hub.connect(localServer);opened()
        }
      }else if(!remote){
        const c=instance.connect(prefix+number,{reliable:true,serialization:'json'});remote=c
        c.on('open',opened)
        c.on('data',data=>{if(data&&typeof data==='object'&&typeof data.wkClose==='string'){finish(data.wkClose);return}deliver(data)})
        c.on('close',()=>finish(''));c.on('error',()=>finish(''))
      }
    })
    instance.on('error',e=>{
      if(done||peer!==instance)return
      if(hosting&&e.type==='unavailable-id'&&attempts++<3&&socket.readyState===0){peer=null;instance.destroy();create(Peer);return}
      if(socket.readyState===1&&['network','disconnected','server-error','socket-error','socket-closed'].includes(e.type))return
      finish(e.type==='peer-unavailable'?'room':e.type==='browser-incompatible'?'unsupported':'signal-failed')
    })
    instance.on('disconnected',()=>{
      if(done||peer!==instance)return
      if(socket.readyState===0)return finish('signal-failed')
      if(hosting&&typeof instance.reconnect==='function'){
        clearTimeout(signalRetry);signalRetry=setTimeout(()=>{if(!done&&peer===instance&&instance.disconnected)try{instance.reconnect()}catch{}},1500)
      }
    })
  }
  soon(async()=>{try{const Peer=await loadPeer();if(!done&&typeof Peer==='function')create(Peer);else if(!done)finish('unsupported')}catch{finish('signal-failed')}})
  return socket
}
