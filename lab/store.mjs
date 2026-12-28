import {characters,bodies,colors,outfits,skins,plates} from './models.mjs'
import {prices,owns} from './collection.mjs'
import {wishList} from './wish.mjs'
import {motors} from './motors.mjs'

const el=id=>document.getElementById(id)
export const catalog={plate:plates,body:bodies,character:characters,skin:skins,outfit:outfits,color:colors}
export const gallery={plate:'plates',body:'bodies',character:'characters',skin:'skins',outfit:'outfits',color:'colors'}
const attributes={speed:'极速',power:'加速',grip:'抓地',turn:'转向',charge:'蓄能',jet:'小喷'}

function comparison(key,i,current) {
  const panel=el('comparison')
  panel.replaceChildren()
  if(key!=='body') {
    const label=document.createElement('b')
    label.textContent=key==='plate'||key==='skin'?'全车型通用':key==='outfit'?'需拥有对应车手':'专属造型与动作'
    panel.append(label,document.createElement('br'),'只改变外观')
    return
  }
  if(i===15)panel.append("树根林道 · 动力保留94%")
  if(i===13||i===14)panel.append(i===13?'雪橇防滑 · 冰上转向98%':'高速连漂 · 冰上转向85%')
  if(i===11) panel.append("冰面防滑 · 冰上转向保留93%")
  if(i===9) panel.append('沙地与土路强化')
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

export function createStore(wallet,previews,refresh,storage) {
  const wishes=wishList(storage)
  const wish=el('wish'),find=el('findWish')
  function progress(){
    const target=wishes.read(wallet.state)
    if(!target)return ''
    const {key,i,price,short}=target
    return '💛 '+catalog[key][i]+' · '+wallet.state.coins+' / '+price+' 金币 · '+(short?'还差 '+short:'够啦！可去商店购买')
  }
  find.onclick=()=>{
    const goal=wishes.read(wallet.state)
    if(goal)tab(goal.key==='outfit'?'skin':goal.key,goal)
  }
  wish.onclick=()=>{
    const {key,i}=current
    wishes.save(wish.getAttribute('aria-pressed')==='true'?null:{key,i})
    show(current)
  }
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
    const goal=wishes.read(wallet.state)
    const selected=goal?.key===key && goal.i===i
    find.hidden=!goal
    find.title=progress()
    wish.hidden=owned
    wish.setAttribute('aria-pressed',String(selected))
    wish.textContent=(selected?'💛 取消目标':goal?'♡ 换为目标':'♡ 设为目标')+(wishes.session?' · 临时':'')
    if(!owned && !message && !wallet.warning)
      el('shopStatus').textContent=short>0?'还差 '+short+' 金币':'还差 0 金币 · 已攒够'
    for(const entry of buttons)
      entry.btn.classList.toggle('wished',entry.key===goal?.key && entry.i===goal.i)
    const buy=el('purchase')
    buy.disabled=owned || (!owned && short>0)
    buy.textContent=using?'✓ 已装备':owned?'✓ 已拥有':cost+' 金币购买'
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
  async function purchase() {
    const picked=current
    const result=await wallet.select(picked.key,picked.i,true)
    refresh()
    if(picked===current) tab(department,picked,result.error || '购买成功，请到车库换装')
  }
  el('purchase').onclick=()=>{
    const {key,i,image}=current
    if(owns(wallet.state,key,i)) return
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
    await purchase()
    el('pay').disabled=false
    confirm.close()
  }
  el('cancelOrder').onclick=()=>confirm.close()
  el('closeStore').onclick=()=>store.close()
  for(const b of el('departments').children) b.onclick=()=>tab(b.dataset.tab)
  el('shop').onclick=()=>{
    wallet.refresh()
    refresh()
    tab('body')
    store.showModal()
    store.scrollTop=0
  }
  return {progress,close(){confirm.close();store.close()}}
}
