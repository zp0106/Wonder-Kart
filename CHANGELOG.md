# 变更记录
2026-12-21：初始化策划资料，保留历史规则编号。尚未进行技术开发。

## 2026-12-21 · V0.0.1 调查（未验收）

- 记录云端初始化验收及启动授权。从 main 038a840 建立 research/v0.0.1，原任务书仅更新阶段状态。
- 新增[开源审查、选型与风险报告](docs/v0.0.1/README.md)、固定版本复测脚本、[原型及依赖声明](lab/README.md)。Three.js、cannon-es、ws 与 esbuild 均按 MIT 保留声明，未引入候选游戏资产。
- [回归与构建](docs/v0.0.1/evidence/checks.log)、[静态试车](docs/v0.0.1/evidence/static.log)、[浏览器检查](docs/v0.0.1/evidence/browser.log)和[同机加密回包](docs/v0.0.1/evidence/wss.log)通过。记录完整赛车实时测试超时和起伏地面制动限制。
- 真实手机 GPU、真实异地通信、大陆无 VPN 可达性及长期托管未验证。未批准下一阶段。

### GitHub 交接验证

[efc976e](https://github.com/zp0106/Wonder-Kart/commit/efc976e6453a2d4880e531f8485f61f2b9224e71) 推送与 [PR #1](https://github.com/zp0106/Wonder-Kart/pull/1) 创建成功。GitHub API 回读 head 与首次成果提交一致，base 为 main，merged 为 false，private 为 true。仅更新交接记录，无依赖或许可变化。原有真机与异地验证缺口仍在。
