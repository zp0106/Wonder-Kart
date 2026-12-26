// Run from any directory. The diagram uses the same centreline as the physics tests.
import { track } from '../../lab/track.mjs'
import { writeFileSync } from 'node:fs'
const samples=Array.from({length:647},(_,i)=>track.at(i*track.length/647))
const point=({x,z})=>[(143+2.46*x).toFixed(1),(343+2.46*z).toFixed(1)]
const outline=samples.map(p=>point(p).join(',')).join(' ')
const profile=samples.map(({s,y})=>(746+s*.585).toFixed(1)+','+(522-y*17).toFixed(1)).join(' ')
let labels='',marker=''
const keys=[[0,'出发直道'],[88,'右弯 · 草地缓冲区'],[179,'连续弯 · 第一段起伏'],[339,'小跳台 · 黄色箭头'],[492,'第二段起伏 · 回程']]
keys.forEach(([s,text],i)=>{
  const [x,y]=point(track.at(s))
  const dot=(x,y)=>`<circle cx="${x}" cy="${y}" r="17" fill="#ffd03b" stroke="#112944" stroke-width="3"/><text x="${x}" y="${+y+6}" font-weight="bold" text-anchor="middle" font-size="18" fill="#112944">${i+1}</text>`
  marker+=dot(x,y)
  labels+=dot(758,161+i*45)+`<text x="788" y="${168+i*45}" fill="#ffffff" font-size="19">${text}　${s} m</text>`
})
const points=track.safePoints.map(s=>{const [x,y]=point(track.at(s));return `<circle cx="${x}" cy="${y}" r="4" fill="#ffffff"/>`}).join('')
const arrows=[32,129,240,400,566].map(s=>{const p=track.at(s);return `<path transform="translate(${point(p).join(' ')}) rotate(${-p.yaw*180/Math.PI})" d="M-8 8L0 -6 8 8" fill="none" stroke="#9ef4fc" stroke-width="5"/>`}).join('')
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640" font-family="system-ui,sans-serif">
<rect width="1200" height="640" fill="#10294b"/>
<rect x="22" y="22" width="653" height="596" rx="20" fill="#a9dc64"/>
<polygon points="${outline}" stroke-width="54" stroke="white" fill="none"/>
<polygon points="${outline}" stroke-width="48" stroke="#46506a" fill="none"/>
${points}${arrows}${marker}
<g fill="#112944" text-anchor="middle" font-weight="bold">
<text x="350" y="321" font-size="37">欢乐草原</text>
<text x="350" y="360" font-size="21">646.5 m　顺时针</text>
</g>
<g fill="white">
<text x="741" y="84" font-size="32" font-weight="bold">奇趣飞车 · V0.0.2</text>
<text x="741" y="383" font-size="16">白点为安全复位点　·　编号位置按平面里程</text>
<text x="741" y="419" font-size="16">路面高程　0–5.6 m</text>
<polyline points="${profile}" stroke="#ffd03b" stroke-width="5" fill="none"/>
<text x="741" y="554" font-size="15">0 m</text><text x="1126" y="554" text-anchor="end" font-size="15">645.8 m</text>
</g>${labels}</svg>\n`
writeFileSync(new URL('evidence/layout.svg',import.meta.url),svg)
