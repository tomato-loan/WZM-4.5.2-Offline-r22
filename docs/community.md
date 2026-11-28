# 社区后端

网页社区（`/community/`）、管理后台（`/admin/`）和游戏里的原生面板用同一套接口和账号。后端是不带框架的 PHP，入口 `server/site/api/v1/index.php`，代码在 `server/site/app/`。

## 文件

| 路径 | 内容 |
|---|---|
| `app/bootstrap.php` | 配置、数据库、Redis、限流、加密存储、公共函数 |
| `app/routes/community.php` | 账号、帖子、评论、关注、信件、举报、翻译 |
| `app/routes/grow.php` | 等级、积分、签到、贴纸 |
| `app/routes/admin.php` | 后台：用户、内容、审核、反馈日志、机型表、公告、设置、官网文件 |
| `app/lib/Auth.php` | 登录会话、游戏内设备签名、后台会话 |
| `app/lib/Feed.php` | 帖子和评论的输出、屏蔽、信件、图片归属检查 |
| `app/lib/Grow.php` `Sticker.php` | 经验积分账本、贴纸包解析 |
| `app/lib/Img.php` | 上传图片统一转 WebP，去 EXIF，转正方向 |
| `app/lib/Captcha.php` | 滑块拼图，服务器出图、存答案 |
| `app/lib/Models.php` | 机型显示名（MobileModels 对照表 + 芯片表 + 后台手补） |
| `app/lib/SiteFiles.php` | 后台改 `pack.txt`、`download.txt` 等文件，格式和注释保留 |
| `app/lib/Mailer.php` `ReviewMail.php` | SMTP 发信，待审核提醒合并发送 |
| `app/lib/Translate.php` | 谷歌翻译，按原文哈希缓存 |
| `app/schema.sql` `schema_grow.sql` | 建表，`migrate.php` 再补 5 张，一共 26 张，和线上库一致 |
| `app/migrate.php` | 升级旧库，只加不删，可以重复跑 |
| `app/add_admin.php` | 命令行建后台账号 |
| `app/cron.php` | 每 5 分钟的清理和补发 |

## 账号和设备

- 注册要邮箱验证码，发验证码前先过滑块拼图。
- 密码 8 到 64 位，字母数字都要有，`password_hash` 存。同一 IP 登录失败太多次会被 Redis 计数挡 30 分钟。
- 登录返回一个随机 token，库里只存它的 sha256。
- 游戏里的请求额外带设备签名：`HMAC-SHA256(did|model|ts, device_secret)`，脚本和服务器用同一个 `device_secret`。帖子里显示的机型就从这里来。

## 内容

- 帖子类型：`post` 普通帖、`bug` 反馈、`config` 画质配置、`keymap` 键位、`gun` 枪械。后三种可以一键套用，套用数每个账号只算一次。
- 反馈可以附带本次日志：面板打包上传到 `api/log.php`，把日志编号交给接口，后台直接看解压后的正文。
- 发帖和评论最多 6 张图。图片先单独上传，引用时检查必须是本人刚传、还没用过的。
- 审核可以在后台打开，审核中的帖子只有作者自己看得到。
- 枪械帖只收白名单字段，ID 一律转整数，套用时脚本只改这些字段，套用前把原来那把存进 `wzm_gun_undo.json`，可以撤销。

## 等级和积分

- 经验只在服务器算。同一件事 `(人, 事件, ref)` 有唯一键，只记一次；有每日上限的事件超过就不记。
- 后台删帖删评论会把对应经验扣回，等级可能降，积分不收回。
- 积分只能靠签到、升级、后台发放获得，花在贴纸上。余额不够直接报错，不会扣成负数。
- 规则存在 `settings.grow`，后台「等级积分」里改。

## 贴纸

- 后台「贴纸商城」上传 zip，服务器逐张重新编码成带透明的 WebP，存到 `uploads/sticker/{id}.webp` 和缩略图 `{id}_s.webp`。zip 不落盘解压，非法文件名和非图片会被跳过。
- 正文里存短码 `[s:id]`，网页和面板都按 id 拼图片地址。只能用自己拥有的包，单条数量有上限。
- 预装包人人都有；移除只是从表情面板里拿掉，不退积分。

## 接口一览

所有接口在 `/api/v1` 下，返回 JSON。写操作检查 `Origin`，必须是 `config.php` 里的 `site`。

| 分组 | 路径 |
|---|---|
| 公告 | `GET /notice/latest` `GET /notices` |
| 验证 | `POST /captcha` `POST /captcha/verify` `POST /auth/email-code` |
| 账号 | `POST /auth/register` `/auth/login` `/auth/reset` `/auth/logout` |
| 我的 | `GET /me` `POST /me/profile` `/me/prefs` `/me/password` `/me/avatar`，`GET /me/blocks` `/me/following` `/me/favorites` `/me/letters` `/me/unread`，`POST /me/letters/read` |
| 用户 | `GET /users/{id}` `/users/{id}/posts`，`POST /users/{id}/follow` `/users/{id}/block` |
| 帖子 | `GET /posts` `/search` `/posts/{id}`，`POST /posts` `/uploads` `/posts/{id}/like` `/fav` `/apply` `/translate`，`DELETE /posts/{id}` |
| 评论 | `GET /posts/{id}/comments` `/comments/{id}/replies`，`POST /posts/{id}/comments` `/comments/{id}/like` `/translate`，`DELETE /comments/{id}` |
| 其他 | `POST /reports` `POST /translate` |
| 等级 | `GET /grow/me` `/grow/levels` `/grow/points` `/grow/exp`，`POST /grow/sign` |
| 贴纸 | `GET /stickers/mine` `/stickers/shop` `/stickers/packs/{id}`，`POST /stickers/packs/{id}/get` `/remove` |
| 后台 | `/admin/*`：登录、统计、用户、帖子评论、审核、举报、反馈、机型表、公告、设置、官网文件、面板文字、等级积分、贴纸 |

## 前端

| 路径 | 内容 |
|---|---|
| `community/` | 网页社区，手机和电脑都用左侧导航栏 |
| `admin/` | 管理后台，电脑常驻侧栏，手机做成抽屉 |
| `assets/ui/` | 两边共用：请求、Toast、对话框、拼图、按钮防连点 |

往节点里填内容统一用 `WZM.fill` / `WZM.put`，不要直接用原生 `append`，它会把 `null` 写成字面上的 "null"。
