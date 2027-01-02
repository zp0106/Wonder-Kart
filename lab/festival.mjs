// Cache the route drawing. Only car markers change at race time.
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
    g.strokeStyle='#091938'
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
  g.fillStyle='#ffdf00'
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
  function reset() {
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
      block.textContent=rank+1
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
    sound.item('flag')
    el('resultTitle').textContent=(win?'胜利！':'冲线！')+'第 '+race.rank+' 名'
    panel.onpointerdown=()=>panel.classList.remove('celebrate')
    panel.onkeydown=()=>panel.classList.remove('celebrate')
  }
  return {reset,update,finish,standings}
}
