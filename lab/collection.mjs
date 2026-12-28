import {sanitizeLook, outfitFor} from './net/profile.mjs'

// Prices indexed by the existing, stable garage indices. Index 0 clears a skin.
export const prices={
  body:[0,0,0,1000,1800,3500,6000,9000,15000,2500,6500,4200,10500,5400,12500,4900,13500],
  character:[0,0,0,0,500,800,1200,1800,800,1200,1000,1500,1300,1700,1200,1600],
  outfit:[0,300,500,800,1200,600,900,800,1100,900,1200,850,1250],
  skin:[0,500,800,1500,2500,900,1600,1300,2000,1400,2100,1500,2200],
  plate:[0,300,600,900,450,700,1000],
  color:[0,0,0,0,0,0]
}
export const champions=[70,85,100,130,160]
export const saveKey='wonder-kart.collection.v1'
const valid=(k,i)=>Object.hasOwn(prices,k) && Number.isInteger(i) && i>=0 && i<prices[k].length
const code=(k,i)=>k+':'+i
export const owns=(state,k,i)=>valid(k,i) && (!prices[k][i] || state.owned.includes(code(k,i)))

export function prize(race,options) {
  if(!race || !options || !race.winner || race.rows.length<2 || race.me.retired ||
      !Number.isFinite(race.me.score.time) || race.me.score.time<=0 || race.me.score.completed!==3) return 0
  // Mixed fields and human-only contests use the normal rate. Solo practice
  // without an opponent never uses the disabled difficulty selector.
  const level=race.rows.length===(options.humans?.length??0) ? 2 : Number(options.difficulty)
  const base=champions[level]??champions[2]
  const won=race.kind==='team' ? race.me.team===race.winner.team : race.me===race.winner
  if(won) return base
  const place=race.order.indexOf(race.me)+1
  return Math.round(base*Math.max(.1,.45-.05*place))
}

function equip(s,key,i) {
  if(key==='outfit' && i) s.look.character=outfitFor[i-1]
  if(key==='character' && i!==s.look.character) s.look.outfit=0
  s.look[key]=i
}
function load(storage) {
  const raw=storage?.getItem(saveKey)
  const s=raw ? JSON.parse(raw) : {coins:0,owned:[],paid:[]}
  if(!Number.isSafeInteger(s.coins) || s.coins<0 || !Array.isArray(s.owned) || !Array.isArray(s.paid))
    throw Error('Invalid wallet')
  if(!raw) {
    try {s.look=JSON.parse(storage?.getItem('wonder-kart.garage'))} catch {}
  }
  s.look=sanitizeLook(s.look)
  for(const [key,i] of Object.entries(s.look)) if(!owns(s,key,i)) s.look[key]=0
  return s
}

// One atomic snapshot includes debit, ownership and equipment, or credit and
// receipt. No names, room numbers, auth tokens or network storage.
export function collection(storage,locks) {
  let state,issue=''
  try {state=load(storage)} catch {state=load();issue='存档读取失败，已保留原存档'}
  const sessionOnly=!storage
  function change(fn) {
    const run=()=>{
      if(issue) return {error:issue}
      try {
        const next=storage ? load(storage) : JSON.parse(JSON.stringify(state))
        const result=fn(next)
        if(!result.error && storage) storage.setItem(saveKey,JSON.stringify(next))
        state=next
        return result
      } catch {return {error:'存档失败，请检查浏览器存储空间'}}
    }
    return locks ? locks.request(saveKey,run).catch(()=>({error:'存档正忙，请重试'})) : Promise.resolve(run())
  }
  return {
    get state(){return state},
    get warning(){return issue || (sessionOnly?'浏览器未提供存储，仅本次有效':'')},
    refresh(){
      if(storage && !issue) {
        try {state=load(storage)} catch {issue='存档读取失败，已保留原存档'}
      }
    },
    select(key,i,buy=false) {
      return change(s=>{
        if(!valid(key,i)) return {error:'无效商品'}
        const price=prices[key][i]
        if(!owns(s,key,i)) {
          if(!buy || s.coins<price) return {error:buy?'金币不足':'尚未拥有'}
          s.coins-=price
          s.owned.push(code(key,i))
        }
        if(buy) return {purchased:true}
        if(key==='outfit' && i && !owns(s,'character',outfitFor[i-1])) return {error:'请先获得配套车手'}
        equip(s,key,i)
        return {equipped:true}
      })
    },
    settle(round,race,options) {
      const amount=prize(race,options)
      if(!amount || typeof round!=='string' || !round || round.length>100) return Promise.resolve({amount:0})
      return change(s=>{
        if(s.paid.includes(round)) return {amount:0,duplicate:true}
        s.paid.push(round)
        s.coins+=amount
        return {amount}
      })
    }
  }
}
