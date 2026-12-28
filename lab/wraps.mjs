// Original, repeatable paint masks. A blank tile preserves the free base paint.
// Keeping the data on the material lets the nine bodies share every livery.
import {DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  RepeatWrapping, SRGBColorSpace} from 'three'

export const skins=['原色','彩虹糖涂装','海浪涂装','烈焰雷霆涂装','梦幻星河涂装','流金沙纹','落日烈焰','冰晶棱镜','北极光带','雪崩棋格','彗星冰焰','蕨叶织锦','萤火星溪']

// The merged shell has no UVs. Project each triangle along its dominant normal
// in kart space so the same motif covers the deck, sides and rear spoilers.
export function projectWrap(geometry) {
  const {position:p,normal:n}=geometry.attributes
  const uv=new Float32Array(2*p.count)
  for(let i=0;i<p.count;i+=3) {
    const x=Math.abs(n.getX(i)+n.getX(i+1)+n.getX(i+2))
    const y=Math.abs(n.getY(i)+n.getY(i+1)+n.getY(i+2))
    const z=Math.abs(n.getZ(i)+n.getZ(i+1)+n.getZ(i+2))
    const deck=y>=x && y>=z,side=!deck && x>z
    for(let j=i;j<i+3;j++) {
      uv[2*j]=.5+(side?p.getZ(j):p.getX(j))
      uv[2*j+1]=.33+(deck?p.getZ(j):p.getY(j))
    }
  }
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
}

const tau=2*Math.PI
const masks=[
  () => null,
  (u,v) => {
    const a=(u+v)%1
    if(((u*3)%1-.5)**2+((v*3)%1-.5)**2<.057) return 0xfffcee
    return [0xff3366,0xff8022,0xffda4d,0x23e684,0x1680ef,0x974efa,null][Math.floor(a*7)]
  },
  (u,v) => {
    const a=(1+2*v+.25*Math.sin(u*tau))%1
    return a<.19?0xe5ffff:a<.57?0x0cceda:a<.78?0x005dce:null
  },
  (u,v) => {
    const bolt=(u+2-v*.36+(v<.5?-.084:.084))%1
    return bolt<.09?0x700323:bolt<.23?0xffed19:bolt<.31?0xfff8ea:bolt<.55?0xff4121:null
  },
  (u,v) => {
    const star=(x,y)=>Math.abs(x*y)<.004 && Math.abs(x)+Math.abs(y)<.223
    return star(u-.3,v-.332)?0xffd520:star(u-.734,v-.683)?0xf9f7ff:
      (u+v)%1<.23?null:(u+v)%1<.36?0x824ffc:0x28236d
  },
  (u,v)=>[0xffcb44,null,0xffef99,0xb25b14][Math.floor(12*(1+v+.09*Math.sin(tau*u)))%4],
  (u,v)=>v<.26+.22*Math.cos(tau*u*3)?0xffcf29:v<.58+.28*Math.cos(tau*u*3)?0xff4220:null,
  (u,v)=>Math.abs(u-v)<.07||Math.abs(1-u-v)<.07?0xffffff:v<u?0x3693dd:null,
  (u,v)=>[0x162361,0x744ad8,0x43ffba,null][Math.floor((v+.2*Math.sin(tau*u)+1)*4)%4],
  (u,v)=>v<.17?0xffbb14:(Math.floor(u*6)+Math.floor(v*6))%2?0xecffff:null,
  (u,v)=>[0x1c1044,0xff377c,0x79faff,null,null][Math.floor(5*((v+Math.abs(u-.5)*1.5)%1))],
  (u,v)=>Math.abs(u-.5)<.046?0xfbe47c:((v-Math.abs(u-.5)+1)*5)%1<.48?0x158f59:null,
  (u,v)=>Math.abs(v-.5-.21*Math.sin(u*6.28))<.09?0x47fbe9:Math.hypot((u*5)%1-.5,(v*4)%1-.5)<.18?0xffeb55:v<.14?null:0x27245c
]

// 64² pixels per selected combination. No assets to fetch and no per-frame work.
const tiles=new Map()
export function livery(skin,color) {
  if(!skin || !masks[skin]) return null
  const key=skin+color
  if(tiles.has(key)) return tiles.get(key)
  const paint=Number.parseInt(color.slice(1),16),size=64
  const data=new Uint8Array(4*size*size)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const c=masks[skin](x/size,y/size)??paint
    const i=(y*size+x)*4
    data[i]=c>>16;data[i+1]=c>>8;data[i+2]=c;data[i+3]=255
  }
  const tile=new DataTexture(data,size,size)
  tile.colorSpace=SRGBColorSpace
  tile.wrapS=tile.wrapT=RepeatWrapping
  tile.generateMipmaps=true
  tile.magFilter=LinearFilter
  tile.minFilter=LinearMipmapLinearFilter
  tile.needsUpdate=true
  tiles.set(key,tile)
  return tile
}
