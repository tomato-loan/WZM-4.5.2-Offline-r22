<p align="center"><img src="docs/images/logo.jpg" width="96" height="96" alt=""></p>

<h1 align="center">WZM 4.5.2 Offline r22</h1>

<p align="center">《使命召唤：战区》手游 4.5.2 离线版 r22 的核心脚本、原生面板、启动器与构建工具</p>

<p align="center"><a href="https://wzm.tomato.loan">官网 wzm.tomato.loan</a>　<a href="https://bili2233.cn/DcKlcK2">安装教程视频</a>　<a href="README.en.md">English</a></p>

---

官方服务器 2026 年 4 月 17 日关了。离线版在游戏进程里加载一段 Frida 脚本，跳过在线登录，在手机本地开一个对局主机，玩家和人机都连这台主机。打游戏的过程不碰任何服务器。

这个仓库是 r22 的完整源码：游戏内脚本（agent）、原生悬浮面板（Java）、启动页、加载器、合包打包和热更新工具、发版前的四道检查、社区后端、官网文件，还有一份云服务器部署教程。代码对应线上正式热更新 2556，现在线上的 2557 是同一份内容换了号。

r22 在 Pixel Gamer 4k 公开的 r19 源码上改出来，经过 r20、r21 两版。逆向分析和大部分改动用 Claude Opus 5.5 辅助完成。每个改动先发测试通道，看过真机日志再进正式版。

![](docs/images/shot-1.webp)

| | |
|---|---|
| ![](docs/images/shot-2.webp) | ![](docs/images/shot-3.webp) |

## r22 和 r21 比多了什么

| 项 | 说明 |
|---|---|
| 自研启动页 | 换掉 7723 组件。数据包可以直接下载，也能导入 zip；按清单逐个文件核对，缺几个补几个，不用整包重下 |
| 原生面板 | 悬浮球和面板改成一个小 dex（`native-ui/`），脚本把它写到私有目录再加载；加载失败自动退回旧的脚本面板 |
| 社区 | 面板和网页共用账号。发帖、反馈带日志、分享画质配置、分享键位、分享整把枪（配件、蓝图、迷彩、挂件、贴纸、准星、调校） |
| 等级与积分 | Lv1 到 Lv10，每日签到，贴纸商店。数值全在服务器算，客户端只显示 |
| 测试通道 | 测试包读 `hot/test/`，正式包读 `hot/`，两边号段分开（测试 9xxx，正式 25xx） |
| 取证 | 卡启动、进局卡住、闪退、局内掉线都会自动打包日志上传，下次启动补传 |

## 功能

| 项 | 说明 |
|---|---|
| 离线启动 | 跳过停服公告和在线登录，直接进主菜单 |
| 本地对局 | 7 张地图，团队死斗、占领、据点、确认击杀、前线，大逃杀（实验）；敌方人机 0 到 10，友方 0 到 9，四档难度 |
| 全解锁 | 枪械、配件、干员、皮肤、迷彩、等级 |
| 配装保存 | 五套配装和干员选择重启后还在 |
| 画面设置 | 分辨率、动态分辨率、帧率上限、抗锯齿、锐化、纹理、阴影等，单项可调 |
| 第三人称 | 对局中切换 |
| 悬浮面板 | 对局、画面、工具、社区、关于五页，中英文，文字由服务器 `texts.txt` 下发 |
| 热更新 | 启动后查 `hot/manifest.json`，下载后校验 sha256，下次启动生效 |
| 日志上传 | 卡住、闪退后下次启动自动上传，工具页也能手动传 |

## 安装

玩家用不到这个仓库。安装包和数据包从官网下，步骤看教程视频：

- 官网：<https://wzm.tomato.loan>
- 视频：[WZM 4.5.2 r22 安装教程（哔哩哔哩）](https://bili2233.cn/DcKlcK2)

手机要求：arm64-v8a，Android 13 以上，内存 4 GB 以上，支持 Vulkan，留出大约 15 GB 存储空间（数据包解压后约 12 GB）。

仓库里没有游戏安装包、`libgame.so`、游戏资源、Frida Gadget 二进制、签名文件、各类密钥和玩家日志。要自己打 APK，得先有合法取得的 4.5.2 安装包和 r21 底包。

## 目录

```
agent/
  modules.txt          合包顺序
  assets/ball.jpg      悬浮球默认图
  src/
    vendor/            frida-java-bridge 和 Node shim（第三方，没改）
    native_boot.js     引擎入口校验与原生启动
    fence_embedded.js  在线检查的本地应答
    mac_port/          对局流程、本地主机、画质、第三人称、枪械读写（源自 r19）
    entry/             外壳：配置、保护、状态、网络、热更新、面板、社区、手柄、启动守护
native-ui/             原生面板 Java 源码，build.sh 出 classes.dex
launcher/              启动页：Java 源码 + assets/wzm_start 网页
loader/loader.js       加载器模板：选内置脚本还是热更新脚本
tools/
  bundle.py            合包，填入站点、日志 token、设备密钥、面板 dex
  pack.py              生成 / 拆开 libgadget.script.so
  build_apk.sh         r21 底包 + 启动器 + 脚本，重签出 r22 APK
  mf_ui.py axml.py     只给启动器 activity 加 process=":ui"
  publish_hot.sh       发热更新（正式 / 测试）
  auto_publish.sh      cron 任务，version.txt 的号变大就自动发
checks/                发版前四道检查：lint、loadtest、tboot、hostcheck
server/
  site/                官网根目录：首页、社区、后台、接口（api/、app/）
  nginx/               nginx 规则和站点示例
  jobs/                B 站充电榜、测试名单抓取
  cron.example
tests/                 回归测试，bash tests/run.sh
docs/                  文档
```

## 快速开始

```bash
git clone https://github.com/tomato-loan/WZM-4.5.2-Offline-r22.git
cd WZM-4.5.2-Offline-r22

bash tests/run.sh                                    # 全部测试，不需要安卓工具

ANDROID_JAR=/path/android-34.jar bash native-ui/build.sh
export WZM_LOG_TOKEN=和服务器 config.php 里 log_token 一样
export WZM_DEVICE_SECRET=和服务器 config.php 里 device_secret 一样
python3 tools/bundle.py 9136                         # 输出 dist/agent-9136.js
bash checks/run.sh dist/agent-9136.js 上一个正式版.js 9136
SITE_ROOT=/www/wwwroot/你的站点 bash tools/publish_hot.sh dist/agent-9136.js 9136 test
```

版本号只增不减，手机不会降级。新脚本先发测试通道，确认没问题再换一个正式号发。

## 文档

| 文档 | 内容 |
|---|---|
| [docs/deploy.md](docs/deploy.md) | 云服务器部署教程，附本项目服务器的实际配置 |
| [docs/architecture.md](docs/architecture.md) | 启动流程、模块划分、面板、启动页、热更新与日志 |
| [docs/build.md](docs/build.md) | 面板 dex、合包、打包、重签 APK |
| [docs/hot-update.md](docs/hot-update.md) | 热更新发布、回退与测试通道 |
| [docs/community.md](docs/community.md) | 社区后端：接口、数据库、后台 |
| [docs/testing.md](docs/testing.md) | 测试和发版检查 |

## 作者

<table>
<tr>
<td width="96" align="center"><img src="docs/images/author-pixelgamer4k.webp" width="72" height="72" alt=""></td>
<td>
<b>Pixel Gamer 4k</b>　原作者<br>
4.5.2 离线版的原作者。本体逆向、离线启动、本地开房都出自他的工作。<br>
X <a href="https://x.com/4k_isn">@4k_isn</a>　源码 <a href="https://github.com/Pixelgamer4k/WZM-4.5.2-offline-source">Pixelgamer4k/WZM-4.5.2-offline-source</a>
</td>
</tr>
<tr>
<td width="96" align="center"><img src="docs/images/author-tomato.webp" width="72" height="72" alt=""></td>
<td>
<b>番茄酱诶</b>　中文改版<br>
维护中文改版，负责热更新、启动页、原生面板、社区、崩溃恢复和汉化。<br>
QQ 3758208070　<a href="https://b23.tv/s2fNWzc">哔哩哔哩</a>　<a href="https://wzm.tomato.loan">wzm.tomato.loan</a>
</td>
</tr>
</table>

旧版 r21 的代码还在 [tomato-loan/WZM-4.5.2-Offline-r21](https://github.com/tomato-loan/WZM-4.5.2-Offline-r21)，不再更新。

## 声明

本项目免费分享，禁止倒卖。《使命召唤》及相关商标、游戏文件版权归 Activision 所有，本项目和官方没有关系，只用于学习与研究。

原作者的 r19 源码没有声明许可证，本仓库沿用这个状态，转载或二次分发前先联系原作者和改版作者。
