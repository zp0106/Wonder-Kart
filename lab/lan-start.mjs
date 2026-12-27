import { spawn } from 'node:child_process'
import { webcrypto } from 'node:crypto'
import { startLanHost } from './net/lan-host.mjs'
globalThis.crypto ??= webcrypto
async function main(){try {
  const host=await startLanHost({port:Number(process.env.WK_LAN_PORT||8799)})
  const url=host.localUrl+'?lanhost=1'
  console.log('奇趣飞车 V0.0.6.2 · 家庭 Wi-Fi 房主已启动')
  console.log('电脑游戏：'+url)
  console.log('请保留本窗口，手机和电脑连接同一路由器，从游戏房间扫描二维码。')
  if(!host.rows.length)console.log('未检测到局域网 IPv4 网卡；请检查电脑 Wi-Fi/网线。')
  for(const row of host.rows)console.log(row.name+'：'+row.url)
  console.log('不需要公网服务器，不要开放公网端口。关闭本窗口即停止房主。')
  if(process.platform==='win32'&&!process.env.WK_NO_OPEN){
    const child=spawn('cmd.exe',['/d','/c','start','',url],{stdio:'ignore',detached:true})
    child.on('error',()=>console.log('请手动打开上面地址'));child.unref()
  }
}catch(error){console.error('房主启动失败：'+error.message);process.exitCode=1}}
main()
