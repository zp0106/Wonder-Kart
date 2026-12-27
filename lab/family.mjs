import { createLobby } from './lobby.mjs'
import { snapshot,receiveFrame,smooth } from './sync.mjs'
import { itemRules } from './items.mjs'

const el=id=>document.getElementById(id)
const index=(n,max)=>Number.isInteger(n) && n>=0 && n<max ? n : 0
const modes=['child','casual','expert']
const events=['use','swap','nitro','recover']
function profile(value,id) {
  const look=value?.look||{}
  return {id,name:typeof value?.name==='string' && /^[\p{L}\p{N}_-]{1,10}$/u.test(value.name)?value.name:'车手'+(id+1),
    mode:modes.includes(value?.mode)?value.mode:'child',
    look:{character:index(look.character,4),body:index(look.body,3),color:index(look.color,6)}}
}
const errors={auth:'请先用家庭口令进入测试站',room:'房间不存在或房主不在线',racing:'比赛已开始，请等待下一场',
  full:'房间已满',expired:'房间已关闭或座位过期',rate:'请求过于频繁',replaced:'连接已被替换'}
function safeInput(k) {
  return {drive:k?.drive===true,brake:k?.brake===true,reverse:k?.reverse===true,
    drift:k?.drift===true,steer:Math.sign(Number.isFinite(k?.steer)?k.steer:0)}
}

export function createFamily({start,home,getRace,input,garage,feedback,notify}) {
  let ws,id=null,code='',token='',members=[],profiles=new Map(),settings={track:'bay',kind:'team',ai:0,difficulty:'mixed'}
  let me={name:'',mode:'child'},ready=false,version=0,match=null,online=false
  let clock,lastSeen=0,lastHost=0,retrying=0,actions=[],counter=0,sounds=[],seen=0,remotes=new Map()
  let lastInput,hostPaused=false,lobbyView=[],tickAt=0,delay=null,started=0
  const lobby=createLobby({
    create:()=>connect('create'),join:number=>connect('join',number),leave,
    profile:p=>{me={...me,...p};ready=false;refresh()},
    settings:s=>{settings={...settings,...s};version++;ready=false;refresh()},
    ready:()=>{if(online){ready=!ready;refresh()}},
    start:begin,garage:()=>{
      lobby.close()
      el('garage').click()
      el('workshop').addEventListener('close',()=>{
        if(!match){ready=false;lobby.show();refresh()}
      },{once:true})
    }
  })
  const mine=()=>profile({...me,look:garage.choice},id??0)
  function roster() {
    return members.map(m=>{
      const guest=profiles.get(m.id)
      return {...(m.id===id ? mine() : profile(guest?.info,m.id)),online:m.online,
        ready:m.online && (m.id===id ? ready : !!guest?.ready && guest.version===version)}
    })
  }
  function state() {
    const people=id===0?roster():lobbyView.map(m=>m.id===id?{...mine(),ready,online}:m)
    const n=people.length+Number(settings.ai)
    const reason=!online?'正在连接…':n<2?'邀请家人加入，或添加 AI 车手':n>8?'总数最多 8 辆，请减少 AI':
      settings.kind==='team' && n%2?'团队赛需要偶数辆赛车':people.some(p=>!p.online)?'等待掉线车手重连':
      !people.length || people.some(p=>!p.ready)?'请每位车手点准备':''
    return {id,code,members:people,settings,canStart:!reason,reason}
  }
  function refresh() {
    if(!match) lobby.update(state())
    publish()
  }
  function show() {
    lobby.show()
    lobby.update(state())
    lobby.status('')
  }
  el('family').onclick=show
  function send(data) {
    if(ws?.readyState===1 && ws.bufferedAmount<48000) ws.send(JSON.stringify(data))
  }
  function publish() {
    if(!online) return
    let data
    if(!id) {
      if(!match) data={phase:'lobby',version,settings,roster:roster()}
      else {
        const race=getRace()
        data={phase:race.phase==='done'?'results':'race',match,paused:document.hidden,frame:snapshot(race),sounds,
          echoes:match.humans.map(h=>remotes.get(h.id)?.sent||0)}
      }
    } else if(!match) data={phase:'lobby',version,ready,info:mine()}
    else {
      lastInput=safeInput(input)
      data={phase:'race',round:match.round,input:lastInput,actions,sent:Math.floor(performance.now())}
    }
    send({type:'data',data})
  }
  function connect(type,number) {
    if(ws && type!=='resume') return
    lobby.status('正在连接…')
    const socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/family')
    ws=socket
    const timeout=setTimeout(()=>{if(!online) socket.close()},8000)
    socket.onopen=()=>send({type,code:number,token:type==='resume'?token:undefined})
    socket.onmessage=e=>{
      if(ws!==socket) return
      const msg=JSON.parse(e.data)
      lastSeen=performance.now()
      if(msg.type==='joined') {
        clearTimeout(timeout)
        const resumed=!!token
        ;({id,code,token}=msg)
        online=true
        retrying=0
        lastHost=lastSeen
        if(resumed) notify('已重新连接')
        lobby.status('')
        refresh()
      } else if(msg.type==='members') {
        members=msg.members
        for(const key of profiles.keys()) if(!members.some(m=>m.id===key)) profiles.delete(key)
        if(!match) refresh()
      } else if(msg.type==='data') {
        try {
          if(!id && msg.id) remote(msg.id,msg.data)
          else if(msg.id===0 && id) receive(msg.data)
        } catch {
          fail('同步数据无效，请重新进入房间')
        }
      }
    }
    socket.onclose=e=>{
      clearTimeout(timeout)
      if(ws!==socket) return
      online=false
      if(errors[e.reason] || !token || retrying>=9) return fail(errors[e.reason]||'暂时无法联机，可返回单机驾驶')
      notify('连接中断，正在重连…')
      lobby.status('连接中断，正在重连…')
      const wait=Math.min(2500,350*2**retrying++)
      setTimeout(()=>{if(ws===socket) connect('resume',code)},wait)
    }
    clearInterval(clock)
    clock=setInterval(()=>{
      if(!online) return
      const now=performance.now()
      // A soft timeout also detects a Wi-Fi/cellular switch with no close event.
      if(id && now-lastHost>6500) {socket.close();return}
      if(!match && now-tickAt<800) return
      tickAt=now
      publish()
    },85)
  }
  function leave() {
    clearInterval(clock)
    send({type:'leave'})
    const old=ws
    ws=null
    old?.close()
    online=false
    id=null
    token=code=''
    members=lobbyView=[]
    retrying=version=0
    profiles.clear()
    ready=false
    match=null
    remotes.clear()
    lobby.close()
  }
  function fail(reason) {
    const running=!!match
    leave()
    if(running) home()
    show()
    lobby.status(reason)
  }
  function begin() {
    const s=state()
    if(id!==0 || !s.canStart || match) return
    const humans=s.members.map(m=>profile(m,m.id))
    launch({...settings,round:crypto.randomUUID(),humans})
    publish()
  }
  function launch(options) {
    const self=options.humans.findIndex(h=>h.id===id)
    if(self<0) throw Error('No seat')
    actions=[];counter=0;sounds=[];seen=0;delay=null
    lastInput=null;hostPaused=false
    remotes.clear()
    match=options
    ready=false
    lobby.close()
    if(el('workshop').open) el('workshop').close()
    start({...match,self,opponents:match.humans.length+Number(match.ai)-1,mode:match.humans[self].mode})
    started=performance.now()
  }
  function again() {
    if(!match || id!==0) return
    match=null
    version++
    ready=false
    profiles.clear()
    home()
    show()
    refresh()
  }
  function remote(seat,data) {
    if(!match) {
      if(data.phase!=='lobby') return
      const old=profiles.get(seat)
      profiles.set(seat,data)
      if(JSON.stringify(old)!==JSON.stringify(data)) refresh()
      return
    }
    if(data.round!==match.round) return
    const race=getRace(), i=match.humans.findIndex(h=>h.id===seat)
    if(i<1) return
    const previous=remotes.get(seat)
    const record={when:performance.now(),sent:Number(data.sent)||0,ack:previous?.ack||0}
    remotes.set(seat,record)
    const row=race.rows[i]
    row.controls=safeInput(data.input)
    if(!Array.isArray(data.actions)) return
    for(const pair of data.actions.slice(-10)) {
      if(!Array.isArray(pair)) continue
      const [seq,key]=pair
      if(!Number.isSafeInteger(seq)||seq<=record.ack||!events.includes(key)) continue
      record.ack=seq
      if(row.driver.finished || race.phase!=='racing') continue
      if(key==='recover') race.recover(i)
      else if(key==='nitro') race.nitro(i)
      else race.items?.[key](i)
    }
  }
  function receive(data) {
    lastHost=performance.now()
    if(data.phase==='lobby') {
      if(!Array.isArray(data.roster) || data.roster.length>8) return
      if(match) {match=null;home();show()}
      if(version!==data.version) ready=false
      version=data.version
      settings=data.settings
      lobbyView=data.roster
      lobby.update(state())
      return
    }
    if(!data.match || data.match.humans?.length>8) return
    if(data.match.round!==match?.round) {
      const humans=data.match.humans.map(h=>profile(h,h.id))
      launch({...data.match,humans})
    }
    const race=getRace()
    if(!receiveFrame(race,data.frame,lastHost)) return
    hostPaused=data.paused===true
    const sent=data.echoes?.[race.self]
    if(sent) delay=Math.round(lastHost-sent)
    for(const [seq,at,target,event,item,source] of data.sounds||[]) {
      if(seq<=seen) continue
      seen=seq
      if(race.elapsed-at<1.3 && (itemRules[item] || event==='swap')) feedback(target,event,item,source)
    }
  }
  function event(...args) {
    if(!match || id!==0) return
    sounds.push([++seen,Math.round(getRace().elapsed*10)/10,...args])
    if(sounds.length>20) sounds.shift()
  }
  function action(key) {
    if(!match || !id) return false
    actions.push([++counter,key])
    if(actions.length>10) actions.shift()
    publish()
    return true
  }
  function update(dt) {
    if(!match) return
    const race=getRace(), now=performance.now()
    if(id) {
      // Send transitions immediately, keep periodic refreshes for held controls.
      if(online && lastInput && (lastInput.steer!==input.steer || lastInput.drive!==input.drive ||
        lastInput.brake!==input.brake || lastInput.reverse!==input.reverse || lastInput.drift!==input.drift)) publish()
      if(hostPaused) {notify('房主已切到后台，等待返回…',500);return}
      smooth(race,now,dt)
      if(now-lastHost>1800) notify('等待房主恢复连接…',500)
      return
    }
    for(let i=1;i<match.humans.length;i++) {
      const seat=match.humans[i].id
      const member=members.find(m=>m.id===seat), row=race.rows[i]
      row.absent=!member?.online || now-(remotes.get(seat)?.when||started)>1700
      if(!member && now-started>1200) row.retired=true
    }
  }
  return {leave,again,update,action,event,get playing(){return !!match},get guest(){return !!match && id>0},
    get connected(){return online},get delay(){return delay},get code(){return code}}
}
