# 奇趣飞车 V0.0.6 · 赛道扩展与竞速体验强化版

草原系列包括欢乐草原与风车牧场，海滨系列包括彩虹海湾。菜单右下角看图切换自由驾驶赛道，比赛在赛前选择。到彩虹拱桥后靠右可以走栈道。纯竞速漂移蓄氮，点闪电或按 N 消耗一份。自动小喷照常触发。遇到红色追踪弹提示时可用护盾。首次点按后播放音乐。

「家庭联机」中各自用临时昵称选择装扮和驾驶模式，一人创建，其余人输入六位房间号加入。房主选赛道、比赛类型和 AI 数量，真人与 AI 共 2–8 辆，团队赛要偶数。所有人点准备后，房主点开始比赛。房主改配置后重新准备。结束后房主点返回房间再赛。房主切后台或离开时，在线玩家接任。联机时打开暂停菜单不会暂停其他人。

主页或赛前点「装扮」，按头像、车形和色块选择，再点黄色对勾。外观在本浏览器本地保存，不绑定账号。选「开始竞速」，纯竞速允许 0–7 辆 AI，个人道具赛允许 1–7 辆 AI，团队道具赛选择 1V1 至 4V4。设好驾驶模式和难度，点「发车」跑三圈。

开过问号箱获得道具。点双箭头切换，点黄框使用，键盘分别是 C 和 E。红菱形和蓝圆形代表两队，联机请按自己车尾的标识认队友，首车代表全队夺冠。团队结算时留下看成绩，其余车手会继续冲线。

儿童模式自动油门、辅助转向和漂移，休闲模式辅助转向，高手手动。速度超过约 40 km/h 后入弯按住漂移或 Shift，看到「松开小喷」时松手。保持油门可以继续提速。自由驾驶的辅助模式在设置中选择。

- [装扮界面](garage.mjs)复用[三维模型](models.mjs)预览。道具的[参数、拾取和 AI 决策](items.mjs)、[按键](item-ui.mjs)与[场景](item-view.mjs)分离。
- [竞速](race.mjs)负责分排发车、进度、车间接触和结算。[驾驶策略](pilot.mjs)只产生控制输入。[漂移](drift.mjs)处理侧滑与蓄能，[特效](kart-effects.mjs)处理视觉反馈。
- 推荐手机横屏双手操作，左侧转向，右侧油门、刹车及独立倒车。电脑方向键或 WASD 驾驶，空格也可刹车，停稳后 X 倒车，R 安全复位，Esc 或 P 暂停。点速度表可导出性能报告，只有自由驾驶可改 1/4/8 辆压力测试车。切换轮次、重新开始前先保存读数。设置可分开调节音乐、音效及统一静音。新游戏页免账号、免口令，V0.0.5 备用站仍保留原门禁。

- [赛道](track.mjs)定义路宽、直道、弯道、起伏、跳台、护栏与障碍物。重建俯视图可执行 `node ../docs/v0.0.2/layout.mjs`。
- [驾驶](driving.mjs)复用 R1 四轮 RaycastVehicle 与 1/60 s 步进。[救援](rescue.mjs)按有向里程选择上一个合法锚点。参数分别集中在 tuning 和 rescueLimits。
- [输入](input.mjs)、[相机](chase.mjs)、[渲染](view.mjs)、[车辆](kart-view.mjs)、[场景](meadow.mjs)、[程序音效](sound.mjs)由 [game](game.mjs) 协调，单机不打开网络房间。使用原版车壳和轮组，Three.js 同版本 MIT 的 BufferGeometryUtils 合并网格。装饰、车身细节、菜单和音效为本项目程序生成。另有三段[原创音乐](../docs/v0.0.6/README.md)，无新增第三方依赖。
- [入口](entry.mjs)按页面选择独立逻辑。进入「技术测试」或访问 `?lab=1` 才是下述 R1 试验。点试验页面左上角标志回菜单。覆盖旧版的终止规则只在直线试车场适用。

## 保留的 V0.0.1-R1 直线与通信实验

[本次交付](../docs/v0.0.1-r1/README.md)包含 180 m 平地试车、性能面板、受邀双端通信和车辆姿态演示。家庭成员请直接按[访问和诊断说明](../docs/v0.0.1-r1/network.md)操作。原始 [D001–D012](../docs/v0.0.1/README.md) 和 [29c22d4 源码](https://github.com/zp0106/Wonder-Kart/tree/29c22d4ed3f3daa535848da1f5c457f8f0733a65/lab) 保留。旧实验不含比赛和 AI，依旧没有公开匹配或玩家账号。

## 从研发分支复现

在 lab 目录执行。实测 Linux x64、Node 24.22.3、npm 11.19.1。首次检出或锁文件变更后执行安装，已有匹配依赖可跳过。需要 npm 网络访问。单机页面运行时不访问第三方 CDN。

```sh
npm ci --ignore-scripts --no-fund
npm run build
npm test
npm start
```

- 默认只监听 <http://127.0.0.1:3000/>。可用 PORT 环境变量指定空闲端口。用支持 WebGL 2 的浏览器访问。构建是静态快照，改客户端后重跑构建并刷新，改服务端要重启。
- 以下操作只适用于「技术测试」。长按油门或 ↑，按左右按钮或方向键短暂转向，按刹车或 ↓ 制动。车辆越过测试边界时冻结读数，点右上角 ↻ 或按 R 重新试车。点击速度表选择 1/4/8 车开始新一轮，支持复制或下载报告。重试只重置车辆，切后台暂停计时并释放输入。测纯单车前请退出房间。见[测量口径](../docs/v0.0.1-r1/metrics.md)。
- 未配置 WK_PASS 时，npm start 还提供仅限本机回环的 /family 家庭比赛，可开两窗口或另开终端运行 `python3 -Bu family_test.py --track bay --kind team --full --reconnect`。
- 测试原 R1 的 /room 时在 Bash 终端用以下方式**另启**房间服务，输入专用于本机的随机测试口令，长度至少 12 字符。不要复用公网口令。此服务的本地静态页没有登录限制。仅允许同源 WebSocket。两窗口打开 <http://127.0.0.1:3109/?lab=1>，进入「联机测试」，输入同一口令。房主创建后，另一窗口用 6 位码加入。两端关闭面板并驾驶，重新打开查看双向往返统计。主动退出释放席位。

```bash
( read -rs -p '本机测试口令 ' WK_PASS && export WK_PASS && PORT=3109 npm start )
```

## V0.0.6 前后端分开运行

在 lab 目录运行以下命令，每个服务用一个终端。WK_ORIGIN 填完整网页源，不含路径。WK_FAMILY_URL 是公开端点，不允许口令、查询参数或 URL 片段。只允许回环开发使用明文 ws。没有配置时，本机页面默认同源，公网静态页面提示联机未启用，单机始终独立。

```sh
WK_ORIGIN=http://127.0.0.1:5192 PORT=5193 npm run rooms
WK_FAMILY_URL=ws://127.0.0.1:5193/family npm run build && python3 -m http.server 5192 --bind 127.0.0.1 --directory dist
python3 -Bu family_test.py http://127.0.0.1:5192 --independent --track ranch --kind team --ai 2 --full --reconnect --handover
```

部署时使用单个常驻 Node 进程，默认绑定 127.0.0.1。反向代理终结 TLS，透传 /family 的 Upgrade 与 Origin，/health 供存活检查。环境变量 WK_ORIGIN 指定获准的 HTTPS 网页源。独立服务不托管静态文件或旧 /room。服务端只在内存中保存房间、临时昵称、短期令牌、装扮及比赛状态，不要记录消息正文。服务重启会结束在场比赛。避免多进程或休眠实例拆散同一房间。连接与消息设有限额，房主可在准备区移除陌生席位。六位码只给受邀者。公开源并非身份认证，同源控制不能防止所有滥用。

发布前取消上面的开发端点。以获准的 WSS 地址重新构建，未配置公网房间时直接运行 `npm run build`。从仓库根目录执行 `python3 -B automation/pages.py --output /工作区外的新目录`，复核 HTTPS 子路径、资源清单和哈希。只部署导出目录。也可以在 lab 用 `node build.mjs --standalone /新路径/游戏.html` 导出单文件，再用 `python3 -Bu standalone_test.py /新路径/游戏.html` 断网载入内容。原 [Sites 适配器](edge/README.md)仅供旧版回退，勿用来发布 V0.0.6。

## 竞速与闭环驾驶复测

构建后在 lab 执行。使用下述既有 Python Playwright 与 Chromium 环境，自建临时 /Wonder-Kart/ 纯静态服务。可选 CAPTURE 目录存截图。控制夹具只存在于测试脚本，不随客户端分发。

```sh
node --test net/grand-prix.test.mjs sync.test.mjs bay.test.mjs ranch.test.mjs
python3 -Bu drive_test.py festival nitro
python3 -Bu music_test.py
python3 -Bu drive_test.py inventory team
python3 -Bu drive_test.py race drift desktop
python3 -Bu drive_test.py loop tablet touch
python3 -Bu drive_test.py stress
WK_SOAK=1 python3 -Bu drive_test.py loop
```

最后一条为可选的十分钟前台连续驾驶。测试按键控制方向与油门，通过只读状态快照观察里程，不能替代真机性能及舒适度评估。详见[本版验证及回退](../docs/v0.0.6/README.md)和[原部署说明](../docs/v0.0.2/DEPLOYMENT.md)。

## 直线与房间回归

- `npm run physics` 不需要浏览器。 `npm run network` 自行启动回环服务，不依赖 3000 端口。可选 WSS 复测见[网络说明](../docs/v0.0.1-r1/network.md)。
- 在第二个终端进入 lab，用已有 Python 3.12 和 Playwright 1.62.0 运行 `python3 browser.py`。脚本需要本地同端口的 npm start，不能把个人预览域名当作本地地址。若系统没有现成工具，可在虚拟环境安装 `python3 -m pip install playwright==1.62.0` 并指定 CHROMIUM 为现有 Chromium 的可执行路径，或使用 Playwright 管理的 Chromium。CAPTURE 可选，指向已有的截图输出目录。
- browser.py 使用 Chromium 的真实 WebGL 上下文、桌面按键和模拟触摸，检查 DOM 命中、速度、里程、制动及重试。它不检测真实手机或互联网。CPU 软件渲染可能超时，单独运行以减少竞争。完整原始数据见 [evidence](../docs/v0.0.1-r1/evidence)。
- 上游下载和实验脚本与本程序独立，按调查索引里的各报告单独运行。无需在本项目安装旧版示例依赖，也不要把第三方实验目录合并进源码。
- 若 3000 正在供个人预览使用，在两个独立终端分别 `PORT=3109 npm start` 和 `PORT=3109 python3 browser.py`，两个进程均不设置 WK_ORIGIN 或 CODEX_PREVIEW_HOST。
- 纯静态复测用 `python3 static_test.py`，脚本只托管 dist/ 并检查无外部依赖及 180 m 终点。
- `python3 -B mobile_test.py` 模拟多指、输入释放、旋转和压力模式导出。设置 CAPTURE 时请先建立截图目录。`python3 -B room_browser.py` 模拟两端建房、双向驾驶和重连。`python3 -B endurance.py` 自动重复驾驶至少十分钟。这三个脚本自行启动回环服务。
- `npm exec --yes --package=typescript@5.9.3 -- tsc --noEmit --allowJs --strict --module esnext --target es2022 --moduleResolution bundler protocol-check.ts` 仅验证 TS 调用者与现有 JS 接口兼容，可复用缓存加 --offline。没有对全部 JS 做严格检查。见[记录](../docs/v0.0.1-r1/evidence/typescript.log)。
- [公网部署复测](edge/README.md)需要受邀授权。静态版本检查与回退在仓库根目录按[自动化说明](../docs/v0.0.1-r1/automation.md)运行。

## 运行与许可

[物理模块](physics.mjs) 中的 spec 固定步长 1/60 秒，方向为 Y 向上、−Z 向前。为了限制慢帧补算，每次最多累计 150 ms，持续低帧时模拟会落后于墙钟。测试区标线、树木等仅显示，不作碰撞体。速度为速度向量模长，距离为纵向投影。采样前刹车优先于油门，后轮供力，前轮转向。场景不加载模型、音频或网络字体。

本实验没有修改第三方库源码。版本完整性由 [锁文件](package-lock.json) 记录。[构建脚本](build.mjs) 从实际安装包提取版权和完整许可生成 dist/NOTICES.txt，须随包保留。

|组件|来源与许可|用途|
|---|---|---|
|Three.js 0.180.0|[MIT](https://github.com/mrdoob/three.js/blob/r180/LICENSE) · three.js authors|WebGL 2 渲染及 RoundedBoxGeometry|
|cannon-es 0.20.0|[MIT](https://github.com/pmndrs/cannon-es/blob/v0.20.0/LICENSE) · cannon.js Authors|RaycastVehicle、射线悬挂、车轮摩擦及刚体积分|
|ws 8.23.4|[MIT](https://www.npmjs.com/package/ws/v/8.23.4) · Einar Otto Stangvik、Arnout Kazemier、Luigi Pinca 及贡献者|Node 服务及测试，不送入浏览器包|
|esbuild 0.25.12|[MIT](https://github.com/evanw/esbuild/blob/v0.25.12/LICENSE.md) · Evan Wallace|仅打包|
|Playwright Python 1.62.0|[Apache-2.0](https://github.com/microsoft/playwright-python/blob/v1.62.0/LICENSE) · Microsoft|仅测试，不随产品分发|
|TypeScript 5.9.3|[Apache-2.0](https://www.npmjs.com/package/typescript/v/5.9.3) · Microsoft|兼容性试验，未进入构建或锁文件|
|HTTPX 0.28.1、websockets 16.0|[BSD-3-Clause](https://pypi.org/project/httpx/0.28.1/)、[BSD-3-Clause](https://pypi.org/project/websockets/16.0/)|公网测试工具，不随游戏分发|
