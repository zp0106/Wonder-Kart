import {Group,BoxGeometry,Mesh,MeshLambertMaterial} from 'three'
import {lateral} from './devices.mjs'

export function deviceView(root,track){
  if(!track.devices) return
  const cube=new BoxGeometry(),paints=new Map()
  const models=track.devices.map(d=>{
    const g=new Group()
    root.add(g)
    function box(c,x,y,z,w,h,l,angle=0){
      if(!paints.has(c)) paints.set(c,new MeshLambertMaterial({color:c}))
      const m=new Mesh(cube,paints.get(c))
      g.add(m)
      m.position.set(x,y,z)
      m.scale.set(w,h,l)
      m.rotation.z=angle
      return m
    }
    const {kind,w}=d
    if(kind==='pad'||kind==='spring'||kind==='cliff'){
      const lip=kind==="cliff"
      box(kind==="spring"?0xd92385:lip?0xf07804:0x00abb4,0,.045,lip?1:0,w,.055,lip?4:6)
      for(const z of lip?[.4,2]:[-1.8,0,1.8]) for(const side of [-1,1])
        box(0xffff77,side*w*.22,.089,z,w*.48,.036,.53).rotation.y=-side*.26
    }else if(kind==='crate'){
      for(const s of [-1,1]){
        box(0x914824,s*w*.25,.94,0,w*.49,1.88,1.6)
        box(0xffc16e,0,.94,s*.83,.24,2.2,.09,.7)
        box(0xffc16e,0,.94,s*.83,.24,2.2,.09,-.7)
        box(0xffd177,0,.94+s*.83,0,w,.2,1.8)
      }
    }else{
      box(kind==='rock'?0x87442f:0xd12827,0,.88,0,w,1.76,1.56)
      box(0xffc21d,0,1,0,w+.05,.62,1.62)
      for(let j=-1;j<=1;j++) box(0x21182e,j*w*.29,1,0,.3,.7,1.67,-.42)
      if(kind==='gate'){
        box(0xff4834,0,2,0,.52,.52,.55)
        const p=track.at(d.s)
        for(const side of [-1,1]){
          const sign=box(0xff8424,0,0,0,.55,3,.55)
          root.add(sign)
          const q=track.at(p.s,side*5.9)
          sign.position.set(q.x,q.y+1.5,q.z)
        }
      }
    }
    const p=track.at(d.s,d.x)
    g.rotation.set(Math.atan(p.slope),p.yaw,0,'YXZ')
    const homes=g.children.map(m=>m.position.clone())
    return field=>{
      const time=field?.time??0
      const q=track.at(d.s,lateral(d,time))
      g.position.set(q.x,q.y+(d.upper?4.8:0),q.z)
      if(kind==='gate') g.children[g.children.length-1].visible=Math.sin(time*12)>0
      if(kind!=='crate')return
      const left=(field?.broken[track.devices.indexOf(d)]??0)-time
      g.visible=left<=0||left>8.35
      if(!g.visible)return
      const t=left>0?9-left:0
      g.children.forEach((m,i)=>{
        m.position.copy(homes[i])
        m.position.x+=Math.cos(i*2)*t*5
        m.position.z+=Math.sin(i*2)*t*5
        m.position.y+=t*(6-10*t)
        m.rotation.x=i*t
        m.scale.y=t?Math.max(.01,.52-t):i%4===0?1.88:i%4===3?.2:2.2
      })
    }
  })
  return field=>models.forEach(update=>update(field))
}
