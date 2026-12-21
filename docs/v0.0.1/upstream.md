# D001–D005 · 整车项目与 Godot 验证

**Godot Truck Town 的车辆模块可以运行，保留作技术备选。** 本次从上游源码构建游戏数据包并实测驾驶，用官方 Web 运行时加载自建包。该方案需要处理运行时大小、资产授权及移动端性能。两个成熟完整游戏适合研究，暂不合入代码或资产。网页赛车项目另见[网页整车调查](webcar.md)。

## 候选与授权边界

|项目与固定版本|实际调查及复用价值|风险和处置|
|---|---|---|
|[SuperTuxKart 1.5](https://github.com/supertuxkart/stk-code/tree/1fb491f507216c5d181ccd85f29ff08eca003827) · [2025-10-20 发布](https://github.com/supertuxkart/stk-code/releases/tag/1.5)|完整卡丁车游戏。[btKart.cpp](https://github.com/supertuxkart/stk-code/blob/1fb491f507216c5d181ccd85f29ff08eca003827/src/physics/btKart.cpp) 有 Bullet 射线轮胎、转向、刹车与打滑，也引用 Kart、材质、赛道网格，难以独立迁移到浏览器。|[COPYING](https://github.com/supertuxkart/stk-code/blob/1fb491f507216c5d181ccd85f29ff08eca003827/COPYING) 与 kart.cpp 标明主体 GPL-3.0-or-later。btKart.cpp 文件头有 Erwin Coumans 的宽松授权，不能据此推定依赖链同许可。数据含 GPL、CC BY、CC BY-SA、公有领域等，需逐份查 licenses.txt。|
|[Stunt Rally 3.3](https://github.com/stuntrally/stuntrally3/tree/add812a3da547313ca5cf29d8984ffd10ec25ada) · [2024-12-29 发布](https://github.com/stuntrally/stuntrally3/releases/tag/3.3)|完整 3D 拉力赛及赛道编辑器。[cardynamics.cpp](https://github.com/stuntrally/stuntrally3/blob/add812a3da547313ca5cf29d8984ffd10ec25ada/src/vdrift/cardynamics.cpp) 处理悬挂、车轮姿态等。上游有多人模式，文档称无官方服务器。偏拉力操控，原生引擎与网页适配成本待核。|[Readme 许可段](https://github.com/stuntrally/stuntrally3/blob/add812a3da547313ca5cf29d8984ffd10ec25ada/Readme.md#license) 写明主体 GPL-3.0-or-later、修改过的 vdrift 和单列库各有边界。[引擎声音](https://github.com/stuntrally/stuntrally3/blob/add812a3da547313ca5cf29d8984ffd10ec25ada/data/sounds/_sounds.txt) 有 CC BY 4.0，[树模型](https://github.com/stuntrally/stuntrally3/blob/add812a3da547313ca5cf29d8984ffd10ec25ada/data/models/trees/_trees.txt) 有 CC BY 3.0、CC0 等。|
|[Truck Town](https://github.com/godotengine/godot-demo-projects/tree/64e8cd6dd1495acf1dfa1461d632b9b18abeab0e/3d/truck_town) · Godot 官方 3D 车辆示例|三种车辆，VehicleBody3D、跟随镜头、手柄和触控逻辑。实测 Minivan。车辆脚本含低速增扭、转向限幅、反向驱动，同时绑定音效、输入和界面。|[示例 MIT](https://github.com/godotengine/godot-demo-projects/blob/64e8cd6dd1495acf1dfa1461d632b9b18abeab0e/LICENSE.md)，可复用源码。若采用先分离输入和 HUD，复核[官方类说明](https://docs.godotengine.org/en/stable/classes/class_vehiclebody3d.html)中关于物理局限的警告。未验证竞速稳定性、多人或完整操控手感。|

前两个项目只读取指定版本目录、代码、说明和许可证。出于网页移植和分发许可成本，本次没有下载大型资产包或编译它们。私有保存与对外分发应分开审查，若向用户交付包含 GPL 衍生代码的浏览器包，需评估整体许可、对应源码和通知义务。CC BY 涉及署名、许可链接和修改标记，CC BY-SA 改编还涉及相同方式共享。不能默认素材与代码同许可。

### Truck Town 资产清单

- [低模路灯](https://github.com/godotengine/godot-demo-projects/blob/64e8cd6dd1495acf1dfa1461d632b9b18abeab0e/3d/truck_town/town/lamp/license.txt) 由 RitiWox 制作，[低模树](https://github.com/godotengine/godot-demo-projects/blob/64e8cd6dd1495acf1dfa1461d632b9b18abeab0e/3d/truck_town/town/tree/license.txt) 由 Ricardo Sanchez 制作，皆为 CC BY 4.0。若采用，照原文件保留作者、作品、源地址、许可并补充变更。
- [静音图标](https://github.com/godotengine/godot-demo-projects/blob/64e8cd6dd1495acf1dfa1461d632b9b18abeab0e/3d/truck_town/car_select/icon_license.txt) 为 Kenney CC0。四个环境音源页均查见 CC0 1.0，分别为 [nyoz](https://freesound.org/people/nyoz/sounds/614202/)、[pawsound](https://freesound.org/people/pawsound/sounds/154880/)、[roisin.gleeson](https://freesound.org/people/roisin.gleeson/sounds/699131/) 与 [DidntGoToFilmSchool](https://freesound.org/people/DidntGoToFilmSchool/sounds/248103/)。
- 车辆、其余贴图、引擎与碰撞音没有逐件完成来源核验。此次仅在隔离目录验证，不引入上游资产、截图或二进制产物。[Godot 运行时](https://github.com/godotengine/godot/blob/4.7.1-stable/LICENSE.txt) 与示例的 MIT 条款可以并行满足，分发时各自保留版权及许可，另核对[第三方组件](https://github.com/godotengine/godot/blob/4.7.1-stable/COPYRIGHT.txt)。

## 构建与实测

1. 取固定提交的 115 个项目文件和根目录 README、LICENSE，逐项核对 Git blob ID。项目原始文件合计 10,249,493 字节。未改动上游脚本，在临时目录增加 Web 导出预设。Godot 4.7.2 导入后打出 **8,835,740 字节 PCK**，启动主菜单并单独运行测试脚本。
2. [原生引擎实测](evidence/upstream/engine.txt) 使用固定时间步，物理频率 120 Hz。静置 90 tick，加速 120 tick，位移 3.743 m、速度 5.937 m/s。继续加速并左转 30 tick，转角 0.375 rad、速度 6.628 m/s。松开并反向输入 30 tick，速度降至 5.479 m/s。验证的是反向驱动减速，未测刹停距离。
3. 本机缺少完整 Web 导出模板。取[官方固定 Web 外壳与运行时](https://github.com/godotengine/godot-demo-projects/tree/b1fe8088eca8bd0dfb6efbb555a0100a29ec9548/3d/truck_town)，临时替换 HTML 中包长并只加载上述自建 PCK。Web 引擎为 **4.7.1**，单线程 WebGL 2，与打包工具补丁版本不同。没有从源码重编译引擎，也未验证 4.7.2 完整 Web 发布导出。
4. [浏览器日志与截图摘要](evidence/upstream/browser.txt) 来自本机回环 HTTP、无头 Chromium 156、480×270 视口。人工核对脚本所截三帧，为选车页、Enter 后出现道路和红车、按住 ↑ 后车辆前移，速度表由 0.1 升至 4.4 m/s。截图散列只标识本次观察，重新运行因计时不同可变。软件渲染有 ReadPixels 停顿警告，不作真实设备 FPS 结论。
5. 官方 WASM 实测 **39,513,091 字节**，仅在内存中使用，超过 25 MB 单文件要求。若考虑此路线，须先验证裁剪或分片加载、加载时内存与弱网表现。此处包含实际车辆及场景，不能与[渲染器微测试](renderers.md)直接比较速度。仅用现有工具及公开下载，未开通付费服务。

**失败记录。** 初始预设少 include_filter、exclude_filter，打包返回 0 仍报错，补齐后重打包。过早退出时出现 engine.wav 释放警告，测试脚本现先停止声音并等候释放。网页尝试中，启动遮罩节点消失导致旧等待条件异常，Playwright 直接 fetch 遇到 ENETUNREACH，模拟请求未覆盖音频 worklet。最终改为等待遮罩移除，以 curl 拉取固定文件并提供回环 HTTP。720×405 并行测试截图超过 15 秒，最终降低视口、改为单次测试并延长超时。音频文件返回 200，听感未验证。

## 从仓库根目录复测

使用独立空目录。依赖为 Godot 4.7.2、gh、curl、Python 3.12、Playwright 1.62.0 和系统 Chromium。需能读取 GitHub 公共 API 与 raw 内容。不同系统调整 local_web.py 的 Chromium 路径。脚本仅在本地生成截图，人工检查是否成功进入驾驶场景。执行时检查标准错误及退出码。

```sh
set -eu
D="$PWD/docs/v0.0.1/evidence/upstream"
work=$(mktemp -d)
cd "$work"
python3 "$D/fetch.py"
cp "$D/export_presets.cfg" 3d/truck_town/
(
  cd 3d/truck_town
  godot --headless --import
  godot --headless --export-pack Web ../../truck.pck
)
godot --headless --main-pack truck.pck --quit-after 30
godot --headless --main-pack truck.pck --fixed-fps 60 --script "$D/drive.gd"
python3 "$D/local_web.py"
```
