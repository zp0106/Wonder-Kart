// Cache the route drawing. Only car markers change at race time.
import {lapGuide} from './lap-guide.mjs'
import {colors} from './models.mjs'
const el=id=>document.getElementById(id)

function routeImage(track) {
  const base=document.createElement('canvas')
  base.width=320
  base.height=238
  const g=base.getContext('2d')
  const points=[],branch=[]
  for(let s=0;s<track.length;s+=2) {
    const p=track.at(s)
    points.push(p)
    if(p.pier!=null) branch.push(track.at(s,p.pier))
  }
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z)
  const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs)
  const scale=Math.min(260/(x1-x0),182/(z1-z0))
  const xy=p=>[160+scale*(p.x-(x0+x1)/2),119+scale*(p.z-(z0+z1)/2)]
  function line(road,close,width,color) {
    g.beginPath()
    for(const p of road) g.lineTo(...xy(p))
    if(close) g.closePath()
    g.lineJoin='round'
    g.lineCap='round'
    g.strokeStyle=color
    g.lineWidth=width
    g.stroke()
  }
  line(points,true,24,'#112442')
  line(points,true,14,'#e6f6ff')
  if(branch.length) line(branch,false,7,'#ffd34c')
  const [x,y]=xy(track.at(track.arch))
  for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++){
    g.fillStyle=(i+j)%2?'white':'#112442'
    g.fillRect(x+i*8,y+j*8,8,8)
  }
  // Put the direction arrow just ahead of the stripe. Reserve separation
  // for the next hazard, prioritising the jump over its approach pad.
  const used=[[x,y]]
  function marker(s,text,fill){
    const [a,b]=xy(track.at(s))
    if(used.some(([u,v])=>Math.hypot(a-u,b-v)<31))return
    used.push([a,b])
    g.beginPath()
    g.arc(a,b,15,0,2*Math.PI)
    g.fillStyle=fill
    g.fill()
    g.lineWidth=3
    g.strokeStyle='#fff'
    g.stroke()
    g.font='bold 24px sans-serif'
    g.fillStyle='white'
    g.textAlign='center'
    g.textBaseline='middle'
    g.fillText(text,a,b+1)
  }
  g.fillStyle='#ffcf22'
  g.strokeStyle='#15203d'
  g.lineWidth=3
  g.beginPath()
  g.moveTo(x-12,y-13);g.lineTo(x,y-28);g.lineTo(x+12,y-13)
  g.closePath();g.fill();g.stroke()
  if(track.id==='forest'){marker(145,'↗','#c56200');marker(420,'⇈','#c71174');marker(546,'↘','#476134')}
  if(track.jump)marker(track.jump.lip,'↗','#a336bb')
  if(track.shortcut)marker(track.shortcut.start+20,track.shortcut.offset<0?'↰':'↱','#147c55')
  for(const d of track.devices||[])if(d.kind==='pad')marker(d.s,'»','#007797')
  for(const z of track.strips||[]){
    if(z.surface==='target')continue
    if(z.surface==='ice'){marker(z.start,'❄','#2466cb');continue}
    const sand=['sand','quicksand'].includes(z.surface)
    marker((z.start+z.end)/2,z.surface==='launch'?'»':'≈',sand?'#b55b0d':'#087bba')
  }
  return {base,xy}
}

const images=new WeakMap()
function map(track,driver,race) {
  if(!images.has(track)) images.set(track,routeImage(track))
  const {base,xy}=images.get(track)
  const canvas=el('map'),g=canvas.getContext('2d')
  g.clearRect(0,0,canvas.width,canvas.height)
  g.drawImage(base,0,0)
  const [x,y]=xy(driver.body.position)
  const markers=[[x,y]]
  if(race) for(const row of race.rows) {
    if(row===race.me || row.retired || row.absent) continue
    const [px,py]=xy(row.driver.body.position)
    let x=px,y=py
    // Separate overlapping dots at the grid, with a hairline to the true location.
    if(markers.some(([a,b])=>Math.hypot(a-x,b-y)<27)){
      for(let k=0;k<24;k++){
        const angle=(row.id+k)*Math.PI/4, radius=36+28*Math.floor(k/8)
        x=px+radius*Math.cos(angle)
        y=py+radius*Math.sin(angle)
        if(x>13 && x<307 && y>13 && y<225 &&
          markers.every(([a,b],i)=>Math.hypot(a-x,b-y)>=(i?24:33))) break
      }
      g.beginPath()
      g.lineWidth=3
      g.strokeStyle='#effaffcc'
      g.moveTo(px,py)
      g.lineTo(x,y)
      g.stroke()
    }
    markers.push([x,y])
    g.lineWidth=5
    g.strokeStyle=row.driver.state.upper?'#ffe879':'#091938'
    g.beginPath()
    if(row.team && row.team===race.me.team) {
      g.rect(x-10,y-10,20,20)
      g.fillStyle='#52f9c4'
    } else {
      g.arc(x,y,11,0,2*Math.PI)
      g.fillStyle='#ff5164'
    }
    g.fill()
    g.stroke()
  }
  const q=driver.body.quaternion
  g.save()
  g.translate(x,y)
  g.rotate(-Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x)))
  g.beginPath()
  g.moveTo(0,-22)
  g.lineTo(16,16)
  g.lineTo(0,10)
  g.lineTo(-16,16)
  g.closePath()
  g.fillStyle=driver.state.upper?'#ff68be':'#ffdf00'
  g.fill()
  g.lineJoin='round'
  g.lineWidth=10
  g.strokeStyle='#fff'
  g.stroke()
  g.lineWidth=5
  g.strokeStyle='#061844'
  g.stroke()
  g.restore()
}

export function raceDisplay(sound) {
  const lights=el('countdown'),lines=el('speedLines'),podium=el('podium')
  let lastMap=0,light='',skip=false,previous=''
  lights.onclick=()=>{skip=true;lights.hidden=true}
  const flash=document.createElement('div')
  flash.id='crossing'
  flash.setAttribute('role','status')
  let animation,rank,lastPass
  function show(text,urgent=false){
    flash.textContent=text
    flash.classList.toggle('urgent',urgent)
    animation?.cancel()
    animation=flash.animate([{opacity:0,transform:'scale(.55)'},{opacity:1,transform:'scale(1.09)',offset:.13},
      {opacity:1,transform:'scale(1)',offset:.75},{opacity:0}],{duration:1600,fill:'forwards'})
  }
  let guide=lapGuide(),surface=''
  function reset() {
    animation?.cancel()
    flash.textContent=''
    el("routeTip").textContent=""
    document.body.append(flash)
    rank=undefined
    lastPass=-5
    guide=lapGuide()
    surface=''
    el('lapBox').classList.remove('final')
    light=previous=''
    lastMap=0
    skip=false
    lights.hidden=lines.hidden=true
    podium.replaceChildren()
    el('results').classList.remove('celebrate','winner')
  }
  function update(track,driver,race) {
    const now=performance.now()
    if(!lastMap || now-lastMap>=50) {map(track,driver,race);lastMap=now}
    const terrain=driver.state.grounded && driver.state.speed>4 ? driver.state.surface : ''
    if(terrain!==surface && ['puddle','quicksand','ice'].includes(terrain))
      sound.item(terrain==="ice"?"crunch":terrain,Number(el('deviceVolume').value)/100)
    surface=terrain
    const lap=guide(race)
    if(lap && el('lap').textContent!==lap.text){
      el('lap').textContent=lap.text
      el('flags').textContent=lap.left===1?'🏁 最后一圈':'🏁'.repeat(lap.left)
    }
    const s=driver.state.s
    if(track.profile && race?.phase==="racing"){
      const hairpin=track.legs.find(l=>Math.abs(l.k)>.021 && l.s-s>3 && l.s-s<58)
      el("routeTip").textContent=track.id==='forest'&&s>69&&s<145?'⬅ 缓降　右侧飞越溪谷 ↗':track.id==='forest'&&s>345&&s<420?'⬅ 林道　右侧弹射 ⇈':driver.state.upper?'🌲 树冠木桥':hairpin?(hairpin.k<0?"↷":"↶")+" 急弯 · 收油漂移":track.id==="glacier" && s>443 && s<518?"⬅ 安全  ⏱ 右闸":track.id==="falls" && s>477 && s<546?"⬅ 外线  ❄ 右切":track.id==="oasis" && s>565 && s<644?"⬅ 安全  🎯 右跳":""
    }else el("routeTip").textContent=""
    if(lap?.crossing && lap.left){
      show(lap.alert?'🚨 最后一圈！':'🏁 🏁 还剩2圈',lap.alert)
      sound.item(lap.alert?'finalLap':'pass')
    }else if(race && rank>race.rank && race.elapsed-lastPass>4 && race.elapsed>4 && !driver.finished){
      lastPass=race.elapsed
      el('rank').animate([{transform:'scale(1.5)',color:'#ffe92d'},{transform:'scale(1)'}],700)
      sound.item('pass')
    }
    rank=race?.rank
    el('lapBox').classList.toggle('final',lap?.left===1)
    const power=driver.state.thrust
    lines.hidden=!power || driver.state.speed<9
    if(!lines.hidden) lines.dataset.power=power
    const cue=race && race.elapsed<.68 ? (race.countdown>0?String(Math.ceil(race.countdown)):'GO!'):''
    lights.hidden=!cue || skip
    if(cue && light!==cue) {
      light=cue
      lights.querySelector('span').textContent=cue
      lights.dataset.light=cue
      sound.item(cue==='GO!'?'start':'count')
    }
  }
  function standings(race) {
    const stamp=race.order.slice(0,3).map(row=>row.score.time==null?'':row.id).join('-')
    if(stamp===previous) return
    previous=stamp
    const places=[]
    for(const rank of [1,0,2]) {
      const row=race.order[rank]
      if(!row) continue
      const slot=document.createElement('div')
      slot.dataset.rank=rank+1
      slot.style.setProperty('--paint',colors[row.driver.look?.color]||['#ff4744','#42c4ff','#a275ed'][rank])
      const name=document.createElement('b')
      name.textContent=row.score.time==null?'…':row.name
      const block=document.createElement('strong')
      block.textContent=['🥇 1','🥈 2','🥉 3'][rank]
      slot.append(name,block)
      places.push(slot)
    }
    podium.replaceChildren(...places)
  }
  function finish(race) {
    const win=race.winner===race.me || !!(race.me.team && race.winner?.team===race.me.team)
    const panel=el('results')
    panel.classList.toggle('winner',win)
    panel.classList.add('celebrate')
    panel.append(flash)
    show('🏁 比赛完成')
    sound.item('flag')
    el('resultTitle').textContent=(win?'🏆 胜利！':'🏁 冲线！')+'第 '+race.rank+' 名'
    panel.onpointerdown=()=>panel.classList.remove('celebrate')
    panel.onkeydown=()=>panel.classList.remove('celebrate')
  }
  return {reset,update,finish,standings}
}
