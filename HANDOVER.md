# 交接 · V0.0.1

先读 AGENTS.md 及指定的策划、规范和决议，再读 [CURRENT_TASK](CURRENT_TASK.md)、[研究报告](docs/v0.0.1/README.md) 和[运行说明](lab/README.md)。首次资料源于策划讨论，未确认的建议不得当作审批。云端环境初始化已验收，V0.0.1 仅获启动授权。

## 电脑端接手

在已获私库权限的环境使用现有仓库或以下首次检出命令。基线为 main 的 038a840，研发分支 research/v0.0.1。先核对 GitHub PR 最新提交与本地 HEAD，不要直接在 main 工作。

```sh
git clone --branch research/v0.0.1 --single-branch https://github.com/zp0106/Wonder-Kart.git
cd Wonder-Kart
git status --short --branch
git rev-parse HEAD
cd lab
npm ci --ignore-scripts --no-fund
npm run build
npm test
npm start
```

使用已有检出时保留本地改动，fetch 后比较分支和提交，依赖匹配时跳过安装。测试依赖和上游项目不需要常驻，所有实验都可从 GitHub 源码、锁文件、公开上游版本与脚本重建，不需要云端临时目录或私有预览地址。浏览器、Godot 和可选 TLS 复测见报告中的独立命令。

## 接下来

1. [检查日志](docs/v0.0.1/evidence)及[依赖许可](lab/README.md)。确认首选仅用于继续验证，保留 Kart Royale 超时、坡跳失去接触、软件渲染慢和代理访问异常等失败证据。
2. 按[真机与跨网补验单](docs/v0.0.1/field.md)记录原始数据。个人预览不允许共享登录凭据。真实异地通信、国内接入和真机表现尚无结论。
3. 同步状态、交接和变更记录，提交 GPT 总策划审查及项目负责人决定。不得自动合并、正式发布、购买服务或进入 V0.0.2。

## 本次交付定位

[PR #1](https://github.com/zp0106/Wonder-Kart/pull/1) 从 research/v0.0.1 指向 main，创建时 head 为 efc976e6453a2d4880e531f8485f61f2b9224e71。此为原型和实测证据所在提交。后续交接文档提交也在同一分支，接手时以 PR 最新 head 为准。GitHub 已回读确认首次推送、PR 创建和私有属性，未执行合并。
