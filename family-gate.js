// The original, real-device-verified PeerJS diagnostic runs before the game.
// Same PeerJS version, public signaling, zero STUN, preflight, six-digit namespace,
// and ping/pong sequence. The live channel is retained, not rebuilt by the game.
import {createVerifiedLink} from './verified-link.js?v=eae3e349d7e7'
const $=id=>document.getElementById(id),status=$('status'),result=$('result'),code=$('code')
const options={host:'0.peerjs.com',port:443,path:'/',secure:true,key:'peerjs',config:{iceServers:[],sdpSemantics:'unified-plan'}}
const roomID=n=>'wk-rtc-trial-v1-'+n,stamp=()=>performance.now()
let peer,room='',hosting=false,ready=false,timer,frame,session,shuttingDown=false
const rawLinks=new Map(),links=new Set(),subscribers=new Set()
const set=(msg,bad=false)=>{status.textContent=msg;status.classList.toggle('bad',bad)}
function fail(msg){clearTimeout(timer);set(msg,true);$('test').hidden=true;$('create').disabled=$('join').disabled=true}
function deadline(ms,msg){clearTimeout(timer);timer=setTimeout(()=>{if(!ready){fail(msg);try{peer?.destroy()}catch{}}},ms)}
function stop(){if(shuttingDown)return;shuttingDown=true;clearTimeout(timer);for(const p of rawLinks.values()){clearInterval(p.interval);clearTimeout(p.timer)}try{peer?.destroy()}catch{}}
function exit(){stop();location.href=new URL('./',location.href).href}
function inviteURL(){const u=new URL(location.href);u.searchParams.set('join',room);return u.href}
async function share(){try{const url=inviteURL();if(navigator.share)await navigator.share({url,title:'奇趣飞车家庭房间'});else await navigator.clipboard.writeText(url)}catch{}}
function launch(){
 if(frame||shuttingDown)return
 session={protocol:'wk-paired-065',hosting,room,get guestLink(){return [...links][0]},
  subscribe(fn){subscribers.add(fn);for(const l of links)if(l.open)fn(l);return()=>subscribers.delete(fn)},
  joinURL:inviteURL,share,exit}
 window.WK_LOCAL_SESSION=session
 set('✅ 双向通信通过，正在进入游戏…')
 frame=document.createElement('iframe');frame.id='raceFrame';frame.title='奇趣飞车家庭比赛'
 frame.allow='autoplay; fullscreen';frame.setAttribute('allowfullscreen','')
 frame.src='./index.html?localFamily=1&v=0070'
 document.body.append(frame)
}
function linkReady(p){
 if(p.verified||!p.link?.open||shuttingDown)return
 p.verified=true;clearTimeout(p.timer);clearInterval(p.interval);ready=true;clearTimeout(timer)
 links.add(p.link);for(const fn of subscribers)fn(p.link)
 set('✅ 两台设备已连接')
 const ms=Math.round(p.samples[Math.floor(p.samples.length/2)]||0)
 result.textContent='双向通信成功 · 延迟约 '+ms+' ms'
 launch()
}
function bind(c){
 if(shuttingDown||rawLinks.size>=(hosting?7:1)){c.close();return}
 const p={c,link:null,pending:new Map(),samples:[],verified:false,started:false,interval:null,timer:null}
 rawLinks.set(c,p)
 if(!ready)set('正在建立设备间直连…')
 clearTimeout(timer)
 p.timer=setTimeout(()=>{if(!p.verified){if(!ready)fail(p.started?'设备直连已建立，但双向消息未验证（S3）。':'配对服务已响应，但设备直连超时（S2）。');c.close();cleanup()}},20000)
 function ping(){if(!c.open||p.verified)return;const nonce=crypto.randomUUID();p.pending.set(nonce,stamp());try{c.send({kind:'ping',nonce})}catch{}}
 function opened(){
  if(p.started||shuttingDown)return;p.started=true
  // Queue possible game traffic even while awaiting our own successful ping.
  p.link=createVerifiedLink(c)
  if(!ready)set('正在验证双向通信…')
  ping();p.interval=setInterval(ping,1000)
 }
 function cleanup(){
  clearInterval(p.interval);clearTimeout(p.timer);rawLinks.delete(c)
  if(p.link)links.delete(p.link)
  if(shuttingDown)return
  if(!hosting&&p.verified){set('连接已断开，请重新开始。',true);if(frame){frame.remove();frame=null};window.WK_LOCAL_SESSION=null;ready=false}
  else if(!ready&&!rawLinks.size&&!status.classList.contains('bad'))fail('设备连接已断开，请重新开始。')
 }
 c.on('data',d=>{
  if(!d||typeof d.nonce!=='string')return
  if(d.kind==='ping'){if(c.open)c.send({kind:'pong',nonce:d.nonce});return}
  if(d.kind==='pong'&&p.pending.has(d.nonce)){
   p.samples.push(stamp()-p.pending.get(d.nonce));p.pending.delete(d.nonce);p.samples.sort((a,b)=>a-b)
   if(p.link){p.link.rtt=Math.round(p.samples[Math.floor(p.samples.length/2)]);linkReady(p)}
  }
 })
 c.on('open',opened);c.on('close',cleanup);c.on('error',()=>{cleanup();c.close()})
 if(c.open)opened()
}
function make(id,onOpen){
 const instance=id?new Peer(id,options):new Peer(options);peer=instance
 deadline(25000,'无法连接配对服务（S1）。')
 instance.on('open',()=>{if(peer!==instance)return;clearTimeout(timer);onOpen()})
 instance.on('connection',c=>{if(peer===instance&&hosting)bind(c);else c.close()})
 instance.on('error',e=>{
  if(peer!==instance)return
  if(ready){if(instance.disconnected&&!instance.destroyed)try{instance.reconnect()}catch{};return}
  if(e.type==='peer-unavailable')fail('房间不存在或对方还未开房。')
  else fail('配对服务连接失败：'+(e.type||'unknown'))
 })
 instance.on('disconnected',()=>{if(peer!==instance)return;if(!ready)fail('配对服务已断开。');else if(!instance.destroyed)setTimeout(()=>{if(peer===instance&&instance.disconnected)try{instance.reconnect()}catch{}},1200)})
}
$('create').onclick=()=>{try{peer?.destroy()}catch{}$('create').disabled=$('join').disabled=true;hosting=true;room=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);set('正在创建房间…');make(roomID(room),()=>{$('room').textContent=room;$('invite').hidden=false;set('房间已创建，等待另一台设备加入。')})}
$('join').onclick=()=>{if(!/^\d{6}$/.test(code.value)){set('请输入六位数字房间号。',true);return}try{peer?.destroy()}catch{}$('create').disabled=$('join').disabled=true;hosting=false;room=code.value;set('正在加入房间…');make(null,()=>bind(peer.connect(roomID(room),{reliable:true,serialization:'json'})))}
$('invite').onclick=share
$('test').onclick=()=>{}
$('reset').onclick=()=>{stop();location.href=location.pathname}
$('home').onclick=e=>{e.preventDefault();exit()}
code.addEventListener('input',()=>{code.value=code.value.replace(/\D/g,'').slice(0,6)})
const intent=new URLSearchParams(location.search).get('join');if(/^\d{6}$/.test(intent||''))code.value=intent
if(typeof Peer==='undefined'||!window.RTCPeerConnection){fail('浏览器不支持必要的网页连接功能。')}
else{make(null,()=>{const probe=peer;peer=null;probe.destroy();set('✅ 配对服务可连接，请创建房间或加入。');$('create').disabled=$('join').disabled=false;if(code.value)$('join').click()})}
window.addEventListener('pagehide',stop)
