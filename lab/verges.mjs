// Geometry is placed outboard of the unchanged collision line.
export function borders({local,box,ball,shrub,cone,tube},t){
 const woods=t.id==='forest'
 for(const side of [-1,1])for(let s=0,i=0;s<t.length;s+=3,i++){
  if(woods&&side>0&&s>144&&s<172)continue
  const place=local(t.at(s,side*t.rail)),h=.74+.18*Math.sin(i*1.9)
  const slab=(c,y,w,b,l=3.09)=>place(box,c,side*w/2,y,0,w,b,l)
  const lump=(shape,c,r,b,y=0)=>place(shape,c,side*r,y,0,r,b,1.93)
  switch(t.id){
   case 'grass':
    lump(shrub,i%3?0x4caf42:0x81c531,.8,h+.28)
    if(i%4===0)place(ball,0xffda49,side*.4,.85,0,.28,.28,.28)
    break
   case 'ranch':
    slab(0x985426,.52,.32,1.42,.28)
    for(const y of [.35,.9])slab(0xe8ac66,y,.17,.21)
    break
   case 'bay':
    lump(ball,i%3?0x8497ae:0xb9b7ad,1,h+.36)
    if(i%5===0)place(tube,0x935230,side*.4,.6,0,.31,1.68,.31)
    break
   case 'harbor':
    slab(0x613828,.38,.56,.85)
    place(tube,0x353753,side*.42,.58,0,.44,1.35,.44)
    place(tube,0xffbd27,side*.42,1.1,0,.44,.19,.44)
    break
   case 'canyon':
    slab(0x9d4028,.25,1.9,.72)
    slab(0xe97937,.74,1.55,.35)
    if(i%7<3)lump(ball,0xf8a448,1.24,h,.96)
    break
   case 'oasis':
    lump(ball,0xf5ac4b,1.95,h+.31)
    if(i%3===0)lump(shrub,0xc3673e,.74,.96)
    break
   case 'glacier':
    lump(shrub,0x4194cc,1,1.18)
    if(i%3)lump(cone,i%2?0xa3eeff:0x68cdec,.84,1.65*h,.94)
    break
   case 'falls':
    lump(ball,0x63659b,1,h+.38)
    lump(ball,0xe9ffff,1.1,.61,h)
    break
   case 'forest':
    slab(0x70412b,.27,.65,.69)
    lump(shrub,i%2?0x248354:0x6ab331,.85,h+.27)
    break
  }
 }
 if(!woods)return
 for(let s=0;s<t.length;s+=16)for(const side of [-1,1]){
  const n=Math.sin(s*2+side),p=t.at(s,side*(22+3*n)),put=local(p)
  if(t.nearest(p.x,p.z).offset*side<18||s>=140&&s<=180)continue
  const top=(s>405&&s<614?22:18)+5*n,base=-p.y-9
  put(tube,0x713522,0,(top+base)/2,0,3.1,top-base,3.1)
  for(const a of [-1,1]){
    put(cone,0x994b26,a*2.5,1,0,1.92,9,2.4,-a*.4)
    put(shrub,a>0?0x167b50:0x76b738,a*4,top+a*3,0,10,7,10)
  }
  put(ball,0x39913d,0,top+6,0,11,7,11)
 }
 // Cut faces frame the river opening. Keep the entire landing approach clear.
 for(const [s,side] of [[146,-1],[170,1]]){
  const wall=local(t.at(s))
  for(let j=0;j<10;j++){
   const x=1+j*1.43,dy=Math.sin(j*3.1)
   wall(shrub,j%2?0x518833:0x79b335,x,-.78,side*.08,1.2,.74,.68)
   wall(ball,0x644030,x,-3.25+dy,side*.44,1.74,2.22,.91)
   wall(cone,0x236846,x,-1.9-dy,side*.48,.21,2.73,.22,3.14)
  }
  for(let i=0;i<7;i++)wall(box,i%2?0x87502d:0x955733,7,-1.5-i*3,-side*1.1,14,3,2.2)
  wall(box,0xffb928,7,.025,-side*.32,14,.04,.64)
 }
 const river=local(t.at(157))
 river(box,0x1fb8cd,0,-15,0,275,.35,28)
 for(let i=0;i<21;i++)river(box,0x93fcff,i*4-40,-14.8,10*Math.cos(i),3,.06,.42)
 for(const side of [-1,1])for(let i=0;i<22;i++){
  const x=side*(16+i*3)
  river(ball,0x58706c,x,-15,Math.sin(i*7)*7,2.1,1.65,2)
  river(shrub,0x279559,x,-10,side*16,4,6,4)
  river(ball,0xaffeef,x,-14.65,Math.sin(i*7)*7-2,2.5,.16,.9)
 }
 const underside=local(t.at(505.5))
 underside(box,0x744020,4.5,4.76,0,9,.08,101)
 for(let s=457;s<556;s+=4){
  const put=local(t.at(s))
  put(box,0x502219,4.5,4.64,0,9,.28,.38)
  if((s-457)%12===0){
    put(tube,0x653423,14.7,1.93,0,.55,6,.55)
    put(box,0x542917,11,4.49,0,8,.36,.5)
  }
  for(const x of [.1,8.9])put(box,0xffc04a,x,4.83,0,.2,.1,3.98)
 }
}
