# 完整网页赛车项目筛查 · D001–D004

## Kart Royale · 已构建

[固定版本 036c0ef](https://github.com/ryancampbell/kart-royale/tree/036c0efb025f5ecf8fc31c405e9d818c61e03e21) 的完整浏览器卡丁车项目。具备赛前菜单、倒计时、AI、圈数、检查点、道具、触控和赛后状态。适合考察 [比赛状态机](https://github.com/ryancampbell/kart-royale/blob/036c0efb025f5ecf8fc31c405e9d818c61e03e21/src/game/Race.ts)、输入层、自动驾驶回归工具和程序化美术的拆分方式。项目自述由 AI 在较短周期内迭代，未验证长期维护能力或私密联机。尚无依据直接采用其整套游戏。

- 上游 [LICENSE](https://github.com/ryancampbell/kart-royale/blob/036c0efb025f5ecf8fc31c405e9d818c61e03e21/LICENSE) 与 README 写 MIT（© 2026 Ryan Campbell），[包元数据](https://github.com/ryancampbell/kart-royale/blob/036c0efb025f5ecf8fc31c405e9d818c61e03e21/package.json) 写 ISC。两者均为宽松许可，复制或分发前需明确适用文本并保留相应版权和许可。渲染依赖 n8ao 2.0.0 元数据为 ISC、随包文件为 CC0 1.0，同样需复核。Three.js 0.185.1 和 simplex-noise 4.0.3 为 MIT，postprocessing 6.39.3 为 Zlib，保留声明、不得冒称原作者并标明源码修改。
- 上游声明模型、贴图和声音均由程序生成。实查 public 目录仅有 Web 应用清单。生成内容仍需核实权属和观感近似风险，文档图片也未获单独核验。本次隔离执行，无代码、品牌、美术或构建文件进入项目。
- 用锁文件禁用安装脚本，复用系统 Chromium，未下载 Puppeteer 浏览器。上游生产命令通过类型检查和 Vite 构建。JS 1,789.47 kB，gzip 615.16 kB，出现大于 500 kB 的分块警告。[记录](evidence/racing.log) 含源码归档哈希、依赖、构建和浏览器数据。

### 两项独立浏览器实验

[复测脚本](evidence/racing.py) 合并了两次试验的探针。Chromium 156.0.8078.79 在 480 × 300 视口使用 low 质量和 0.5 渲染比例。仅回环 HTTP，拦截非本地请求。均调用上游自带的自动驾驶与开赛接口，不改源码。未通关，未验证手动输入或手机 GPU 性能。

1. **模拟步进。** 加 `--step` 只等车辆对象创建，启动倒计时，主动推进 300 次比赛逻辑，每次 1/60 秒。读取 8 车、菜单 0 → 倒计时 1 → 比赛 2，跟踪车速率由 0 增至 8.12 世界单位/秒。采样时主循环帧号 0、`__gameReady` 尚未置位，只能证明逻辑运行。
2. **实时渲染。** 等到上游 `__gameReady` 后开始，在渲染计数 209、245 分别读取 8 车的菜单、倒计时状态。计数为渲染器内部统计，不能折算 FPS。随后等待“比赛状态 2 且速率超过 2”在 75 秒超时，无页面 JS 异常。实时驾驶未通过，需在硬件加速环境复测，不能据此断定是逻辑故障。两个探针在共享 CPU 上短暂并行，不作性能排名。

在独立空目录中执行以下命令，`ROOT` 指向本仓库绝对路径。需要 Node 24、Python Playwright 与 Chromium。

```sh
sha=036c0efb025f5ecf8fc31c405e9d818c61e03e21
curl -fsSL https://codeload.github.com/ryancampbell/kart-royale/tar.gz/$sha -o kart.tgz
tar xf kart.tgz
cd kart-royale-$sha
npm ci --ignore-scripts --no-fund --no-audit
npm run build
python3 -u "$ROOT/docs/v0.0.1/evidence/racing.py" --step
python3 -u "$ROOT/docs/v0.0.1/evidence/racing.py"
```

## HexGL · 许可证排除

[BKcore/HexGL 6addc95](https://github.com/BKcore/HexGL/tree/6addc95a2fce3bf05f4d751823cc054c61a16d68) 是使用 Three.js 50dev、具有计时赛和回放的 3D 竞速项目。已下载并审查（日志中的 src.tgz）。README 说明暂停开发，根 [MIT 声明](https://github.com/BKcore/HexGL/blob/6addc95a2fce3bf05f4d751823cc054c61a16d68/LICENSE)（© 2015 Thibaut Despoulain）有逐文件例外。[驾驶控制](https://github.com/BKcore/HexGL/blob/6addc95a2fce3bf05f4d751823cc054c61a16d68/bkcore/hexgl/ShipControls.js#L1-L6)、赛道、比赛等 9 个核心 JS 文件明确写 CC BY-NC 3.0，涉及署名及非商业限制。[模型、赛道贴图](https://github.com/BKcore/HexGL/blob/6addc95a2fce3bf05f4d751823cc054c61a16d68/index.html#L81-L82)另署 Charnel、Nobiax，未取得独立许可链。项目未来商业化未定，本轮仅静态审查，未构建、运行或复用。可在上游根目录用以下命令复核。

```sh
grep -rlF 'Attribution-NonCommercial' bkcore/hexgl --include='*.js' | sort
grep -inE 'charnel|nobiax' index.html
```
