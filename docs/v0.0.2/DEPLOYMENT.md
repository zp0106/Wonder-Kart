# V0.0.2 · 测试部署与版本回退

## 045 · GitHub Pages 核验边界

**目前没有发布本项目的 GitHub Pages 站点。** 家庭测试入口与 Pages 分开维护。负责人另一个项目的 Pages 网址仅作托管方式参考，不能证明本游戏在大陆免 VPN 加载或 WSS 可用。

[私库只读核验记录](evidence/pages-permissions.log)显示仓库仍为私有，`has_pages=false`。当前集成可推送代码，仓库信息中 `admin=true`。但读取 Pages 与 Actions 权限设置均返回 HTTP 403，提示集成无权访问。读取 `github-pages` 环境返回 404，无法判定其是否已创建或有审批保护。未发起创建、授权、计费、修改可见性等写操作。上述结果无法推断账号当前套餐或证明具备 Pages 发布权。

- [GitHub 官方说明](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)列明，Free 支持公开仓库的 Pages，私有仓库需支持相应功能的 Pro、Team 或 Enterprise 套餐。项目网站默认使用域名下的仓库名子路径，本项目按 `/Wonder-Kart/` 复验。
- [发布源说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)提示，私有仓库生成的站点也可能公开。普通公开 Pages 可供访客免 GitHub 和 ChatGPT 账号访问。任何访客都能下载、查看和分析 JS，即使已压缩。仅在负责人明确批准对外开放该构建产物、确认账号权益和费用后才可考虑部署。要求家庭私密访问时继续用已有受保护入口。
- Pages 仅托管静态文件，无法运行服务端口令校验和同源 `/room`。单机在网页资源加载后独立运行。默认 `*.github.io` 域下技术测试的入房按钮及口令输入会禁用。不要在静态镜像输入家庭凭据。若改用自定义域名，须先确认后端与访问控制，纯静态场景应继续禁用入房。

## 构建、检查和转交

在仓库根目录，复用与锁文件匹配的依赖。仅在首次检出或依赖变化时运行 `npm --prefix lab ci --ignore-scripts --no-audit --no-fund`。以下步骤需 Linux、Node.js、Python 3、支持 `-addext` 的 OpenSSL。源码、npm 依赖和 Git 元数据均不进入静态目录。

```sh
python3 -B automation/release.py verify
python3 -B automation/test_release.py
work=$(mktemp -d)
python3 -B automation/pages.py --output "$work/static"
```

[导出脚本](../../automation/pages.py)复用 R1 的目录白名单、大小、凭据模式及散列检查，另外验证相对资源路径、子目录回环 HTTPS 的 200 状态和四文件 SHA-256。测试证书和临时私钥在站点目录外生成，客户端仅信任本次证书，测试结束自动清理。TLS 回环检验不涉及 GitHub 证书、托管缓存或实际外部网络。实际结果见[子路径日志](evidence/pages-https.log)及[回退测试](evidence/pages-rollback.log)。

`--output` 指定仓库外尚不存在的目录。交付时只复制 `index.html`、`style.css`、`app.js` 与 `NOTICES.txt` 到站点根目录。不要再嵌套一层同名仓库目录。快照摘要由四文件哈希生成，与 Git 提交 SHA 分开记录。部署前将已审摘要作为 `--expected` 参数，摘要不符立即停止。检查还须覆盖来源、许可和人工保密复核，自动凭据检查可能漏报。不得上传源码映射、测试日志、工作区、Worker、数据库文件或任何口令。

## 审批、自动化与回退

[Pages 工作流示例](../../automation/pages.yml.example)在 automation 目录，**未启用、未在 GitHub Actions 上运行**。它采用[官方自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)的上传与部署接口，仅接受手动触发。没有 push 触发、自动合并或生产凭据。

1. 若要启用，先确认私库权益、集成权限、运行器及流量费用，再由负责人审定是否允许公开该静态包。在 Settings → Pages 核对可用性及部署源。若需付费或改变仓库可见性，保持停用。受审版本必须经过 GPT 审查和负责人批准，未经批准不得合并主分支。
2. 未来获批时才可选择 GitHub Actions 源并在受保护主分支引入工作流。为 `github-pages` 环境限制 main、配置必需审核人和禁止自行审批。只使用可信隔离、一次性、权限受限的运行器，构建与部署分开，禁止未审 PR 使用部署运行器。构建机应具有相同版本的依赖工具及仓库父目录下的临时写入权限。若套餐无法落实审批或权限隔离则保持示例停用。
3. 审核后才能设置仓库开关 `WK_ENABLE_PAGES=true`。手动选择 main，指定审核过的完整 Git SHA 与静态快照摘要。构建作业只有源码读取权限。提交和快照匹配、测试通过才上传四文件包。部署作业需环境审批，使用 Pages 和 OIDC 最小写权限。实际启用前重新核对所有固定的 Action 版本与权限。
4. 失败时以 Actions 运行状态及实际页面结果判断。发布后应从未登录浏览器经 HTTPS 实测四文件、子路径、单机驾驶、无外部依赖与无口令外发。若新版本失效，停止后续发布，按原审批流程提交恢复上一已知良好静态版本的变更，核对恢复后的快照摘要，重新部署和外部复测。不得强推主分支。已对外暴露的内容无法通过回退收回，若涉及凭据应立即撤销或轮换。
5. 自托管静态目录可沿用 [R1 本地测试部署接口](../v0.0.1-r1/automation.md)，在同一受控测试根目录执行 `stage`、`health` 和 `rollback`。该接口的失败自动切回只覆盖本地静态快照，不能恢复 Pages、WSS 或数据库。

模板仅引用 GitHub 官方 Action，均为 MIT，未修改、未打入网页。已核对 [checkout v7.0.1](https://github.com/actions/checkout/tree/3d3c42e5aac5ba805825da76410c181273ba90b1)、[upload-pages-artifact v5.0.1](https://github.com/actions/upload-pages-artifact/tree/184611a949513b20f61dfa428290541c8711cfdf) 及其引用的 [upload-artifact v7.0.1](https://github.com/actions/upload-artifact/tree/043fb46d1a93c77aae656e7c1c64a875d1fc6a0a)、[deploy-pages v5.0.1](https://github.com/actions/deploy-pages/tree/368f82528645a54fb793d4d04e342629a3f51346)。

## 050 · 家庭测试站实装和核对

[点击进入欢乐草原](https://wonder-kart-family-r1.stripedoasis.chatgpt.site)。这是已有 Sites 站点，域名中的 r1 标签保持不变，菜单显示 V0.0.2。测试地址无已知固定截止日。服务可由管理员或平台停用，未承诺可用时长、额度或长期免费。无需 ChatGPT、GitHub 账号或安装应用。入口只需 WebGL 2 浏览器、同站 Cookie 和由负责人私下转交的家庭测试口令。每次通过后该浏览器取得 12 小时 Secure、HttpOnly、SameSite=Strict 凭证。到期或清除 Cookie 后重新输入。站点访问口令与平台管理权限分离，不写入仓库、群公告、网址、截图或日志。

|托管版本|UTC 时间|托管包提交与部署|结果|
|---|---|---|---|
|3|2026-12-21 04:48|15f6585 · appgdep_6b28af962f4c8191ba40376c24c6e9a5|R1 基线，回退目标|
|4|2026-12-26 02:19:09|4024f3c · appgdep_6b2f2419827481919060f16315674349|首次闭环，中间验证版|
|5|2026-12-26 02:23:12|6353e49dd876c316940ddf382e3dbaf43ed7a34c · appgdep_6b2f250bfb888191abe60862f28e0992|修复空格刹车、面板关闭后的输入和贴栏镜头。测试站部署状态 succeeded|

托管提交只对应独立站点包。GitHub 客户端源码为 [26ce26b](https://github.com/zp0106/Wonder-Kart/commit/26ce26b06cf390381dc35d9ead55e297f32eb05b)。四文件快照 SHA-256 为 `fb3d73e7b340c019bcdb2aeb453d9c7a63d2035397620dc69f470486645534ca`。静态包 688,534 B，逐文件 gzip 总计 191,440 B。仅服务端使用的 Worker 含嵌入资源共 708,668 B，加载游戏不会另下载该 Worker。打包、签发和房间租约见[适配器说明](../../lab/edge/README.md)。现有受众、远端密钥和数据库结构保持不变。未改 GitHub main、仓库可见性和 PR #1，未新开账号、绑卡、开通付费服务或购买域名。

### 发布到达时间与故障处理

- 第 4 版成功状态后约 5 秒首次访问拿到 [613,814 B 的旧 JS](evidence/hosted-initial.log)，第二轮拿到 [7,919 B 的旧 CSS](evidence/hosted-initial-2.log)。第三轮[四文件字节一致](evidence/hosted-v4.log)，[两浏览器实测](evidence/hosted-browser-v4.log)通过。观察与发布传播期间的版本混用相符，平台内部原因未确认。不能单凭部署状态认定所有地区的资源已切换。
- 第 5 版用空白会话再次执行[外网校验](evidence/hosted.log)，匿名脚本被拒，错口令 403，正确口令 303。检查 HTML、脚本、样式、许可和 WSS 双向回包。另有[端到端浏览器复验](evidence/hosted-browser.log)。在自己的设备上若仍显示旧页面，关闭旧标签页，稍候重新打开同一地址，确认菜单版本后再测试。
- 重建或部署前按上面的四文件流程核对快照，再按适配器说明将其嵌入现有 Worker。只允许原站点受权维护人更新。用独立托管仓库保存清单、服务端构建和原有迁移。不要覆盖未知远端改动。发布后先做无登录和逐字节检查，再用两个空白浏览器完成驾驶、进入技术测试、收发和退出，禁用命令跟踪。
- 若功能持续异常，停止扩大测试。现有站点可重新部署已知 R1 保存版本 `appgprj_6b286cc46ecc8191b35f9d64e84a8fc6~appgver_113196e003688191aae8af30f64134f5`，不改库表和密钥。用 R1 的 4fa9670 对照检查旧版四文件和旧版浏览器流程。回到本版则选 `appgprj_6b286cc46ecc8191b35f9d64e84a8fc6~appgver_99b76bb8c470819180f245dcfc9dee99`。本次没有在家庭站执行降级。需要回退源码时在开发分支新建还原提交并走审查，禁止覆盖历史或强推。
