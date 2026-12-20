# 奇趣飞车 V0.0.1 · 网页试车与通信验证

这里只验证一辆程序化车辆在 180 m 平面上的运动，以及两个浏览器之间的往返消息。没有完整赛道、比赛、玩家账号或车辆同步。进入 [调查和验收索引](../docs/v0.0.1/README.md) 查看候选、许可、风险及实测记录。

## 从研发分支复现

在 lab 目录执行。实测 Linux x64、Node 24.22.3、npm 11.19.1。首次检出或锁文件变更后执行安装，已有匹配依赖可跳过。需要 npm 网络访问。单机页面运行时不访问第三方 CDN。

```sh
npm ci --ignore-scripts --no-fund
npm run build
npm test
npm start
```

- 默认只监听 <http://127.0.0.1:3000/>。可用 PORT 环境变量指定空闲端口。用支持 WebGL 2 的浏览器访问。构建是静态快照，改客户端后重跑构建并刷新，改服务端要重启。
- 长按油门或 ↑，按左右按钮或方向键短暂转向，按刹车或 ↓ 制动。车辆越过测试边界时冻结读数，点右上角 ↻ 或按 R 重新采样。点速度表查最近最多 3600 帧的平均频率和 P95 帧间隔。弹窗暂停驾驶，切到后台清空统计。
- 打开第二个窗口。两端点击「联机测试」，一端创建，另一端输入完整密钥并加入。保持两端前台，观察各自收到数、超时和 RTT。关闭弹窗仍保持连接，点「断开连接」退出。仅传序号，勿分享账号、访问凭据或截图中的密钥。
- 构建只需发布 dist/ 中四个文件，包含许可文件，HTTP 根目录和相对资源路径均可。单独的静态站只支持试车。联机需在同一域名的根路径 /room 反向代理 WebSocket 至服务端，并显式设置 WK_ORIGIN 为对外 HTTPS 源。参见[网络说明](../docs/v0.0.1/network.md)。服务内存不持久化，重启会清空房间。

## 复测

- `npm run physics` 不需要浏览器。 `npm run network` 自行启动回环服务，不依赖 3000 端口。可选 WSS 复测见网络说明。
- 在第二个终端进入 lab，用已有 Python 3.12 和 Playwright 1.62.0 运行 `python3 browser.py`。脚本需要本地同端口的 npm start，不能把个人预览域名当作本地地址。若系统没有现成工具，可在虚拟环境安装 `python3 -m pip install playwright==1.62.0` 并指定 CHROMIUM 为现有 Chromium 的可执行路径，或使用 Playwright 管理的 Chromium。CAPTURE 可选，指向已有的截图输出目录。
- browser.py 使用 Chromium 的真实 WebGL 上下文、桌面按键和模拟触摸，检查 DOM 命中、速度、里程、制动、重试、两个独立上下文入房和双向回包。它不检测真实手机或互联网。CPU 软件渲染可能超时，单独运行以减少竞争。完整原始数据见 [evidence](../docs/v0.0.1/evidence)。
- 上游下载和实验脚本与本程序独立，按调查索引里的各报告单独运行。无需在本项目安装旧版示例依赖，也不要把第三方实验目录合并进源码。
- 若 3000 正在供个人预览使用，在两个独立终端分别 `PORT=3109 npm start` 和 `PORT=3109 python3 browser.py`，两个进程均不设置 WK_ORIGIN 或 CODEX_PREVIEW_HOST。
- 纯静态复测用 `python3 static_test.py`，脚本只托管 dist/ 并检查无外部依赖及 180 m 终点。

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
