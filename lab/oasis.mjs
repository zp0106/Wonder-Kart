// The far rim looks back to Sunset Canyon. Keep the flat water below the road.
export function oasisScenery(kit,track,lighthouse){
  const {local,tube,ball,dome,box,rand}=kit
  lighthouse(kit,track.at(42,-46))
  for(const [s,x] of [[59,-64],[83,-72],[108,-61],[128,-78]]){
    const mesa=local(track.at(s,x))
    for(let j=0;j<5;j++) mesa(tube,[0x98412f,0xbc5535,0xf19654,0xb34829,0xffbb64][j],
      0,3+j*5,0,12-j,5.1,11-j)
  }
  const lake=local({x:150,y:0,z:-223,yaw:0})
  for(const [r,y,c] of [[46,-.4,0x7ce5d6],[42,-.33,0x22bdda],[36,-.27,0x098cbe]])
    lake(tube,c,0,y,0,r,.14,r)
  for(let j=0;j<46;j++){
    const angle=j*2.4,r=Math.sqrt(rand())*39
    lake(box,0xabf6f6,r*Math.sin(angle),-.13,r*Math.cos(angle),1+rand()*4,.04,.28)
  }
  function palm(make,h){
    for(let j=0;j<7;j++) make(tube,j%2?0x915032:0xad6e37,0,h*(j+.5)/7,0,.38,h/7+.04,.38)
    for(const side of [-1,1]){
      make(ball,0x04896a,side*1.75,h,0,2.7,.32,.78,-side*.28)
      make(ball,0x4bbf53,side*1.2,h+.5,.2,2.12,.28,.68,side*.36)
      make(ball,0x128d52,0,h,side*1.52,.64,.4,2.3)
      make(ball,0xa85523,side*.45,h-.55,.25,.42,.5,.4)
    }
  }
  for(let s=236;s<565;s+=22) palm(local(track.at(s,17.5)),5+rand()*4)
  for(let s=0;s<track.length;s+=25) for(const side of [-1,1]){
    if(side===1 && s>200 && s<600)continue
    const p=track.at(s,side*(38+rand()*19))
    if(Math.abs(track.nearest(p.x,p.z).offset)<37)continue
    p.y=0
    local(p)(dome,rand()>.5?0xffca75:0xf4af54,0,-1,0,20,5+rand()*10,26)
  }
  for(const side of [-1,1]){
    for(const s of [103,123,170,193]) {
      const post=local(track.at(s,side*10))
      post(tube,0x116970,0,2.3,0,.17,5,.17)
      post(box,0xff6325,side,4.22,0,2,1.12,.13)
    }
  }
}
