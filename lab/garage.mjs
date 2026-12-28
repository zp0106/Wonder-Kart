import {collection,owns,saveKey} from './collection.mjs'
import {createStore,catalog,gallery} from './store.mjs'

const el=id=>document.getElementById(id)
export function createGarage(view) {
  let storage,locks
  try {storage=window.localStorage;locks=navigator.locks} catch {}
  const wallet=collection(storage,locks)
  const dialog=el('workshop'),setup=el('setup')
  let returnToSetup=false
  const store=createStore(wallet,view.previews,refresh,storage)
  function refresh() {
    const {look,coins}=wallet.state
    for(const balance of document.querySelectorAll('[data-coins]')) balance.textContent=coins.toLocaleString('en-US')
    view.customize(look)
    if(!dialog.open) return
    const images=view.previews()
    for(const [key,id] of Object.entries(gallery)) {
      const row=el(id)
      row.replaceChildren()
      if(key==='plate'){
        let zoom=el('plateZoom')
        if(!zoom){zoom=new Image();zoom.id='plateZoom';row.before(zoom)}
        zoom.src=images.plates[look.plate??0];zoom.alt=catalog.plate[look.plate??0]
      }
      catalog[key].forEach((label,i)=>{
        if(!owns(wallet.state,key,i)) return
        const b=document.createElement('button')
        b.dataset[key]=i
        b.setAttribute('aria-label',key==='color'?'车漆 '+(i+1):label)
        b.setAttribute('aria-pressed',(look[key]??0)===i)
        if(key==='color') b.style.backgroundColor=label
        else if(!i && (key==='outfit' || key==='skin')) b.textContent=label
        else {
          const img=new Image()
          img.alt=''
          img.src=images[id][i]
          b.append(img)
        }
        b.onclick=async()=>{
          const result=await wallet.select(key,i)
          if(result.error) el('garageTitle').textContent=result.error
          refresh()
          row.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
        }
        row.append(b)
      })
      row.hidden=row.children.length<=1
      // Four wide targets per page. Keep a visible next button on mobile and
      // desktop instead of requiring an unexplained horizontal swipe.
      if((key==='body' || key==='character') && row.children.length>4) {
        const entries=[...row.children], pages=Math.ceil(entries.length/4)
        const more=document.createElement('button')
        more.className='pickerNext'
        more.setAttribute('aria-label',key==='body'?'下一组赛车':'下一组车手')
        function page(n) {
          entries.forEach((entry,j)=>entry.hidden=Math.floor(j/4)!==n)
          more.textContent=(n+1)+'/'+pages+' ›'
          more.onclick=()=>page((n+1)%pages)
        }
        row.append(more)
        page(Math.floor(entries.findIndex(b=>b.getAttribute('aria-pressed')==='true')/4))
      }
    }
  }
  refresh()
  window.addEventListener('storage',e=>{
    if(e.key===saveKey && !el('menu').hidden && !el('store').open) {wallet.refresh();refresh()}
  })
  el('garage').onclick=el('setupGarage').onclick=()=>{
    returnToSetup=setup.open
    if(returnToSetup) setup.close()
    el('menu').hidden=true
    document.body.classList.add('garaging')
    dialog.showModal()
    wallet.refresh()
    refresh()
    dialog.scrollTop=0
  }
  el('garageDone').onclick=()=>dialog.close()
  dialog.onclose=()=>{
    document.body.classList.remove('garaging')
    el('menu').hidden=false
    if(returnToSetup) setup.showModal()
    else el('garage').focus({preventScroll:true})
  }
  configureModes()
  return {get choice(){return {...wallet.state.look}},closeStore:store.close,progress:store.progress,
    async settle(round,race,options) {
      const result=await wallet.settle(round,race,options)
      refresh()
      return result.error || (result.amount?'金币 +'+result.amount+(wallet.warning?' · 临时':''):result.duplicate?'已结算':'')
    }}
}

function configureModes() {
  const kind=el('kind'),opponents=el('opponents'),tip=el('raceTip')
  const tips={pure:tip.textContent, solo:'抢道具箱！点双箭头切换，点亮框使用。电脑按 C / E。',
    team:'红菱形和蓝圆形各一队，最先冲线的车手为全队赢得胜利。'}
  const tabs=el('kinds').querySelectorAll('button')
  for(const tab of tabs) tab.onclick=()=>{
    kind.value=tab.dataset.kind
    kind.onchange()
  }
  kind.onchange=opponents.onchange=()=>{
    const team=kind.value==='team'
    for(const tab of tabs) tab.setAttribute('aria-pressed',tab.dataset.kind===kind.value)
    tip.textContent=tips[kind.value]
    opponents.parentElement.hidden=team
    el('teamSize').parentElement.hidden=!team
    opponents.options[0].disabled=kind.value!=='pure'
    if(kind.value==='solo' && opponents.value==='0') opponents.value='7'
    el('difficulty').disabled=!team && opponents.value==='0'
  }
}

export function raceOptions() {
  const kind=el('kind').value
  return {kind,opponents:kind==='team' ? Number(el('teamSize').value)*2-1 : Number(el('opponents').value),
    mode:el('assist').value,difficulty:el('difficulty').value}
}
