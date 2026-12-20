# 上游网页驾驶实验 · D001–D003、D005

**可复用的是射线车辆模块。** [pmndrs/cannon-es 0.20.0](https://github.com/pmndrs/cannon-es/tree/8b147715d5f7ec69da2211611daa236d80e88933) 的[四轮驾驶示例](https://github.com/pmndrs/cannon-es/blob/8b147715d5f7ec69da2211611daa236d80e88933/examples/raycast_vehicle.html) 在 Chromium 中运行成功。它提供车身刚体、逐轮悬挂、后轮驱动、前轮转向、制动和起伏高度场。适合先复用这些物理接口。完整赛制、触控及网络同步均需另行验证。上游 [v0.20.0 发布](https://github.com/pmndrs/cannon-es/releases/tag/v0.20.0) 距今已有数年（2022-08-12），应隔离物理适配层并保留回归用例。

## 如何复测

在取到仓库且已执行过 `lab/` 的 `npm ci` 后，从仓库根目录运行。使用 Node、curl、Python 3.12、Playwright 1.62.0 和本机 Chromium。若浏览器不在默认位置可指定环境变量 `CHROMIUM`。脚本仅在当前目录下创建临时工作区，退出时自动清除。

```sh
python3 docs/v0.0.1/evidence/webcar.py
```

[自动化脚本](evidence/webcar.py) 从 GitHub 下载固定提交，用 lab 的 esbuild 0.25.12 将 TypeScript 源码重建为 ESM，覆盖压缩包内原有的 JS 产物（非完整上游 Rollup 发布流程）。将两个辅助文件的外部依赖改为相同版本的本地 npm 包，给 HTML 插入只读观测用引用。保留原有车体、地面、物理更新和按键处理。临时 HTTP 服务仅监听回环地址。Playwright 真实发键，读取车速模长、轮地接触数、渲染三角形和按键参数。未运行上游整个测试套件。

## 实测结果与风险

[原始输出及 HTTP 请求](evidence/webcar.log) 记录压缩包 SHA-256、编译体积、渲染和输入数据。Chromium 156.0.8078.79，640 × 400，WebGL 2。重建核心 ESM 为 290,034 字节。脚本、页面及所需图片均 HTTP 200，浏览器额外请求的 favicon.ico 返回 404。无页面脚本异常。

|物理步|操作|渲染三角形|接地轮数|速率（世界单位/秒）|观测值|
|---:|---|---:|---:|---:|---|
|100|落地|8,270|4|0.0008|驱动力 0|
|171|W|8,270|3|13.37|后轮 -1000|
|191|保持 W 加 A|8,110|2|17.36|前轮 0.5 rad|
|244|松开 W、A，按 B|7,938|0|18.14|制动 1000000|
|256|松开 B|7,938|0|17.33|制动 0|

**制动输入已传入，起伏路面停车未通过验证。** 制动采样时没有轮子接地，速度仍高于转向采样值。[摩擦计算](https://github.com/pmndrs/cannon-es/blob/8b147715d5f7ec69da2211611daa236d80e88933/src/objects/RaycastVehicle.ts#L448-L489) 依赖射线命中地面。后续需区分平地刹停、离地与落地后恢复，不能用按键事件代替制动距离。异步发键可能使复测步号与接地状态有所不同。此处不推断真实设备帧率。

## 来源与使用边界

- 物理核心和示例仓库采用 [MIT](https://github.com/pmndrs/cannon-es/blob/8b147715d5f7ec69da2211611daa236d80e88933/LICENSE)，© 2015 cannon.js Authors。可修改、私有使用和再分发，分发副本或实质性部分需保留版权和许可全文。lab 单独使用锁定的物理包。这里没有纳入上游示例源码或成品。
- 示例临时渲染依赖 [Three.js 0.122.0](https://github.com/mrdoob/three.js/blob/r122/LICENSE)（MIT）和 [dat.gui 0.7.7](https://www.npmjs.com/package/dat.gui/v/0.7.7)（Apache-2.0），图表辅助 [Smoothie](https://github.com/pmndrs/cannon-es/blob/8b147715d5f7ec69da2211611daa236d80e88933/examples/js/smoothie.js) 有独立 MIT 声明。若分发还需分别保留许可、版权，按 Apache-2.0 要求标明改动并保留适用 NOTICE。旧 Three 版本命中 [GHSA-7vvq-7r29-5vg3](https://github.com/advisories/GHSA-7vvq-7r29-5vg3) 和 [GHSA-fq6p-x6j3-cmmq](https://github.com/advisories/GHSA-fq6p-x6j3-cmmq) 的受影响版本范围，仅用于本地固定输入实验，不部署该示例。
- 车体和起伏地面由几何体与公式生成，未使用模型或音频。示例辅助代码、统计组件及 code.svg 图标仅临时运行，未逐一核定其独立再分发权，排除在项目资产和网页产物之外。
