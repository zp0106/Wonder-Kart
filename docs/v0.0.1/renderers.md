# D004 · Web 渲染器对照

在同一 Chromium 的 WebGL 2 上，Three.js 和 Babylon.js 都成功绘制了旋转的三维几何体。以初次加载负担为筛选条件，建议先用 Three.js 做网页验证，保留 Babylon.js。**没有足够的 GPU 数据确定正式引擎。** Godot 的整车示例验证见[上游调查](upstream.md)，其运行条件与此微测试不同。

|候选|压缩构建 JS 字节|gzip -9 字节|两轮平均回调频率 Hz|两轮帧间隔 P95 毫秒|
|---|---:|---:|---|---|
|Three.js 0.180.0|482,971|121,093|60.00 / 60.01|16.7 / 16.8|
|Babylon.js 8.32.0|1,465,514|340,421|60.00 / 60.01|16.8 / 16.8|

## 如何理解这些数字

- [脚本](evidence/render.py)直接使用各自 API。Three.js 用 MeshBasicMaterial，Babylon.js 从子路径导入、使用关闭光照的 StandardMaterial。共用透视视角 60°、640×360、关闭抗锯齿、黑背景、15 个无纹理红色立方体，按帧绕 Y 轴转动。没有车辆、物理、网络或后处理。各引擎底层着色器与提交开销可能不同。
- 无头 Chromium 156.0.8078.79，ANGLE SwiftShader 软件渲染。按 Three、Babylon、Babylon、Three 顺序分别新建页面，各预热 20 帧，记录 60 个连续 requestAnimationFrame 间隔。均通过逐帧 15 次 drawElements、180 个三角形检查。末帧中心红、角点黑，GL 无错误。[原始 JSONL](evidence/render.jsonl) 按顺序列出版本、日期、绘制数、像素和各间隔。
- 两组都接近回调频率上限。单轮约一秒，无法据此给出硬件渲染快慢、长时稳定性或手机帧率结论。没有测 GPU 完成时间。
- 包体为相同 esbuild 压缩选项下的内存构建，含测量代码，排除 HTML、许可证附件、物理和资产。这里 Three.js 的 gzip 数据少 219,328 字节，不能推导完整游戏的流量或实际下载时长。正式选型需在相同车辆、材质、轨道、光照与目标手机上再测。

## 固定来源及使用边界

|组件|依据与责任|
|---|---|
|[Three.js 0.180.0](https://www.npmjs.com/package/three/v/0.180.0)|[MIT 原文](https://github.com/mrdoob/three.js/blob/0af9729d0c143a86a1d725d6e2c3ad83301f3f34/LICENSE)，分发保留作者版权及许可。渲染职责独立，物理、输入和联网另接。|
|[@babylonjs/core 8.32.0](https://www.npmjs.com/package/@babylonjs/core/v/8.32.0)|[Apache-2.0](https://github.com/BabylonJS/Babylon.js/blob/868aef32d2296adbf73b4c4df282dca3732f984a/license.md)，分发需附协议，保留适用声明与 NOTICE，修改文件需标明变更。npm 包内 NOTICE.md 还列出 Draco、Basis、GLSLang、TWGSL，若使用要按实际分发内容复核。仅隔离测试。引擎提供相机、场景与材质等整合能力，若后续可减少自建模块，可用同场景复测。|
|[PlayCanvas Engine 2.12.0](https://www.npmjs.com/package/playcanvas/v/2.12.0)|[固定版本说明](https://github.com/playcanvas/engine/blob/3774dffaaf8f7898353519c1a6583f0d4e4eed3e/README.md)列出 WebGL 2、WebGPU、触控、glTF 和 Ammo.js 集成。[引擎 MIT](https://github.com/playcanvas/engine/blob/3774dffaaf8f7898353519c1a6583f0d4e4eed3e/LICENSE)要求保留版权与许可。只查阅元数据和文档，未下载引擎构建，未验证物理插件、示例资产或在线编辑器条款。|
|[esbuild 0.25.12](https://github.com/evanw/esbuild/blob/208f539945b145e7c9d6d844290f81c3fe5af320/LICENSE.md)|MIT，构建工具，不打包到页面。|

本对照未修改或提交第三方代码、模型、纹理及编译产物。MIT 与 Apache-2.0 组件可在分别满足授权条件下并用，未对任何第三方游戏资产作复用许可推断。费用仅使用已有计算环境和公开依赖，未开通服务。

## 从仓库根目录复测

本次使用 Node 24.22.3、npm 11.19.1、Python 3.12.14、Playwright 1.62.0 和系统 Chromium。已有 lab 依赖时跳过第一条安装命令。需要可导入 playwright 的 Python 环境，可用 `python3 -m pip install playwright==1.62.0`。若系统 Chromium 不在 PATH，将变量 `CHROMIUM` 指向可执行文件，或使用 Playwright 已安装的 Chromium。

```sh
npm ci --prefix lab
script="$PWD/docs/v0.0.1/evidence/render.py"
work=$(mktemp -d)
cd "$work"
echo '{"private":true}' > package.json
npm install --ignore-scripts --no-audit --no-fund --save-exact @babylonjs/core@8.32.0
python3 "$script" > render.jsonl
```

结果和 Babylon 依赖仅在独立临时目录生成，复测后可清理该目录。Babylon 包的 npm SHA-512 为 `sha512-Z83WIe2eZEAOo5bb9Tjd+lY4ru6N8qgtZJGjWcoXOiP3BrtbatPUXdVKqm7m60ItQABFaVdMGygvIXY+wNXU/Q==`。脚本遇到 WebGL 2 不可用、绘制数不符、像素检查失败或超时会报错退出。不同系统的帧间隔和压缩结果会有差异。
