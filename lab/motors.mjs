// One table for the shop, offline driver and room authority. Speeds are targets
// in km/h. The remaining ratings are percentages of the original V0.0.6.5 tune.
const stock=[117,100,100,100,100,100]
export const motors=[stock,[117,102,101,100,100,100],[117,100,100,102,102,100],
  [120,111,102,102,102,101], // 小旋风
  [123,112,110,104,104,102], // 海湾巡航
  [126,119,111,105,106,104], // 烈风
  [129,120,113,110,118,106], // 极光飞翼
  [133,125,116,112,121,114], // 疾影
  [138,130,120,115,126,118],  // 星辰王座
  [124,116,112,105,106,103], // 沙丘越野
  [131,122,115,111,120,110], // 赤焰沙暴
  [126,118,118,108,110,105], [135,127,117,114,125,116],
  [128,122,124,110,113,107], [137,129,116,115,129,119],
  [129,125,120,119,117,111],[138,128,116,113,131,121]
].map(([speed,power,grip,turn,charge,jet])=>Object.freeze({speed,power,grip,turn,charge,jet}))

export function tune(base,id) {
  if(!Number.isInteger(id) || id<1 || !motors[id]) return base
  const m=motors[id]
  const terrain=id===15?{roots:{...base.roots,power:.94,resistance:.07}}:id===13?{ice:{grip:4.3,highSpeedGrip:3.6,power:1,resistance:.003,control:.98}}:id===14?{ice:{...base.ice,control:.85}}:id===11?{ice:{grip:3.8,highSpeedGrip:3.1,power:1,resistance:.004,control:.93}}:id===9?{
    quicksand:{grip:5,highSpeedGrip:4.4,power:.82,resistance:.13},
    sand:{grip:5.6,highSpeedGrip:4.9,power:1,resistance:.03},
    dirt:{grip:5.7,highSpeedGrip:5,power:1,resistance:.02}
  }:{}
  return {...base,...terrain,limit:m.speed/3.6,engine:base.engine*m.power/100,steering:base.steering*m.turn/100,
    traction:m.grip/100,chargeRate:m.charge/100,
    drift:{...base.drift,chargeTime:base.drift.chargeTime*100/m.charge,
      power:base.drift.power*m.jet/100,extraSpeed:base.drift.extraSpeed*m.jet/100}}
}
