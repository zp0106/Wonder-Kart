// Small original vector pictograms. Only redraw a slot when its item changes.
const icons={
  empty:['空槽','<path d="M13 24h22M24 13v22" stroke="#bdeaff99" stroke-width="4"/>'],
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
  return item=>{
    const key=item||'empty'
    if(button.dataset.item===key) return
    const [title,art]=icons[key]
    button.dataset.item=key
    button.title=button.getAttribute('aria-label')+' · '+title
    button.querySelector('i').innerHTML='<svg viewBox="0 0 48 48" aria-hidden="true">'+art+'</svg>'
  }
}

export function createItemUI({use,swap}) {
  const inventory=document.getElementById('inventory'),team=document.getElementById('myTeam')
  const selected=control('useItem',use),other=control('swapItem',swap)
  let lastTeam
  return race=>{
    const active=!!race?.items
    if(inventory.hidden===active) inventory.hidden=!active
    const player=active?race.rows[0]:null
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
