// Browser-to-browser race transport, using the proven PeerJS JSON data channel.
// Public signaling and free STUN discover routes; race data stays on the direct link.
// No paid TURN, backend, installation, account or computer-only host.
import {raceRooms} from './grand-prix.mjs'
import {newCode,validCode} from './core.mjs'
const prefix='wonder-kart-family-v064-'
const options={host:'0.peerjs.com',port:443,path:'/',secure:true,key:'peerjs',config:{iceServers:[{urls:'stun:stun.cloudflare.com:3478'}],sdpSemantics:'unified-plan'}}
const defaultPeer=async()=>{await import('../vendor/peerjs.min.js');return globalThis.Peer}
function codeFactory(){return newCode(new Map())}
const soon=fn=>queueMicrotask(fn)
const packet=text=>({wk:'data',text})
const closeData=(c,reason)=>{if(c.open)try{c.send({wkClose:reason})}catch{};setTimeout(()=>c.close(),120)}
const signalErrors=new Set(['network','disconnected','server-error','socket-error','socket-closed'])

export function createBrowserSocket(type,number,{loadPeer=defaultPeer,roomCodeFactory=codeFactory,retryDelay=700,timeouts={}}={}) {
  const hosting=type==='create', resuming=type==='resume'
  const limits={signal:resuming?6500:12000,ice:resuming?6500:16000,probe:resuming?3000:6500,...timeouts}
  let PeerClass,peer,remote,hub,localServer,done=false,room,collision=0,tries=0,signalRetry,deadline,probeTimer,stage='signal',wakeLock
  let signalBackoff=0, lastReason='signal-failed'
  const clients=new Set()
  const socket={readyState:0,isBrowserHost:hosting,phase:'signal',detail:'',rtt:null,route:'direct',
    get bufferedAmount(){return remote?.dataChannel?.bufferedAmount||0},
    send(text){
      if(socket.readyState!==1 || typeof text!=='string')return
      if(hosting)soon(()=>localServer?.receive(text))
      else if(remote?.open)try{remote.send(packet(text))}catch{finish('link-lost')}
    },
    close(){finish(hosting?'host-ended':'')},
    foreground(){if(hosting&&!done){holdScreen();if(!peer?.open)repairSignal()}}
  }
  function report(phase,detail=''){
    socket.phase=phase;socket.detail=detail;socket.onphase?.({phase,detail})
  }
  function clearPending(){clearTimeout(deadline);clearInterval(probeTimer);probeTimer=null}
  function later(ms,reason){
    clearTimeout(deadline);deadline=setTimeout(()=>hosting?finish(reason):retryGuest(reason),ms)
  }
  function deliver(text){if(!done&&typeof text==='string')socket.onmessage?.({data:text})}
  function opened(){if(done||socket.readyState===1)return;clearPending();socket.readyState=1;report('connected');socket.onopen?.()}
  async function holdScreen(){
    if(!hosting||done||wakeLock||!globalThis.navigator?.wakeLock||globalThis.document?.hidden)return
    try{const lock=await navigator.wakeLock.request('screen');if(done){await lock.release();return}wakeLock=lock;lock.addEventListener('release',()=>{if(wakeLock===lock)wakeLock=null},{once:true})}catch{}
  }
  function finish(reason=''){
    if(done)return
    done=true;socket.readyState=3;clearPending();clearTimeout(signalRetry)
    wakeLock?.release().catch(()=>{})
    report('failed',reason)
    const p=peer,c=remote;peer=remote=null
    if(hosting){
      localServer?.closed();hub?.dispose()
      for(const link of clients)closeData(link,'host-ended')
      setTimeout(()=>p?.destroy(),150)
    }else{c?.close();p?.destroy()}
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
    let server,closed=false
    const timer=setTimeout(()=>{if(!server){close();c.close()}},22000)
    const close=()=>{if(closed)return;closed=true;clearTimeout(timer);clients.delete(c);server?.closed()}
    // Register handlers even when the browser has already emitted "open".
    // The guest explicitly probes; only a real two-way message unlocks joining.
    c.on('data',data=>{
      if(closed||done||!c.open)return
      if(data?.wk==='probe'){
        if(!server){
          clearTimeout(timer)
          server=serverEndpoint(text=>{if(c.open)try{c.send(packet(text))}catch{c.close()}},
            reason=>closeData(c,reason),()=>c.dataChannel?.bufferedAmount||0)
          hub.connect(server)
        }
        try{c.send({wk:'pong',nonce:data.nonce})}catch{c.close()}
      }else if(data?.wk==='data'&&typeof data.text==='string')server?.receive(data.text)
    })
    c.on('close',close);c.on('error',()=>{close();c.close()})
    c.on('open',()=>{if(done)c.close();else report('host-peer','设备直连已建立，等待游戏握手')})
    if(c.open)report('host-peer','设备直连已建立，等待游戏握手')
  }
  function retryGuest(reason){
    if(done||hosting)return
    if(socket.readyState===1)return finish('link-lost')
    lastReason=reason;clearPending();clearTimeout(signalRetry)
    const old=peer, link=remote;peer=remote=null
    link?.close();old?.destroy()
    if(tries>=2 || ['invalid','unsupported'].includes(reason))return finish(reason)
    report('retry',reason);signalRetry=setTimeout(()=>create(PeerClass),retryDelay)
  }
  function bindGuest(c){
    if(!c)return retryGuest('signal-failed')
    remote=c;stage='ice';report('ice');later(limits.ice,'direct-timeout')
    const current=()=>!done&&remote===c
    const nonce=Math.random().toString(36).slice(2)
    let probing=false,probeSent=0
    function beginProbe(){
      if(!current()||probing)return
      probing=true;stage='probe';report('probe');later(limits.probe,'probe-timeout')
      const probe=()=>{if(current()&&c.open)try{probeSent=performance.now();c.send({wk:'probe',nonce})}catch{retryGuest('probe-timeout')}}
      probe();if(current()&&socket.readyState!==1)probeTimer=setInterval(probe,500)
    }
    c.on('data',data=>{
      if(!current())return
      if(data&&typeof data.wkClose==='string'){finish(data.wkClose);return}
      if(data?.wk==='pong'&&data.nonce===nonce){
        if(socket.readyState===1)return
        socket.rtt=Math.max(0,Math.round(performance.now()-probeSent));opened()
        Promise.resolve(c.peerConnection?.getStats?.()).then(stats=>{
          if(!stats||!current())return
          let pair
          stats.forEach(s=>{if(s.type==='transport'&&s.selectedCandidatePairId)pair=stats.get(s.selectedCandidatePairId)
            else if(!pair&&s.type==='candidate-pair'&&s.state==='succeeded'&&s.nominated)pair=s})
          if(pair){
            const a=stats.get(pair.localCandidateId)?.candidateType,b=stats.get(pair.remoteCandidateId)?.candidateType
            if(a==='host'&&b==='host')socket.route='lan'
            else if(a==='relay'||b==='relay')socket.route='relay'
          }
          socket.onlink?.()
        }).catch(()=>{})
        return
      }
      if(data?.wk==='data'&&socket.readyState===1)deliver(data.text)
    })
    c.on('open',beginProbe)
    c.on('close',()=>{if(current())retryGuest(stage==='probe'?'probe-timeout':'direct-timeout')})
    c.on('error',()=>{if(current())retryGuest(stage==='probe'?'probe-timeout':'direct-timeout')})
    // PeerJS wraps the actual RTC connection. ICE failures should trigger one
    // clean retry immediately rather than waiting with an uninformative spinner.
    const pc=c.peerConnection
    let hostCandidates=0,reflexiveCandidates=0
    pc?.addEventListener('icecandidate',e=>{
      if(!current()||stage!=='ice'||!e.candidate)return
      const kind=e.candidate.type||e.candidate.candidate?.match(/ typ (\w+)/)?.[1]
      if(kind==='host')hostCandidates++;else if(kind==='srflx')reflexiveCandidates++
      report('ice','已发现 '+(hostCandidates+reflexiveCandidates)+' 条可尝试路线')
    })
    pc?.addEventListener('iceconnectionstatechange',()=>{if(current()&&pc.iceConnectionState==='failed')retryGuest('direct-timeout')})
    if(c.open)beginProbe()
  }
  function repairSignal(){
    if(done||!hosting)return
    clearTimeout(signalRetry)
    if(peer?.open)return
    report('host-reconnect','房间号不变，正在恢复配对服务')
    const p=peer
    signalRetry=setTimeout(()=>{
      if(done||peer?.open)return
      if(p&&!p.destroyed&&p.disconnected&&typeof p.reconnect==='function'){
        try{p.reconnect()}catch{}
      }else{
        peer=null;p?.destroy();create(PeerClass)
      }
      // Give a real signaling handshake time to complete. Never tear down
      // a newly created peer every few hundred milliseconds.
      clearTimeout(signalRetry)
      if(!done&&!peer?.open)signalRetry=setTimeout(repairSignal,8000)
    },Math.min(5000,600*2**Math.min(3,signalBackoff++)))
  }
  function create(Peer){
    if(done)return
    let instance
    try{
      if(hosting){
        room??=roomCodeFactory();if(!validCode(room))return finish('invalid')
        instance=new Peer(prefix+room,options)
      }else{
        if(!validCode(number))return finish('invalid')
        tries++;stage='signal';report('signal');later(limits.signal,'signal-failed')
        instance=new Peer(options)
      }
    }catch{return hosting?finish('signal-failed'):retryGuest('signal-failed')}
    peer=instance
    if(hosting){
      if(!hub){report('signal');later(18000,'signal-failed')}
      instance.on('connection',c=>{if(!done&&peer===instance&&hub)accept(c);else c.close()})
    }
    instance.on('open',()=>{
      if(done||peer!==instance)return
      if(hosting){
        clearTimeout(signalRetry);signalBackoff=0;clearPending();holdScreen()
        if(!hub){
          hub=raceRooms({roomCode:room,fixedOwner:true})
          localServer=serverEndpoint(text=>soon(()=>deliver(text)),finish)
          hub.connect(localServer);opened()
        }else report('host-restored','配对服务已恢复，可以继续邀请')
      }else if(!remote){
        try{bindGuest(instance.connect(prefix+number,{reliable:true,serialization:'json'}))}
        catch{retryGuest('signal-failed')}
      }
    })
    instance.on('error',e=>{
      if(done||peer!==instance)return
      if(hosting&&e.type==='unavailable-id'&&collision++<3&&!hub){
        peer=null;instance.destroy();room=null;create(Peer);return
      }
      if(hosting&&hub){if(signalErrors.has(e.type)||e.type==='unavailable-id')repairSignal();return}
      if(!hosting&&socket.readyState===1&&signalErrors.has(e.type))return
      const reason=e.type==='peer-unavailable'?'room':e.type==='browser-incompatible'?'unsupported':'signal-failed'
      if(hosting)finish(reason);else retryGuest(reason)
    })
    instance.on('disconnected',()=>{
      if(done||peer!==instance)return
      if(hosting&&hub)repairSignal()
      else if(socket.readyState===0){if(hosting)finish('signal-failed');else retryGuest('signal-failed')}
    })
  }
  soon(async()=>{try{PeerClass=await loadPeer();if(!done&&typeof PeerClass==='function')create(PeerClass);else if(!done)finish('unsupported')}catch{finish(lastReason)}})
  return socket
}
