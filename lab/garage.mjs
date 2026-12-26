import {characters,bodies,colors} from './models.mjs'

const el=id=>document.getElementById(id)
const storageKey='wonder-kart.garage'
const catalog={character:characters,body:bodies,color:colors}

function readChoice() {
  let saved
  try {saved=JSON.parse(localStorage.getItem(storageKey))} catch {}
  const choice={}
  for(const [key,options] of Object.entries(catalog)) {
    const i=saved?.[key]
    choice[key]=Number.isInteger(i) && i>=0 && i<options.length ? i : 0
  }
  return choice
}

export function createGarage(view) {
  const choice=readChoice()
  const dialog=el('workshop'),setup=el('setup')
  let initialized=false,returnToSetup=false
  view.customize(choice)

  function fill(key,id,images) {
    const row=el(id)
    catalog[key].forEach((label,index)=>{
      const button=document.createElement('button')
      button.dataset[key]=index
      button.setAttribute('aria-label',images?label:'车漆 '+(index+1))
      button.setAttribute('aria-pressed',choice[key]===index)
      if(images){
        const img=new Image()
        img.alt=''
        img.src=images[index]
        button.append(img)
      } else button.style.backgroundColor=label
      button.onclick=()=>{
        row.children[choice[key]].setAttribute('aria-pressed','false')
        choice[key]=index
        button.setAttribute('aria-pressed','true')
        view.customize(choice)
        try {localStorage.setItem(storageKey,JSON.stringify(choice))} catch {}
      }
      row.append(button)
    })
  }
  el('garage').onclick=el('setupGarage').onclick=()=>{
    if(!initialized) {
      const previews=view.previews()
      fill('character','characters',previews.characters)
      fill('body','bodies',previews.bodies)
      fill('color','colors')
      initialized=true
    }
    returnToSetup=setup.open
    if(returnToSetup) setup.close()
    el('menu').hidden=true
    document.body.classList.add('garaging')
    dialog.showModal()
    el('characters').children[choice.character].focus({preventScroll:true})
  }
  el('garageDone').onclick=()=>dialog.close()
  dialog.onclose=()=>{
    document.body.classList.remove('garaging')
    el('menu').hidden=false
    if(returnToSetup) setup.showModal()
    else el('garage').focus({preventScroll:true})
  }
  configureModes()
  return {get choice(){return {...choice}}}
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
