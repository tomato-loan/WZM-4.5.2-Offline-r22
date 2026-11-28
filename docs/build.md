# 构建

## 环境

Python 3.8+、Node.js 18+。编面板 dex 和打 APK 另外要 Java 17、zip、unzip，以及 Android build-tools（d8、zipalign、apksigner、aapt2）和 android-34.jar。启动器还要 zip4j 2.11.5 的 jar。

| 变量 | 用途 |
|---|---|
| `ANDROID_JAR` | android-34.jar |
| `BUILD_TOOLS` | build-tools 目录，默认 `$ANDROID_HOME/build-tools/35.0.0` |
| `WZM_LOG_TOKEN` `WZM_DEVICE_SECRET` | 和服务器 `app/config.php` 一致 |
| `WZM_SITE` | 站点地址，默认 `https://wzm.tomato.loan` |

## 1. 面板 dex

```bash
ANDROID_JAR=/path/android-34.jar bash native-ui/build.sh
```

javac 开全部警告，再用 d8 转成 `native-ui/out/classes.dex`，最后打印 sha256。合包时会自动读这个文件。

## 2. 合包

```bash
export WZM_LOG_TOKEN=xxxx WZM_DEVICE_SECRET=xxxx
python3 tools/bundle.py <build> [--site https://你的域名] [--version r22] [-o out.js] [--dex 别的.dex]
```

`bundle.py` 按 `agent/modules.txt` 拼源码，然后替换：`var BUILD`、`var VERSION`、站点地址、日志 token、设备密钥、面板 dex 和它的 sha256、悬浮球默认图（`agent/assets/ball.jpg`）。少一个密钥或者找不到 dex 就拒绝输出，免得占位符发到线上。

拿线上 2556 核对过：同样的密钥，加上 `native-ui/build.sh` 现编的 dex（sha256 `c3575755…c418e`，和线上一致），合出来的文件和服务器上的 `agent-2556.js` 行数相同，只有 115 行注释不一样，就是翻成英文的那些，其余逐字节相同。

## 3. 发版前检查

```bash
bash checks/run.sh dist/agent-2557.js 上一个正式版.js 2557 [新增静态钩子数]
```

四道都过才能发，见 [testing.md](testing.md)。

## 4. 生成 libgadget.script.so

```bash
python3 tools/pack.py pack dist/agent-2557.js loader/loader.js libgadget.script.so 2557 prod
python3 tools/pack.py unpack libgadget.script.so check.js       # 反过来取出 agent 核对
```

第四个参数是内置版本号，热更新只下载比它大的。第五个参数 `prod` 或 `test`，决定热更新目录（`wzm_hot` / `wzm_hot_test`）、`WZM_APK`（`r22` / `r22t`）和要读的 manifest。

用线上 `WZM_4.5.2_r22_2547.apk` 里的文件核对过：pack 出来的结果只差加载器里一行翻译过的注释，unpack 取出的 agent 和 `agent-2547.js` 完全一样。

## 5. 打 APK

```bash
BASE_APK=/path/WZM离线版_4.5.2.22729281_r21.apk \
KEYSTORE=/path/k.jks KS_PASS_FILE=/path/.kspass KS_ALIAS=wzm \
ANDROID_JAR=/path/android-34.jar ZIP4J_JAR=/path/zip4j-2.11.5.jar \
WZM_7723_SIGN_KEY=xxxx WZM_7723_AES_KEY=xxxx \
bash tools/build_apk.sh prod dist/agent-2557.js 2557
```

步骤：

1. 编启动器（`launcher/src`，连同 zip4j 转成一个 dex，超过一个就报错），放成 `classes2.dex`。7723 资源接口的两个密钥只在编译时填进临时副本，源码里是占位符。
2. `pack.py` 生成 `libgadget.script.so`。
3. 从底包取 `AndroidManifest.xml`，`mf_ui.py` 只给启动器 activity 加 `android:process=":ui"`。
4. 放进启动页网页和 `channel.json`（测试包会带上服务器启动页地址，方便随时改）。
5. 删掉旧签名和 `assets/bsk`，16 KB 对齐，v2 + v3 重签，不加 v1。
6. 核对签名、对齐、manifest 差异、`resources.arsc`。

注意：

- 签名必须和玩家装着的一样，否则没法覆盖安装。测试包和正式包同一个签名，可以互相覆盖。
- `libgame.so` 里的偏移只对 4.5.2（22729281）有效，别换底包。
- 日常改动都走热更新，安装包很少重打。
