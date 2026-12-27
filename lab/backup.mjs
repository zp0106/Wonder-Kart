import {saveKey,prices,owns} from './collection.mjs'
import {wishKey} from './wish.mjs'
import {sanitizeLook} from './net/profile.mjs'
const orient='wonder-kart.orientation',prefs='wonder-kart.settings.v1',rollback='wonder-kart.undo.v1'
const keys=[saveKey,wishKey,orient,prefs]
const valid=(k,i)=>Object.hasOwn(prices,k)&&Number.isInteger(i)&&prices[k][i]>0
const check=ok=>{if(!ok)throw Error('存档格式或版本不正确')}
const controls={mute:v=>typeof v==='boolean',freeAssist:v=>['child','casual','expert'].includes(v)}
for(const id of ['volume','musicVolume','deviceVolume'])controls[id]=v=>Number.isInteger(v)&&v>=0&&v<=100
export function validate(file){
  const old=file?.version===undefined&&file?.coins!==undefined
  check(old||file?.format==='wonder-kart'&&file.version===1)
  const wallet=old?file:file.wallet
  const {coins,owned,paid,look={}}=wallet
  check(Number.isSafeInteger(coins)&&coins>=0&&Array.isArray(owned)&&Array.isArray(paid))
  check(paid.every(r=>typeof r==='string'&&r.length>0&&r.length<=100))
  check(owned.every(code=>{
    const [k,i]=String(code).split(':')
    return valid(k,+i)&&code===k+':'+Number(i)
  }))
  check(look&&typeof look==="object"&&!Array.isArray(look))
  const clean=sanitizeLook(look)
  if(clean.outfit)check(owns(wallet,"character",clean.character))
  check(Object.entries(look).every(([k,i])=>Object.hasOwn(clean,k)&&i===clean[k]&&owns(wallet,k,i)))
  const {wish=null,orientation='auto',settings={}}=old?{}:file
  check(wish===null||valid(wish.key,wish.i))
  check(['auto','portrait','landscape'].includes(orientation))
  check(settings && !Array.isArray(settings)&&typeof settings==='object'&&Object.entries(settings).every(([k,v])=>Object.hasOwn(controls,k)&&controls[k](v)))
  return {format:'wonder-kart',version:1,wallet:{coins,paid,owned,look:clean},wish,orientation,settings}
}
export function capture(store){
  const wallet=JSON.parse(store.getItem(saveKey))??{coins:0,paid:[],owned:[],look:JSON.parse(store.getItem('wonder-kart.garage'))??{}}
  return validate({format:'wonder-kart',version:1,wallet,wish:JSON.parse(store.getItem(wishKey)),
    orientation:store.getItem(orient)??'auto',settings:JSON.parse(store.getItem(prefs))??{}})
}
export function restore(store,file,expected){
  const next=validate(file),before=capture(store)
  check(JSON.stringify(before)===expected)
  next.wallet.paid=[...new Set([...next.wallet.paid,...before.wallet.paid])]
  const raw=keys.map(k=>store.getItem(k))
  const last=store.getItem(rollback)
  store.setItem(rollback,expected)
  try{
    store.setItem(wishKey,JSON.stringify(next.wish))
    store.setItem(orient,next.orientation)
    store.setItem(prefs,JSON.stringify(next.settings))
    store.setItem(saveKey,JSON.stringify(next.wallet))
  }catch(error){
    keys.forEach((k,i)=>raw[i]==null?store.removeItem(k):store.setItem(k,raw[i]))
    if(last==null)store.removeItem(rollback);else store.setItem(rollback,last)
    throw error
  }
}
export function backups(){
  const el=id=>document.getElementById(id)
  const status=el('backupStatus')
  const fail=()=>{status.textContent='操作失败，请检查版本、文件和存储空间。未导入金币。'}
  try{
    const saved=capture(localStorage).settings
    for(const id of Object.keys(controls)){
      const node=el(id),event=id==='mute'?'change':'input'
      if(id in saved){
        node[id==='mute'?'checked':'value']=saved[id]
        node.dispatchEvent(new Event(event,{bubbles:true}))
      }
      node.addEventListener(event,()=>{
        saved[id]=id==='mute'?node.checked:id==='freeAssist'?node.value:+node.value
        try{localStorage.setItem(prefs,JSON.stringify(saved))}catch{fail()}
      })
    }
  }catch{fail()}
  el('exportSave').onclick=()=>{
    try{
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([JSON.stringify(capture(localStorage))],{type:'application/json'}))
      link.download='Wonder-Kart.json'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),10000)
    }catch{fail()}
  }
  async function preview(read){
    try{
      const file=validate(JSON.parse(await read())),before=capture(localStorage)
      const describe=w=>w.coins+' 金币 · '+w.owned.length+' 件收藏'
      el('summary').textContent='当前 '+describe(before.wallet)+' → 导入 '+describe(file.wallet)+'。替换收藏、装备、目标和设置，不叠加金币。可用「恢复上次」撤销。'
      el('confirmSave').onclick=async()=>{
        el('reviewSave').close()
        const apply=()=>restore(localStorage,file,JSON.stringify(before))
        try{if(navigator.locks)await navigator.locks.request(saveKey,apply);else apply()
          location.reload()
        }catch{fail()}
      }
      el('reviewSave').showModal()
    }catch{fail()}
  }
  el('importSave').onchange=e=>{
    const f=e.target.files[0]
    e.target.value=''
    if(f)preview(()=>f.text())
  }
  el('undoSave').onclick=()=>preview(()=>localStorage.getItem(rollback))
}
