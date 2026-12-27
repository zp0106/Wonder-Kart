import {characters,bodies,colors,outfits,skins} from './models.mjs'
import {prices,owns} from './collection.mjs'
import {motors} from './motors.mjs'

const el=id=>document.getElementById(id)
export const catalog={body:bodies,character:characters,skin:skins,outfit:outfits,color:colors}
export const gallery={body:'bodies',character:'characters',skin:'skins',outfit:'outfits',color:'colors'}
const attributes={speed:'极速',power:'加速',grip:'抓地',turn:'转向',charge:'蓄能',jet:'小喷'}

function comparison(key,i,current) {
  const panel=el('comparison')
  panel.replaceChildren()
  if(key!=='body') {
    const label=document.createElement('b')
    label.textContent=key==='skin'?'全车型通用':key==='outfit'?'配套车手自动换装':'专属造型与动作'
    panel.append(label,document.createElement('br'),'只改变外观')
    return
  }
  const now=motors[current],next=motors[i]
  for(const [id,title] of Object.entries(attributes)) {
    const line=document.createElement('div')
    const bars=document.createElement('i')
    const n=document.createElement('strong')
    const unit=id==='speed'?' km/h':'%'
    n.textContent=(now[id]===next[id]?'':now[id]+' → ')+next[id]+unit
    const scale=id==='speed'?145:138
    bars.style.setProperty('--amount',next[id]/scale*100+'%')
    bars.style.setProperty('--now',now[id]/scale*100+'%')
    line.append(title,bars,n)
    panel.append(line)
  }
}

export function createStore(wallet,previews,refresh) {
  const store=el('store'),confirm=el('confirmOrder')
  let current,department,buttons
  function show(product,message='') {
    const {key,i}=current=product
    const owned=owns(wallet.state,key,i), using=wallet.state.look[key]===i
    const cost=prices[key][i],short=cost-wallet.state.coins
    for(const entry of buttons) entry.btn.setAttribute('aria-pressed',entry===product)
    el('sample').src=product.image
    el('productName').textContent=catalog[key][i]
    comparison(key,i,wallet.state.look.body)
    el('shopStatus').textContent=message || wallet.warning || (owned?
      (cost?'已拥有':'免费'):(short>0?'还差 '+short+' 金币，参加比赛赢金币':'用比赛金币购买'))
    const buy=el('purchase')
    buy.disabled=using || (!owned && short>0)
    buy.textContent=using?'✓ 已装备':owned?'装备':cost+' 金币购买'
  }
  function tab(key,select,message) {
    department=key
    for(const b of el('departments').children) b.setAttribute('aria-pressed',key===b.dataset.tab)
    const images=previews()
    buttons=[]
    for(const k of key==='skin'?['outfit','skin']:[key]) {
      catalog[k].forEach((name,i)=>{
        if(key==='skin' && !i) return
        const btn=document.createElement('button')
        btn.dataset.product=k+'-'+i
        const img=new Image()
        img.src=images[gallery[k]][i]
        img.alt=name
        const badge=document.createElement('span')
        const owned=owns(wallet.state,k,i)
        badge.textContent=owned ? (wallet.state.look[k]===i?'✓ 装备中':prices[k][i]?'✓ 拥有':'免费') : prices[k][i].toLocaleString('en-US')
        badge.className=owned?'stock':'price'
        btn.append(img,badge)
        const entry={key:k,i,btn,image:img.src}
        buttons.push(entry)
        btn.onclick=()=>show(entry)
      })
    }
    el('products').replaceChildren(...buttons.map(p=>p.btn))
    show(buttons.find(b=>select?.key===b.key && b.i===select.i)??buttons.find(b=>!owns(wallet.state,b.key,b.i))??buttons[0],message)
  }
  async function take(buy) {
    const picked=current
    const result=await wallet.select(picked.key,picked.i,buy)
    refresh()
    if(picked===current) tab(department,picked,result.error || (buy?'购买成功，已装备':'已换装'))
  }
  el('purchase').onclick=()=>{
    const {key,i,image}=current
    if(owns(wallet.state,key,i)) return take(false)
    const price=prices[key][i]
    if(price>wallet.state.coins) return
    el('orderName').textContent=catalog[key][i]
    el('orderPhoto').src=image
    el('cost').textContent='花费 '+price+' 金币，剩余 '+(wallet.state.coins-price)
    confirm.showModal()
    el('cancelOrder').focus()
  }
  el('pay').onclick=async()=>{
    if(!confirm.open || el('pay').disabled) return
    el('pay').disabled=true
    await take(true)
    el('pay').disabled=false
    confirm.close()
  }
  el('cancelOrder').onclick=()=>confirm.close()
  el('closeStore').onclick=()=>store.close()
  for(const b of el('departments').children) b.onclick=()=>tab(b.dataset.tab)
  el('shop').onclick=el('garageShop').onclick=()=>{
    wallet.refresh()
    refresh()
    tab('body')
    store.showModal()
    store.scrollTop=0
  }
  return {close(){confirm.close();store.close()}}
}
