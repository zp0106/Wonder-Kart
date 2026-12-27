// Working waterfront on the far side of Rainbow Bay. Reuse the coast's water,
// beacon and existing instanced geometry; the port needs no extra materials.
import { lighthouse, sea } from './coast.mjs'

const ink=0x143660, white=0xfff7dc, gold=0xffb416, red=0xff493d
const freight=[red,0x09ada7,0x3880dc,0xff8236,0x9966da,gold]

export function harborDocks(kit,track) {
  const {local,box,tube,ball,dome}=kit
  sea(kit,track)

  // Coastal highway runs past the beacon and over the inlet to Rainbow Bay.
  lighthouse(kit,track.at(132,-34))
  const road=local({x:-51,y:0,z:-50,yaw:.15})
  road(box,ink,0,2.5,0,12,1,166)
  for(const side of [-1,1]) road(box,white,5.8*side,3,0,.6,.9,166)
  for(let z=-79;z<82;z+=16) {
    road(tube,white,0,.1,z,1.6,4.4,1.6)
    road(box,gold,0,3,z,.25,.1,5)
  }
  const arc=local({x:-63,y:3,z:-129,yaw:-.4})
  for(let i=0;i<18;i++) for(const [j,color] of [red,gold,0x30e4ab].entries()) {
    const a=(i+.5)*Math.PI/18,r=13-1.5*j
    arc(box,color,r*Math.cos(a),r*Math.sin(a),0,2.4,1.55,2,a-Math.PI/2)
  }

  function container(make,x,y,z,index) {
    const paint=freight[index%freight.length]
    make(box,paint,x,y,z,8.2,3.3,3.3)
    for(const sign of [-1,1]) {
      make(box,white,x+sign*3.93,y,z,.18,3.36,3.42)
      make(box,ink,x,y+sign*1.58,z,8.27,.14,3.45)
    }
    for(let i=-3;i<=3;i++) make(box,paint,x+i,y,z,.17,3.1,3.53)
    make(box,white,x-2.6,y+.53,z,1.9,1,3.6)
    make(box,red,x-2.6,y+.53,z,1.1,.26,3.68)
  }
  // Clear overhead even with an airborne kart. A suspended box and hazard
  // chevrons mark the loading yard, the exit to the trestle and the home run.
  for(const [s,x] of [[53,6],[266,-7],[764,3]]) {
    const make=local(track.at(s))
    for(const side of [-1,1]){
      make(box,ink,side*17.5,-1,0,4,5,6)
      make(box,gold,side*17.5,8,0,2,16,2)
      make(box,gold,side*14.8,12,0,1.1,8,1.6,-side*.79)
      for(let i=0;i<3;i++) make(box,ink,side*17.5,2+i,0,2.06,.47,2.1)
      make(tube,ink,x+side*3,12,0,.065,5,.065)
    }
    make(box,gold,0,15.7,0,44,2.4,3)
    for(let i=-10;i<=10;i++) make(box,ink,i*2,15.7,0,.62,2.4,3.1,-.46)
    make(box,ink,x,14.5,0,9,.92,4)
    make(box,white,15,14.1,0,4,4.7,3.9)
    make(box,ink,15,14.5,0,3.6,2.4,4.1)
    make(ball,red,15,17.25,0,.61,.8,.61)
    container(make,x,9,0,s)
  }
  for(const [s,side] of [[30,-1],[82,1],[129,-1],[165,1],[215,-1],[250,-1],
    [320,1],[453,1],[500,-1],[542,1],[569,-1],[718,-1],[784,1],[850,-1],[898,1]]) {
    const p=track.at(s,20*side)
    const make=local({...p,yaw:p.yaw+Math.PI/2})
    const depth=p.y+2.5
    make(box,ink,0,-depth/2,0,18,depth,8.3)
    make(box,white,0,0,0,18,.24,8.3)
    container(make,-4.2,1.8,0,s)
    container(make,4.2,1.8,0,s+1)
    if(s%3) container(make,4.2*side,5.16,0,s+2)
  }
  // Timber deck mooring posts and a freight ship alongside each berth.
  for(let s=336;s<439;s+=12) for(const side of [-1,1]) {
    const p=track.at(s,side*16.4),make=local(p)
    make(tube,ink,0,-p.y/2,0,.58,p.y+4,.58)
    make(tube,gold,0,1.85,0,.6,.62,.6)
  }
  for(const [s,offset] of [[245,35],[390,-38],[553,48],[747,-45]]) {
    const p=track.at(s,offset)
    const ship=local({...p,y:-1.3,yaw:p.yaw+Math.PI/2})
    ship(dome,ink,0,0,0,30,5,9)
    ship(box,red,0,1,0,47,2,15)
    ship(box,white,0,3.15,0,46,2.36,13)
    for(let i=0;i<4;i++) for(let j=0;j<2;j++) container(ship,i*8.4-19,6+j*3.35,0,s+i*2+j)
    ship(box,white,15,8,0,10,9,10)
    ship(box,ink,15,10,0,11,1.65,11)
    ship(tube,red,17,14,0,1.7,4,1.7)
    ship(tube,ink,17,16,0,1.76,.86,1.76)
  }
}
