import {borders} from './verges.mjs'
import {panels} from './forest.mjs'
import {oasisScenery} from './oasis.mjs'
import { coast, lighthouse } from './coast.mjs'
import { harborDocks } from './harbor.mjs'
import { ranchFields, barn } from './ranch.mjs'
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry,
  DodecahedronGeometry, IcosahedronGeometry, Float32BufferAttribute, InstancedMesh,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D,
  PlaneGeometry, SphereGeometry, SRGBColorSpace
} from 'three'

// The road, shoulders, markers and rails all share the driver's course sampler.
// Every wide strip uses the same cross-sections, including the last seam.
const navy = 0x132d51, cream = 0xfff8de, snow = 0xfffefa, yellow = 0xffbc11
const red = 0xff422d, aqua = 0x0797ce
const tau = Math.PI * 2

function patches(scene, detail = false) {
  const vertices = [], colors = [], indices = [], tints = new Map()
  function quad(color, a, b, c, d) {
    const i = vertices.length / 3
    if (!tints.has(color)) tints.set(color, new Color(color))
    const { r,g,b:blue } = tints.get(color)
    for (const v of [a,b,c,d]) {
      vertices.push(...v)
      colors.push(r,g,blue)
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function finish() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(vertices,3))
    geo.setAttribute('color', new Float32BufferAttribute(colors,3))
    geo.setIndex(indices)
    const mat = new MeshBasicMaterial({ vertexColors:true, polygonOffset:detail,
      polygonOffsetFactor:-1, polygonOffsetUnits:-2 })
    scene.add(new Mesh(geo,mat))
  }
  return { quad,finish }
}

function point(p, offset, lift = 0) {
  return [p.x + offset * Math.cos(p.yaw), p.y + lift, p.z - offset * Math.sin(p.yaw)]
}

function pavement(scene, track) {
  const floor = patches(scene), marks = patches(scene,true)
  const step = track.length / (Math.ceil(track.length / 12) * 6)
  const roadAt = (s, offset, lift = 0) => point(track.at(s),offset,lift)
  const slices = []
  for (let s = 0; s < track.length - 1e-6; s += step) {
    const jump = track.jump
    const divisions = jump && s > jump.start-3 && s < jump.end+1 ? 6 : 1
    for (let j = 0; j < divisions; j++) slices.push(track.at(s + step*j/divisions))
  }
  const coastal=track.series==='coast'
  const docks=track.id==='harbor'
  const ranch=track.id==='ranch'
  const grass = track.series==="polar"?[0xe4faff,0xd3f2ff,0xa9e8ff,0xbfeeff]:track.devices?[0xffcc71,0xf5bd5e,0xf2a448,0xf9b057]:[0xa9dd45, 0xa1d642, 0x90cf3a, 0x8dcc37]
  if(track.id==='forest')panels(track,(s,end,l,r,h)=>{
    const a=track.at(s),b=track.at(end)
    const strip=(x,z,c,y=h)=>floor.quad(c,point(a,x,y),point(a,z,y),point(b,z,y),point(b,x,y))
    if(h){
      strip(l,r,s%4===1?0xea9b54:0xd98439,h+.015)
      marks.quad(0x572c19,roadAt(s,l,h+.03),roadAt(s,r,h+.03),roadAt(s+.09,r,h+.03),roadAt(s+.09,l,h+.03))
      return
    }
    for(const side of [-1,1]){
      if(!r&&side===1)continue
      const band=(x,z,c)=>side>0?strip(x,z,c):strip(-z,-x,c)
      const roots=track.at(s,side*4).surface==='roots'
      band(0,7.75,roots?s%4?0x976035:0xb37243:0xc58950)
      band(7.75,8.1,s%8<4?0xffcd42:cream)
      band(8.1,14,0x69b541)
      const x=14*side
      const face=side>0?[a,b]:[b,a]
      const [u,v]=face
      floor.quad(0x844725,point(u,x),point(v,x),point(v,x,-v.y-9),point(u,x,-u.y-9))
    }
    if(r&&s%8<4)strip(-.09,.09,cream,.03)
  })
  else for (let i = 0; i < slices.length; i++) {
    const a = slices[i], b = slices[(i+1) % slices.length]
    const tile = Math.floor((a.s + .0001)/step)
    const w = a.halfWidth, v = b.halfWidth
    // Subtle colour falloff towards the tarmac edges.
    const band = (l,r,u,t,color) => floor.quad(color,point(a,l),point(a,r),point(b,t),point(b,u))
    const bridge=track.bridge && a.s>track.bridge.start && a.s<track.bridge.end
    const tarmac=track.series==="polar"?0x596897:track.devices?0x966357:coastal ? bridge ? 0x465776 : 0x516b82 : ranch ? 0x756976 : 0x61697b
    const timber=docks && bridge
    band(-w+.72,w-.72,-v+.72,v-.72,timber ? tile%2 ? 0xbe7040 : 0xd48850 : tarmac)
    if (a.pier!==null && b.pier!==null) {
      // The same branch sampler draws either side, tapering into the road.
      const side=Math.sign(track.shortcut.offset)
      const d=track.shortcut.halfWidth
      const lo=Math.max(w-.3,side*a.pier-d), hi=Math.max(lo,side*a.pier+d)
      const endLo=Math.max(v-.3,side*b.pier-d),endHi=Math.max(endLo,side*b.pier+d)
      if(hi>lo || endHi>endLo) {
        const plank=(left,right,nextLeft,nextRight,paint,y)=>{
          const strip=[point(a,left*side,y),point(a,right*side,y),
            point(b,nextRight*side,y),point(b,nextLeft*side,y)]
          marks.quad(paint,...(side>0?strip:strip.reverse()))
        }
        plank(lo,hi,endLo,endHi,docks ? tile%2 ? 0x23a694 : 0x29baa3 : coastal ? tile%2 ? 0xdb8a44 : 0xe49c56 : 0xc2854d,.018)
        if(ranch) for(const lane of [-1.1,1.1]) {
          const x=Math.max(lo,Math.abs(a.pier)+lane), z=Math.max(endLo,Math.abs(b.pier)+lane)
          if(x>lo && z>endLo) plank(x,x+.5,z,z+.5,0xeab672,.028)
        }
        plank(Math.max(lo,hi-.22),hi,Math.max(endLo,endHi-.22),endHi,0xfff5cc,.032)
        if(side*a.pier>d+w) plank(lo,lo+.2,endLo,endLo+.2,0xfff5cc,.032)
      }
    }
    for(const zone of track.strips||[]) {
      if(a.s<zone.start || a.s>=zone.end) continue
      const {lo,hi,surface}=zone
      const patch=(l,r,color,y)=>marks.quad(color,
        point(a,l,y),point(a,r,y),point(b,r,y),point(b,l,y))
      if(surface==='ice'||surface==='target'){
        patch(lo,hi,surface==='ice'?0x65cdeb:0x16c59e,.027)
        const x=lo+(hi-lo-1)*((tile%6)/6)
        patch(x,x+.85,0xdfffff,.033)
      }else if(surface==='puddle'){
        patch(lo,hi,tile%2?0x39c7db:0x56d8e2,.022)
        patch(lo+.4+(tile%3),lo+1.9+(tile%3),0xc2fffa,.03)
      } else if(surface==='quicksand'){
        patch(lo,hi,tile%2?0xd28332:0xf2b24c,.02)
        patch(hi-1.7-(tile%4),hi-.8-(tile%4),0xa55b23,.03)
      } else if(surface==='sand') patch(lo,hi,tile%2?0xe9ad57:0xffc777,.021)
      else if(surface==='wet'){
        patch(lo,hi,tile%3 ? 0x479dc1 : 0x4595c1,.019)
        const x=lo+.63*(tile%4)
        patch(x,x+1.29,0x91e3ef,.031)
      } else if(surface==='launch') {
        patch(lo,hi,0xe36222,.02)
        patch(lo,lo+.17,cream,.028)
        patch(hi-.17,hi,cream,.028)
        const mid=(lo+hi)/2
        for(const dir of [-1,1]) {
          const gap=(b.s-a.s)*.48
          const arm=[roadAt(a.s,mid+1.57*dir,.033),roadAt(a.s+gap,mid,.033),
            roadAt(b.s,mid,.033),roadAt(a.s+gap,mid+1.57*dir,.033)]
          marks.quad(yellow,...(dir>0?arm.reverse():arm))
        }
      }
    }
    for (const side of [-1,1]) {
      const span = (l,r,u,t,color) => side > 0 ? band(l,r,u,t,color) : band(-r,-l,-t,-u,color)
      span(w-.72,w-.5,v-.72,v-.5,0x5c6376)
      span(w-.5,w-.32,v-.5,v-.32,snow)
      span(w-.32,w,v-.32,v,0x474e61)
      span(w,w+.64,v,v+.64,tile % 2 ? docks ? yellow : coastal ? 0x0dbfc9 : ranch ? 0xff9439 : red : cream)
      span(w+.64,w+.79,v+.64,v+.79,0x688c46)
      const stripe = Math.floor(tile / 2) % 2
      if (docks) {
        span(w+.79,track.rail,v+.79,track.rail, stripe ? 0x91aab6 : 0x88a1b2)
        span(track.rail,16,track.rail,16, stripe ? yellow : navy)
        const base=p=>point(p,side*16,-p.y-1.4)
        if(side>0) floor.quad(navy,point(a,16),base(a),base(b),point(b,16))
        else floor.quad(navy,base(a),point(a,-16),point(b,-16),base(b))
      } else if (coastal) {
        const sand=bridge ? (stripe ? 0xbde1df : 0xb5d9de) : (stripe ? 0xffdb85 : 0xffdf95)
        span(w+.79,track.rail,v+.79,track.rail,sand)
        span(track.rail,16,track.rail,16,cream)
        const edge=p=>point(p,side*((p.s>22 && p.s<104)?16:20+1.85*Math.sin(p.s/7)), -p.y-1.4)
        if(side>0) floor.quad(0xedb469,point(a,16),edge(a),edge(b),point(b,16))
        else floor.quad(0xedb469,edge(a),point(a,-16),point(b,-16),edge(b))
      } else {
        span(w+.79,track.rail,v+.79,track.rail,grass[stripe])
        span(track.rail,17,track.rail,17,grass[2+stripe])
        // Continue the bank out to the meadow under the elevated parts.
        const edge = p => point(p, side*(track.profile?18:31), -p.y-.55)
        if (side > 0) floor.quad(track.profile?grass[2]:0x94d047,point(a,17),edge(a),edge(b),point(b,17))
        else floor.quad(track.profile?grass[2]:0x94d047,edge(a),point(a,-17),point(b,-17),edge(b))
      }

      const inRamp = track.jump && a.s > track.jump.start-2 && a.s < track.jump.lip+1
      if (tile % 3 === 0 && !inRamp && Math.abs(a.s-track.arch) > 3) {
        const l = side * 2.1 - .06, r = l + .12
        marks.quad(0xe1e3e4,point(a,l),point(a,r),point(b,r),point(b,l))
      }
    }
  }
  // Start stripe and ramp warning chevrons, flush with the driving surface.
  const half = track.at(track.arch).halfWidth
  const unit = 2*(half-.5)/22
  for (let j = 0; j < 3; j++) for (let i = 0; i < 22; i++) {
    const x = (i-11)*unit, s = track.arch+(j-1.5)*unit
    marks.quad((j+i)%2 ? snow : navy, roadAt(s,x), roadAt(s,x+unit),
      roadAt(s+unit,x+unit), roadAt(s+unit,x))
  }
  if (track.jump) {
    for (let s = track.jump.start; s < track.jump.lip-2; s += 3.5) {
      for (const side of [-1,1]) {
        for (let j = 0; j < 8; j++) {
          const l = j*.58*side, r = (j+1)*.58*side
          const a = Math.min(l,r), b = Math.max(l,r)
          const u = s-Math.abs(a)*.35, v = s-Math.abs(b)*.35
          marks.quad(yellow,roadAt(u,a,.008),roadAt(v,b,.008),roadAt(v+.78,b,.008),roadAt(u+.78,a,.008))
        }
      }
    }
  }
  if (track.shortcut) {
    const cut=track.shortcut
    const sign=Math.sign(cut.offset)
    for(const s of [cut.start+15,cut.start+23,cut.start+31,cut.split+5,(cut.split+cut.merge)/2,cut.merge-4,cut.merge+10,cut.merge+16]){
      const center=track.at(s).pier
      for (const side of [-1,1]) {
        const skew=sign*(s<cut.split?.72:s>cut.merge?-.72:0)
        const half=[roadAt(s-.88,center+side*1.1-skew*.88,.045),
          roadAt(s,center,.045),roadAt(s+.78,center+skew*.78,.045),
          roadAt(s-.1,center+side*1.1-skew*.1,.045)]
        marks.quad(cream,...(side>0?half.reverse():half))
      }
    }
  }
  floor.finish()
  marks.finish()
}

// Batch all fixed pieces per primitive. Flat daylight shading keeps distant
// foliage legible without a shadow map or external textures.
function instances(scene) {
  const list = new Map()
  const pose = new Object3D()
  function add(shape, color, x,y,z, sx,sy,sz, yaw = 0, roll = 0, pitch = 0) {
    if (!list.has(shape)) list.set(shape,[])
    pose.position.set(x,y,z)
    pose.rotation.set(pitch,yaw,roll,'YXZ')
    pose.scale.set(sx,sy,sz)
    pose.updateMatrix()
    list.get(shape).push([pose.matrix.clone(),new Color(color)])
  }
  function finish() {
    const mat = new MeshLambertMaterial({flatShading:true})
    for (const [geometry,items] of list) {
      const batch = new InstancedMesh(geometry,mat,items.length)
      items.forEach(([matrix,color],i) => {
        batch.setMatrixAt(i,matrix)
        batch.setColorAt(i,color)
      })
      scene.add(batch)
    }
  }
  return { add,finish }
}

function banner(scene, p) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 192
  const c = canvas.getContext('2d')
  c.fillStyle = '#102851'
  c.fillRect(0,0,1536,192)
  c.fillStyle = '#178ac2'
  for (let x = 172; x < 1320; x+=58) {
    c.beginPath()
    c.moveTo(x,192)
    c.lineTo(x+65,0)
    c.lineTo(x+94,0)
    c.lineTo(x+29,192)
    c.fill()
  }
  c.fillStyle = '#fffdee'
  for (const x of [0,1344]) for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    if ((i+j)%2) c.fillRect(x+i*48,j*48,48,48)
  }
  c.font = 'italic 1000 132px Arial, sans-serif'
  c.lineWidth = 20
  c.strokeStyle = '#0e2849'
  c.lineJoin = 'round'
  const a = c.measureText('WONDER').width
  const b = c.measureText('KART').width
  const x = (1536-a-b-37)/2
  for (const [word,color,dx] of [['WONDER','#fffce8',x],['KART','#ffcf18',x+a+37]]) {
    c.strokeText(word,dx,151)
    c.fillStyle = color
    c.fillText(word,dx,143)
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const sign = new Mesh(new PlaneGeometry(16,2),new MeshBasicMaterial({map}))
  sign.position.set(p.x,p.y+5.75,p.z)
  sign.rotation.y = p.yaw
  scene.add(sign)
}

export function meadow(scene, track) {
  pavement(scene,track)
  let seed = 17001
  const rand = () => (seed = seed * 16807 % 2147483647)/2147483647
  const box = new BoxGeometry(), tube = new CylinderGeometry(1,1,1,9)
  const cone = new CylinderGeometry(0,1,1,8)
  const ball = new DodecahedronGeometry(1,0)
  const shrub = new IcosahedronGeometry(1,0)
  const dome = new SphereGeometry(1,10,5)
  const {add,finish} = instances(scene)
  const coastal=track.series==='coast'
  const docks=track.id==='harbor'
  if(track.id==="forest") add(box,0x277647,0,-9,0,1200,1,1200)
  else if(!coastal) add(box,track.series==="polar"?0xb4deff:track.devices?0xeaa25a:0x96d73f,0,-1,0,1100,1,1100)
  const plinth = track.rail + .7
  const start = track.at(track.arch)
  banner(scene,start)
  function local(p) {
    return (shape,color,x,y,z,w,h,d,roll=0) => {
      const ca = Math.cos(p.yaw), sa = Math.sin(p.yaw)
      add(shape,color,p.x+x*ca+z*sa,p.y+y,p.z-x*sa+z*ca,w,h,d,p.yaw,roll)
    }
  }
  const gate = local(start)
  gate(box,navy,0,5.75,-.44,16.2,2.24,.84)
  gate(box,yellow,0,4.59,-.4,16.3,.18,.88)
  gate(box,red,0,6.92,-.4,16.3,.15,.88)
  for (const side of [-1,1]) {
    const distance = plinth-8
    gate(box,navy,side*plinth,3.24,-.5,.92,6.48,1.12)
    gate(box,yellow,side*plinth,1.48,-.5,1.17,2.96,1.34)
    gate(box,red,side*plinth,5.98,-.5,1.35,1.32,1.38)
    gate(box,cream,side*plinth,6.8,-.5,1.25,.35,1.25)
    gate(box,red,side*(plinth-distance*.5),5.98,-.5,distance,1,.86)
    gate(box,yellow,side*(plinth-distance*.5),5.43,-.5,distance,.15,.9)
    gate(box,navy,side*(plinth-distance*.5),4.5,-.5,Math.hypot(distance,2),.34,.4,-side*.44)
    for (let i = 0; i < 3; i++) {
      gate(box,cream,side*(8.72+i*.88),5.97,-.04,.41,1.05,.04,side*.41)
      gate(box,navy,side*plinth,1.16+i*.48,.21,1.2,.2,.09)
    }
  }

  for (const {s,offset,radius:r} of track.obstacles) {
    const {x,y,z} = track.at(s,offset)
    for (const i of [0,1,2]) {
      add(tube,i===1 ? cream : red,x,y+.245+i*.46,z,r,.43,r)
    }
    add(tube,navy,x,y+1.395,z,r*.6,.04,r*.6)
  }
  for (const l of track.legs) {
    if (!l.k) continue
    const turn = -Math.sign(l.k)
    // Converging braking bars before the two switchbacks.
    if(track.profile && Math.abs(l.k)>.04){
      for(const d of [42,30,21,15]){
        const p=track.at(l.s-d),mark=local(p)
        for(const side of [-1,1])mark(box,d>24?yellow:red,side*(p.halfWidth-1.8),.055,0,1.9,.05,.52)
      }
    }
    for (let d = 6; d < l.span; d+=13) {
      const p = track.at(l.s+d,-turn*(track.rail+.6))
      p.yaw += turn*.49
      const board = local(p)
      board(box,cream,0,.9,0,.19,1.8,.15)
      board(box,yellow,0,1.96,0,2.48,1.54,.13)
      board(box,navy,0,1.96,.08,2.36,1.42,.06)
      for (const x of [-.48,.48]) for (const i of [-1,1]) {
        board(box,yellow,x,1.96+i*.22,.125,.82,.31,.04,-turn*i*.72)
      }
    }
  }

  for (const side of [-1,1]) {
    for (let s = -5; s < track.length-9; s+=9.5) {
      const p = track.at(s,side*(track.rail+1.55))
      if(track.id==='forest'&&(s>120&&s<210||s%38>10))continue
      if (p.curvature || Math.abs(s-track.arch) < 3) continue
      const flag = local(p)
      const stripe = track.id==="forest"?0x0b7c58:Math.floor((s+5)/9.5) % 2 ? red : aqua
      flag(tube,cream,0,2.52,0,.067,5.04,.067)
      flag(ball,yellow,0,5.11,0,.14,.14,.14)
      flag(box,stripe,side*.69,3.61,0,1.35,2.7,.054)
      for (const j of [-1,0,1]) flag(box,snow,side*.69,3.62+j*.39,0,1.42,.18,.09,side*.36)
    }
  }

  const kit={box,tube,cone,ball,shrub,dome,add,local,rand}
  const ranch=track.id==='ranch'
  borders(kit,track)
  if(track.id==='forest'){}else if(track.series==='polar'){
    lighthouse(kit,track.at(44,-41))
    for(let s=0;s<track.length;s+=11)for(const side of [-1,1]){
      const p=track.at(s,side*(21+rand()*6))
      if(Math.abs(track.nearest(p.x,p.z).offset)<19)continue
      const make=local(p),h=6+rand()*18
      make(cone,side>0?0x5fb9eb:0x5574b5,0,h*.45-3,0,6,h+6,6)
      make(cone,0xe8ffff,0,h*.8,0,3,h*.5,3)
    }
    if(track.id==='falls'){
      for(let s=394;s<477;s+=4){
        const ledge=local(track.at(s,-23))
        ledge(box,0x36638f,0,-7,0,9,56,4.5)
        ledge(box,s%8===2?0x65dafa:0xb5fcff,4.7,-10,0,1.1,60,4.1)
        ledge(cone,0xd8ffff,5,15,0,1.65,11+s%7,1.65,Math.PI)
        ledge(ball,0xe5ffff,6,-2,0,2.3,1.2,2.6)
      }
      for(let s=379;s<498;s+=7)for(const side of [-1,1]){
        const bridge=local(track.at(s,side*11))
        bridge(box,0x4076ac,0,-14,0,1.5,32,1)
        bridge(box,0x96ffff,0,2,0,.55,.5,7.2)
      }
    }
    for(let s=track.cave?.[0];s<track.cave?.[1];s+=7){
      const arch=local(track.at(s,0))
      for(const side of [-1,1])arch(box,0x4e8abc,side*15,4,0,2,10,7.2)
      arch(box,0x8acfea,0,9,0,32,2,7.2)
      for(let j=-3;j<=3;j++)arch(cone,j%2?0x60ffe2:0xe8ffff,j*4,7.3,0,.65,1+rand()*3,.7,Math.PI)
    }
  }else if(track.id==='oasis') oasisScenery(kit,track,lighthouse)
  else if(track.id==='canyon'){
    lighthouse(kit,track.at(42,-46))
    for(let s=0;s<track.length;s+=13) for(const side of [-1,1]){
      const p=track.at(s,side*(22+rand()*6))
      if(Math.abs(track.nearest(p.x,p.z).offset)<20) continue
      const make=local(p),h=6+rand()*19
      if(s>84 && (side>0||s<600)){
        for(let i=0;i<5;i++) make(tube,[0x98412f,0xbc5535,0xf19654,0xb34829,0xffbb64][i],0,(i+.5)*h/5-2,0,7.5-i*.8,h/5+.1,15-i*1.5)
      }
      if(s%3===0){
        make(tube,0x168364,-side*4,1.75,0,.8,4,.8)
        make(box,0x259757,-side*3.4,1.7,0,1.5,.5,.5)
        make(tube,0x259757,-side*2.8,2.2,0,.5,1.5,.5)
      }
    }
  }
  else if(docks) harborDocks(kit,track)
  else if(coastal) coast(kit,track)
  else {
    // The same harbour beacon is visible across the divide on both circuits.
    lighthouse(kit,track.at(ranch?806:608,-47))
    if(ranch) ranchFields(kit,track)
    else barn(kit,track.at(62,-26))
  }
  // Two rings of hills. Radius is constrained by the nearest section, not
  // just the section used to place a hill, so the S-bend remains clear.
  const hills = [0x31aa78,0x81c846,0x70bd44,0x38b260]
  if(!coastal && !track.devices) for (const side of [-1,1]) {
    for (let s = 0; s < track.length; s += globalThis.wkBoot?.low?42:side < 0 ? 12 : 32) {
      const p = track.at(s,side*(43+17*rand()))
      const space = track.nearest(p.x,p.z)
      const centre = track.at(space.s)
      const size = Math.min(15+14*rand(), Math.hypot(p.x-centre.x,p.z-centre.z)-16)
      if (size < 12) continue
      add(dome,hills[Math.floor(rand()*4)],p.x,-4,p.z,size,8+rand()*11,size)
      if (side < 0) {
        const q = track.at(s,-85-rand()*30)
        add(dome,s%24 ? 0x358faa : 0x2a969b,q.x,-6,q.z,34,24+rand()*20,33)
      }
    }
    for (let s = 0; s < track.length; s += globalThis.wkBoot?.low?24:ranch ? 13+rand()*8 : 5+rand()*4) {
      const p = track.at(s,side*((ranch ? 26 : 14)+rand()*2.6))
      if(ranch) p.y*=Math.max(0,(31-Math.abs(p.offset))/14)
      const w = 1.5+rand()*1.3
      const h = w*(1.1+.45*rand())
      const plant = local(p)
      plant(shrub,0x68ac32,0,.015,0,w*1.02,.05,w)
      plant(tube,0x965333,0,1.42,0,.33,3.1,.33)
      if (rand()<.45) {
        plant(cone,0x158654,0,1.6+h*.5,0,w,h*1.3,w)
        plant(cone,0x5ac641,0,2.3+h*.98,0,w*.83,h*1.21,w*.83)
      } else {
        plant(ball,0x26933c,0,2.95,0,w,h*.62,w)
        plant(ball,0x8acb22,-.24,3.2+h*.36,0,w*.91,h*.68,w*.93)
        plant(ball,0x69b52d,w*.62,3,w*.32,w*.58,w*.6,w*.6)
      }
      for (let j=0;j<3;j++) {
        plant(shrub,j===1 ? 0x388a43 : 0x73bb37,side*.2,.45,w+j*.94,1.3,.6+rand()*.68,1.2)
      }
    }
    // Clusters of daisies sit just outside the red-white kerb.
    for (let i=0;i<78;i++) {
      const s = rand()*track.length
      const offset = Math.min(track.rail-.65,track.at(s).halfWidth+1.3+2.8*rand())
      const petals = [snow,0xffce1d,0xff7b5b,snow][i%4]
      for (let j=0;j<4;j++) {
        const p = track.at(s+rand()*1.7,side*offset+rand()*.84-.42)
        if(p.onShortcut) continue
        const h = .12+rand()*.2
        add(cone,0x47a833,p.x,p.y+h*.5,p.z,.095,h,.095)
        add(shrub,petals,p.x,p.y+h,p.z,.115,.074,.115)
      }
    }
  }

  // Place billowy clouds above the circuit without texture downloads.
  for (let s=0;s<track.length;s+=24) {
    const p=track.at(s,rand()*96-56)
    const cloud=local(p), height=18+rand()*25
    for (let j=-2;j<=2;j++) {
      cloud(dome,snow,j*4.4,height-.3*Math.abs(j),0,5,2+(2-Math.abs(j))*1.5,4.3)
    }
  }

  // Hot-air balloons act as distant landmarks. Reuse the cloud and pole meshes.
  for (const [s,offset,hue] of [[70,22,red],[246,-24,yellow],[428,-19,aqua],[560,16,red]]) {
    const sky = local(track.at(s,offset))
    sky(dome,hue,0,16,0,3.9,4.7,3.9)
    sky(tube,cream,0,15.8,0,3.8,1.42,3.8)
    sky(tube,yellow,0,15.8,0,3.86,.38,3.86)
    sky(box,0xa06332,0,10.1,0,1.53,1.25,1.53)
    sky(box,0xf2a03a,0,10.62,0,1.75,.25,1.75)
    for (const side of [-1,1]) sky(tube,navy,side*.94,11.35,0,.067,1.8,.067,-side*.31)
  }

  if(!track.mills.length) {
    finish()
    return ()=>{}
  }
  const towers = new CylinderGeometry(1.28,2.04,10.8,10)
  const sails = []
  for (const [s,offset] of track.mills) {
    const p=track.at(s,offset)
    p.y *= Math.max(0,Math.min(1,(31-Math.abs(offset))/14))
    p.yaw += offset > 0 ? -.41 : .41
    const mill = local(p)
    mill(towers,cream,0,4.6,0,1,1,1)
    mill(cone,red,0,11.45,0,2.14,3.8,2.14)
    mill(tube,navy,0,9.92,0,1.58,.25,1.58)
    for (let y=2;y<=7;y+=2.5) mill(box,navy,0,y,1.8-y*.055,.75,1.2,.34)
    mill(ball,yellow,0,9.7,2.28,.72,.72,.72)
    sails.push({p, phase:rand()*tau})
  }
  finish()

  // One batch for all moving blades, even with several mills in view.
  const rotor = new InstancedMesh(box,new MeshLambertMaterial(),sails.length*8)
  const blade = new Object3D()
  for (let i=0;i<rotor.count;i++) rotor.setColorAt(i,new Color(i%2 ? red : snow))
  rotor.frustumCulled=false
  scene.add(rotor)
  function spin(seconds) {
    let i=0
    for (const {p,phase} of sails) {
      const ca=Math.cos(p.yaw), sa=Math.sin(p.yaw)
      for (let j=0;j<4;j++) {
        const angle=phase+j*tau/4+seconds*.48
        for (const tip of [false,true]) {
          const d=tip ? 5.65 : 2.6, x=-d*Math.sin(angle)
          blade.rotation.set(0,p.yaw,angle,'YXZ')
          blade.position.set(p.x+x*ca+2*sa,p.y+9.7+d*Math.cos(angle),p.z-x*sa+2*ca)
          blade.scale.set(.84,tip ? .92 : 5.2,.19)
          blade.updateMatrix()
          rotor.setMatrixAt(i++,blade.matrix)
        }
      }
    }
    rotor.instanceMatrix.needsUpdate=true
  }
  spin(0)
  return spin
}
