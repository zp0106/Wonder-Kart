# 变更记录

## 2026-12-26 · V0.0.2 受邀测试交付，待验收

提交[逐项交付、截图和原始证据](docs/v0.0.2/REPORT.md)，记录家庭站版本 4 短时资源混用、修复后版本 5 的四文件比对与空白浏览器 WSS 回归。加入单车十分钟导出、三档压力、模拟多指、六次旋转和 R1 旧入口回归记录。同步[未解决风险与真人验收单](docs/v0.0.2/KNOWN_ISSUES.md)。保留原策划资料与历史成果。

[PR #2](https://github.com/zp0106/Wonder-Kart/pull/2) 从 development/v0.0.2 指向 research/v0.0.1，依赖未合并的 #1。复用 R1 与既有 MIT 组件，无新增第三方游戏资产，见[许可](lab/README.md)。[测试](docs/v0.0.2/TEST_REPORT.md)覆盖 Node 25 项、回退 7 项、云端连续驾驶 603.2 秒。真机表现、大陆无 VPN、真实异地与长期低延迟托管仍待验。当前测试站已部署，尚未正式发布。

## 以下为此前阶段记录

## 2026-12-26 · V0.0.2 驾驶与浏览器集成

接通闭环四轮驾驶、草地、碰撞、独立救援、跟随镜头、卡丁车和环境渲染、手势与键盘、音效、设置、压力模式和技术测试入口。修正贴栏倒车的旗帜遮挡和性能面板关闭后空格刹车冲突。新增 Pages 兼容导出与未启用工作流。

新增内容由项目程序生成，复用原 R1 资产及 Three.js 的 MIT 工具，无新增运行依赖。见[原始许可](lab/README.md)、[自动化 25/25 及房间测试](docs/v0.0.2/evidence/checks.log)与[电脑复测](docs/v0.0.2/evidence/desktop.log)。云端结果不能证明真机性能、异地或大陆可达性。未正式验收。

## 2026-12-26 · V0.0.2 赛道基线

负责人已批准[核心驾驶与基础赛道 001–056](docs/tasks/V0.0.2.md)，范围以本次任务书为准。先行开发单机，保留 R1 真机和网络专项待验状态。使用独立 development/v0.0.2 分支，起点 4fa9670，依赖尚未合并的 PR #1。未改永久规范、玩法或路线图。新增原创数据化赛道及[几何测试](docs/v0.0.2/evidence/track.log)，三项通过，中心线沿地形约 646.53 米。无新增外部资源或依赖。物理与浏览器集成尚待下一步验证，未验收或发布。

## 以下为历史记录
2026-12-21：初始化策划资料，保留历史规则编号。尚未进行技术开发。

## 2026-12-21 · V0.0.1 调查（未验收）

- 记录云端初始化验收及启动授权。从 main 038a840 建立 research/v0.0.1，原任务书仅更新阶段状态。
- 新增[开源审查、选型与风险报告](docs/v0.0.1/README.md)、固定版本复测脚本、[原型及依赖声明](lab/README.md)。Three.js、cannon-es、ws 与 esbuild 均按 MIT 保留声明，未引入候选游戏资产。
- [回归与构建](docs/v0.0.1/evidence/checks.log)、[静态试车](docs/v0.0.1/evidence/static.log)、[浏览器检查](docs/v0.0.1/evidence/browser.log)和[同机加密回包](docs/v0.0.1/evidence/wss.log)通过。记录完整赛车实时测试超时和起伏地面制动限制。
- 真实手机 GPU、真实异地通信、大陆无 VPN 可达性及长期托管未验证。未批准下一阶段。

### GitHub 交接验证

[efc976e](https://github.com/zp0106/Wonder-Kart/commit/efc976e6453a2d4880e531f8485f61f2b9224e71) 推送与 [PR #1](https://github.com/zp0106/Wonder-Kart/pull/1) 创建成功。GitHub API 回读 head 与首次成果提交一致，base 为 main，merged 为 false，private 为 true。仅更新交接记录，无依赖或许可变化。原有真机与异地验证缺口仍在。

## 2026-12-21 · V0.0.1-R1 网络部署与真实设备专项验证（待审查）

- 按负责人授权从 29c22d4 继续。记录[首次 iPhone 试玩](docs/v0.0.1-r1/iphone.md)、[S001–S012 任务书](docs/tasks/V0.0.1-R1.md)、[托管调查](docs/v0.0.1-r1/hosting.md)及[费用模型](docs/v0.0.1-r1/cost.md)。未修改永久规则、路线图或玩法。
- 沿用[原锁文件与许可](lab/README.md)，增加本地性能统计及导出、触控中断处理、渲染压力、双端位置演示、家庭口令和房间生命周期。TypeScript、HTTPX 与 websockets 仅测试用。未引入第三方美术或迁移已有 JS。
- 通过既有 Sites 部署受邀测试入口，修正跨实例房间和浏览器口令表单来源问题。加入[测试部署及回退接口](docs/v0.0.1-r1/automation.md)。未启用云端自动发布。
- [构建及回退](docs/v0.0.1-r1/evidence/automation.log)、[单机](docs/v0.0.1-r1/evidence/static.log)、[公网浏览器](docs/v0.0.1-r1/evidence/hosted-browser-v3.log)及[长测](docs/v0.0.1-r1/README.md)已留证。延迟、隐私留存、真实设备、跨网和大陆无 VPN 等风险待复核。未批准最终验收或下一版本。
