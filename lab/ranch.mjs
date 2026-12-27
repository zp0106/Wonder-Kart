// Red timber barns on the high side of the same ridge as the meadow windmills.
// Use the existing primitive batches for roof beams, fences, hay and sunflowers.
export function barn({local,box,tube,cone},position) {
  const part=local(position)
  const red=0xda3d31, white=0xfff6d7, roof=0x334681
  part(box,red,0,2.5,0,10,6.4,8)
  part(box,red,0,5.7,0,6.9,6.9,7.97,Math.PI/4)
  for(const side of [-1,1]){
    part(box,roof,side*2.72,7.96,0,7.86,.43,9.3,-side*.77)
    part(box,white,side*2.72,7.77,4.63,7.86,.36,.19,-side*.77)
    part(box,white,side*4.79,2.73,4.05,.38,5.47,.14)
    part(box,white,side*1.97,2.13,4.05,.25,4.24,.14)
    part(box,white,0,2.05,4.09,5.4,.26,.16,side*.78)
    part(box,white,side*.98,6.98,4.03,.19,1.92,.12)
  }
  part(box,white,0,5.52,4.06,10,.41,.19)
  part(box,white,0,4.2,4.08,4.2,.23,.17)
  part(box,0x8d2434,0,2,4,3.95,4,.12)
  part(box,roof,0,6.98,4,1.96,1.66,.11)
  for(const h of [6.1,7.87]) part(box,white,0,h,4.04,2.19,.17,.18)
  part(tube,0xc3e0e7,7,5,-1,2.26,11.4,2.26)
  for(let i=1;i<5;i++) part(tube,0x7299be,7,2.35*i,-1,2.31,.22,2.31)
  part(cone,red,7,12,-1,2.55,3,2.55)
}

export function ranchFields(kit,track) {
  const {local,tube,box,ball,shrub,rand}=kit
  // Perimeter fence parallels the slope. Posts remain beyond the physical rail.
  for(const [start,end,side] of [[24,116,-1],[136,250,1],[357,494,-1],[547,641,-1],[653,770,1]]){
    for(let s=start;s<end;s+=4) {
      const p=track.at(s,side*16.4)
      const next=track.at(s+4,side*16.4)
      const span=Math.hypot(next.x-p.x,next.z-p.z)
      const fence=local(p)
      fence(box,0xf6dfb9,0,.69,0,.27,1.64,.27)
      for(const y of [.58,1.16]) {
        const dy=next.y-p.y
        kit.add(box,0xfff6d3,(p.x+next.x)/2,p.y+y+dy/2,(p.z+next.z)/2,
          .16,.21,Math.hypot(span,dy)+.18,Math.atan2(p.x-next.x,p.z-next.z),0,Math.atan2(dy,span))
      }
      if(rand()<.47){
        for(let i=0;i<3;i++) {
          const x=side*(.54+rand()*1.9), h=.98+rand()*.9
          fence(tube,0x44954f,x,h*.5,-i,.055,h,.055)
          fence(ball,0xffc716,x,h,-i,.53,.52,.23)
          fence(shrub,0xaa4c1e,x,h,.18-i,.3,.3,.11)
        }
      }
    }
  }
  for(const [s,offset] of [[69,-27],[148,29],[373,-25],[575,24],[746,-26]]) {
    const p=track.at(s,offset)
    barn(kit,{...p,y:0,yaw:p.yaw-Math.sign(offset)*.86})
  }
  for(const [s,offset] of [[31,20],[124,-20],[164,21],[290,-20],[468,-20],[520,21],[665,21],[799,-21]]) {
    const p=track.at(s,offset)
    const hay=local({...p,y:p.y*.72})
    for(const [x,y] of [[-1.51,1],[1.51,1],[0,3.05]]){
      hay(box,0xffb118,x,y,0,2.89,2.05,2.45)
      for(const side of [-1,1]) hay(box,0xcb7a24,x+side*.85,y,0,.18,2.12,2.51)
      hay(box,0xffde55,x,y+.78,0,2.95,.3,2.52)
    }
  }
}
