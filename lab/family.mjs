import { createLobby } from './lobby.mjs'
import { receiveFrame,smooth } from './sync.mjs'
import { itemRules } from './items.mjs'
import { isLanPage, loopbackHost, resolveFamilyEndpoint, lanJoinIntent } from './net/lan-address.mjs'

const el=id=>document.getElementById(id)
const errors={room:'房间不存在',racing:'比赛已开始，请等待下一场',removed:'房主已移除你的席位',
  full:'房间已满',expired:'房间已关闭或座位过期',rate:'请求过于频繁',replaced:'连接已被替换'}
export function createFamily({start,home,getRace,input,garage,feedback,notify}) {
  let ws,id=null,code='',token='',members=[],settings={track:'bay',kind:'team',ai:0,difficulty:'mixed'}
  let me={name:'车手',mode:'child'},host=false,version=0,match=null,online=false
  let clock,retry,lastSeen=0,retrying=0,actions=[],counter=0,seen=0,lastInput,delay=null
  const lanFlag=document.querySelector('meta[name="wk-lan"]')?.content==='1'
  const localLan=isLanPage(location,lanFlag)
  const url=resolveFamilyEndpoint(document.querySelector('meta[name="wk-family"]')?.content.trim(),location,lanFlag)
  const unavailable='家庭联机需要电脑启动临时房主，单人游戏不受影响。'
  const intent=lanJoinIntent(location,lanFlag)
  const info=()=>({...me,look:garage.choice})
  const lobby=createLobby({
    available:!!url, inviteHost:localLan&&loopbackHost(location.hostname),
    create:()=>connect('create'),join:number=>connect('join',number),leave,
    profile:p=>{me={...me,...p};profile(false)},
    settings:s=>send({type:'settings',settings:s}),
    ready:()=>profile(!members.find(m=>m.id===id)?.ready),
    start:()=>send({type:'start'}),
    remove:key=>send({type:'remove',id:key}),
    garage:()=>{
      lobby.close()
      el('garage').click()
      el('workshop').addEventListener('close',()=>{
        if(!match){profile(false);show()}
      },{once:true})
    }
  })
  function profile(ready) {send({type:'profile',ready,info:info()})}
  function refresh() {
    const n=members.length+settings.ai
    const reason=!online?'正在连接…':n<2?'邀请家人加入，或添加 AI 车手':n>8?'总数最多 8 辆，请减少 AI':
      settings.kind==='team' && n%2?'团队赛需要偶数辆赛车':members.some(p=>!p.online)?'等待车手返回房间':
      !members.length || members.some(p=>!p.ready)?'请每位车手点准备':''
    lobby.update({id,code,host,members,settings,canStart:!reason,reason})
  }
  function show() {
    lobby.show()
    refresh()
    lobby.status(url?'':unavailable)
  }
  el('family').onclick=show
  if(intent) queueMicrotask(()=>{
    // A QR invite is an explicit guest action. Remove one-time query args so
    // an accidental refresh does not start extra rooms or consume seats.
    const clean=new URL(location.href)
    clean.searchParams.delete('join')
    clean.searchParams.delete('lanhost')
    history.replaceState(null,'',clean)
    show()
    connect(intent.type,intent.code)
  })
  function send(data) {
    if(online && ws?.readyState===1 && ws.bufferedAmount<16384)
      ws.send(JSON.stringify({...data,version,hidden:document.hidden}))
  }
  function publish() {
    if(!match) return send({type:'heartbeat'})
    lastInput={...input}
    send({type:'drive',round:match.round,input:lastInput,actions,seen,sent:Math.floor(performance.now())})
  }
  function connect(type,number) {
    if(!url) return lobby.status(unavailable)
    if(ws && type!=='resume') return
    clearTimeout(retry)
    lobby.status('正在连接…')
    let socket
    try {socket=new WebSocket(url)} catch {return fail('联机服务不可用，请先玩单机')}
    ws=socket
    const timeout=setTimeout(()=>offline(''),8000)
    socket.onopen=()=>{
      if(ws!==socket) return
      socket.send(JSON.stringify(type==='resume'?{type,code,token}:{type,code:number,info:info(),settings}))
    }
    socket.onmessage=e=>{
      if(ws!==socket) return
      lastSeen=performance.now()
      try {
        const msg=JSON.parse(e.data)
        if(msg.type==='joined') {
          clearTimeout(timeout)
          const resumed=!!token
          ;({id,code,token}=msg)
          online=true
          retrying=0
          if(resumed) notify('已重新连接')
          lobby.status('')
          publish()
        } else if(msg.type==='lobby') {
          members=msg.roster
          version=msg.version
          settings=msg.settings
          host=members.some(m=>m.id===id && m.host)
          if(match) {match=null;home();show()}
          else refresh()
        } else if(msg.type==='race') receive(msg)
        else if(msg.type==='busy') lobby.status('请稍后再发车')
      } catch {fail('同步数据无效，请重新进入房间')}
    }
    function offline(reason) {
      clearTimeout(timeout)
      if(ws!==socket) return
      clearInterval(clock)
      ws=null
      online=false
      socket.close()
      if(errors[reason] || !token || retrying>=9)
        return fail(errors[reason]||(localLan?'局域网连接失败或超时，请确认同一 Wi-Fi、电脑房主仍在运行；可返回重试。':'暂时无法联机，可返回单机驾驶'))
      notify('连接中断，正在重连…')
      lobby.status('连接中断，正在重连…')
      retry=setTimeout(()=>connect('resume',code),Math.min(2400,250*2**retrying++))
    }
    socket.onclose=e=>offline(e.reason)
    clearInterval(clock)
    let lastTick=0
    clock=setInterval(()=>{
      if(!online) return
      const now=performance.now()
      if(now-lastSeen>5500) return offline('')
      if((!match || document.hidden) && now-lastTick<900) return
      lastTick=now
      publish()
    },100)
  }
  function leave() {
    clearInterval(clock)
    clearTimeout(retry)
    send({type:'leave'})
    const old=ws
    ws=null
    old?.close()
    online=host=false
    id=null
    token=code=''
    members=[]
    retrying=version=0
    match=null
    lobby.close()
  }
  function fail(reason) {
    const running=!!match
    leave()
    if(running) home()
    show()
    lobby.status(reason)
  }
  function launch(options) {
    const self=options.humans.findIndex(h=>h.id===id)
    if(self<0) throw Error('No seat')
    actions=[];counter=0;seen=0;delay=null
    match=options
    lobby.close()
    if(el('workshop').open) el('workshop').close()
    start({...match,self,mode:match.humans[self].mode})
    publish()
  }
  function again() {
    if(match && host) send({type:'again',round:match.round})
  }
  function receive(data) {
    if(data.round!==match?.round) {
      if(!data.match) return
      launch(data.match)
    }
    const race=getRace()
    if(!receiveFrame(race,data.frame,lastSeen)) return
    if(!host && data.owner===id) notify('你已接任房主')
    host=data.owner===id
    el('restart').hidden=el('retry').hidden=!host
    if(data.echo) delay=Math.round(lastSeen-data.echo)
    if(actions.length) actions=actions.filter(a=>a[0]>data.ack)
    for(const [seq,at,target,event,item,source] of data.sounds) {
      if(seq<=seen) continue
      seen=seq
      if(race.elapsed-at<1.3 && (itemRules[item] || event==='swap')) feedback(target,event,item,source)
    }
  }
  function action(key) {
    if(!match) return false
    if(online) {
      actions.push([++counter,key])
      if(actions.length>10) actions.shift()
      publish()
    }
    return true
  }
  function update(dt) {
    if(!match) return
    // Send changes immediately. Periodic drive messages release stale inputs.
    if(online && lastInput && (lastInput.steer!==input.steer || lastInput.drive!==input.drive ||
      lastInput.brake!==input.brake || lastInput.reverse!==input.reverse || lastInput.drift!==input.drift)) publish()
    smooth(getRace(),performance.now(),dt)
    if(performance.now()-lastSeen>1800) notify('等待联机服务恢复…',500)
  }
  function resume() {
    if(online) publish()
    else if(token && !ws) connect('resume',code)
  }
  document.addEventListener('visibilitychange',resume)
  window.addEventListener('online',resume)
  return {leave,again,update,action,event(){},get playing(){return !!match},get guest(){return !!match},
    get connected(){return online},get delay(){return delay},get code(){return code}}
}
