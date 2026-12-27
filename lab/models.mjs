// Only a body ID selects handling elsewhere. This renderer never mutates physics.
import {
  Box3, Vector3, Group, Mesh, TorusGeometry, MeshLambertMaterial, CylinderGeometry, SphereGeometry,
  Color, BoxGeometry, Float32BufferAttribute, HemisphereLight, DirectionalLight,
  Scene, OrthographicCamera, WebGLRenderTarget, SRGBColorSpace
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { kart } from './scene.mjs'
import { skins, projectWrap, livery } from './wraps.mjs'
import { sanitizeLook, outfitFor } from './net/profile.mjs'
export { skins }

export const characters=['桃桃兔','橘子虎','豆苗龙','团子熊','泡泡海豹','闪电犬','航海企鹅','赤焰狐','沙丘狐','小骆驼','小北极熊','雪狐','绒绒企鹅','北极兔','松鼠','猫头鹰']
export const outfits=['原装','桃桃兔·星星睡衣','橘子虎·冠军赛车服','团子熊·海盗船长','豆苗龙·星空骑士','沙丘狐·沙漠探险家','小骆驼·西部小牛仔','小北极熊·极地探险服','雪狐·极光星衣','企鹅·冰球队长','北极兔·风雪邮差','松鼠·橡果游侠','猫头鹰·星月学士']
export const bodies=['闪电','泡泡','飞翼','小旋风','海湾巡航','烈风','极光飞翼','疾影','星辰王座','沙丘越野','赤焰沙暴','雪地越野车','极光飞驰','雪橇巡卫','冰刃闪驰','林间跳豆','疾风隼']
export const plates=['原厂蓝','薄荷双杠','烈日三杠','星夜金冠','森林徽章','蘑菇乐园','月夜猫头鹰']
const platesRGB=[0x2754ad,0x009882,0xe43d16,0x4b1f8a,0x965022,0xfeefd1,0x162259]
export const colors=['#ff381b','#ffab05','#11bf76','#00a3f3','#8c44eb','#ff4199']

// Keep the dimensions and silhouette, reducing subdivisions for the field.
function compact(geo) {
  const {width,height,depth,radius}=geo.parameters
  switch(geo.type) {
    case 'RoundedBoxGeometry': return radius>.1
      ? new RoundedBoxGeometry(width,height,depth,1,radius)
      : new BoxGeometry(width,height,depth)
    case 'SphereGeometry': return new SphereGeometry(radius,10,7)
    case 'CylinderGeometry': return new CylinderGeometry(1,1,height,12)
    default: return geo
  }
}

export function batch(group, layer, low = !!layer) {
  const parts = []
  for (const part of group.children) {
    const color = part.material.color
    const tinted = [paint,0xff2611,0xffb400].includes(color.getHex())
    if (layer && (layer==='paint')!==tinted) continue
    part.updateMatrix()
    const source = low ? compact(part.geometry) : part.geometry
    const geo = source.index ? source.toNonIndexed() : source.clone()
    geo.applyMatrix4(part.matrix)
    const c = layer==='paint' ? new Color(0xffffff) : color
    const n = geo.attributes.position.count
    const array = new Float32Array(n*3)
    for (let i=0;i<n;i++) c.toArray(array,i*3)
    geo.setAttribute('color',new Float32BufferAttribute(array,3))
    geo.deleteAttribute('uv')
    parts.push(geo)
  }
  return new Mesh(mergeGeometries(parts), new MeshLambertMaterial({vertexColors:true}))
}

const ink=0x102343, cream=0xfff8df, white=0xffffff, paint=0xff391a, lemon=0xffc71c
const ball=new SphereGeometry(1,16,10)
const bead=new SphereGeometry(1,10,7)
const ring=new TorusGeometry(.042,.012,6,12,Math.PI)
const head=new SphereGeometry(1,26,16)
const tube=new CylinderGeometry(1,1,1,16)
const cone=new CylinderGeometry(.04,1,1,10)
const paintPots=new Map()
function tools(group) {
  function put(geo,c,x,y,z,w=1,h=1,d=1) {
    if(!paintPots.has(c)) paintPots.set(c,new MeshLambertMaterial({color:c}))
    const mesh=new Mesh(geo,paintPots.get(c))
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    group.add(mesh)
    return mesh
  }
  const box=(c,x,y,z,w,h,d,r=.04)=>put(new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z)
  const orb=(c,x,y,z,w,h=w,d=w)=>put(Math.max(w,h,d)<.105?bead:ball,c,x,y,z,w,h,d)
  return {put,box,orb}
}

const pink=0xff93b6, coral=0xfb3968, orange=0xff8c11, mint=0x26d49d
const sky=0x50c9ff, chestnut=0xe45327, navy=0x18285d, biscuit=0xe69c53
const fur=[pink,orange,mint,cream,sky,biscuit,ink,chestnut,0xffcd72,0xd79050,0xfffdf5,0xe0f5ff,0x475674,0xf2f8ff,0xd46724,0x715290]
function star(group,x,y,z,r,c=lemon) {
  const {put,orb,box}=tools(group)
  for(let i=0;i<5;i++) {
    const a=i*2*Math.PI/5
    put(cone,c,x+r*.55*Math.sin(a),y+r*.55*Math.cos(a),z,r*.33,r*.93,r*.191).rotation.z=-a
  }
  orb(c,x,y,z,r*.43,r*.43,r*.192)
}
function costume(group,id) {
  const {put,orb,box}=tools(group)
  const [coat,trim]=[[0x8656ec,0xffed93],[0xe52633,cream],[0x502782,lemon],[navy,0x67eafe],[0x207c66,0xffda84],[0x873718,0xff4023],[0xff5422,0xf6ffff],[0x422994,0x35ffd1],[0xc31e3d,white],[0x146b89,lemon],[0x008454,lemon],[0x372262,0xffd347]][id-1]
  // A visible collar, sleeves and cap give a consistent look from both ends.
  orb(coat,0,.691,0,.481,.176,.415)
  orb(coat,0,.493,-.236,.406,.237,.226)
  for(const s of [-1,1]){
    orb(coat,s*.36,.41,-.401,.164,.157,.318).rotation.x=.22
    orb(trim,s*.331,.458,-.555,.157,.144,.083).rotation.x=.22
  }
  if(id===11){
    orb(coat,0,1.52,0,.61,.17,.56)
    put(cone,coat,0,1.79,0,.39,.55,.4)
    orb(trim,.25,1.89,.02,.09,.28,.08).rotation.z=-.6
    orb(trim,0,.74,.49,.18)
  }else if(id===12){
    box(coat,0,1.62,0,1.17,.11,.92).rotation.y=.52
    box(trim,.49,1.4,.05,.056,.52,.06)
    orb(trim,.49,1.14,.05,.083)
    put(cone,coat,0,.68,.28,.65,.64,.4)
  }else if(id===9){
    orb(coat,0,1.49,0,.59,.22,.55)
    box(trim,0,1.59,0,.12,.24,1.05)
    for(const s of [-1,1])box(coat,s*.54,1.28,0,.13,.38,.28)
    box(trim,0,.72,.42,.6,.08,.06)
  }else if(id===10){
    box(coat,0,.86,.54,.7,.59,.24)
    box(trim,0,.96,.68,.71,.12,.05)
    box(trim,0,.83,.68,.1,.22,.05)
    for(const s of [-1,1])orb(coat,s*.52,1.23,0,.15,.18,.17)
    orb(trim,0,.77,0,.54,.09,.49)
  }else if(id>=7){
    orb(coat,0,1.55,.06,.44,.26,.42)
    orb(trim,0,1.78,.06,.12,.12,.12)
    for(const s of [-1,1])box(trim,s*.27,.57,.347,.08,.32,.095)
    star(group,0,1.61,.47,.14)
  } else if(id>=5){
    orb(coat,0,1.62,0,.48,.28,.46)
    orb(coat,0,1.53,0,id===6?.79:.64,.07,.64)
    orb(trim,0,1.61,0,.49,.075,.47)
    for(const side of [-1,1]) star(group,0,1.65,side*.48,.125)
    orb(trim,0,.65,.43,.32,.16,.13)
  } else if(id===1) {
    orb(coat,0,1.153,.125,.609,.533,.487)
    put(cone,coat,0,1.611,.122,.373,.571,.335).rotation.z=.754
    orb(cream,-.241,1.81,.128,.087)
    star(group,0,1.497,-.318,.118)
    star(group,0,1.271,.609,.188)
    for(const s of [-1,1]) star(group,s*.328,1.107,.558,.086)
  } else if(id===2) {
    orb(coat,0,1.475,.008,.475,.217,.408)
    orb(coat,0,1.477,-.289,.469,.05,.317)
    orb(cream,0,1.524,-.357,.148,.136,.06)
    star(group,0,1.534,-.419,.118)
    orb(coat,0,1.25,.402,.46,.174,.178)
    for(const s of [-1,1]) for(let i=-2;i<=2;i++)
      box((i+(s>0?0:1))%2?cream:ink,i*.103,1.24+s*.047,.578-.005*i*i,.101,.091,.052,.01)
    orb(lemon,0,.653,-.43,.131)
  } else if(id===3) {
    orb(ink,0,1.544,0,.496,.302,.398)
    for(const s of [-1,1]) {
      orb(trim,s*.408,1.522,.007,.334,.127,.381).rotation.z=s*.413
      orb(ink,s*.408,1.563,.007,.334,.127,.381).rotation.z=s*.413
      star(group,0,1.616,s*.386,.17)
    }
    orb(coat,.453,1.776,.083,.087,.311,.091).rotation.z=-.689
    box(coat,.205,1.178,-.542,.511,.052,.077).rotation.z=.413
    orb(ink,.232,1.111,-.589,.145,.137,.063)
    orb(lemon,.239,1.106,-.644,.052)
  } else {
    orb(coat,0,1.247,.126,.595,.456,.469)
    orb(trim,0,1.438,-.245,.523,.067,.217)
    for(const s of [-1,1]) {
      orb(trim,s*.55,1.203,-.039,.081,.156,.15)
      orb(trim,s*.232,1.197,.53,.162,.044,.055).rotation.z=s*.545
      orb(coat,s*.404,1.083,-.34,.109,.184,.092).rotation.z=-s*.422
    }
    star(group,0,1.461,-.444,.162)
    star(group,0,1.326,.612,.142,0x65fdea)
  }
}
function makeHead(id,outfit=0) {
  const group=new Group(), {put,orb,box}=tools(group)
  put(head,fur[id],0,1.095,0,id===10?.63:id===11?.51:id===13?.49:.58,id===12?.55:id===11?.44:.495,.526)
  if(id>=14){
    const owl=id===15
    orb(fur[id],0,.73,0,.5,.48,.44)
    orb(cream,0,.72,-.33,.36,.33,.16)
    for(const side of [-1,1]){
      if(owl){
        put(cone,0x40275b,side*.38,1.5,0,.21,.49,.17).rotation.z=-side*.51
        orb(cream,side*.257,1.14,-.42,.298,.302,.139)
        orb(lemon,side*.257,1.14,-.546,.19,.19,.069)
        orb(ink,side*.257,1.14,-.592,.139,.139,.049)
        orb(white,side*.257-.039,1.2,-.633,.047)
        for(let i=0;i<3;i++)orb(i%2?0xb395dc:0x48346f,side*(.47+.06*i),.73,.15*i,.15,.36,.22).rotation.z=side*.38
      }else{
        orb(fur[id],side*.34,1.5,0,.174,.31,.136).rotation.z=-side*.35
        orb(coral,side*.34,1.55,-.091,.086,.163,.069)
        orb(cream,side*.18,.936,-.433,.232,.164,.138)
        orb(ink,side*.223,1.17,-.503,.068,.093,.05)
        orb(white,side*.223,1.2,-.55,.023)
        box(white,side*.047,.843,-.54,.078,.163,.05)
      }
    }
    if(owl)put(cone,orange,0,.971,-.573,.128,.247,.127).rotation.x=-2.57
    else{
      orb(ink,0,1.02,-.567,.086,.063,.065)
      orb(0xad3d12,.43,.959,.53,.37,.646,.295).rotation.z=-.48
      orb(0xffaa43,.65,1.38,.53,.336,.317,.237)
      orb(cream,.48,1.28,.67,.187,.198,.154)
    }
    if(outfit)costume(group,outfit)
    return batch(group)
  }
  if(id===12){
    orb(0x71839c,0,.73,.09,.53,.51,.51)
    for(const s of [-1,1]){
      orb(white,s*.19,1.09,-.39,.264,.32,.115)
      orb(navy,s*.577,.74,.01,.13,.396,.2).rotation.z=s*.53
      orb(orange,s*.267,.44,-.44,.167,.09,.206)
      orb(ink,s*.232,1.14,-.518,.068,.081,.04)
      orb(lemon,s*.19,1.56,-.02,.062,.23,.071).rotation.z=-s*.94
    }
    put(cone,orange,0,1,-.611,.158,.31,.104).rotation.x=-Math.PI/2
  }
  if(id===13){
    for(const s of [-1,1]){
      const r=s>0?-.19:.58
      orb(navy,.29*s,1.8,.11,.129,.56,.145).rotation.z=r
      orb(white,.27*s,1.74,.079,.145,.475,.145).rotation.z=r
      orb(sky,.277*s,1.76,-.012,.088,.38,.084).rotation.z=r
      orb(white,s*.4,.96,-.19,.192,.15,.231)
      orb(white,s*.36,.56,-.28,.17,.18,.268)
    }
    orb(white,0,.605,.51,.218)
    orb(coral,0,1.04,-.552,.074,.047,.046)
  }
  const rabbit=id===0, tiger=id===1, dragon=id===2, panda=id===3
  const seal=id===4, dog=id===5, penguin=id===6, fox=id===7
  for(const s of [-1,1]) {
    if(id===10){
      orb(white,s*.415,1.445,0,.2,.19,.16)
      orb(0xaaccdd,s*.419,1.446,-.088,.119,.12,.09)
      orb(cream,s*.088,.977,-.47,.158,.115,.12)
      orb(ink,0,1.03,-.57,.089,.066,.067)
    }
    if(id===11){
      put(cone,0xa7d9ff,s*.37,1.57,0,.221,.666,.157).rotation.z=-s*.27
      put(cone,navy,s*.393,1.59,-.064,.138,.459,.124).rotation.z=-s*.27
      orb(white,s*.407,1,-.275,.242,.094,.162).rotation.z=s*.43
      orb(navy,s*.21,1.253,-.45,.091,.019,.021).rotation.z=s*.29
    }
    if(seal) {
      orb(0xb1ebff,s*.447,1.079,.22,.072,.069,.109)
      orb(white,s*.298,.962,-.309,.189,.126,.168)
      orb(sky,s*.459,.632,-.011,.208,.135,.132).rotation.z=s*.42
      for(const j of [-1,1]) orb(ink,s*.37,.966+j*.038,-.459,.102,.009,.014).rotation.z=s*j*.216
    }
    if(dog) {
      orb(0x683216,s*.519,1.259,.101,.158,.307,.134).rotation.z=.358*s
      orb(0x683216,s*.224,1.139,-.42,.147,.198,.084)
      orb(cream,s*.099,.937,-.435,.165,.136,.154)
      orb(ink,s*.489,1.312,.011,.071,.073,.29)
      orb(lemon,s*.181,1.438,-.324,.203,.137,.113)
      orb(navy,s*.181,1.44,-.366,.146,.094,.1)
      orb(0x54ebff,s*.181,1.46,-.408,.117,.061,.072)
      orb(white,s*.131,1.479,-.473,.031)
    }
    if(penguin) {
      orb(white,s*.156,1.066,-.281,.294,.334,.264)
      orb(0x224997,s*.326,.624,.044,.184,.151,.16)
      orb(ink,s*.313,1.544,-.319,.152,.044,.16)
    }
    if(fox) {
      put(cone,0x73312b,s*.389,1.573,.028,.23,.533,.142).rotation.z=-s*.29
      put(cone,chestnut,s*.376,1.521,.03,.227,.434,.166).rotation.z=-s*.29
      put(cone,0xffada2,s*.393,1.526,-.05,.132,.314,.136).rotation.z=-s*.29
      orb(cream,s*.347,.924,-.303,.235,.125,.132).rotation.z=s*.33
      orb(0xff9e47,s*.187,1.297,-.441,.067,.03,.034).rotation.z=s*.26
      orb(cream,s*.314,1.176,.419,.076,.109,.058).rotation.z=s*.32
    }
    if(rabbit) {
      const angle=s===1?-.52:.23
      const y=s===1?1.684:1.721
      orb(pink,.296*s,y,.014,.155,.363,.141).rotation.z=angle
      orb(coral,.296*s,y,-.062,.106,.271,.086).rotation.z=angle
    }
    if(tiger || panda) {
      orb(panda?ink:orange,.418*s,1.446,.028,.196,.207,.167)
      orb(panda?0x385380:0x7b3212,.427*s,1.455,-.051,.129,.136,.112)
      if(tiger) {
        for(const y of [1.035,1.202]) {
          orb(0x723016,.527*s,y,-.002,.064,.044,.239).rotation.z=-.25*s
        }
      } else orb(ink,.235*s,1.107,-.464,.15,.181,.075).rotation.z=.45*s
    }
    if(dragon) {
      orb(0x078873,.495*s,1.311,.01,.12,.22,.095).rotation.z=-s*.78
      for(const y of [1.05,1.18]) orb(0x069d89,s*.549,y,.117,.036,.047,.057)
    }
    if(!dragon && !penguin && id!==12) {
      const cheek=tiger?.137:.105
      orb(cream,s*.085,.976,-.461,cheek,.11,.103)
    }
    const z=panda || dog || penguin?-.526:-.484
    orb(ink,.232*s,1.13,z,.071,.109,.053)
    orb(white,.232*s-.018,1.175,z-.041,.029)
    orb(0xff8182,.354*s,1.014,-.418,.084,.047,.028).rotation.y=-.66*s
    if(!dragon && !penguin && id!==12) put(ring,ink,s*.042,.98,-.56).rotation.z=Math.PI
  }
  if(rabbit) {
    for(const s of [-1,1]) {
      orb(0x06cbb6,-.419,1.47+s*.064,-.28,.13,.086,.081).rotation.z=-.82*s
      orb(0x06cbb6,s*.114,1.257,.481,.135,.091,.072).rotation.z=.29*s
    }
    orb(lemon,-.424,1.464,-.33,.067)
    orb(lemon,0,1.257,.534,.073)
  }
  if(tiger) {
    for(const s of [-1,0,1]) {
      orb(0x713328,s*.128,1.451,-.279,.044,.075,.169).rotation.x=-.624
      orb(0x713328,s*.151,1.413,.324,.049,.184,.086).rotation.x=-.71
    }
  }
  if(dragon) {
    for(const [y,z,angle] of [[1.57,-.10,-.26],[1.55,.168,.44],[1.422,.366,.85],[1.231,.492,1.28],[1.016,.514,1.72]]){
      put(cone,lemon,0,y,z,.129,.342,.146).rotation.x=angle
    }
    orb(0xbdff9a,0,.964,-.468,.298,.176,.194)
    for(const s of [-1,1]) orb(0x075c57,s*.098,1.018,-.646,.022,.031,.014)
    put(ring,ink,0,.952,-.66,1.3,1,1).rotation.z=Math.PI
  } else if(penguin) {
    orb(orange,0,.992,-.551,.147,.077,.127)
    put(tube,white,0,1.572,.025,.427,.151,.413)
    put(tube,navy,0,1.526,.025,.434,.074,.415)
    orb(white,0,1.649,.037,.487,.097,.453)
    orb(ink,0,1.478,-.289,.396,.051,.273)
    for(const s of [-1,1]) star(group,0,1.584,s*.43,.101)
    orb(navy,0,.673,0,.5,.138,.428)
    orb(0x1147a7,-.316,.613,.387,.157,.101,.325).rotation.y=.672
    orb(cream,-.429,.6,.551,.139,.103,.043).rotation.y=.672
  } else orb(tiger || panda || fox || seal || dog?ink:coral,0,1.012,-.569,.053,.038,.031)
  if(seal) {
    orb(white,0,.905,-.141,.523,.267,.312)
    orb(white,0,.657,-.024,.383,.196,.29)
    orb(0x1175df,0,1.508,-.019,.438,.159,.284)
    orb(0x0e6eea,0,1.459,-.142,.514,.064,.298)
    orb(lemon,0,1.669,-.028,.046)
    for(const s of [-1,1]) {
      orb(white,.197*s,1.218,.461,.071)
      orb(white,.301*s,1.134,.423,.044)
    }
  }
  if(dog) {
    orb(lemon,0,1.382,.301,.447,.063,.116)
    orb(0x2350dd,0,.682,.019,.432,.133,.391)
    star(group,0,.723,-.399,.107)
  }
  if(fox) {
    orb(coral,0,.698,.01,.481,.119,.418)
    orb(0xec2d22,0,.49,-.22,.411,.24,.258)
    for(const s of [-1,1]) {
      orb(0xec2d22,s*.358,.41,-.41,.161,.164,.314).rotation.x=.23
      orb(cream,s*.344,.449,-.53,.164,.154,.045)
      orb(lemon,s*.201,.693,-.352,.104,.049,.065).rotation.z=s*.418
    }
    // A curved two-tone brush peeks above the rear deck.
    orb(chestnut,.439,.822,.591,.184,.38,.156).rotation.z=-.692
    orb(cream,.638,1.064,.592,.131,.191,.121).rotation.z=-.312
  }
  if(panda) {
    orb(mint,0,1.568,.01,.051,.128,.05)
    for(const s of [-1,1]) orb(s>0?0x87db29:0x1db06d,s*.116,1.701,.021,.169,.072,.11).rotation.z=s*.49
  }
  if(id===8){
    for(const s of [-1,1]){
      put(cone,fur[id],s*.47,1.59,0,.33,.91,.227).rotation.z=-s*.49
      put(cone,0xff9172,s*.48,1.6,-.1,.21,.65,.156).rotation.z=-s*.49
      orb(cream,s*.34,.95,-.32,.235,.153,.15)
    }
    orb(cream,.42,.82,.56,.19,.42,.18).rotation.z=-.72
  }
  if(id===9){
    orb(0xffdbac,0,.956,-.507,.365,.186,.206)
    orb(fur[id],0,.73,.545,.337,.418,.276)
    for(const s of [-1,1]){
      orb(fur[id],s*.49,1.423,0,.12,.197,.118).rotation.z=-s*.68
      orb(ink,s*.115,1,-.7,.044,.03,.021)
      orb(0x8a452a,s*.079,1.562,0,.115,.145,.17)
    }
  }
  if(outfit) costume(group,outfit)
  return batch(group)
}

// Preserve the original frame, bucket seat, side pods, exhausts and road clearance.
// Only the original sports kart keeps its spoiler and squared hood.
function decorate(shell,id) {
  const {put,box,orb}=tools(shell)
  if(id!==0) for(const m of [...shell.children]) {
    const {y,z}=m.position
    const rearWing=y>.25 && z>1
    const hood=y>0 && z<-.5
    if(rearWing || hood) shell.remove(m)
  }
  put(new TorusGeometry(.273,.044,7,18),ink,0,.461,-.68).rotation.x=.35
  box(ink,0,.396,-.68,.55,.048,.06)
  box(ink,0,.393,-.287,.65,.493,.567,.17)
  for(const s of [-1,1]) {
    orb(paint,.36*s,.396,-.404,.145,.146,.33).rotation.x=.22
    orb(cream,.316*s,.493,-.63,.125,.125,.132)
    box(ink,s*.531,-.044,1.46,.45,.154,.035)
    box(0xff3720,s*.531,-.03,1.492,.37,.091,.023)
    put(tube,lemon,s*.851,-.206,.47,.105,.17,.105)
  }
  if(id===15){
    orb(paint,0,.19,-1,.83,.41,.69)
    for(const s of [-1,1]){
      orb(cream,s*.44,.3,-1.56,.19,.17,.11)
      box(0x285b36,s*.87,.183,0,.43,.29,2.52)
      put(tube,biscuit,s*.59,.32,1.1,.095,.65,.095)
      orb(0x3eac53,s*.57,.69,1.11,.32,.105,.18).rotation.z=s*.43
    }
  }else if(id===16){
    put(cone,paint,0,.17,-1.08,.55,1.54,.285).rotation.x=-Math.PI/2
    for(const s of [-1,1]){
      for(let i=0;i<3;i++)box(i===1?lemon:paint,s*(.69+.12*i),.17+i*.075,.42*i,.235,.165,1.68).rotation.y=s*.34
      box(ink,s*.79,.32,1.15,.095,.74,.4).rotation.z=-s*.38
      box(paint,s*.54,.66,1.22,1.13,.109,.46).rotation.z=s*.19
    }
  }else if(id===13){
    orb(paint,0,.19,-1.02,.91,.36,.694)
    for(const s of [-1,1]){
      box(navy,s*.93,-.34,0,.29,.12,3.18)
      box(lemon,s*.93,-.18,-1.66,.29,.12,.53).rotation.x=.74
      box(paint,s*.92,.19,0,.52,.25,2.84)
      for(const z of [-.48,.44])box(ink,s*.96,-.09,z,.12,.53,.12)
    }
    box(ink,0,.38,1.16,1.65,.31,.38)
  }else if(id===14){
    orb(paint,0,.09,-1.19,.49,.27,.69)
    for(const s of [-1,1]){
      box(paint,s*.69,.19,-.35,.32,.21,2.42).rotation.y=s*.26
      box(sky,s*.82,.54,1.09,.077,.85,.58).rotation.x=-.48
      box(paint,s*.68,.8,1.37,1.21,.1,.36).rotation.z=s*.24
      box(white,s*.68,.72,1.37,1.23,.038,.33).rotation.z=s*.24
    }
  }else if(id===11){
    box(paint,0,.13,-1.1,1.74,.52,.86)
    box(navy,0,-.04,-1.58,2.07,.32,.22)
    for(const s of [-1,1]){
      box(navy,s*.62,.44,.75,.11,1,.12)
      box(paint,s*.88,.27,0,.53,.18,2.65)
      for(let i=0;i<3;i++)orb(white,s*(.27+i*.21),.25,-1.56,.084,.084,.067)
    }
    box(lemon,0,.94,.75,1.4,.14,.19)
  }else if(id===12){
    orb(paint,0,.11,-1.06,.65,.22,.86)
    for(const s of [-1,1]){
      orb(paint,s*.81,.22,.43,.209,.26,1.23).rotation.x=-.32
      orb(0x55ffdd,s*.81,.6,1.4,.148,.155,.31)
      box(0x55ffdd,s*.55,.16,-1.08,.097,.11,1.19).rotation.y=s*.32
    }
  }else if(id===9){
    box(paint,0,.14,-1.12,1.57,.48,.89,.14)
    box(ink,0,-.06,-1.57,1.86,.2,.16)
    for(const s of [-1,1]){
      orb(cream,s*.52,.23,-1.55,.17,.16,.08)
      box(ink,s*.67,.44,.85,.09,.86,.09)
      for(const z of [-.86,.86]){
        box(paint,s*.92,.22,z,.56,.135,.95)
        for(let j=0;j<4;j++) put(tube,lemon,s*.69,.02+j*.057,z,.102,.035,.102)
      }
    }
    box(paint,0,.85,.85,1.49,.13,.23)
  } else if(id===10){
    orb(paint,0,.08,-1.12,.77,.267,.636)
    for(const s of [-1,1]){
      orb(lemon,s*.54,.185,-1.39,.081,.081,.33).rotation.y=-s*.44
      orb(paint,s*.76,.389,1.21,.14,.17,.801).rotation.x=-.48
      box(ink,s*.53,.28,1.12,.085,.53,.135)
    }
    box(paint,0,.6,1.33,2.21,.127,.44)
  } else if(id===0) {
    box(ink,0,-.137,-1.385,1.91,.24,.31,.105)
    box(paint,0,-.014,-1.4,1.83,.17,.27,.075)
    box(cream,0,.344,-.91,.29,.021,.74,.01)
    box(cream,0,.118,-1.361,.27,.265,.04)
    box(cream,0,.022,-1.545,.29,.080,.018)
    for(const s of [-1,1]) {
      box(ink,s*.485,.151,-1.336,.275,.156,.064)
      box(0xffeda5,s*.485,.164,-1.38,.218,.091,.034)
      box(cream,s*.745,-.026,-1.54,.237,.044,.024)
      box(cream,s*.42,.616,1.409,.27,.061,.014)
      for(const z of [-.175,.035,.245]) box(cream,s*1.097,-.015,z,.014,.25,.07).rotation.x=-.4
    }
  } else if(id===1) {
    // A rounded roadster with huge circular lamps, wraparound trim and tail pods.
    orb(paint,0,.126,-.93,.836,.311,.587)
    box(cream,0,-.1,-1.355,1.96,.209,.413,.104)
    box(ink,0,-.202,-1.333,1.89,.097,.367)
    orb(ink,0,.105,-1.499,.277,.099,.046)
    box(paint,0,.164,.973,1.56,.547,.824,.201)
    box(cream,0,.166,1.393,1.42,.092,.034)
    for(const s of [-1,1]) {
      for(const [color,r,z] of [[cream,.208,-1.31],[ink,.164,-1.373],[0xffe272,.139,-1.402]])
        orb(color,s*.594,.19,z,r,r,.1)
      orb(white,s*.565,.23,-1.483,.055)
      for(const z of [-.837,.814]) orb(paint,s*.855,.049,z,.337,.285,.473)
      orb(paint,s*.59,.326,.976,.299,.228,.47)
      orb(cream,s*.59,.327,1.392,.143,.138,.077)
      orb(0xff2e2f,s*.59,.327,1.437,.1,.1,.05)
      orb(cream,s*1.078,.014,0,.063,.151,.158)
    }
  } else if(id===2) {
    // Swept split wings and a long centre fairing.
    box(ink,0,-.185,-1.298,2.21,.119,.477)
    box(paint,0,-.079,-1.346,2.205,.111,.428)
    orb(paint,0,.119,-.846,.506,.261,.773).rotation.x=-.192
    orb(cream,0,.158,-.846,.104,.247,.758).rotation.x=-.192
    for(const s of [-1,1]) {
      box(paint,1.038*s,.014,-1.376,.165,.394,.407).rotation.z=s*.237
      box(cream,.743*s,-.009,-1.372,.189,.038,.37)
      const yaw=-s*.41
      box(ink,s*.499,.29,.958,.16,.57,.193).rotation.x=.25
      box(paint,s*.735,.535,1.041,.982,.18,.56).rotation.y=yaw
      box(cream,s*.824,.637,1.097,.146,.028,.539).rotation.y=yaw
      put(cone,paint,s*.915,.67,1.136,.134,.68,.317).rotation.z=-s*.56
      orb(ink,s*.565,.305,1.104,.211,.212,.309)
      orb(0x20e6ff,s*.565,.305,1.362,.139,.139,.072)
      orb(white,s*.565,.305,1.402,.072,.072,.058)
    }
  } else if(id===3) {
    // Spiral vanes on a protective ring for the friendly starter.
    const ring=new TorusGeometry(.831,.302,10,32)
    for(const [c,y,w,h] of [[ink,.103,.855,.93],[paint,.235,.895,.845]]) {
      put(ring,c,0,y,0,w,1.322,h).rotation.x=Math.PI/2
    }
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4
      const vane=orb(i%2?cream:lemon,.739*Math.cos(a),.474,1.09*Math.sin(a),.09,.043,.303)
      vane.rotation.y=.578-a
    }
    for(const s of [-1,1]) {
      orb(cream,s*.435,.191,-1.293,.174,.168,.13)
      orb(lemon,s*.435,.209,-1.374,.116,.11,.091)
      orb(coral,s*.435,.198,1.293,.16,.129,.132)
    }
  } else if(id===4) {
    // Raised bow, brass portholes, split gunwales and a life ring on the stern.
    orb(paint,0,.097,-.89,.776,.331,.772).rotation.x=.217
    box(paint,0,.183,1.031,1.744,.541,.81,.145)
    box(cream,0,.453,1.016,1.751,.085,.85)
    const buoy=new TorusGeometry(.194,.069,7,22)
    put(buoy,cream,0,.311,1.446)
    for(let i=0;i<4;i++) put(new TorusGeometry(.194,.071,7,4,Math.PI/4),coral,0,.311,1.446).rotation.z=i*Math.PI/2
    for(const s of [-1,1]) {
      for(const [y,h,c] of [[.182,.305,paint],[.321,.095,cream]]) {
        const rail=box(c,.407*s,y,-1.09,.181,h,1.303)
        rail.rotation.set(.195,s*.676,0)
      }
      box(paint,s*.734,.124,0,.293,.402,1.886,.119)
      box(cream,s*.742,.337,.031,.302,.086,1.915)
      for(const z of [-.296,0,.296]) {
        orb(lemon,s*1.098,.03,z,.043,.103,.103)
        orb(ink,s*1.121,.03,z,.038,.073,.073)
      }
      box(ink,s*.625,.514,1.098,.059,.193,.059)
      orb(s===1?mint:coral,s*.625,.648,1.098,.086)
    }
  } else if(id===5) {
    // Long nose with twin ram intakes and an arched speed bar.
    box(paint,0,.144,-.934,1.491,.361,1.212,.071).rotation.x=-.184
    box(ink,0,-.101,-1.451,1.993,.172,.233)
    box(paint,0,.197,1.031,1.718,.496,.774)
    put(new TorusGeometry(.72,.081,7,20,Math.PI),ink,0,.113,.782,1,.871,1)
    for(const s of [-1,1]) {
      box(cream,s*.531,.013,-1.556,.528,.074,.093)
      box(ink,s*.513,.272,-.994,.375,.308,.584)
      box(lemon,s*.513,.334,-1.293,.258,.104,.053)
      for(const z of [-.847,.854]) {
        box(ink,s*.934,.146,z,.453,.177,.85)
        box(paint,s*.915,.261,z,.492,.092,.855)
      }
      for(const x of [.191,.389,.587]) box(ink,s*x,.199,1.436,.104,.224,.063).rotation.z=s*.413
      box(coral,s*.424,.372,1.432,.535,.05,.068)
    }
  } else if(id===6) {
    // Swept hummingbird wings and a fan of iridescent tail feathers.
    orb(paint,0,.199,-.911,.627,.313,.543)
    put(cone,lemon,0,.198,-1.419,.242,.575,.167).rotation.x=-Math.PI/2
    for(let i=-2;i<=2;i++) {
      const tail=orb(i%2?mint:paint,.281*i,.397-.049*Math.abs(i),1.047,.171,.096,.567)
      tail.rotation.set(-.61,.287*i,0)
    }
    for(const s of [-1,1]) {
      for(let j=0;j<3;j++) {
        const feather=orb(j===1?cream:paint,s*(.786+.086*j),.201+.104*j,-.163+.239*j,.244,.102,.557-.071*j)
        feather.rotation.set(-.468,.462*s,.438*s)
      }
      orb(cream,s*.513,.239,-1.117,.17)
      orb(ink,s*.541,.24,-1.189,.122)
      orb(white,s*.55,.29,-1.258,.052)
    }
  } else if(id===7) {
    // Wide jaw, paired jets and a tall fin separate this silhouette from the split wing.
    orb(paint,0,.131,-.974,.869,.33,.661)
    orb(cream,0,-.059,-1.052,.921,.206,.619)
    orb(ink,0,.031,-1.526,.609,.129,.167)
    for(let i=-2;i<=2;i++) put(cone,cream,i*.153,.081,-1.688+i*i*.008,.074,.124,.039).rotation.x=Math.PI
    box(paint,0,.24,1.038,1.531,.449,.864,.16)
    put(cone,paint,0,.658,1.075,.122,1.016,.442).rotation.x=.421
    for(const s of [-1,1]) {
      orb(ink,s*.564,.285,-1.34,.149,.058,.071).rotation.z=.399*s
      orb(0x72fafa,s*.566,.289,-1.376,.111,.028,.052).rotation.z=.399*s
      put(cone,paint,s*.961,.137,.064,.166,.649,.455).rotation.set(.489,0,-s*.892)
      for(const [c,r,z] of [[ink,.283,1.242],[0x36eaff,.211,1.352],[cream,.118,1.394]])
        put(tube,c,s*.575,.307,z,r,.344,r).rotation.x=Math.PI/2
    }
  } else if(id===8) {
    // Crown-shaped gold wing, a star crest and side pontoons around a raised nose.
    box(paint,0,.094,-.975,1.527,.424,1.132,.14)
    box(ink,0,.034,-1.502,1.289,.282,.145)
    box(lemon,0,-.123,-1.472,1.807,.108,.242)
    box(paint,0,.254,1.041,1.719,.589,.876,.122)
    box(lemon,0,.493,1.133,1.887,.13,.728)
    for(const s of [-1,1]) {
      const rail=box(paint,s*.871,.206,.049,.382,.235,2.337,.11)
      rail.rotation.x=-.12
      box(lemon,s*.932,.341,.122,.093,.052,2.088).rotation.x=-.12
      box(cream,s*.498,.099,-1.571,.281,.115,.082).rotation.z=s*.313
      for(const [x,h] of [[.437,.365],[.809,.628]]) {
        put(cone,lemon,x*s,.514+h/2,1.172,.177,h,.254).rotation.z=-s*.191
        orb(0x5fefff,(x+h*.095)*s,.506+h,1.171,.072)
      }
      box(ink,s*.493,.236,1.444,.49,.251,.124)
      box(0x69ecff,s*.493,.233,1.494,.361,.119,.068)
    }
    star(shell,0,.183,-1.573,.256)
    star(shell,0,.749,1.327,.367)
  }
}

// Opponents retain V0.0.3 helmets in shared, low-tessellation draw batches.
export function finishRival(shell) {
  decorate(shell,0)
  const {orb}=tools(shell)
  orb(0x092441,0,.987,-.207,.502,.295,.432)
  orb(0x155487,0,1.057,-.229,.496,.211,.426)
  orb(0x408ab5,0,1.118,-.257,.451,.110,.384)
  for(const s of [-1,1]) {
    orb(ink,.475*s,.949,-.034,.064,.123,.12)
    orb(cream,.51*s,.949,-.034,.045,.071,.069)
    orb(0xc2fbff,-.092+s*.054,1.105,-.607,.04,.062,.02).rotation.z=-.4
  }
}

let template
const base=()=>template ??= kart(new Group())
function makeBody(id) {
  const shell=base().shell.clone()
  // Replace the R1 crash-test helmet; no other part sits above this height.
  for(const part of [...shell.children]) if(part.position.y>.9) shell.remove(part)
  decorate(shell,id)
  const body=new Group()
  body.add(batch(shell,'paint',false),batch(shell,'trim',false))
  projectWrap(body.children[0].geometry)
  return body
}

// Bounded lazy caches. Switch colours and decals without rebuilding meshes.
const heads=[], shells=[]
const face=(id,outfit=0)=>heads[outfit?characters.length+outfit-1:id] ??= makeHead(id,outfit)
const shape=id=>shells[id] ??= makeBody(id)
const plaques=[]
function badgeFor(id){
  if(plaques[id])return plaques[id]
  const root=new Group(),{orb,box,put}=tools(root)
  const c=platesRGB[id],rim=[white,ink,lemon,lemon,0x522508,coral,sky][id]
  box(rim,0,0,0,.98,.396,.088,.042)
  box(c,0,0,.051,.907,.325,.053)
  for(const side of [-1,1]){
    const x=side*.407
    if(!id)orb(white,x,0,.083,.037)
    if(id===1)box(white,x,0,.085,.065,.35,.044).rotation.z=-.44
    if(id===2)for(let j=0;j<3;j++)box(lemon,x, .116*(j-1),.097,.304-.06*j,.06,.04).rotation.z=side*.19
    if(id===3)put(cone,lemon,x,.19,.07,.101,.245,.05).rotation.z=-side*.45
    if(id===4){
      for(const y of [-.09,.05,.139])box(0xcd803c,0,y,.083,.811,.018,.01).rotation.z=.04
      for(let i=0;i<4;i++)orb(i%2?0x79ce43:0x178340,x+.038*Math.cos(i),i*.11-.165,.11,.109,.057,.049).rotation.z=side*(i%2?.6:-.6)
    }
    if(id===5){
      orb(coral,x,0,0,.172,.2,.08)
      orb(cream,x,-.057,.106,.063,.121,.05)
      orb(0xf12a1d,x,.073,.119,.16,.113,.064)
      for(const dx of [-.061,.042])orb(white,x+dx,.09+dx*.5,.183,.028)
    }
    if(id===6){
      orb(lemon,x,.03,.081,.125,.124,.049)
      orb(c,x+.043,.061,.104,.104,.104,.044)
      orb(white,x,-.105,.121,.024)
      put(cone,sky,side*.08,.16,.085,.06,.137,.025)
    }
  }
  if(id===6){
    // Moonlit crest, feather tufts and four-point stars.
    orb(navy,0,.236,.068,.163,.112,.06)
    for(const s of [-1,1]){
      put(cone,sky,s*.108,.316,.083,.057,.135,.033).rotation.z=-s*.35
      orb(cream,s*.06,.237,.136,.056,.059,.021)
      orb(ink,s*.06,.232,.155,.023)
      box(white,s*.29,.099,.115,.011,.077,.013)
      box(white,s*.29,.099,.115,.062,.012,.013)
    }
    put(cone,lemon,0,.191,.163,.034,.079,.021).rotation.z=Math.PI
  }
  if(id===3)put(cone,lemon,0,.205,.07,.14,.3,.034)
  const glyphs=['1111110','0110000','1101101','1111001','0110011','1011011','1011111']
  for(const [j,d] of [0,id].entries())for(const [i,on] of [...glyphs[d]].entries()){
    if(+on)box(id===5?ink:white,j*.205-.103+[0,.066,.066,0,-.066,-.066,0][i],[.118,.059,-.059,-.118,-.059,.059,0][i],.119,i%3?.036:.139,i%3?.107:.034,.034)
  }
  const mesh=batch(root)
  if(id===6)mesh.material.emissive.setHex(0x09173a)
  return plaques[id]=mesh
}

export function customKart() {
  const chassis=new Group()
  const driver=face(0).clone()
  const [enamel,trim]=shape(0).children.map(part=>part.clone())
  enamel.material=enamel.material.clone()
  const badge=badgeFor(0).clone()
  badge.position.set(0,.09,1.64)
  chassis.add(enamel,trim,driver,badge)
  let pilot=0
  chassis.act=(seconds=0,state={})=>{
    // Small poses are visual only. Neither the input state nor the body is moved.
    const t=seconds,fast=state.thrust>0
    if(pilot===14){
      driver.rotation.z=.124*Math.sin(t*6);driver.position.y=.068*Math.abs(Math.sin(t*6))
    }else if(pilot===15){
      driver.rotation.y=.39*Math.sin(t*2);driver.rotation.z=fast?.12:0
    }else if(pilot===12){
      driver.rotation.z=.14*Math.sin(t*5)
      driver.rotation.x=fast?-.17:.04
    }else if(pilot===13){
      driver.position.y=Math.abs(.083*Math.sin(t*5))
      driver.rotation.y=.14*Math.cos(t*3)
    }else if(pilot===4) {
      driver.position.y=.048*(1+Math.sin(t*4.5))
      driver.rotation.z=.085*Math.sin(t*2.25)
    } else if(pilot===5) {
      driver.rotation.x=fast?-.172:-.049*Math.cos(t*3)
      driver.rotation.y=(state.drifting ? .189 : .068)*Math.sin(t*5)
    } else if(pilot===6) {
      driver.rotation.z=.112*Math.sin(t*3)
      driver.rotation.x=-.14*Math.max(0,Math.cos(t*3))**6
    } else if(pilot===7) {
      driver.rotation.y=.163*Math.sin(t*(fast?7:4))
      driver.rotation.z=-.038*Math.sin(t*4)
    }
  }
  chassis.customize=look=>{
    const {character,body,color,skin,outfit}=sanitizeLook(look)
    chassis.userData.wide=body===9||body===11||body===13
    const style=sanitizeLook(look).plate||0
    badge.geometry=badgeFor(style).geometry
    badge.material=badgeFor(style).material
    if(pilot!==character) {
      pilot=character
      driver.rotation.set(0,0,0)
      driver.position.set(0,0,0)
    }
    driver.geometry=face(character,outfit).geometry
    const components=shape(body).children
    enamel.geometry=components[0].geometry
    trim.geometry=components[1].geometry
    const basePaint=colors[color]
    const tile=livery(skin,basePaint)
    if(!!enamel.material.map!==!!tile) enamel.material.needsUpdate=true
    enamel.material.color.set(tile?white:basePaint)
    enamel.material.map=tile
  }
  chassis.customize({character:0,body:0,color:0})
  return chassis
}

// Generate all picker icons in a single off-screen pass on the current context.
// The square cells use the same geometry as the selectable racing models.
let icons
export function previews(renderer) {
  if(icons) return icons
  const scene=new Scene()
  const cols=Math.max(characters.length,bodies.length)
  const camera=new OrthographicCamera(0,cols,4,0,.01,20)
  camera.position.z=5
  const key=new DirectionalLight(0xfff8f0,2.3)
  key.position.set(-4,7,6)
  scene.add(new HemisphereLight(white,0xb8cefe,2.28),key)
  const box=new Box3(),size3=new Vector3(),center=new Vector3()
  function frame(object,i,row) {
    box.setFromObject(object,true).getSize(size3)
    box.getCenter(center)
    const scale=.94/Math.max(size3.x,size3.y)
    object.scale.setScalar(scale)
    object.position.set(i+.5-center.x*scale,row+.5-center.y*scale,0)
    scene.add(object)
  }
  for(let i=0;i<characters.length;i++) {
    const actor=face(i).clone()
    actor.rotation.y=Math.PI
    frame(actor,i,1)
  }
  for(const [i,id] of outfitFor.entries()) {
    const actor=face(id,i+1).clone()
    actor.rotation.y=Math.PI
    frame(actor,i,2)
  }
  const tire=batch(base().wheels[0])
  for(let i=0;i<bodies.length;i++) {
    const car=shape(i).clone()
    const enamel=car.children[0]
    enamel.material=enamel.material.clone()
    enamel.material.color.set(colors[[0,3,4,3,5,2,1,0,4,1,0,3,4,2,3][i]])
    for(let j=0;j<4;j++) {
      const wheel=tire.clone()
      wheel.position.set(j%2?.87:-.87,-.209,j<2?-.86:.86)
      if(i===9||i===11||i===13) wheel.scale.x=1.37
      car.add(wheel)
    }
    car.rotation.set(.48,2.29,0)
    frame(car,i,0)
  }

  plates.forEach((_,i)=>frame(badgeFor(i).clone(),i,3))
  const size=globalThis.wkBoot?.low?76:120,w=cols*size,h=4*size
  const target=new WebGLRenderTarget(w,h,{samples:Math.min(renderer.capabilities.maxSamples,4)})
  target.texture.colorSpace=SRGBColorSpace
  const pixels=new Uint8Array(w*h*4)
  const old=renderer.getRenderTarget()
  const clear=renderer.getClearColor(new Color()),alpha=renderer.getClearAlpha()
  try {
    renderer.setRenderTarget(target)
    renderer.setClearColor(0x000000,0)
    renderer.render(scene,camera)
    renderer.readRenderTargetPixels(target,0,0,w,h,pixels)
  } finally {
    renderer.setRenderTarget(old)
    renderer.setClearColor(clear,alpha)
    target.dispose()
    tire.geometry.dispose()
    tire.material.dispose()
    for(const obj of scene.children) if(obj.isGroup) obj.children[0].material.dispose()
  }
  const tile=document.createElement('canvas')
  tile.width=tile.height=size
  const ctx=tile.getContext('2d'),image=ctx.createImageData(size,size)
  function icon(col,row) {
    for(let y=0;y<size;y++) {
      const from=4*((size*(row+1)-1-y)*w+col*size)
      image.data.set(pixels.subarray(from,from+4*size),y*4*size)
    }
    ctx.putImageData(image,0,0)
    return tile.toDataURL()
  }
  const portraits=characters.map((_,i)=>icon(i,1))
  const karts=bodies.map((_,i)=>icon(i,0))
  const suits=[portraits[0],...outfitFor.map((_,i)=>icon(i,2))]
  const chips=skins.map((_,i)=>{
    const tileData=livery(i,colors[3])?.image
    if(!tileData) return karts[0]
    tile.width=tileData.width
    tile.height=tileData.height
    const swatch=ctx.createImageData(tile.width,tile.height)
    swatch.data.set(tileData.data)
    ctx.putImageData(swatch,0,0)
    return tile.toDataURL()
  })
  tile.width=tile.height=size
  const badges=plates.map((_,i)=>icon(i,3))
  return icons={plates:badges,characters:portraits,bodies:karts,outfits:suits,skins:chips}
}
