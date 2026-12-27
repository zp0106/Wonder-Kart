// Independent documents avoid two frame loops and keep networking out of free drive.
import strip from './strip.html'
if (new URLSearchParams(location.search).get('lab') === '1') {
  document.body.className = ''
  document.body.innerHTML = strip
  document.title = '奇趣飞车 · R1 直线与通信测试'
  import('./main.mjs').then(() => {
    if (location.hostname.endsWith('.github.io')) {
      const room = document.getElementById('room')
      room.disabled = true
      room.textContent = '仅单机'
      document.getElementById('pass').disabled = true
    }
  })
} else {
  const boot=window.wkBoot
  boot.phase='动态模块'
  import('./game.mjs').then(()=>{boot.ready=true}).catch(boot.fail)
}
