// Small original vector pictograms. Only redraw a slot when its item changes.
const icons={
  empty:['空槽','<path d="M13 24h22M24 13v22" stroke="#bdeaff99" stroke-width="4"/>'],
  tornado:['龙卷风',`<path fill="#9a67ff" d="M3 12C3 4 14 3 24 3s21 2 21 9c0 11-13 11-13 18s-7 12-17 14q8-6 6-10T9 24Z"/>
    <ellipse cx="24" cy="12" rx="20" ry="7.7" fill="#dfcaff"/>
    <path d="M10 11q17-8 26 1-4 6-16 1" fill="none" stroke="#7444cd" stroke-width="3"/>
    <path d="M8 22q10 6 30-1M15 30q9 5 16-1" fill="none" stroke="#fff" stroke-width="4"/>`],
  cloud:['乌云',`<path fill="#7676b0" d="M11 28C-2 25 1 11 13 12c3-12 22-10 23 2 13-1 13 15 2 15Z"/>
    <path d="M9 17q3-4 7-2 4-11 13-6" fill="none" stroke="#d6dfff" stroke-width="3"/>
    <path fill="#ffcf34" d="M23 19h10l-6 10h7L17 46l4-12h-6Z"/>
    <path d="M11 32l-4 6m33-5-4 7" stroke="#40f2ff" stroke-width="5" stroke-linecap="round"/>`],
  ice:['冰冻弹',`<path d="m5 18 13-13h13l12 13v13L31 43H18L5 31Z" fill="#52e5ff"/>
    <path fill="#208dff" stroke="none" d="m7 30 30-19 5 13-13 17H18Z"/>
    <g fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round">
      <path d="M24 8v32M10 16l28 16m0-16L10 32m9-21 5 5 5-5M19 37l5-5 5 5M11 22l6-2-2-6m18 0-2 6 6 2M11 26l6 2-2 6m18 0-2-6 6-2"/>
    </g>`],
  super:['超级加速器',`<path fill="#ff378b" d="M3 32 13 9h20L19 42H8l4-10Z"/>
    <path fill="#fff" d="m23 2-13 25h10l-9 18 23-24H23L34 2Z"/>
    <path fill="#ffde28" d="M35 6 23 29h7l-8 16 23-23H34L45 6Z"/>
    <path fill="#fff" d="m8 3 1 4 5 2-5 1-1 6-2-6-5-1 5-2Z" stroke="none"/>`],
  rocket:['追踪弹',`<g transform="rotate(41 24 24)">
    <path fill="#ff6036" d="M19 20Q7 25 11 38l11-5h4l11 5q4-13-8-18Z"/>
    <path fill="#fff5d8" d="M18 34C13 23 16 10 24 3q13 11 6 31Z"/>
    <path fill="#ff4436" d="M17 14q2-7 7-11 5 4 7 11Z"/>
    <circle cx="24" cy="22" r="4.6" fill="#3de7ff"/>
    <path fill="#ffcc29" d="M19 37q0 5 5 9 5-4 5-9Z"/></g>`],
  water:['水炸弹',`<path stroke="#fff" d="M29 13q-3-8 6-6"/>
    <path fill="#ffe041" d="m38 2 1 4 6 2-5 2-2 5-2-5-4-2 4-2Z"/>
    <path fill="#159ff8" d="m20 12 1-5 9 2-1 5a16 16 0 1 1-9-2Z"/>
    <path fill="#45efff" d="M7 30q6-5 15 0t17-1Q34 46 20 44 9 40 7 30Z" stroke="none"/>
    <path d="M13 25q1-5 6-7" stroke="#fff" stroke-width="4"/>`],
  banana:['香蕉皮',`<path fill="#ffbb19" d="M20 21Q13 31 3 26q3 16 20 10l18 3q5-6-4-11l-9-8"/>
    <path fill="#ffde34" d="m20 6 7-1q-3 19 12 21l6-1q-2 12-17 8Q24 43 13 44l-6-3q14-3 14-23Z"/>
    <path d="M28 33q-4-1-4-7M20 7l7-1"/><path d="m21 13 1 7" stroke="#fffec7"/>`],
  shield:['防御护盾',`<path fill="#38e3ff" d="M24 3Q13 9 6 9q-1 26 18 36 18-10 18-36-8 0-18-6Z"/>
    <path fill="#137ded" stroke="none" d="M24 10v27q11-8 12-23Z"/>
    <path fill="#fff" d="m24 13 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/> `],
  boost:['加速器',`<path fill="#ff6637" d="M15 40H3L18 8h12Z"/>
    <path fill="#ffe534" d="M29 3 10 27h12l-6 18 26-29H29l8-13Z"/>
    <path d="m26 12-7 10" stroke="#fff9c3" stroke-width="3"/>`],
  team:['团队护盾',`<path fill="#64f9af" d="M24 3Q13 9 6 9q-1 26 18 36 18-10 18-36-8 0-18-6Z"/>
    <path fill="#08b88d" stroke="none" d="M24 10v27q11-8 12-23Z"/>
    <path fill="#fff" d="M20 12h8v7h6v8h-6v7h-8v-7h-6v-8h6Z"/>`]
}

export function itemIcon(type) {
  if(!Object.hasOwn(icons,type)) return ''
  return '<svg viewBox="0 0 48 48" aria-hidden="true">'+icons[type][1]+'</svg>'
}

function control(id,press) {
  const button=document.getElementById(id)
  // Touch must also work as a non-primary pointer while steering or drifting.
  button.onpointerdown=e=>{
    if(e.button===0) {
      e.preventDefault()
      press()
    }
  }
  button.onclick=e=>{if(e.detail===0) press()}
  button.oncontextmenu=e=>e.preventDefault()
  const label=button.getAttribute('aria-label')
  return item=>{
    const key=item||'empty'
    if(button.dataset.item===key) return
    const [title]=icons[key]
    button.dataset.item=key
    button.title=label+' · '+title
    button.setAttribute('aria-label',button.title)
    button.querySelector('i').innerHTML=itemIcon(key)
  }
}

export function createItemUI({use,swap}) {
  const inventory=document.getElementById('inventory'),team=document.getElementById('myTeam')
  const selected=control('useItem',use),other=control('swapItem',swap)
  let lastTeam
  return race=>{
    const active=!!race?.items
    if(inventory.hidden===active) inventory.hidden=!active
    const player=active?race.me:null
    if(player?.team!==lastTeam) {
      lastTeam=player?.team
      team.hidden=!lastTeam
      team.className=lastTeam?'team-'+lastTeam:''
      team.setAttribute('aria-label',lastTeam==='red'?'红队':'蓝队')
    }
    if(!active) return
    selected(player.slots[player.selected])
    other(player.slots[1-player.selected])
    const effect=player.hit>0?'hit':player.shield>0?'shield':player.boost>0?'boost':''
    if(inventory.dataset.effect!==effect) inventory.dataset.effect=effect
  }
}
