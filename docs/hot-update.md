# 热更新

## 规则

- 手机只下载 build 比当前大的脚本，不会降级。
- 下载完、sha256 对上以后存到 `files/wzm_hot/`（测试包 `files/wzm_hot_test/`），下次启动生效。玩家要把游戏彻底关掉再开才会换上。
- 正式通道 `hot/`，测试通道 `hot/test/`。号段分开：正式 25xx，测试 9xxx，`publish_hot.sh` 发错通道会拒绝。
- 测试通道只对测试包生效。测试包和正式包同签名，可以互相覆盖安装。
- 换面板 dex 不用单独处理，它跟着脚本走，sha256 变了手机就会重写。

## 发布

```bash
python3 tools/bundle.py 9136
bash checks/run.sh dist/agent-9136.js 上一个正式版.js 9136
SITE_ROOT=/www/wwwroot/你的站点 bash tools/publish_hot.sh dist/agent-9136.js 9136 test    # 先测试

python3 tools/bundle.py 2557
bash checks/run.sh dist/agent-2557.js 上一个正式版.js 2557
SITE_ROOT=/www/wwwroot/你的站点 bash tools/publish_hot.sh dist/agent-2557.js 2557 prod    # 再正式
```

`publish_hot.sh` 会查：版本号是数字、在通道的号段里、文件里的 BUILD 和参数一致、没有剩下的占位符、号比线上大。都过了才写 `agent-<号>.js`，再原子替换 `manifest.json`。

也可以改站点根目录 `version.txt` 的「脚本版本」，`auto_publish.sh` 每分钟看一次，自动合包发正式。

## 别让两条路互相打架

手工发正式版以后，一定把 `version.txt` 的「脚本版本」也改成同一个号。线上出过一次事：手工写的 manifest 是紧凑格式 `"build":2556`，老的 `auto_publish.sh` 只认 `"build": 2556`，读成 0，又把 `version.txt` 里的旧号 2554 发了一遍，正式通道一分钟后就被顶回 2554。

仓库里的两个脚本现在两种写法都认，manifest 读不出来时 `auto_publish.sh` 直接跳过，不会再当成 0。

## 核对

```bash
curl --resolve 域名:443:127.0.0.1 https://域名/hot/manifest.json
curl --resolve 域名:443:127.0.0.1 -s https://域名/hot/agent-2557.js | sha256sum
```

## 回退

手机不降级，所以回退的做法是旧代码换一个更大的号重发。比如 2557 有问题，要回到 2556：检出 2556 对应的提交，用 2558 合包发布。

## 流程

1. 新改动先发测试通道，测试机上跑一遍，看上传的日志。
2. 没问题再用下一个正式号发。
3. 每次发布记下版本号、改了什么、sha256，日志里按版本号就能对上。
