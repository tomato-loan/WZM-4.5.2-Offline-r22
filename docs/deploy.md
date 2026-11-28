# 云服务器部署教程

离线版的对局全在手机上跑。服务器只管这几件事：官网和下载入口、热更新、面板文字和启动页参数、玩家日志、社区。服务器挂了，已经装好的玩家照样能进游戏开局，只是社区和热更新暂时用不了。

本文按宝塔面板写，纯 nginx 的写法放在第 6 节末尾。第 1 节是 wzm.tomato.loan 线上服务器的实际配置，选机器时可以参考。

## 1. 参考配置

2026 年 11 月的数据。

| 项 | 配置 |
|---|---|
| 系统 | CentOS Stream 9 |
| CPU / 内存 | 8 核 / 7.5 GB |
| 磁盘 | 50 GB SSD，已用 35 GB |
| 面板 | 宝塔面板 13.0 |
| Web | nginx 1.30，开了 HTTP/2 和 HTTP/3 |
| PHP | 8.2，扩展要有 gd（带 WebP）、redis、sodium、zip、pdo_mysql、curl、mbstring |
| 数据库 | MySQL 5.7 |
| 缓存 | Redis 7.4（登录失败计数、限流） |
| Python | 3.9 |
| Node.js | 26，只用来跑检查和测试 |
| Java | OpenJDK 17，打 APK 和编面板 dex 才需要 |
| 安卓工具 | build-tools 里的 d8、zipalign、apksigner、aapt2，以及 android-34.jar |
| 证书 | Let's Encrypt，宝塔自动续 |

日志目录里有 5375 台设备的记录，占 1.5 GB，一个安装包 1.9 GB。压力主要在磁盘，CPU 很闲。只跑官网和热更新的话 2 核 2 GB、40 GB 磁盘够用；要开社区再加 1 GB 内存给 MySQL；要在服务器上打 APK，磁盘至少再空出 10 GB。

线上站点目录：

```
/www/wwwroot/wzm.tomato.loan/
  index.html  texts.txt  version.txt  pack.txt  icon.txt  download.txt
  about/  assets/          官网和面板用的图
  community/  admin/       网页社区、管理后台
  api/log.php              日志接口
  api/v1/index.php         社区接口入口
  app/                     社区后端（nginx 禁止外部访问）
  uploads/                 社区图片、贴纸
  hot/  hot/test/          正式、测试热更新
  data/logs/  data/testlog/  玩家日志（nginx 禁止外部访问）
  sponsors.json  testers.json  定时任务生成的名单
```

## 2. 准备服务器

1. 买云服务器，系统用 CentOS Stream 9、Rocky Linux 9、Debian 12 都行。安全组放行 22、80、443，要 HTTP/3 再放行 UDP 443。
2. 域名加一条 A 记录，指到服务器公网 IP。
3. 登录后先改 root 密码，最好换成密钥登录、关掉密码登录。
4. 装宝塔（用官网当前的安装命令），软件商店里装 nginx、PHP 8.2、MySQL 5.7、Redis。PHP 设置里装上 redis、sodium 扩展，gd 默认带 WebP，`php -m` 看一眼。
5. 装构建依赖：

```bash
dnf install -y git python3 nodejs java-17-openjdk-headless zip unzip   # Debian 用 apt
```

安卓工具从官方命令行工具装：`sdkmanager "build-tools;35.0.0" "platforms;android-34"`。只发热更新、不打包的服务器，Java 和 build-tools 可以不装，面板 dex 在别的机器上编好拷过来就行。

## 3. 放站点文件

1. 宝塔「网站」→「添加站点」，填域名，PHP 选 8.2，根目录比如 `/www/wwwroot/wzm.example.com`。
2. 「SSL」里申请 Let's Encrypt，打开「强制 HTTPS」。
3. 拉仓库，复制站点文件：

```bash
git clone https://github.com/tomato-loan/WZM-4.5.2-Offline-r22.git /opt/wzm
SITE=/www/wwwroot/wzm.example.com
cp -r /opt/wzm/server/site/. $SITE/
mkdir -p $SITE/hot/test $SITE/data/logs $SITE/data/testlog $SITE/uploads $SITE/app/storage/logs
chown -R www:www $SITE
chmod 750 $SITE/data $SITE/app
```

4. 改 `pack.txt`、`download.txt` 里的下载地址，`index.html` 里的站点名和作者信息。
5. 社区接口只接受本站来源的请求，`app/config.php` 的 `site` 要写成你的域名（下一节）。原生面板里的接口地址写在 `native-ui/src/wzm/ui/Net.java`，自建站点要改掉再编 dex。

## 4. 配置和数据库

生成三个随机值。`log_token`、`device_secret` 打进脚本，服务器和脚本必须一致；`app_key` 只在服务器用，用来加密后台保存的 SMTP 授权码。

```bash
openssl rand -hex 16    # log_token
openssl rand -hex 24    # device_secret
openssl rand -hex 32    # app_key
```

宝塔「数据库」里建库 `wzm`（utf8mb4）和同名用户，然后：

```bash
cd $SITE/app
cp /opt/wzm/server/site/app/config.example.php config.php
vi config.php                 # 填数据库、site 和上面三个值
chown www:www config.php && chmod 640 config.php

mysql -u wzm -p wzm < schema.sql
mysql -u wzm -p wzm < schema_grow.sql
php migrate.php               # 只加表和字段，重复执行没关系
php add_admin.php admin       # 建后台账号，按提示输入密码
```

打开 `https://你的域名/admin/`，登录后到「设置」填 SMTP（注册验证码、找回密码、待审核提醒都靠它）。QQ 邮箱用 smtp.qq.com、465 端口和授权码，授权码存库前用 `app_key` 加密。

`config.php` 和 `.kspass` 这类文件不要提交到任何仓库，`.gitignore` 已经排除。

## 5. 日志接口

`api/log.php` 读 `app/config.php` 里的 `log_token`，环境变量 `WZM_LOG_TOKEN` 优先。只接受 POST，校验请求头 `X-WZM-Token`；单份日志 3 MB 以内，同一台设备一天最多 300 份。

正式日志按设备分目录放在 `data/logs/<机型>_<设备ID>/`，测试包（请求头 `X-WZM-Channel: test`）放 `data/testlog/`，两边都有一份 `index.txt` 总表，最近上传的在最上面。

## 6. nginx 规则

宝塔站点的配置文件里本来就有 `include .../extension/<域名>/*.conf;`，把规则放进这个目录：

```bash
mkdir -p /www/server/panel/vhost/nginx/extension/wzm.example.com
cp /opt/wzm/server/nginx/wzm.conf /www/server/panel/vhost/nginx/extension/wzm.example.com/
sed -i 's#unix:/run/php/php8.2-fpm.sock#unix:/tmp/php-cgi-82.sock#' /www/server/panel/vhost/nginx/extension/wzm.example.com/wzm.conf
nginx -t && nginx -s reload
```

规则做的事：`data/`、`docs/`、`source/`、`app/` 一律 404；`hot/` 不缓存、不执行 PHP；`uploads/` 只当图片发，不执行脚本也不发 html、js、svg；`/api/v1/` 都交给 `index.php`，接口自己回 JSON 错误，不让站点的 404 页顶掉。

纯 nginx 参考 `server/nginx/site.conf.example`，把 `wzm.conf` 放进 `/etc/nginx/snippets/` 再 include。

## 7. 定时任务

```bash
crontab -e
```

内容照 `server/cron.example` 改路径和密钥：

| 周期 | 任务 |
|---|---|
| 每分钟 | `tools/auto_publish.sh`：`version.txt` 的「脚本版本」变大就合包发布 |
| 每 5 分钟 | `app/cron.php`：补发待审核提醒，清理没用上的图片、过期会话和验证码 |
| 每小时 | `server/jobs/fetch_sponsors.py`：B 站充电榜写进 `sponsors.json` |
| 每 10 分钟 | `server/jobs/fetch_testers.py`：`testers.txt` 里的 B 站链接转成 `testers.json` 和头像 |

宝塔用户也可以在「计划任务」里加 Shell 脚本。

## 8. 发第一个热更新

```bash
cd /opt/wzm
ANDROID_JAR=/opt/android/platforms/android-34/android.jar \
BUILD_TOOLS=/opt/android/build-tools/35.0.0 bash native-ui/build.sh
export WZM_LOG_TOKEN=上面的 log_token WZM_DEVICE_SECRET=上面的 device_secret
python3 tools/bundle.py 9001 --site https://wzm.example.com
SITE_ROOT=$SITE bash tools/publish_hot.sh dist/agent-9001.js 9001 test
curl -s https://wzm.example.com/hot/test/manifest.json
```

返回的 `sha256` 和 `sha256sum dist/agent-9001.js` 一样就算发出去了。手机内置脚本的号比 manifest 小，启动后会下载，下次启动生效。

自建站点时，安装包内置脚本和启动页里的 `SITE` 要指向你的域名，不然手机只会去访问原站。这一项只能重新打 APK 改，见 [build.md](build.md)。

## 9. 安全

线上宝塔 WAF 的设置，供参考：

| 规则 | 设置 |
|---|---|
| CC 防御 | 60 秒 120 次请求，封 2 小时 |
| 恶意请求 | 120 秒 20 次，封 24 小时 |
| 地区限制 | 只放中国大陆 |

地区限制会让用海外加速器的玩家拉不到热更新，看玩家分布自己取舍。运维时在服务器本机访问站点，免得自己被 CC 规则封掉：

```bash
curl --resolve wzm.example.com:443:127.0.0.1 https://wzm.example.com/hot/manifest.json
```

另外几条：

- root 密码、日志 token、设备密钥、数据库密码、签名密码不进仓库、文档和聊天记录。
- `k.jks` 签名文件单独离线备份。签名丢了玩家就没法覆盖安装，只能卸载重装再导数据。
- 定期清 MySQL binlog 和旧日志，复制安装包用硬链接，省磁盘。

## 10. 排查

| 现象 | 看哪里 |
|---|---|
| 手机收不到热更新 | `curl --resolve` 取 manifest，确认 build 比手机上的大；访问日志里有没有 `/hot/manifest.json` |
| 日志上传 403 | 脚本里的 token 和 `config.php` 的 `log_token` 不一样，重新合包 |
| 日志上传 413 | 日志超过 3 MB，或 nginx 的 `client_max_body_size` 太小 |
| 社区登录不了，提示来源不允许 | `config.php` 的 `site` 和实际域名不一致 |
| 面板里社区打不开 | 脚本的 `device_secret` 和服务器不一致，接口会拒绝设备签名 |
| 发验证码失败 | 后台 SMTP 没填，或授权码过期 |
| 面板文字没变 | `texts.txt` 下次启动才生效；看看是不是被 CDN 缓存了 |
| 发布脚本说 build 必须更大 | 版本号只增不减，换个更大的号 |
| 正式通道被旧号顶掉 | `version.txt` 的「脚本版本」比线上小，而 manifest 又被手工改过。把「脚本版本」改成线上的号 |
