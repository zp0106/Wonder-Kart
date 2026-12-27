import { populate,chooseCourse } from './course-ui.mjs'
import { colors } from './models.mjs'
import { privateIPv4 } from './net/lan-address.mjs'

// The lobby only projects session state. No credentials or room data are persisted here.
const css=`
#familyPanel{width:min(680px,95vw);padding:0;border-radius:23px;border:3px solid white;box-shadow:0 7px #1168a9;overflow:auto;background:#f3fbff;color:#112b51;--sp:16px}
#familyPanel:not(.joined){width:min(462px,94vw)}
#familyPanel .cap{display:flex;align-items:center;justify-content:space-between;background:linear-gradient(105deg,#133666,#145eaa);color:white;padding:12px var(--sp);border-bottom:4px solid #ffc525;gap:6px}
#familyPanel h2{font-size:20px;font-weight:950;white-space:nowrap}
#familyPanel .roomNumber{font-weight:800;font-size:13px;white-space:nowrap}
#familyCode{font:900 23px/1.1 ui-monospace,monospace;letter-spacing:2px;color:#ffdd4c;margin-left:6px;user-select:all;-webkit-user-select:all}
#familyPanel .inside{padding:var(--sp);display:grid;gap:var(--sp)}
#familyPanel :is(.identity,.actions,.joinForm,.config){display:flex;align-items:end;gap:9px}
#familyPanel label{display:grid;flex:1;min-width:0;gap:4px;font-size:13px;font-weight:850;color:#32547d}
#familyPanel :is(input,select,button){width:100%;min-width:0;height:44px;margin:0;border-radius:12px;font:800 16px/1.1 system-ui,sans-serif;touch-action:manipulation}
#familyPanel :is(input,select){border:2px solid #b2d0ec;background:white;color:#122d50;padding:0 6px}
#familyPanel button{padding:0 8px;white-space:nowrap;border:none;flex:1;gap:4px}
#familyPanel button:hover:not(:disabled){filter:brightness(1.05)}
#familyPanel :is(button,input,select):disabled{opacity:.6;cursor:default}
#familyPanel #familyGarage{flex:0 0 auto;width:85px;background:linear-gradient(#8bffec,#2ddcc4);color:#0b315b;box-shadow:0 3px #0c928b}
#familyPanel #familyGarage svg{height:22px;width:22px}
#familyPanel #roomCode{text-align:center;flex:1.5;font-weight:900;letter-spacing:2px}
#familyPanel #createFamily,#familyReady{background:linear-gradient(#288ffa,#095fc7);box-shadow:0 3px #063975}
#familyPanel #familyReady[aria-pressed=true]{color:#07524c;background:#85f1d7;box-shadow:0 3px #129a8d}
#familyPanel #familyLeave{background:#dcebf9;color:#234669;box-shadow:0 3px #a3bcd5}
#familyPanel .config{flex-wrap:wrap}
#familyPanel .config label{flex:1 0 20%}
#familyPanel .entry{display:grid;gap:15px}
#familyPanel .lanHelp,#familyPanel .lanInvite{background:#e0f6ed;border:2px solid #addcca;border-radius:12px;padding:12px;text-align:center;font-size:14px;color:#123d42}
#familyPanel .lanHelp a{display:block;background:#1171d5;color:white;font-weight:900;padding:12px;border-radius:12px;text-decoration:none;margin:10px 0}
#familyPanel .lanRows{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}
#familyPanel .lanRow{min-width:136px;max-width:190px;font-size:12px;overflow-wrap:anywhere}
#familyPanel .lanRow img{display:block;width:144px;height:144px;image-rendering:pixelated;margin:5px auto;background:white}
#familyPanel .lanRow a{color:#0c4a7a}
#familyPanel .lanHelp[hidden],#familyPanel .lanInvite[hidden],#familyPanel .entry[hidden],#familyPanel .identity[hidden]{display:none}
#familyPanel .roster{padding:0;margin:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;list-style:none}
#familyPanel li{padding:6px 9px;display:grid;gap:2px;background:#dceaf9;border-radius:12px;border:2px solid transparent}
#familyPanel li.me{border-color:#2786ee}
#familyPanel li.set{background:#cbf9e9}
#familyPanel li.off{background:#e5e8ec;color:#586b86}
#familyPanel .who{display:flex;gap:6px;align-items:center}
#familyPanel .who b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#familyPanel .who i{flex:none;width:14px;height:14px;border:2px solid white;border-radius:50%;box-shadow:0 1px 2px #112b5166}
#familyPanel li span{font-size:12px;font-weight:750;line-height:1.25}
#familyPanel li.set span{color:#096b56}
#familyPanel .msg{font-size:13px;text-align:center;line-height:1.4;color:#35577d;overflow-wrap:anywhere}
#familyPanel .msg:empty{display:none}
#familyPanel .entry .joinForm{padding-top:13px;border-top:2px dashed #c6dbee}
@media(max-width:555px){
 #familyPanel{--sp:12px}
 #familyPanel .config label{flex-basis:45%}
 #familyPanel .roster{grid-template-columns:repeat(2,minmax(0,1fr))}
 #familyPanel h2{font-size:17px}
 #familyPanel .identity{gap:6px}
 #familyPanel #familyGarage{width:69px;font-size:14px;padding:0 3px}
 #familyPanel #familyGarage svg{width:18px}
 #familyPanel .actions button{font-size:14px}
}
@media(max-height:470px){
 #familyPanel{--sp:10px}
 #familyPanel .cap{padding-block:7px}
 #familyPanel :is(input,select,button){height:39px}
 #familyPanel .inside{gap:9px;padding-bottom:13px}
 #familyPanel .roster{gap:4px}
 #familyPanel li{padding:3px 6px}
 #familyPanel .inside{gap:6px}
 #familyPanel .cap{padding-block:5px}
 #familyPanel li{display:flex;align-items:center;justify-content:space-between;gap:4px}
 #familyPanel .who{min-width:0}
 #familyPanel li span{flex:none;font-size:11px}
}
@media(max-height:680px){
 #familyPanel .actions{position:sticky;bottom:0;background:#f3fbff;padding:4px 0 8px}
}
`

const html=`
<div class="cap">
  <h2 id="familyTitle" tabindex="-1" autofocus>家庭房间</h2>
  <div class="roomNumber" hidden>房间号<b id="familyCode"></b></div>
</div>
<div class="inside">
  <div class="lanHelp" hidden>
    <b>和家人一起玩</b><p>用电脑下载并解压房主工具，双击启动后自动开房。手机连同一个 Wi-Fi，打开相机扫描电脑二维码即可加入。</p>
    <a href="./Wonder-Kart-LAN-Host.zip" download>⬇ 下载电脑联机工具</a>
    <small>只需电脑启动一次；手机无需安装、无需输入房间号。单机模式正常可玩。</small>
  </div>
  <div class="identity">
    <label>临时昵称<input id="familyName" maxlength="10" value="车手" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label>驾驶模式<select id="familyMode"><option value="child">儿童</option><option value="casual">休闲</option><option value="expert">高手</option></select></label>
    <button id="familyGarage"><svg aria-hidden="true"><use href="#palette"/></svg>装扮</button>
  </div>
  <div class="entry">
    <button id="createFamily">＋ 创建房间</button>
    <form class="joinForm" autocomplete="off">
      <input id="roomCode" aria-label="六位房间号" inputmode="numeric" pattern="[0-9]{6}" required placeholder="六位房间号" maxlength="6">
      <button id="joinFamily" class="primary">加入房间</button>
    </form>
  </div>
  <div class="lanInvite" hidden>
    <b>📱 手机扫一扫，自动加入房间</b>
    <p class="lanInviteStatus" role="status">正在读取家庭网络…</p>
    <div class="lanRows"></div>
  </div>
  <div class="config" hidden>
    <label>赛道<select id="familyTrack"></select></label>
    <label>比赛类型<select id="familyKind"><option value="team">团队道具</option><option value="solo">个人道具</option><option value="pure">纯竞速</option></select></label>
    <label>AI 车手<select id="familyAI"><option value="0">0 · 不添加</option>${[1,2,3,4,5,6,7].map(n=>'<option>'+n+'</option>').join('')}</select></label>
    <label>AI 难度<select id="familyDifficulty"><option value="mixed">混合</option><option value="0">入门</option><option value="1">简单</option><option value="2">标准</option><option value="3">困难</option><option value="4">大师</option></select></label>
  </div>
  <ul class="roster" aria-label="房间成员" hidden></ul>
  <div class="msg" id="familyStatus" role="status"></div>
  <div class="actions">
    <button id="familyLeave">返回</button>
    <button id="familyReady" hidden>准备</button>
    <button id="familyStart" class="primary" disabled hidden>开始比赛</button>
  </div>
</div>`

const tip='请用昵称，只把房间号告诉家人'
export function createLobby({create,join,leave,profile,settings,ready,start,garage,remove,available=true,inviteHost=false}) {
  const panel=document.createElement('dialog')
  panel.id='familyPanel'
  panel.setAttribute('aria-labelledby','familyTitle')
  panel.innerHTML=html
  const style=document.createElement('style')
  style.textContent=css
  document.head.append(style)
  document.body.append(panel)
  const get=id=>panel.querySelector('#'+id)
  const roster=panel.querySelector('.roster')
  const name=get('familyName'), mode=get('familyMode'), code=get('roomCode')
  const config={track:get('familyTrack'),kind:get('familyKind'),ai:get('familyAI'),difficulty:get('familyDifficulty')}
  const readyBtn=get('familyReady'), startBtn=get('familyStart')
  populate(config.track)
  const picture=document.createElement('button')
  picture.className='familyMap'
  picture.textContent='看图选赛道'
  picture.onclick=()=>chooseCourse(config.track.value,t=>{
    config.track.value=t.id
    config.track.onchange()
  })
  panel.querySelector('.config').after(picture)
  const status=text=>{get('familyStatus').textContent=text || lastHint || tip}
  const valid=()=>/^[\p{Script=Han}a-zA-Z0-9]{1,10}$/u.test(name.value)
  let sent='车手/child',lastRoster='',lastId=null,lastHint='',inviteCode=''
  const invite=panel.querySelector('.lanInvite'),rows=panel.querySelector('.lanRows'),inviteStatus=panel.querySelector('.lanInviteStatus')
  function setInvite(room,show) {
    invite.hidden=!show
    if(!show){inviteCode='';rows.replaceChildren();return}
    if(inviteCode===room)return
    inviteCode=room;rows.replaceChildren();inviteStatus.textContent='正在读取家庭网络…'
    fetch('/lan/addresses',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(list=>{
      if(inviteCode!==room)return
      for(const row of list){
        const url=new URL(row.url)
        if(url.protocol!=='http:'||!privateIPv4(url.hostname))continue
        url.searchParams.set('join',room)
        const box=document.createElement('div'),label=document.createElement('b'),img=new Image(),link=document.createElement('a')
        box.className='lanRow';label.textContent=row.name;img.alt='手机扫码加入房间';img.src='/lan/qr?'+new URLSearchParams({address:row.url,room})
        link.href=url.href;link.textContent=url.href;box.append(label,img,link);rows.append(box)
      }
      inviteStatus.textContent=rows.children.length?'请用手机相机扫码，保持电脑房主运行。':'没有发现可用局域网地址，请检查电脑 Wi-Fi 或网线、关闭 VPN。'
    }).catch(()=>{if(inviteCode===room)inviteStatus.textContent='读取局域网地址失败，请重新启动电脑房主。'})
  }

  function applyProfile() {
    if(!valid()) {
      status('昵称可用 1–10 个汉字、字母或数字')
      return false
    }
    const key=name.value+'/'+mode.value
    if(sent!==key) {
      sent=key
      status(lastHint)
      profile({name:name.value,mode:mode.value})
    }
    return true
  }
  name.onchange=mode.onchange=applyProfile
  name.onkeydown=e=>{if(e.key==='Enter' && !e.isComposing) name.blur()}
  code.oninput=()=>{code.value=code.value.replace(/[^0-9]/g,'').slice(0,6)}
  panel.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    if(applyProfile() && /^[0-9]{6}$/.test(code.value)) join(code.value)
  }
  get('createFamily').onclick=()=>{if(applyProfile()) create()}
  get('familyGarage').onclick=()=>garage()
  get('familyLeave').onclick=()=>{panel.close();leave()}
  panel.oncancel=e=>{e.preventDefault();get('familyLeave').click()}
  readyBtn.onclick=()=>{if(applyProfile()) ready()}
  startBtn.onclick=()=>start()
  for(const control of Object.values(config)) control.onchange=()=>{
    settings({track:config.track.value,kind:config.kind.value,ai:Number(config.ai.value),difficulty:config.difficulty.value})
  }
  function update({id=null,host=false,code:room='',members=[],settings:options,canStart=false,reason=''}={}) {
    const joined=id!==null
    picture.hidden=!joined || !host
    const mine=members.find(m=>m.id===id)
    const locked=!!mine?.ready
    panel.classList.toggle('joined',joined)
    panel.querySelector('.entry').hidden=joined||!available
    panel.querySelector('.identity').hidden=!available
    panel.querySelector('.lanHelp').hidden=available
    setInvite(room,inviteHost&&joined&&host&&/^\d{6}$/.test(room))
    get('familyCode').parentElement.hidden=!joined
    get('familyCode').textContent=room
    get('familyTitle').textContent=joined?'家庭房间 · '+members.length+' 人':'家庭房间'
    name.disabled=mode.disabled=get('familyGarage').disabled=locked
    panel.querySelector('.config').hidden=roster.hidden=readyBtn.hidden=!joined
    readyBtn.textContent=locked?'取消准备':'准备'
    readyBtn.setAttribute('aria-pressed',String(locked))
    startBtn.hidden=!host
    startBtn.disabled=!canStart
    get('familyLeave').textContent=joined?'离开房间':'返回'
    for(const [key,select] of Object.entries(config)){
      select.disabled=!host || (key==='difficulty' && !Number(options?.ai))
      if(options && select.value!==String(options[key])) select.value=String(options[key])
    }
    for(const item of config.ai.options) item.disabled=Number(item.value)+members.length>8
    const stamp=JSON.stringify([id,host,members])
    if(stamp!==lastRoster){
      lastRoster=stamp
      roster.replaceChildren(...members.map(m=>{
        const row=document.createElement('li')
        row.classList.toggle('me',m.id===id)
        row.classList.add(!m.online?'off':m.ready?'set':'waiting')
        const who=document.createElement('div'),dot=document.createElement('i')
        const title=document.createElement('b'),detail=document.createElement('span')
        who.className='who'
        dot.style.background=colors[m.look?.color]||'#a7bbdb'
        title.textContent=(m.name||'车手')+(m.id===id?' · 我':'')
        who.append(dot,title)
        detail.textContent=(m.host?'房主 · ':'')+(!m.online?'重连中':m.ready?'✓ 已准备':'未准备')
        row.append(who,detail)
        if(host && m.id!==id){
          const eject=document.createElement('button')
          eject.className='removeSeat'
          eject.setAttribute('aria-label','移除 '+m.name)
          eject.textContent='×'
          eject.onclick=()=>{if(confirm('移除车手 '+m.name+'？')) remove(m.id)}
          row.append(eject)
        }
        return row
      }))
    }
    const hint=!joined?tip:reason || (canStart?(host?'全员准备就绪':'等待房主发车'):'请所有车手点击准备')
    if(hint!==lastHint || id!==lastId){
      lastHint=hint
      lastId=id
      status(hint)
    }
  }
  update()
  return {show(){if(!panel.open){panel.showModal();panel.scrollTop=0}},close(){panel.close()},update,status}
}
