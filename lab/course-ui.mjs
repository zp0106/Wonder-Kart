import { courses, series, seriesCourses } from './courses.mjs'

export function populate(select) {
  select.replaceChildren()
  for(const [id,group] of Object.entries(series)) {
    const options=document.createElement('optgroup')
    options.label=group.name
    for(const t of seriesCourses(id)) options.append(new Option(t.name,t.id))
    select.append(options)
  }
}

// A common picture language for players who cannot yet read. All paths are local.
const art={
  forest:'<rect width="132" height="80" fill="#71dec2"/><path fill="#165841" d="M0 80L25 0l20 60L64 7l23 56 20-57 25 74Z"/><path stroke="#ffbb55" stroke-width="8" d="M0 33Q70 69 132 32"/>',
  falls:'<path fill="#acedfc" d="M0 80V30L37 3l27 31L92 1l40 42v37Z"/><path fill="#037bcc" d="M49 23h36v57H49Z"/><path stroke="white" stroke-width="5" d="M55 23v54m13-53v39m10-40v49"/>',
  glacier:'<path fill="#242865" d="M0 0h132v80H0Z"/><path fill="#42eddf" d="M0 0Q50 60 132 0V24Q56 66 0 22Z"/><path fill="white" d="M0 80 30 27 74 80 98 26 132 80Z"/>',
  oasis:'<path fill="#ffb267" d="M0 0h132v80H0Z"/><circle cx="87" cy="25" r="19" fill="#fff094"/><path fill="#ffd26c" d="M0 28Q24 11 54 47Q104 26 132 42V80H0Z"/><ellipse cx="78" cy="57" rx="57" ry="16" fill="#09babe"/><path stroke="#8d4c23" stroke-width="6" d="M18 58L25 23"/><path fill="#048561" d="M25 22Q8 4 2 30L22 24L11 43L27 27L44 39L32 23L52 26Q46 10 25 22"/>',
  canyon:'<path fill="#ffae60" d="M0 0h132v80H0Z"/><circle fill="#ffe886" cx="72" cy="30" r="20"/><path fill="#b64a30" d="M0 13H28L37 40H48L62 60L90 42L100 16H132V80H0Z"/><path fill="#ef9644" d="M0 40L62 60L132 35V80H0Z"/>',
  harbor:'<path fill="#0589c9" d="M0 40h132v40H0Z"/><path stroke="#79f4ff" stroke-width="3" d="M3 63h26m62-6h12m9 10h18"/><path fill="#fff" d="M8 48 15 15h5l6 33z"/><path fill="#ff5140" d="M14 22h8l1 7H12Zm-4 14h14l2 6H9ZM10 16l8-10 8 10Z"/><path fill="#244066" d="M1 46h33l-6 7H1zm81 0h50l-9 9H94Z"/><path stroke="#ef7126" stroke-width="5" fill="none" d="M46 47V17h68M37 46l18-29 12 22"/><path stroke="#244066" stroke-width="2" d="M95 19v10l-9 6m9-6 9 6"/><path fill="#f64d37" d="M83 33h24v12H83Z"/><path fill="#ffd33e" d="M109 34h20v11h-20Z"/><path stroke="#fff8" stroke-width="2" d="M89 35v8m6-8v8m6-8v8"/>',
  grass:'<path fill="#198258" d="M0 55 27 30 55 52 90 20 154 60H0"/><path fill="#e5fbf7" d="m74 35 16-15 13 12-11-3-8 7-1-5Z"/><path fill="#8dd735" d="M0 57Q46 24 131 57V90H0"/> <path d="M18 22v38" stroke="#a05e25" stroke-width="5"/><path fill="#ff5433" d="M17 19v19l26-10Z"/><path d="M86 74 96 53h17l10 21" fill="#bc6523"/><path d="m95 66 9-5 10 5m-19-6 9-5 9 5" stroke="#ffec62" stroke-width="3" fill="none"/>',
  ranch:'<path fill="#4fb353" d="M0 50Q28 11 65 39T140 25V90H0"/><path fill="#f0b73d" d="M0 64Q40 37 131 55V90H0"/> <path fill="#ffedbd" d="m89 26 15 1 8 36H83Z"/><path fill="#ef4533" d="m81 30 15-16 16 16Z"/><path fill="#994226" d="M94 62V49h8v13Z"/><g transform="translate(96 31) rotate(28)" fill="white" stroke="#9e6438" stroke-width="1.4"><path d="M0 0v-26h-7v15ZM0 0h26v-7H11ZM0 0v26h7V11ZM0 0h-26v7h15Z"/><circle r="4" fill="#ff5433"/></g><path d="M3 48 36 56M10 42v20m18-15v21" stroke="#edfbff" stroke-width="4"/>',
  bay:'<path fill="#009fde" d="M0 39h140v60H0Z"/><path d="M-2 54h33m68-4h26m-12 15h19M7 70h18" stroke="#89faff" stroke-width="3"/><g fill="none"><path d="M30 56a36 36 0 0 1 72 0" stroke="#ff5049" stroke-width="10"/><path d="M34 56a32 32 0 0 1 64 0" stroke="#ffde35" stroke-width="7"/><path d="M39 56a27 27 0 0 1 54 0" stroke="#41e0a1" stroke-width="5"/></g><path fill="#fff" d="M6 44h21l-6 6H11Zm4-3 11-15v15Z"/>'
}
export const features={
  grass:[1,'🌱 小跳坡'],ranch:[2,'🌾 土路切弯'],bay:[2,'🌊 避开湿弯'],
  forest:[5,'🌲 飞上木桥'],harbor:[3,'🌉 对准窄桥'],canyon:[4,'🚧 躲闸门'],falls:[5,'🏔 冰桥切弯'],oasis:[4,'🚀 飞跃折返'],glacier:[5,'🧊 提前收油']
}
// Sample the actual closed course and fork instead of using a decorative outline.
function outline(track){
  const main=[],branch=[]
  for(let s=0;s<track.length;s+=4){
    const p=track.at(s)
    main.push(p)
    if(p.pier!=null)branch.push(track.at(s,p.pier))
  }
  const axis=k=>main.map(p=>p[k])
  const x=Math.min(...axis('x')),z=Math.min(...axis('z'))
  const w=Math.max(...axis('x'))-x,h=Math.max(...axis('z'))-z
  const scale=Math.min(82/w,61/h)
  const line=pts=>pts.map(p=>Math.round(66+(p.x-x-w/2)*scale)+','+Math.round(40+(p.z-z-h/2)*scale)).join(' ')
  const path='M'+line(main)+'Z'
  return '<g fill="none" stroke-linejoin="round"><path stroke="#102442" stroke-width="8" d="'+path+'"/><path stroke="white" stroke-width="3" d="'+path+'"/>'+
    (branch.length?'<polyline stroke="#ffdd18" stroke-width="3" points="'+line(branch)+'"/>':'')+'</g>'
}
function landscape(track) {
  return '<svg class="postcard" viewBox="0 0 132 80" aria-hidden="true"><path fill="#60cffd" d="M0 0h132v80H0z"/><circle fill="#ffef71" cx="26" cy="17" r="11"/><path fill="#fff" d="M45 16q2-9 11-7 6-10 14 1 10-2 11 6Z"/>'+
    art[track.id]+'<path d="M35 83 65 47h8l21 36" fill="#3a506c" stroke="#fff" stroke-width="3"/><path d="M66 81 69 50" stroke="white" stroke-width="3" stroke-dasharray="8 6"/>'+outline(track)+'</svg>'
}

export function courseCards(parent,current,choose) {
  parent.replaceChildren()
  for(const [key,theme] of Object.entries(series)) {
    const list=seriesCourses(key)
    const group=document.createElement('section')
    group.style.setProperty('--theme',theme.color)
    group.style.flex=list.length
    const title=document.createElement('strong')
    title.textContent=theme.name
    group.append(title)
    for(const t of list) {
      const btn=document.createElement('button')
      btn.type='button'
      btn.dataset.course=t.id
      const [stars,feature]=features[t.id]
      const [icon,label]=feature.split(' ')
      btn.innerHTML=landscape(t)+
        '<b>'+t.name+'</b><small aria-label="难度'+stars+'星">'+ '★'.repeat(stars)+'</small><em><i aria-hidden="true">'+icon+'</i>'+label+'</em>'
      btn.onclick=()=>choose(t)
      group.append(btn)
    }
    parent.append(group)
  }
  const mark=id=>parent.querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.course===id))
  mark(current)
  return mark
}

export function chooseCourse(id,choose) {
  const dialog=document.getElementById('atlas')
  courseCards(dialog.querySelector('.routes'),id,t=>{dialog.close();choose(t)})
  dialog.showModal()
}

export function setupCourses(selectRoute) {
  const get=id=>document.getElementById(id)
  const select=get('track')
  populate(select)
  const mark=courseCards(get('raceRoutes'),'grass',t=>selectRoute(t.id))
  select.onchange=()=>selectRoute(select.value)
  get('route').onclick=()=>chooseCourse(select.value,t=>selectRoute(t.id))
  get('closeAtlas').onclick=()=>get('atlas').close()
  return id=>{
    select.value=id
    mark(id)
    get('routeName').textContent=courses[id].name
    document.querySelector('canvas').setAttribute('aria-label',courses[id].name+' 3D 赛道')
  }
}
