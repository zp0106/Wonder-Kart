// Shared pure address policy for the browser and the local Windows room host.
export const loopbackHost=h=>['127.0.0.1','localhost','[::1]'].includes(h)
export function privateIPv4(address) {
  const fields=String(address||'').replace(/^::ffff:/i,'').split('.')
  if(fields.length!==4||fields.some(x=>!/^\d{1,3}$/.test(x)||Number(x)>255))return false
  const [a,b]=fields.map(Number)
  return a===127||a===10||a===192&&b===168||a===172&&b>=16&&b<=31
}
export function isLanPage(location,flag) {
  return flag&&location.protocol==='http:'&&(loopbackHost(location.hostname)||privateIPv4(location.hostname))
}
export function resolveFamilyEndpoint(configured,location,lanFlag=false){
  if(!configured) return (loopbackHost(location.hostname)||isLanPage(location,lanFlag))?
    (location.protocol==='https:'?'wss://':'ws://')+location.host+'/family':null
  try {
    const url=new URL(configured)
    const development=loopbackHost(location.hostname)&&loopbackHost(url.hostname)&&url.protocol==='ws:'
    if((development||url.protocol==='wss:')&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/family')return url.href
  }catch{}
  return null
}
export function lanJoinIntent(location,flag){
  if(!isLanPage(location,flag))return null
  const q=new URLSearchParams(location.search),code=q.get('join')
  if(/^\d{6}$/.test(code||''))return {type:'join',code}
  if(q.get('lanhost')==='1'&&loopbackHost(location.hostname))return {type:'create'}
  return null
}
