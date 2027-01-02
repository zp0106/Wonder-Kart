# V0.0.8.1 沙漠配乐补齐版
2026-12-27 · Dot 修复；正式站仍 V0.0.7；待负责人上线批准。基于 development/v0.0.8 提交 2d10e9407dcbe6167fc757f930fd0ed71cd5a0d3。原 14 项实现均不改动，补齐任务 10 的独立配乐。旧四图、玩法、收藏键、价格、联机协议不改。

## 音乐来源
- 《Desert Loop》，作者 iamoneabe，作者原始页面 https://opengameart.org/content/desert-loop （2026-12-27 获取，明确 CC Zero / Public Domain）。
- 原文件 https://opengameart.org/sites/default/files/desert_loop_0.mp3 ，SHA256 4f9eb7c844e494e88b6e69b5c406016ac5f99efd09f7e367734a381e0fee1ae3，原始解码为 64 秒、44100 Hz 立体声。作者注明 CC0；另核对 GitHub MrCipherSmith/oruvel 的来源记录及作者 itch.io 公有领域音乐集。许可 https://creativecommons.org/publicdomain/zero/1.0/。
- 不改旋律，仅音量 -2 dB、循环首尾各补120ms、96 kbps MP3，成品 771805 字节，SHA256 897f7cb73b7e2b9a92738b801dbf4a2247feee04e5fda466ba1e7068dbc828cb。按系列配置独立加载，保留原草原、海滨及菜单音乐字节不变；新增配乐只在沙漠比赛首次使用时请求。页面、游戏内标识 V0.0.8.1，npm 内部使用合法 SemVer 0.0.8-1。

## 测试与发行
- 新增 Node 测试：沙漠系列独立映射；旧四图音乐映射保持。峡谷三圈回归 + 映射测试 2/2通过。
- Chromium 131 实际 Web Audio 测试新旧音乐解码、波形、64秒循环区间、切换、音量及静音通过。实际运行游戏，选择落日峡谷并发车，确认请求新 MP3，原菜单音乐正常请求，无页面错误。没有音频硬件听感及真实手机验收结论。
- 新旧4首音乐、构建及 HTTPS 项目子路径 15 文件校验通过，旧版回退说明保留。本次补齐任务10，15项实现具备研发候选交付条件；本人真机试玩仍待验，未合并未发布。
- [候选 ZIP](Wonder-Kart-v0.0.8.1.zip) 3041370 字节，SHA256 76f1ab364bee9fb3b1f954b0e7da19bcfdae6a4ad4f5b1ee841d69bc89071a1a，含 pages/（15项）、单文件试玩HTML、回退与 SHA256SUMS。ZIP CRC及逐文件SHA核对通过。
- [验证记录](evidence.txt)。正式站仅经负责人明确批准后由 Dot 在原域发布。
