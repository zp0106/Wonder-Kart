// Rainbow Bay is on the seaward side of the meadow's windmill ridge. Both
// circuits share the lighthouse and mill silhouettes. Static details use the
// meadow's instanced primitives, including all the arch ribs and wave crests.
const white=0xfff9e4, navy=0x163564, coral=0xff424b, gold=0xffc02a
const rainbow=[coral,0xff752e,0xffd732,0x31d78b,0x16cafb,0x4961ed,0xab48eb]
const tau=2*Math.PI

export function lighthouse({local,dome,tube,cone,box},p) {
  const make=local(p)
  make(dome,0xe8ae72,0,-1.2,0,10,3.5,10)
  make(dome,0x8ade56,0,0,0,9,2.5,8)
  for(let i=0;i<6;i++){
    make(tube,i%2?white:coral,0,3+i*2.9,0,3.18-i*.19,3.06,3.18-i*.19)
    if(i%2) make(box,navy,0,3+i*2.9,3.14-i*.19,1,1.55,.16)
  }
  make(tube,navy,0,19.1,0,3.15,.82,3.15)
  make(tube,0xffdf55,0,21,0,1.89,3.2,1.89)
  for(let i=0;i<6;i++) make(tube,navy,2*Math.sin(tau*i/6),21,2*Math.cos(tau*i/6),.14,3.2,.14)
  make(cone,coral,0,24.1,0,3.2,3.4,3.2)
  make(tube,gold,0,26,0,.16,2,.16)
}

export function sea({box,dome,add,rand},track) {
  // Shallows lap against the sandy shoulder. A few flat caps catch the sun.
  add(box,0x019cd6,0,-1.82,0,1100,1,1100)
  for(let s=0;s<track.length;s+=12) for(const side of [-1,1]){
    const p=track.at(s,side*16)
    add(dome,0x06cedb,p.x,-1.42,p.z,12+rand()*4,.16,11+rand()*4)
  }
  for(let i=0;i<475;i++){
    const p=track.at(track.length*rand(),(rand()<.5?-1:1)*(21+rand()*78))
    add(box,i%3?0x79edec:0xecffff,p.x,-1.19,p.z,1.4+rand()*5,.03,.18+rand()*.38,rand()*.45)
  }
  for(let s=0;s<track.length;s+=24){
    const p=track.at(s,-95-25*rand())
    const radius=14+rand()*21
    add(dome,0x2a9fac,p.x,-7,p.z,radius,12+rand()*23,radius)
  }
}

export function coast(kit,track) {
  const {box,tube,cone,ball,shrub,dome,add,local,rand}=kit
  sea(kit,track)
  // Double rainbow portals frame the crown of a tied arch bridge, supported
  // by the rails outside the driveable surface. Boxes are tangent to the rim.
  for(const s of [31,95]) {
    const arch=local(track.at(s))
    const n=28
    for(let j=0;j<rainbow.length;j++){
      const r=11.75-.48*j
      for(let i=0;i<n;i++) {
        const theta=(i+.5)*Math.PI/n
        arch(box,rainbow[j],r*Math.cos(theta),4.4+r*Math.sin(theta),0,
          r*Math.PI/n+.13,.51,1.12,theta-Math.PI/2)
      }
    }
    for(const side of [-1,1]) {
      arch(box,coral,side*15.78,2.15,0,1.28,4.3,1.32)
      arch(box,white,side*12.3,4.39,0,7.9,1.28,1.42)
      for(const [x,y,w] of [[9.25,3,1.5],[11.15,3.25,2],[13.56,3.1,1.72],[15.1,2.83,1.26]])
        arch(ball,white,side*x,y+1.98,0,w,w*.91,w*.94)
    }
  }
  for(const side of [-1,1]) {
    const y=s=>3+Math.sin(Math.PI*(s-31)/64)*13
    for(let s=31;s<95;s+=2){
      const diff=y(s+2)-y(s)
      add(box,coral,side*15.78,(y(s)+y(s+2))/2,-s-1,1.32,.95,Math.hypot(2,diff)+.26,0,0,Math.atan(diff/2))
      if((s-31)%4===0 && s>31) {
        const floor=track.at(s).y, height=y(s)-floor
        add(tube,white,side*15.72,floor+height/2,-s,.115,height,.115)
      }
    }
  }

  function palm(p,h) {
    const trunk=local(p)
    trunk(tube,0xa85536,.07*h,h*.43,0,.3,h*.94,.3,-.16)
    trunk(tube,0xce8053,.097*h,h*.59,0,.32,h*.42,.32,-.16)
    const x=p.x+.145*h*Math.cos(p.yaw), z=p.z-.145*h*Math.sin(p.yaw)
    for(let j=0;j<9;j++){
      const a=j*2.39996, high=j%2, width=h*(high?.28:.32)
      add(shrub,high?0x5ace57:0x199a69,x+Math.cos(a)*width,h*(.92+high*.13)+p.y,z-Math.sin(a)*width,
        width*1.35,.44,.92,a,high?.46:-.18)
    }
    trunk(ball,0xad5227,h*.145-.46,h*.8,.44,.41,.43,.41)
    trunk(ball,0xcd7236,h*.145+.36,h*.8,.35,.51,.55,.5)
  }
  for(const side of [-1,1]){
    for(let s=110;s<track.length+19;s+=10+rand()*9){
      const p=track.at(s,side*(16.9+1.2*rand()))
      const plant=local(p)
      plant(ball,0xffdb88,0,-1.28,0,3.8,1.55,3.8)
      if(rand()<.72) palm(p,5.6+rand()*3.7)
      else {
        // Beach umbrellas
        plant(tube,white,0,1.7,0,.09,3.4,.09)
        plant(cone,rainbow[Math.floor(rand()*7)],0,3.2,0,2.7,1.46,2.7)
        plant(cone,white,0,3.45,0,1.6,1.1,1.6)
      }
    }
  }
  // Small green islands with flags. The south side connects visually to
  // the meadow with its familiar trio of red-roofed windmills.
  for(const [s,offset,size] of [[80,-57,18],[242,42,22],[328,-51,21],[448,47,14],
    [519,-47,15],[610,-52,31],[645,-53,28],[678,-55,26],[722,45,21]]){
    const {x,z}=track.at(s,offset)
    add(dome,0xffcf78,x,-2.3,z,size,3.7,size)
    add(dome,0x81cb48,x,-1.7,z,size*.93,4,size*.93)
    add(dome,0x29ad68,x+size*.18,-3,z+size*.48,size*.52,8+rand()*7,size*.51)
    if(s<600) palm({x:x-5,y:1,z:z-4,yaw:rand()},10)
  }
  lighthouse(kit,track.at(124,-31))
  lighthouse(kit,track.at(476,-41))
  // White sloops under triangular, bright sails, plus a sheltered yacht off the pier.
  for(const [s,offset,color] of [[71,-36,gold],[112,37,coral],[196,-47,0xff5994],
    [285,-30,gold],[395,-37,0x24cfbc],[468,49,gold],[540,-32,0xff658e],[718,-38,coral]]){
    const p=track.at(s,offset)
    const yacht=local({...p,y:-1.3,yaw:p.yaw+.13})
    yacht(dome,white,0,.29,0,5,.94,1.57)
    yacht(box,navy,0,.68,1.28,5.9,.25,.21)
    yacht(tube,white,0,5.48,0,.11,11.1,.11)
    for(const side of [-1,1]){
      const h=side>0?9:7
      yacht(cone,side>0?color:white,side*.99,1.34+h/2,0,1.88,h,.27,side*.214)
    }
  }
  // Ferris wheel on the harbour at the far end of the S-bend.
  const harbour=track.at(282,-40)
  const pier=local({...harbour,y:0,yaw:harbour.yaw+.62})
  pier(dome,0xffcf76,0,-1.8,0,23,3.45,19)
  for(const side of [-1,1]) pier(box,coral,4*side,9,0,1.15,21,1.15,.43*side)
  for(let i=0;i<24;i++){
    const a=i*tau/24, co=Math.cos(a), si=Math.sin(a)
    pier(box,white,15*co,18+15*si,0,4.23,.59,.57,a-Math.PI/2)
    if(i%2) continue
    pier(box,white,7.5*co,18+7.5*si,0,15,.32,.32,a)
    pier(ball,rainbow[i/2%7],15*co,16.6+15*si,1.3,1.8,2.14,1.55)
    pier(box,navy,15*co,17+15*si,2.57,2,.94,.5)
  }
  pier(ball,gold,0,18,1,3,3,1)
}
