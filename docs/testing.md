# 测试

## 回归测试

```bash
bash tests/run.sh
```

不需要安卓工具，也不需要真实密钥。合包用的是一个假 dex，没装 PHP 的机器会跳过 PHP 相关两项。

| 项 | 查什么 |
|---|---|
| bundle + syntax | 模块齐全、不重复；合包后占位符都填上、`node --check` 通过；缺密钥或缺 dex 时拒绝输出 |
| agent load smoke | 所有 Frida 接口换成桩，跑一遍脚本顶层和前 200 个定时器，抓 ReferenceError |
| loader | 内置、热更新、坏脚本回落、启动计数、截断文件、调试覆盖，以及 `:ui` 进程不加载 |
| pack roundtrip | 正式、测试两种打包，再拆开逐字节比对 |
| manifest patch | 二进制 manifest 字符串池读写往返 |
| publish_hot | 同号、低号、BUILD 不一致、占位符、号段不对都拒绝；紧凑格式的 manifest 也能挡住低号 |
| texts.txt | 每行 `英文=中文`，没有重复键，占位符对得上 |
| site files | 首页标签闭合、引用的文件都在、源码区块指向 r22 |
| web js syntax | 社区、后台、公共库、启动页的 js |
| php syntax | `php -l` 过一遍 `server/site` |
| log.php | 起一个 `php -S` 实际上传：405、403、400、413、200，同设备进同一个目录 |
| no secrets | 没有写死的 token、密码、服务器 IP、私钥、签名文件、apk、so、dex |

## 发版前四道检查

```bash
bash checks/run.sh <新脚本> <上一个正式版> <号> [新增静态钩子数]
```

| 检查 | 干什么 |
|---|---|
| `lint.sh` | `node --check` 加 eslint 的 no-undef，用到没定义的名字就失败 |
| `loadtest.js` | 桩掉 Frida 接口，跑脚本顶层，加载时抛错就失败 |
| `tboot.js` | 和上一个正式版比：BUILD 对、语法过、静态钩子数量没偷偷变、TCP 统计只读、启动等待有上限、重启逻辑没动、Lua 只含 ASCII、没有占位符、面板 dex 和 sha256 对得上 |
| `hostcheck.js` | 主机脚本模板展开后还能编译（9066 就栽在这） |

第一次跑 `lint.sh` 会在 `checks/` 下装 eslint 8.57.1。新版本确实多挂了静态钩子，第四个参数写上多了几个，不写就按 0 算。
