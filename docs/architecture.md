# 架构

## 安装包

```
WZM_4.5.2_r22_<号>.apk
  r21 正式包为底：原版 4.5.2 游戏（22729281）+ Frida Gadget
  classes2.dex                          启动页（launcher/），换掉了 7723 组件
  assets/wzm_start/                     启动页网页和 channel.json
  lib/arm64-v8a/libgadget.script.so     加载器 + 内置 agent（tools/pack.py 生成）
  AndroidManifest.xml                   和 r21 只差一处：启动器 activity 加了 process=":ui"
```

`tools/build_apk.sh` 打完包会核对：签名和底包一致、manifest 只多了 `:ui`、`resources.arsc` 一字节没变、包里没有 7723 的 `assets/bsk`。

## 两个进程

```
桌面图标
  └─ :ui 进程   启动页（MainActivity + WebView）
                 查数据包、下载或导入、补缺文件、检查脚本更新
                 点「开始游戏」
  └─ 主进程     游戏本体，Gadget 加载 libgadget.script.so → agent
```

启动页单独跑在 `:ui` 进程，游戏进程里没有任何启动器代码。Gadget 在两个进程里都会加载，加载器第一行先看 `/proc/self/cmdline`，带冒号就直接返回，所以 `:ui` 进程不跑脚本，也不会动热更新的启动计数。

游戏要求重启时（工具页的「重启」「数据包」），agent 用一次性 token 拉起启动页，启动页等游戏进程退干净再决定直接进游戏还是停在启动页。

## 加载器

游戏启动后 Gadget 用 QuickJS 运行 `libgadget.script.so`，加载器按顺序挑一份 agent：

1. `files/wzm_agent_override.js`：开发调试用，有就优先。
2. `files/wzm_hot/agent.js`（测试包是 `wzm_hot_test`）：热更新脚本，build 比内置大、文件完整时用。
3. 内置 agent：其余情况，或者热更新脚本执行时抛错，回落到这份。

## agent 模块

`agent/modules.txt` 是拼接顺序。所有模块跑在同一个 IIFE 里，合包就是拼文本，不过打包器，所以模块边界上不能有 `import`，也没有独立作用域。

| 模块 | 干什么 |
|---|---|
| `prelude.js` | IIFE 开头；`:ui` 等子进程直接返回 |
| `vendor/` | frida-java-bridge 和 buffer、base64 shim，第三方，没改 |
| `native_boot.js` | 校验 libgame 指纹和函数序言，装原生启动钩子 |
| `fence_embedded.js` | 在线检查（fence）的本地应答 |
| `mac_port/stage.js` `nearhook.js` `caves.js` | 远跳挂钩，给代码附近分不到内存的机器用 |
| `mac_port/mac_sources.js` | 内嵌的 Lua 和 JS 片段 |
| `mac_port/pipeline.js` | 菜单到对局：本地主机、人机、配装存取、进局卡住检测、枪械读写 |
| `mac_port/gfx_live.js` | 直接写引擎 Dvar 的画质设置 |
| `mac_port/camera3p.js` | 第三人称 |
| `entry/config.js` | 版本号、通道、包名、路径、黑匣子 |
| `entry/guards.js` | 配装页闪退、空指针等保护 |
| `entry/state.js` | 设置、运行状态、日志限流 |
| `entry/platform.js` | Java 线程、HTTP、帧率、日志打包上传 |
| `entry/hot_update.js` | 查 manifest、下载、sha256 校验、闪退计数 |
| `entry/actions.js` | 退出、重启、清缓存这些面板动作 |
| `entry/ui_kit.js` | 文字翻译（texts.txt）、颜色、尺寸、基础控件 |
| `entry/panel.js` | 面板的页面描述和旧版脚本面板 |
| `entry/native_ui.js` | 原生面板 dex（合包时填入）和它的 sha256 |
| `entry/community.js` | 公告、社区设备签名、反馈带日志、配置和键位套用、枪械事件 |
| `entry/overlay.js` | 加载原生面板、推状态、收事件；失败时退回脚本面板 |
| `entry/gamepad.js` | 手柄检测，可选接管输入 |
| `entry/boot.js` | 启动状态机、卡住检测、闪退补传、网络回调、cdni 残留清理、RPC 导出 |

## 原生面板

`native-ui/` 编出来是一个 dex（`wzm.ui.*`），合包时 base64 嵌进 `entry/native_ui.js`，同时写入 sha256。启动后脚本把它写到 `files/wzm_hot/ui/wzm_ui_<sha 前 16 位>.dex`，设成只读（Android 14 起不加载可写的 dex），用 `DexClassLoader` 加载 `wzm.ui.Ui`。

脚本和面板之间只传 JSON：脚本把页面描述（spec）发一次，之后推状态；面板把点击、开关、社区请求排成事件，脚本轮询取走。社区网络请求在面板里直接发，登录凭据存在游戏自己的 SharedPreferences。

换 dex 时 sha256 跟着变，手机发现文件名对不上就重新写，不会继续用缓存的旧 dex。

## 启动状态机

```
WAIT_ENGINE → WAIT_LUI_FRAME → … → MAINMENU_FENCE_READY → IN_MATCH_NATIVE_LUI_FRAME
```

`stallWatchdog()` 每个阶段计时：首次启动（正在解压数据包）等 180 秒，其余 90 秒；内容检查第 2 到 8 步在等动视内容服务器，给到 5 分钟。超时就记下各线程调用栈、上传日志，最多自动重开一次。启动 45 秒还没进菜单会先传一次日志，卡在「正在连接服务器」也能收到。

## 服务器交互

| 请求 | 用途 | 时机 |
|---|---|---|
| `GET /hot/manifest.json` | 热更新检查（测试包是 `/hot/test/`） | Java 就绪后，之后每 15 秒检查一次是否到点 |
| `GET /hot/agent-<号>.js` | 下载新脚本 | manifest 的 build 更大时 |
| `GET /texts.txt` | 面板文字 | 每次启动后台更新，下次启动生效 |
| `GET /icon.txt` | 悬浮球图标 | 启动后约 20 秒换上 |
| `GET /pack.txt` | 启动页参数 | 启动页 |
| `POST /api/log.php` | 日志上传 | 卡住、闪退后下次启动，或手动 |
| `/api/v1/*` | 社区、公告、等级积分 | 进菜单以后，打开社区时 |

对局本身不需要这些请求。服务器连不上时，脚本用上一次缓存的内容。
