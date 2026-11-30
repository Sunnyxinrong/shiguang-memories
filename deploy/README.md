# 拾光 · 一个家庭的小范围试用

当前交付是可部署候选版本：已经有登录、HTTPS 反代配置、独立数据卷、云端语音授权、试录核验和加密备份。没有服务器或域名时先在本机验证。它是**一个家庭共用一个空间**，家庭成员可查看全部故事、原声和试录；多个家庭必须各用独立实例与数据卷。

## 先在本机使用

需要 Node.js 24 或以上版本。项目第一次安装执行 `npm ci`。已经初始化的私有文件不要覆盖。

```sh
npm run pilot:init
npm run pilot:check
npm run start:pilot
```

初始化生成的家庭用户名和随机口令在 `.private/pilot-login.txt`，只在本机打开；不会打印到终端。访问 `http://127.0.0.1:3212` 登录。试用数据库为 `data/pilot/shiguang.sqlite`，与原来 3210 的本机体验库分开。`.env.pilot` 中的 DeepSeek 密钥默认留空，需要使用时在本机填写。上海话凭据另填 `.env.speech.local`，见 [上海话实录指南](../reports/shanghai-validation-guide.md)。

当前工作区已完成初始化；后续直接运行 `npm run start:pilot` 即可。

## 有服务器和域名之后

1. 在装有 Docker Engine 与 Compose 插件的 Linux 服务器放置代码。**不要上传旧的 `data/`、`.env`、`.private/pilot-login.txt`、测试报告或含个人信息的截图。** API 凭据通过受控方式在服务器本机配置。
2. 执行 `npm ci` 与 `npm run pilot:init` 生成该实例自己的口令；也可在可信本机初始化后，通过安全文件传输复制 `.env.pilot`、`.env.speech.local`、`.private/backup-password`。这些是私有运行配置，不放进 Git 或镜像。
3. 将 `.env.pilot` 中的 `DOMAIN` 改为自己的域名，例如 `memories.your-domain.cn`。保持域名指向服务器，开放 80/TCP、443/TCP（443/UDP 用于 HTTP/3）。应用端口 3210 **不发布到宿主机**。
4. 在 Linux 上收紧文件权限：`chmod 700 .private`，`chmod 600 .env.pilot .env.speech.local .private/backup-password`。备份容器以 UID 1000 运行，口令文件应归属 UID 1000，确保容器能只读访问；若服务器账号不是 UID 1000，管理员需调整该文件的属主或使用等价的只读 secret 挂载。
5. 先检查，再启动：

```sh
node --env-file=.env.pilot scripts/preflight.mjs --deploy
docker compose --env-file .env.pilot config --quiet
docker compose --env-file .env.pilot up -d --build
docker compose --env-file .env.pilot ps
```

Compose 会强制容器使用 `APP_MODE=pilot`、`PUBLIC_ORIGIN=https://你的DOMAIN`、`HOST=0.0.0.0`，覆盖本机测试值。Caddy 申请与续期 HTTPS 证书，并转发 WebSocket。证书需要正确 DNS 和可达的 80/443；参考 [Caddy HTTPS 指南](https://caddyserver.com/docs/quick-starts/reverse-proxy)。手机录音请使用 HTTPS。

镜像只复制列出的源码目录，不包含私有配置、数据库、备份或 node_modules。Node 24 镜像随安全维护更新，正式部署时可在完成构建验证后固定镜像 digest。`docker compose config` 可能展开秘密，**只使用 `--quiet`，不要把完整输出贴到聊天或工单**。

首次公网验收：用未登录浏览器打开故事/录音/导出接口应返回 401；登录后能录音、停止、等待最终修正、保存、退出；手机 HTTPS 麦克风正常；重启后原声仍在；执行一次备份恢复演练。只有这些在目标服务器通过后才邀请家人。

## 备份和恢复

备份用 SQLite 在线快照包含 WAL 中已提交数据，使用 AES-256-GCM 与独立口令加密；不包含 `.env` 或 API 凭据。恢复时清空旧登录会话。备份口令需离线另存，遗失后无法恢复加密备份。**应用运行中的数据库和录音本身不做字段加密**，服务器管理员可读取；访问限制与备份加密不能替代服务器账户安全。

本机：

```sh
npm run backup
node --env-file=.env.pilot scripts/backup.mjs restore backups/某份.sgbak data/restored-family
```

恢复目标必须是尚不存在的新目录，程序拒绝覆盖已有库。先停止试用服务并复核恢复结果，再将 `.env.pilot` 的 `DATA_DIR` 改到新目录后重启。不要直接复制正在使用的 `.sqlite` 文件而忽略 WAL。

容器内每日备份在 `family-backups` 数据卷，保留最近 7 份。第一份在启动约 30 秒后执行。手动生成额外备份：

```sh
docker compose --env-file .env.pilot exec backup node scripts/backup.mjs
docker compose --env-file .env.pilot exec backup ls /app/backups
docker compose --env-file .env.pilot cp backup:/app/backups/某份.sgbak ./某份.sgbak
```

复制出服务器以防整机故障。恢复到新命名卷的操作应由管理员在停服维护窗口进行；先用上述本机命令验证备份，再导入新卷并修改 Compose 挂载，保留旧卷到确认完成。`docker compose down` 不删除数据卷；**不要执行 `down -v`**。原声会增长，占用空间由服务端磁盘决定，应观察磁盘和备份作业日志。

## 授权与限制

- 登录采用 scrypt 散列、8 小时会话、HttpOnly / SameSite Cookie；公网 Cookie 为 Secure，修改口令散列并重启会撤销旧会话。
- 同源与 CSRF 双重检查；不信任客户端提供的转发来源。登录失败达到 5 次会暂时限制 15 分钟。通过反代时按连接来源限速，家庭共用这一上限。
- 同时最多 2 路语音、2 个文字整理任务；单次录音 5 分钟。并发是保护成本的上限，不是收费预算或账户账单限制。
- 语音、文字大模型分别授权；关闭语音授权后不接受新语音会话，已开始的一段会持续到结束或断开。关闭问答不会自动关闭转写。
- “不纳入故事书”只控制成书与导出。整个家庭仍可在长廊查看它；如果需要对家庭成员分别保密，需要另做独立账户与权限。
- 未关联到故事或核验记录的转写及音频，保留 24 小时后按小时清理。已保存故事、核验原声由使用者主动删除。备份保留的是历史快照，删除当前数据不会追溯修改旧备份；7 份轮换后旧内容才会随备份过期。
- 当前没有找回密码、跨家庭权限、付费系统和公网运维监控。适合受邀请的少量家庭成员试用，不应作为公开注册平台。

## 本次验证范围

不需要语音密钥即可重复执行工程验证：

```sh
npm run check
npm test
npm run test:deploy:config
```

Docker 引擎就绪后，执行 `npm run test:deploy` 会构建真实部署镜像，在 `127.0.0.1:13443` 建立临时 HTTPS 服务，验证家庭登录、CSRF、原声读写、重启持久化、只读应用目录、未授权 WSS 拦截和容器备份恢复。测试使用随机临时口令、合成数据、独立数据卷，不读取真实模型凭据；本地 CA 只用于本次测试客户端，不安装到操作系统。结束后仅清理本次随机测试项目和临时文件，状态报告为 `reports/deployment-smoke-latest.json`。语音识别准确率不在这项测试范围内。

自动化覆盖登录、权限、CSRF、WebSocket、最终修正、原声证据、CER、加密备份与恢复；记录在 [交付验证报告](../reports/pilot-validation-2026-10-17.md)。本机 Docker 客户端可校验 Compose 配置，Docker 守护进程未运行，尚未执行镜像构建与容器启动。因此公网证书、容器权限与手机真机录音需要在部署环境验收。
