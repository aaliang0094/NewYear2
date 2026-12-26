# NOVA//2027 — 28 秒赛博朋克跨年短片（2026 → 2027）

## 在线预览

[打开 NOVA//2027 在线预览](https://aaliang0094.github.io/NewYear2/)

需要支持 WebGPU 的新版 Chrome 或 Edge。首次启用 GitHub Pages 后，部署通常需要等待 GitHub Actions 完成。

原创 28 秒、16:9、固定种子 `2027` 的程序化赛博朋克跨年短片：WebGPU 解析求交城市、湿街反射与体积雾，Canvas2D 全息大字与 HUD，纯代码合成的原创配乐与音效。全部画面与声音均可由仓库脚本逐帧重放，不依赖外部图片、视频、模型或采样素材。

- 成片（1080p30，H.264 + AAC）：`out/nova-2027-cyber-newyear-1080p30.mp4` （100.21 MB，840 帧，视频 29.7 Mbps，H.264 High@4.2，SHA-256 `2f6a32a1…`）
- 5 秒 FPV 俯冲样片：`out/sample-fpv-dive-5s-1080p30.mp4`（3.0–8.0 s）
- 4K 参数验证片：`out/4k-check-5-7s-2160p30.mp4` （3840x2160、30 fps、2.000 s / 60 帧，H.264 High@5.1 98.9 Mbps）
- 配乐：`public/audio/score.wav`（48 kHz 立体声，28.000 s；`npm run audio` 生成，SHA-256 可复现）
- 验证与性能报告：`out/report/`（`verify-*.json`、`benchmark.json`、`export-*.json`、`audio-report.json`、`contact-sheet-*.jpg`）

## 时间轴（与音效/配乐共用 `src/timeline.js`）

| 时间 | 画面 | 声音（120 BPM，原创合成） |
|---|---|---|
| 0–3 s 代码创城 | 高空俯视空街；楼群按街区自近向远逐栋拔起，未点亮建筑为青色蓝图线框，终端逐行输出造城代码，进度到 100% | 雨声淡入、D 小调 pad、与楼群波次同步的 data ticks/施工低鼓、1.45 s 起上扬 riser |
| 3–9 s 霓虹雨夜 FPV 穿越 | 镜头从约 25 m 高度俯冲进 27–37 m 宽霓虹峡谷，贴地 2.4–3.3 m 穿梭并左右压弯；湿沥青路面实时反射楼体霓虹与积水波纹，HUD 显示真实速度/高度 | 3.0 s 落拍：四拍底鼓、拍手、hats、8 分贝斯、16 分琶音、Dm–B♭–C 和声；4.2 s 俯冲 whoosh；8.15 s 起 riser |
| 9–15 s 巨型 2026 解体 | 镜头拉起停在广场前，天空光环中出现巨型全息 **2026**；11.8 s 起出现裂纹/故障切片、方块逐块剥离并被冲击环推散，地面投影环可见，底部进度条走完；14.6–15.0 s 清场 | 9.0 s 重击 + 半速暗拍、reese 贝斯、全息嗡鸣；11.8 s 玻璃/碎片级联 + 低频冲击；13.0 s 起第二段 riser 与加速铃声 |
| 15–20 s 倒数 5→1 | 15.0/16.0/17.0/18.0/19.0 s 依次弹出 5、4、3、2、1；每秒环形进度弧缩短、命中环扩散；全城霓虹变暗，最后一秒 `1` 转为暖金色 | 每个整秒一次倒计时重击（次低频 + 不协和 FM 钟 + 冲击噪声，音高 D4→E4→F4→G4→A4 上行蓄力）；心跳、时钟滴答、逐秒抬升的琶音与 riser |
| 20–21 s 黑场静音 | 30 帧纯黑（`clearValue` 0,0,0，HUD 不绘制） | 音频样本严格为 0（PCM 逐样本清零，解码后 RMS = -∞） |
| 21–26 s 金色冲击波点亮全城 + 2027 | 21.0 s 硬切：金色 **2027** 带缩放冲击出现；冲击波从广场以 120 m/s 向镜头方向扫过，逐栋把楼体窗格与霓虹边条点亮成金色，镜头向后上方拉升至屋顶之上；17 组烟花按节拍绽放，字幕 “HAPPY NEW YEAR 2027 / 新年快乐 · 2027 / 全城点亮” | 21.0 s 大冲击 + D 大调铜管感和弦 + 钟琴琶音；随后 1 秒一小节 D–Bm–G–A–D，四拍鼓、贝斯、琶音、主旋律，每组烟花对应一次低鼓 + 噼啪尾音 + 高频钟音 |
| 26–28 s 未来 · 正在编译 | 镜头升至约 180 m 看整片屋顶、雾中天际线与青金色天空；**2027** 移至上方，终端面板显示 “FUTURE // COMPILE PIPELINE / 正在编译未来···”，进度条 0→100%，5 条编译日志逐条出现，27.1 s 后 `[DONE] BUILD SUCCESSFUL · 未来已来`，27.68–27.95 s 淡出至黑 | 26.0 s 鼓组收束，Dadd9 pad + 钟琴上行分解；编译敲击音；27.18 s 成功钟音琶音与低频收束；末尾随画面淡出 |

## 模型与配置核实（DeepSeek）

- 未修改任何全局配置，未打印/读取密钥内容（仅检查 `ANTHROPIC_AUTH_TOKEN` 是否存在及其长度）。
- `~/.claude/settings.json` 的 `env`（脱敏读取）指向 `ANTHROPIC_BASE_URL=https://ark.cn-beijing.volces.com/api/plan`；`ANTHROPIC_MODEL=DeepSeek-V4.1-Flash-1214`；Fable/Sonnet/Opus 别名映射为 `DeepSeek-V4.1-Flash-1214[1M]`，Haiku 映射为 `DeepSeek-V4.1-Flash-1214`；`~/.claude/settings.local.json` 为空。
- 本会话日志 `~/.claude/projects/.../327a4e52-2908-4623-9730-314f75e2b312.jsonl` 中记录的模型为 `DeepSeek-V4.1-Flash-1214` 与上游 ID `deepseek-v4-1-flash-261214`；当前运行模型同为 `DeepSeek-V4.1-Flash-1214`。
- 对 `{BASE_URL}/v1/models` 的只读探测返回 HTTP 401（该代理不提供模型列表接口），因此实际模型由 Claude Code 配置、会话元数据与运行时模型标识三方交叉确认。开发全程使用该现有配置，未改动全局文件。

## 快速开始

环境要求（本机实测）：Linux + X11、NVIDIA RTX 4060 Ti（驱动 595.71.05，Vulkan 可用）、Google Chrome 158、Node.js 24、ffmpeg 6.1、`nvidia-smi`。

```bash
npm install                 # 仅 playwright-core（自动化）与 @fontsource 字体源
npm run audio               # 合成 public/audio/score.wav（约 2 秒）
npm run dev                 # 预览：http://127.0.0.1:8787/（Play/暂停/拖动时间轴/静音）
npm run sample:5s           # 重导 5 秒 FPV 俯冲样片
npm run export:1080p        # 逐帧导出完整 28 秒 1080p30 成片
npm run export:4k           # 4K 参数导出（3840x2160，H.264 High@5.1）
npm run bench               # 1080p / 4K WebGPU 性能基准 -> out/report/benchmark.json
npm run verify -- --file out/nova-2027-cyber-newyear-1080p30.mp4 --tag full-1080p
npm run analyze -- --file out/nova-2027-cyber-newyear-1080p30.mp4 --tag full-1080p
```

> 本机实测中 **无头 Chrome 只拿到 SwiftShader 软件 WebGPU 适配器**；带 `--enable-features=Vulkan --use-angle=vulkan --ignore-gpu-blocklist --enable-unsafe-webgpu` 的 **有头 Chrome** 才能获得 `nvidia/lovelace` 硬件适配器。`scripts/browser.mjs` 已封装这些参数，导出时会打印实际适配器；若探测到 SwiftShader 会给出警告。

### 导出脚本参数（`scripts/export.mjs`）

| 参数 | 默认 | 说明 |
|---|---|---|
| `--width` / `--height` | 1920 / 1080 | 任意输出分辨率（16:9；4K 用 3840x2160；场景、HUD、 bloom 均按该原生分辨率渲染，不做上采样） |
| `--fps` | 30 | 帧率；帧时间固定为 `frameIndex / fps` |
| `--seed` | 2027 | 固定种子；驱动着色器哈希（楼体布局/颜色/窗格/招牌）与 2026 碎裂随机数 |
| `--start` / `--end` | 0 / 28 | 按时间线截取片段（自动对齐到帧并裁剪音频） |
| `--out` | 自动命名 | 输出 MP4 路径 |
| `--crf` / `--preset` | 16 / slow | x264 质量/预设（1080p 为 High@4.2，≥2160p 为 High@5.1） |
| `--audio` / `--no-audio` | `public/audio/score.wav` | 音频输入；缺失时自动调用 `scripts/audio.mjs` |
| `--keep-frames` | 关 | 同时保留逐帧 PNG 到 `out/frames/` |
| `--tag` | 输出文件名 | 写入 `out/report/export-<tag>.json` 的标识 |

确定性：页面由 `?export=1&w=…&h=…&seed=2027&fps=30` 启动，隐藏 UI 与 loading；每一帧调用 `window.__renderFrame(frameIndex)`，以 `stateAt(t = frameIndex / fps, seed)` 计算相机、曝光、冲击波等全部参数，无 `Math.random()`、无墙钟时间参与；Overlay 使用 CPU 后端的 2D 画布并在字体加载完成后绘制；随后通过 CDP `Page.captureScreenshot`（`optimizeForSpeed: true` 的无损 PNG）经管道送入 ffmpeg，按 BT.709 全范围→电视范围转 `yuv420p` 编码，并混入固定种子合成的 AAC 320 kbps 音轨。同一命令重复导出可得到 **逐字节相同** 的 MP4（样片两次导出的 SHA-256 一致）。

## 实现说明

- **WebGPU 场景（`src/shaders/scene.wgsl`）**：单个全屏片元着色器输出 `rgba16float` HDR。
  - 城市为 6 排（每侧 3 排）退台式塔楼，沿 z 轴按 26 m 地块排列：裙楼 → 主塔 → 第二退台 → 塔冠/桅杆；广场位于 z∈[-208,-156]（挖空两地块）。每条主射线与反射射线按 z 范围遍历地块，对每栋建筑 4 个 AABB 做解析求交（slab 法），得到精确命中距离、法线、地块/侧/排/层级 ID，再按 ID 重新计算该楼参数做着色。
  - 立面：程序化窗格（含窗棂、随机点亮、明暗/色温、距离 LOD 平均防闪烁）、转角/檐口霓虹条、楼层灯带、底层店招灯箱与横条、三选一的 LED 广告牌（斜纹+圆盘 / 均衡器+字形块 / 箭头纹）、竖排霓虹字牌；全部由 PCG 哈希与种子确定。
  - 代码创城：每栋楼有 `buildDelay(k,row)`（近处先起、远处后起）与三段缓动：高度 `grow` 自地面生长 → 蓝图线框叠加（扫描线/网格/顶边激光）→ 霓虹 `ignite` 点亮。
  - 湿街：解析求交地面后，扰动反射方向再次追踪 2 排楼体（190 m），按菲涅尔 + 积水遮罩混合反射；`fbm` 生成积水，双尺度雨滴涟漪生成法线扰动与高光，车道线/路缘/广场投影环均为解析抗锯齿绘制。
  - 大气：解析高度雾（沿射线闭式积分）；4 束从屋顶射向天空的解析体积光柱沿射线 8 点采样累加；全息焦点周围附加体积光晕；天空含渐变、fbm 云层、光晕环、远景两层天际线剪影与窗灯、未来段极光与星点。
  - 金色冲击波：`waveR = (t-21)*120 m/s`，按到广场的 XZ 距离计算 `passed` 与 `waveEdge`；波前经过的楼体窗格/霓虹/屋顶/地面被点亮并保留，前景未到达前保持原霓虹色。
- **后处理（`src/shaders/post.wgsl`）**：场景 → 1/4 分辨率亮部提取（阈值 1.05）→ 两轮 5-tap 可分离高斯模糊（H/V/H/V）→ 合成：色差、ACES 近似色调映射、gamma 2.2、暗角、1-LSB 抖动、全屏淡出/黑场。
- **Overlay（`src/overlay.js`）**：独立 2D 画布叠加在 WebGPU 画布之上（普通混合），全部按输出分辨率重绘：雨丝、烟花（预计算粒子 + 解析拖尾/光晕）、冲击环、HUD、LED 风格大字精灵（渐变、扫描线/网格挖空、预模糊辉光）、2026 裂纹与方块碎裂（约 300 个占用块按延迟剥离，带释放环与火花）、倒计时、编译终端与淡出。
- **配乐（`scripts/audio.mjs`）**：零依赖 Node 合成器。PolyBLEP 锯齿/方波、SVF 滤波、FM 钟音/玻璃音、PolyBLEP 贝斯、噪声扫频、冲击/底鼓/拍手/hats/crash；4 梳状 + 2 全通 Schroeder 混响与乒乓延迟；48 kHz 立体声 16-bit WAV。时间点直接 import `src/timeline.js`，与画面共用同一套节拍/倒计时/烟花表。

## 借鉴与许可

- 参考项目：**greggman/cyber-web-city**（<https://github.com/greggman/cyber-web-city>），**MIT License**，Copyright (c) 2026 Gregg Tavares。仅借鉴其“退台式/分层建筑体量”和“与地平线匹配的高度雾 + 体积雾散射”的思路；**没有复制任何代码、WGSL、模型、贴图、招牌或音频**，本仓库渲染器与场景全部原创。
- 字体：Orbitron、Rajdhani、JetBrains Mono（SIL OFL 1.1，`public/fonts/OFL-*.txt`）；中文使用系统 `Noto Sans CJK SC`。
- 本项目代码与生成物采用 MIT（`LICENSE`）。详见 `CREDITS.md`。

## 验证结果

### 1) 5 秒 FPV 俯冲样片自查（3.0–8.0 s）

- 文件：`out/sample-fpv-dive-5s-1080p30.mp4`，H.264 High@4.2 1920x1080 30 fps、150 帧、5.000 s、yuv420p BT.709 tv、AAC 48 kHz 立体声 331 kbps；22.32 MB，37.1 Mbps；导出 150 帧耗时 25.4 s（5.91 fps）。
- 画面自查（`verify-sample-fpv-dive-5s-1080p30.json` + `sample-contact-sheet.jpg` 逐帧缩略图）：平均亮度 0.197±0.009（0.180–0.216），无切点外亮度跳变（最大 0.0111）；相邻帧平均像素差 0.0684（p95 0.0923，非切点最大 0.0942）；FPV 段平均速度 108.5 km/h、峰值 169.6 km/h、最大加速度 29.15 m/s²、最大横滚 7.7°，最低离地 2.441 m，距楼面最小净空 10.679 m；未发现曝光闪烁、纹理抖动或穿模。据此直接继续完成全片，无需等待确认。

### 2) 全片 1080p30 导出与验证

- **文件规格（ffprobe + verify 实测）**：`out/nova-2027-cyber-newyear-1080p30.mp4`，105,074,758 字节（100.21 MB）；H.264 High@4.2、1920x1080、30/1 fps、**840 帧**、**28.000 s**、`yuv420p`、BT.709 limited range；视频 29.70 Mbps；AAC LC 48 kHz 立体声 315 kbps、28.000 s；容器 28.000 s / 30.02 Mbps。SHA-256 `2f6a32a11f50892cba8c0defd22784984b14856a1334d6e45108d1b7fecea19b`。
- **导出实测**：`nvidia/lovelace`（非回退适配器），Chrome 158 / WebGPU `rgba8unorm` 交换链 + `rgba16float` HDR 场景，840 帧耗时 **122.8 s（6.84 fps）**，其中渲染约 14–16 ms/帧，其余为 2×rAF 与无损 PNG 抓帧/编码。
- **`scripts/verify.mjs`：PASS（0 failures，1 warning）**。仅有两处刻意硬切（`20.0 s` 入黑场、`21.0 s` 出黑场），其余硬性断言（编码/分辨率/帧率/帧数/时长、音轨参数、黑场画面与静音、21.0 s 冲击、相机安全距离与加速度）全部通过。
  - 分段平均亮度（0–1，160×90 下采样）：造城 `0.228±0.028`、穿越 `0.198±0.008`、2026 `0.225±0.027`、倒计时 `0.163±0.028`、黑场 `0.000`、2027 `0.311±0.030`、未来 `0.281±0.074`（含结尾淡出到 0）。
  - 曝光稳定：除两个硬切外，单帧平均亮度最大变化 **0.0606**，仅出现在 `15.0 s` 第一个倒计时数字入场（与重拍同步）；其余所有帧均 < 0.055（倒计时数字采用 3 帧渐显，`17.0/18.0 s` 已降至 0.038–0.043）；结尾 `27.68–27.95 s` 的 7 帧均值变化属脚本淡出。唯一 warning 即 `15.0 s` 的 0.0606，无闪烁故障。
  - 闪烁代理（相邻帧 160×90 RGB 平均绝对差，0–1）：全片均值 **0.0420**、p95 **0.0862**、非切点最大 **0.1010**（快速 FPV/碎裂/烟花段），外观抽查联系表无异常条纹或高频闪烁。
  - **黑场**：20.0–21.0 s 共 30 帧，平均亮度最大 0；20.5 s 全分辨率解码最大 RGB 通道为 **0**；前一帧亮度 0.113、21.0 s 首帧亮度 0.3646（金色 2027 + 冲击）。
  - **音轨**：MP4 解码 48 kHz 单声道分析，总峰值 1.344（滤波/编码前峰值归一化 0.944）；分段 RMS：造城 -17.55、穿越 -14.88、2026 -13.19、倒计时 -15.31、黑场 **-83.88**（整段统计受 AAC 帧边界影响；20.02–20.98 s 内部为 **-∞ / peak 0**，WAV 源文件 20.0–21.0 s 逐样本为 0）、2027 -12.34、未来 -13.74 dBFS；末 50 ms 尾音 -43.31 dBFS。
  - **卡点**：倒计时 15/16/17/18/19 s 命中后 0.12 s 的 RMS 依次为 -10.23 / -10.27 / -10.15 / -10.03 / -9.97 dBFS（峰值 0.72–0.84），命中前 0.10 s 为 -14.6 至 -21.7 dBFS；21.0 s 后 0.25 s RMS -5.46 dBFS、峰值 1.344，前 0.9 s 为 -∞；烟花段均值 -14.21 dBFS，21.28 s 等每次爆点均有局部峰值（0.63–0.97）。
  - **相机**：3–9 s 俯冲段平均 115.1 km/h、峰值 169.7 km/h（47.13 m/s）；全程最大加速度 104.55 m/s²，最大横滚 7.7°（29.4°/s）；最低离地 2.441 m，距最近楼体最小净空 9.725 m；839 个帧间过渡无跳变/穿模。
  - **确定性**：同一固定种子下，5 秒样片分别用 `page.screenshot(PNG)` 与 CDP 快速 PNG 两条抓帧路径导出，MP4 SHA-256 均为 `5f70e1087a643e95…`（逐字节一致）；重跑 `npm run audio` 得到的 `score.wav` SHA-256 保持 `15730f22717ec508e555…`。
- 视觉自查：`out/report/contact-sheet-full-1080p.jpg`（24 帧覆盖全部段落与切点）、`poster-dive-5.5s.jpg`、`poster-countdown-16.25s.jpg`、`poster-2027-22.5s.jpg`、`poster-future-27.5s.jpg`、逐帧亮度曲线 `luma-curve-full-1080p.csv`；完整报告 `out/report/verify-full-1080p.json`。

### 3) 配乐与音轨

- `public/audio/score.wav`：28.000 s、48000 Hz、立体声、16-bit PCM；整体响度 **-14.8 LUFS**（LRA 5.2 LU，真峰值 -0.5 dBFS）；分段时间 RMS：造城 -20.0 → 穿越 -17.8 → 2026 -16.0 → 倒计时 -18.0 → 黑场 -∞ → 2027 -15.1 → 未来 -16.0 dBFS。
- 20.0–21.0 s 逐样本为 0（ffmpeg `astats`：RMS -inf、Peak -inf）；21.0 s 冲击、15–19 s 每秒倒计时命中与烟花时刻均由 `FIREWORKS` 表同步。`out/report/score-waveform.png` 与 `score-spectrogram.png` 可见段落结构与黑场缺口。
- **限制**：音频由代码合成并通过波形/频谱/响度/静音/起点能量检查，未进行人工监听与混音师校准；音色偏 chiptune/合成器风格，不包含人声或采样乐器。

### 4) GPU 性能（实测）

测试设备：Intel i5-14600K（20 线程）、31 GiB RAM、NVIDIA RTX 4060 Ti 16 GiB（驱动 595.71.05）、Chrome 158、Node 24；每档 18 帧预热（覆盖全部段落与数字精灵）后测 60 帧，`window.__bench` 提交场景 + 4 轮 Bloom + 合成 + HUD 并等待 `queue.onSubmittedWorkDone()`，不含 rAF 与抓帧；抓帧列为“渲染 + 2×rAF + CDP 快速 PNG”，不含 ffmpeg。

| 分辨率 | GPU 帧耗时 avg / median / p95 / min | GPU 等效帧率（按 avg） | HUD 绘制 median（avg / p95 / max） | 抓帧基准 avg（等效吞吐） |
|---|---|---|---|---|
| 1920×1080（Bloom 480×270） | **14.30** / 11.6 / 27.1 / 7.3 ms | **69.9 fps** | 0.5 ms（0.89 / 2.0 / 2.3 ms） | 145.8 ms/帧（6.86 fps） |
| 3840×2160（Bloom 960×540） | **53.41** / 44.9 / 122.8 / 24.5 ms | **18.7 fps** | 1.6 ms（18.59 / 99.9 / 104 ms*） | 197.4 ms/帧（5.07 fps）† |

\* 4K 的 HUD 平均值被 5 帧周期性毛刺拉高：基准循环恰好在 `t≈18.0 s`（倒计时数字 2 的入场帧）以 1.23× 缩放绘制大号数字（2 次辉光 + 2 次锐利 `drawImage`，单帧约 100 ms，CPU 2D 画布）；1080p 下 HUD 全段最大单帧仅 2.3 ms；4K 其余帧中位数 1.6 ms。GPU 等效帧率按含该毛刺的 avg 计算，按中位数 44.9 ms 约为 22 fps。
† 抓帧基准随机波动较大（同机另一次为 323 ms/帧）；4K 完整导出片段实测 60 帧 28.24 s（2.12 fps，含 x264 编码与启动/预热开销）。原始数据：`out/report/benchmark.json`。

### 5) 4K 参数验证

- `out/4k-check-5-7s-2160p30.mp4`：**3840×2160、30 fps、60 帧、2.000 s**；H.264 High@5.1、`yuv420p`、BT.709 tv、视频 98.92 Mbps（总 99.27 Mbps）、23.67 MB（24.82×10⁶ 字节）；AAC 48 kHz 立体声 336 kbps、2.000 s；SHA-256 `a4e73f108a72288c…`。
- 导出参数 `--width 3840 --height 2160` 生效：场景以原生 3840×2160 渲染（Bloom 960×540），HUD/大字按 2× 像素重绘，无上采样；60 帧耗时 28.24 s（2.12 fps），适配器 `nvidia/lovelace`。
- `scripts/verify.mjs --start 5 --end 7 --width 3840 --height 2160`：**PASS（0 failures，0 warnings）**；亮度 `0.1906±0.0066`、最大非切点亮度跳变 `0.0104`、闪烁代理均值 `0.0728` / p95 `0.0922`、相机 112.6 km/h（峰值 142.3）、最低离地 2.441 m、楼体净空 10.694 m。4K 帧 100% 裁切 `out/report/poster-4k-crop-100pct.jpg` 放大检查，霓虹边条、窗格与反射边缘清晰。
- **未导出完整 28 s 的 4K 成片**：按实测 2.12 fps 估算单进程需约 6.6 分钟；`npm run export:4k` 已可直接生成（命令与 1080p 相同，仅分辨率/等级 5.1 不同）。4K 完整片未做逐帧联系表检查。

## 已知限制

- 硬件 WebGPU 依赖有头 Chrome + Vulkan（本机无头模式仅得到 SwiftShader）；纯无显示器服务器需要 Xvfb/真实 X 显示，否则会显著变慢。
- 导出为单进程顺序逐帧（渲染 + CDP PNG + 管道给 x264），1080p 约 7 fps、4K 更慢；未实现多实例并行导出。
- 片长 28 s 只有 H.264 8-bit 4:2:0 SDR（BT.709），无 HDR/10-bit、无运动模糊、无景深；高动态烟花与雨丝在 CRF 16 下 1080p 约 30 Mbps、4K 片段约 99 Mbps，文件偏大；可调高 `--crf` 降低码率。
- 巨型 2026/2027、倒计时数字为屏幕空间全息 Overlay（与场景中的广场光环、地面投影环、体积光晕和全局光照同步），并非真实三维字体网格；2026 解体是 2D 块状全息碎裂而非 3D 刚体碎片。
- 城市为纯程序化外观，无碰撞物理、无车辆行人；雨丝为 2D 视差层而非 3D 粒子。
- 4K 仅交付并验证了 2 s 原生片段（`out/4k-check-5-7s-2160p30.mp4`）与性能基准；未导出完整 28 s 4K 成片，`npm run export:4k` 可一键生成（单进程估算约 6.6 分钟）。
- 中文显示依赖系统 `Noto Sans CJK SC`；在缺少该字体的机器上会回退到其他 CJK 字体，字形/字宽可能略有差异，从而影响 Overlay 逐字节确定性。
- 未配置 CI / 自动回归；验证脚本依赖 ffmpeg/ffprobe 与本地 Chrome。

## 原项目说明（保留）

> # New_Years_5
>
> New project developed with AI agent collaboration.
>
> ## Development Workflow
> - GPT: Architecture, planning, code review and acceptance.
> - Claude Code + DeepSeek: Implementation and testing.
> - Orca: Agent orchestration and workspace management.

## 目录结构

```
index.html                 预览 UI、字体、画布与音频元素
src/main.js                WebGPU 管线、确定性帧渲染、预览播放器、导出/基准 API
src/timeline.js            共享时间轴：相机关键帧、分段、烟花表、状态参数
src/overlay.js             Canvas2D 全息大字/HUD/雨/烟花/碎裂/编译界面
src/shaders/scene.wgsl     程序化城市、湿街反射、雾/体积光、天空与冲击波
src/shaders/post.wgsl      Bloom、ACES、色差、暗角、淡出/黑场
scripts/audio.mjs          原创配乐合成器（输出 public/audio/score.wav）
scripts/export.mjs         逐帧导出（Chrome CDP PNG → ffmpeg H.264/AAC）
scripts/bench.mjs          WebGPU 性能基准
scripts/verify.mjs         结构/音轨/黑场/曝光/闪烁/相机验证
scripts/analyze.mjs        联系表与逐帧亮度曲线
scripts/serve.mjs          零依赖本地静态服务器
scripts/browser.mjs        有头 Chrome + Vulkan WebGPU 启动封装
public/fonts/              OFL 字体子集与许可文本
public/audio/score.wav     合成配乐（由 npm run audio 生成）
out/                       成片、样片、4K 验证片与 out/report/ 报告
```
