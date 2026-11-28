<p align="center"><img src="docs/images/logo.jpg" width="96" height="96" alt=""></p>

<h1 align="center">WZM 4.5.2 Offline r22</h1>

<p align="center">Core scripts, native panel, launcher and build tools for the offline r22 build of Call of Duty: Warzone Mobile 4.5.2</p>

<p align="center"><a href="https://wzm.tomato.loan">wzm.tomato.loan</a>　<a href="https://bili2233.cn/DcKlcK2">Install video (Bilibili, Chinese)</a>　<a href="README.md">中文</a></p>

---

The official servers shut down on 17 April 2026. The offline build loads a Frida script inside the game process, skips the online login and starts a match host on the phone. You and the bots connect to that local host, so no server is involved in playing.

This repository holds the full r22 source: the in-game agent, the native floating panel (Java), the start page, the loader, bundling, packaging and hot update tools, the four pre-release checks, the community backend, the website, and a cloud server deployment guide (Chinese). The code matches prod hot update 2556; the live 2557 is the same content under a new number.

r22 builds on the r19 source published by Pixel Gamer 4k, by way of r20 and r21. Reverse engineering and most of the changes were done with help from Claude Opus 5.5. Every change goes to the test channel first and reaches prod only after real device logs look right.

![](docs/images/shot-1.webp)

## New since r21

| | |
|---|---|
| Own start page | Replaces the 7723 component. Download the data pack or import a zip; files are checked against a manifest and only missing ones are fetched |
| Native panel | Ball and panel are a small dex (`native-ui/`) the script writes to private storage and loads; falls back to the old script panel if loading fails |
| Community | One account for panel and web. Posts, feedback with logs, shared graphics configs, keymaps and whole weapons (attachments, blueprint, camo, charm, sticker, reticle, tuning) |
| Levels and points | Lv1 to Lv10, daily check-in, sticker store. The server owns every number |
| Test channel | Test APK reads `hot/test/`, release reads `hot/`, separate build ranges (test 9xxx, prod 25xx) |
| Evidence | Boot stalls, join stalls, crashes and in-match drops pack and upload the log, retried on next launch |

## Contents

| Path | What it is |
|---|---|
| `agent/src` | The agent, split into modules; `agent/modules.txt` is the concat order |
| `native-ui/` | Panel source, `build.sh` makes `classes.dex` |
| `launcher/` | Start page Java source and its web assets |
| `loader/loader.js` | Picks the built-in or the hot-updated agent |
| `tools/` | `bundle.py`, `pack.py`, `build_apk.sh`, `publish_hot.sh`, `auto_publish.sh`, manifest patcher |
| `checks/` | lint, load test, tboot, hostcheck; all four must pass before a release |
| `server/` | Website root with community, admin and API, nginx rules, cron jobs |
| `tests/` | Regression tests, `bash tests/run.sh` |
| `docs/` | Deployment, architecture, build, hot update, community, testing |

No game files are included: no APK, `libgame.so`, game assets, Frida Gadget binary, signing key, API keys or player logs. Building an APK needs your own legally obtained 4.5.2 package and the r21 base.

## Quick start

```bash
bash tests/run.sh
ANDROID_JAR=/path/android-34.jar bash native-ui/build.sh
export WZM_LOG_TOKEN=... WZM_DEVICE_SECRET=...      # same values as server config.php
python3 tools/bundle.py 9136
bash checks/run.sh dist/agent-9136.js last-release.js 9136
SITE_ROOT=/var/www/site bash tools/publish_hot.sh dist/agent-9136.js 9136 test
```

Builds only go up. Phones never downgrade.

## Authors

| | |
|---|---|
| <img src="docs/images/author-pixelgamer4k.webp" width="64" alt=""> | **Pixel Gamer 4k**, original author. Reverse engineering, offline boot and local hosting come from his work. X [@4k_isn](https://x.com/4k_isn), source [Pixelgamer4k/WZM-4.5.2-offline-source](https://github.com/Pixelgamer4k/WZM-4.5.2-offline-source) |
| <img src="docs/images/author-tomato.webp" width="64" alt=""> | **番茄酱诶**, Chinese edition. Hot updates, start page, native panel, community, crash recovery and translation. QQ 3758208070, [Bilibili](https://b23.tv/s2fNWzc), [wzm.tomato.loan](https://wzm.tomato.loan) |

The r21 code stays at [tomato-loan/WZM-4.5.2-Offline-r21](https://github.com/tomato-loan/WZM-4.5.2-Offline-r21) and is no longer updated.

## Notice

Free to share, not for sale. Call of Duty and its game files belong to Activision. This project is not affiliated with Activision and is for study and research only. The upstream r19 source carries no license and this repository keeps that status; contact the authors before redistributing.
