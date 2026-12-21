# S001 / S002 · 家庭测试站与房间托管比较

**短期用已获授权的测试入口验证。长期优先尝试一个近用户的常驻节点，通过一个 HTTPS 域名提供静态包和 /room。** 页面与房间进程分离，房间停机时静态试车依旧可用。中国大陆用户优先评估具备合规接入条件的内地节点，香港和新加坡保留为对照。先收集运营商与异地实测，再决定投入。

2026-12-21 查阅下列官方公开材料。未在下表各独立供应商新开户、购买、签约或部署。未验证任何候选在中国移动、联通、电信的无 VPN 访问、延迟、丢包和长期可用性。当前授权下实际测试入口、访问限制与结果见[交付报告](README.md)。托管产品标称额度不能替代当前站点的实际配额。

## S001 · 静态网页

|方案|HTTPS、地域、域名|私有源码与自动化|额度及运行注意事项|
|---|---|---|---|
|[Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/)|默认 pages.dev HTTPS，支持[自定义域](https://developers.cloudflare.com/pages/configuration/custom-domains/)。普通全球网络有跨境依赖，不能假定内地节点命中。|[GitHub App](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/)限授权指定仓库后按分支构建，也可只上传构建产物。私库绑定未实操。|[纯静态请求免费且不限次数](https://developers.cloudflare.com/pages/functions/pricing/)，Functions 单独计数。免费档 500 次构建/月、一次一构建、20 分钟超时、2 万个文件、单文件 25 MiB，仍执行项目 25,000,000 B 上限。纯静态无法保护公开资源或承载 ws 服务。|
|[Render Static Sites](https://render.com/docs/static-sites)|全球 CDN，静态节点不能指定。默认 onrender.com，[免费托管 TLS](https://render.com/docs/tls) 和自有域名可选。依赖境外 DNS、CDN 和控制面。|用 [GitHub 授权](https://render.com/docs/github)选择私有仓库、指定分支自动构建，关闭未审查分支的公开预览；或由审核后的流水线上传。|静态服务免费，但与后端共享出网额度和构建分钟。静态站不随免费 Web 服务休眠。页面和 WS 若分属两个站点，须另核实同源路由或支持 Upgrade 的反代。|
|[阿里云 OSS 静态网站](https://help.aliyun.com/zh/oss/user-guide/hosting-static-websites)|境内、香港可选。默认 Bucket 域名打开 HTML 可能强制下载，实际网页须绑定自有域名并配证书，内地需备案。|私库内构建，仅用最小权限向限定前缀上传 dist。以版本前缀保留回退包。公开读对象可直接下载，不能把房间口令或服务端代码作为静态文件上传。|[存储、请求、出网等](https://help.aliyun.com/zh/oss/product-overview/billing-overview)分计，未核实可持续零费用额度。需要独立反代或网关处理访问鉴权和 WSS。对约 1 MB 家庭测试包，额外组件收益有限。|
|[阿里云轻量应用服务器](https://help.aliyun.com/zh/simple-application-server/user-guide/create-a-server)上的静态服务|内地或香港节点。自备域名，Caddy 等反代负责 TLS 自动续期、静态目录和 /room，同域名保持单一入口。|只推审批后的版本包到独立目录。主机无须保存 GitHub 凭据。以版本切换和健康探测支持回退。|算例见[成本表](cost.md)。套餐内自托管，常驻单机，无额外对象存储。需自行做更新、证书到期监控、出网和异常请求限制。|

### 账号与接入边界

- 家庭成员只需要可达的网页和私密凭据。运营者需相应供应商账号、项目权限；GitHub 私有性不保护部署出来的网页。公开访问的 JS 可被下载，不能含服务密钥。禁止把私人仓库、完整工作目录或抓包上传为静态站。
- [Cloudflare 注册](https://developers.cloudflare.com/fundamentals/account/create-account/)涉及邮箱验证；Render 需要管理员账号及代码源授权。额外实名、手机号或绑卡要求可能因账号及风控而变化，未创建账号验证。[中国网络](https://developers.cloudflare.com/china-network/)是 Enterprise 单独订阅，须有符合要求的 ICP 备案或许可。普通免费套餐不含这项保证。
- 阿里云中国站需由合适主体完成账号、域名和接入所需实名及核验。[备案服务器要求](https://help.aliyun.com/zh/icp-filing/basic-icp-service/user-guide/icp-filing-server-access-information-check)指明，使用内地服务器提供网站服务需完成相应 ICP 备案，轻量实例需满足累计至少三个月等条件；[域名要求](https://help.aliyun.com/zh/icp-filing/basic-icp-service/user-guide/prepare-and-check-the-domain-name)包括可备案注册商、实名与主办者匹配。香港及境外服务器按该接入说明无需在阿里云内地备案，仍需遵守所在地、域名、网络、隐私及游戏服务的适用规则。国际站适购地区、实名、支付和续费价须另核。不能据此认定可正式上线。
- 未获得负责人批准前，不开新账号、不接受新协议、不实名、不绑卡、不购买域名。即使提供商显示免费，触发任一条件也需要先批准。必要操作为确定候选与硬预算，负责人按实际页面确认账号及条款，授权单一测试项目，使用受保护的密钥设置与域名控制权，开发者再执行部署验证。不要在聊天或仓库传供应商私钥。

## S002 · 实时房间

|方案|运行、空闲、并发与恢复|使用边界|
|---|---|---|
|[Render Web Service](https://render.com/docs/web-services) 免费实例|支持 Node + ws，同端口处理 HTTP 与 Upgrade，托管 TLS/WSS。[15 分钟无入站 HTTP 或 WebSocket 消息后休眠，重新唤醒约一分钟](https://render.com/docs/free)。每工作区 750 免费实例小时/月，平台可重启实例。|适合短测。[官方不设置 WS 固定时长或连接数上限](https://render.com/docs/websocket)，内存和 CPU 仍有限。[可选新加坡](https://render.com/docs/regions)，内地访问跨境。冷启动可能超过客户端握手等待，若发生应记录失败和唤醒耗时，待服务恢复后单列复测结果。|
|Render 常驻付费实例|仍用同一 Node 代码和免费托管 TLS，无免费实例的空闲休眠规则。单实例升级或故障仍会断线，实例替换、维护和冷启动时间未测。|[常驻计算 7 美元/月起](https://render.com/pricing)，512 MB。Hobby 工作区含 5 GB/月[出网](https://render.com/docs/outbound-bandwidth)、[500 构建分钟](https://render.com/docs/build-pipeline)。实例费用和流量超额独立。|
|内地或香港轻量云主机|系统服务托管 Node + ws，前置静态服务和 WSS 反代。包月常驻，通常无按 HTTP 空闲触发的休眠。无平台统一保证的并发数，受系统文件描述符、内存、网络和代理限制。启动时长及真实容量未测。|便于隔离单机和联机。内地减少典型跨境依赖，需满足接入要求；香港为国际带宽，运营商路径可能明显抖动。带宽峰值不保证，主机故障时整个入口中断。|
|独立 Cloudflare Workers + Durable Objects 备选|[WebSocket 休眠 API](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)可在空闲时休眠并保持连接，唤醒后须恢复房间状态。每对象理论最多 [32,768 个休眠 WebSocket](https://developers.cloudflare.com/durable-objects/api/state/)，实际受内存和 CPU 限制。唤醒时间未测。|Workers 需要运行时适配，不能原样启动 Node 服务。[免费 SQLite 对象](https://developers.cloudflare.com/durable-objects/platform/pricing/)有每日 10 万请求、13,000 GB-s 等上限，入站应用消息按 20:1 折算请求，连接建立、存储等另计；过量可能失败。两端各 14.5 入站消息/s，持续 1 小时约折 5,220 请求，不能把月均折算为每日保证。普通边缘 Worker 的单实例内存不能保证跨地区路由到同一房间，未确认当前托管平台提供独立对象绑定。|

## 采用与验证顺序

1. **单实例优先**。现有[房间核心](../../lab/net/core.mjs)通过服务端口令、随机房间码、短时重连令牌和消息限额隔离房间。每房 2 人，进程上限 64 连接、32 房间，仅为保护参数。当前不保证运营容量或长期在线。断线宽限不能恢复已重启进程的数据。不必先上 Redis、集群或数据库。
2. **生产入口和测试入口分离**。同域静态根目录只含审查后的发布文件。/room 反代只准匹配 HTTPS Origin，保留 Upgrade、Connection，代理超时应覆盖心跳。Node 在反代后只监听回环。在 Render 等托管主机改用受控的 0.0.0.0 和 PORT，显式设置 WK_ORIGIN 和服务器端 WK_PASS，不能将云端预览专用变量用作长期配置。修改监听方式后先检查端口与跨源拒绝。若要求整页私有，需要静态入口的访问控制，不能只靠房间口令。禁止公开测试名单或开启公开大厅。
3. **验收看真实路径**。新节点先验证匿名用户无需第三方账号、未持凭据无法入房；随后单机停后端验证，双端分别在两地接入并做至少 5 分钟稳定测试、切网重连、退出及隔离检查。分别记录移动、联通、电信的宽带及蜂窝网络，确认 VPN 关闭。对每个地区保留 DNS、HTTPS、下载、WSS、P95、成功率和重连结果。具体见[网络说明](network.md)。超过阈值时优先比较节点和代理，不通过降低场景复杂度或删失败样本过关。
4. 当家庭端**实测**长期需要 3–8 人时，先调整人数上限、状态聚合与带宽，再做负载和成员隔离回归。只有超过单机可承载能力时才评估房间固定路由或外部状态。仅能打开首页或同云端两窗口回包都不能算跨地点通过。
