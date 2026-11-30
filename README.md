# 拾光 · 今天说一句，慢慢留下一生

适合老人自己打开就能说的日常口述记忆应用。无需先开启“写回忆录项目”：每天说几句话，慢慢整理出自己的故事。含网页、Node.js 后端与 SQLite 数据库。

![复古黄色的拾光院落插画](public/assets/retro-afternoon.webp)

## 已实现

- 日常录音、浏览器实时字幕、可开关的 AI 追问与朗读；转写失败仍可保留原声。
- 自动提取明确年份、年代与人物称呼，新补讲的故事按发生时间归位。
- 原始文字、原声与 AI 草稿独立保存，校对不会覆盖原始证据。
- “不纳入故事书”控制成书、导出、打印和分镜脚本；家庭内仍能查看原记录。
- 故事书、Markdown 导出、打印为 PDF、影像制作脚本；尚不包含动画视频渲染。
- 单家庭登录、会话过期、同源与 CSRF 检查、HTTPS 部署、加密备份与恢复。
- 上海话语音服务通道与实录核验页，支持原声、人工标注、字符错误率和关键词核验；效果仍需实录验收。

## 本机运行

需要 Node.js 24 或以上版本：

```sh
npm ci
npm start
```

打开 http://127.0.0.1:3210 。Windows 也可双击 `启动拾光.cmd`。本机地址只有在后端进程运行时才可访问；关闭启动窗口或重启电脑后需重新启动。

没有 API Key 也能保存原声、输入文字、使用本地规则整理、时间线、校对、故事书与导出。界面显示“本地整理模式”，本地规则不代表大模型的语义理解。

## 电脑关闭后仍可使用

GitHub 私有仓库用于保存源码与运行检查；GitHub Pages 是静态托管，不能运行本项目后端。

已提供 `railway.json` 和专用云端启动入口，使用 HTTPS、家庭登录与持久化 Volume。首次部署是新的空白家庭空间，不会自动上传本机录音、故事或密钥。

见 **[GitHub 与 Railway 部署步骤](reports/github-deployment.md)**。准备代码不等于网站已经上线；需完成托管账号登录、持久化卷、域名配置及实际验收。

自有服务器见 [Docker / Caddy 与备份指南](deploy/README.md)。本机受保护家庭试用：

```sh
npm run pilot:init
npm run start:pilot
```

默认地址 http://127.0.0.1:3212 ，口令仅写入本机 `.private/pilot-login.txt`。已有私有配置不要重复覆盖。

## 模型与语音

复制 `.env.example` 为本机 `.env`，填写所需服务配置。DeepSeek 共用配置用于文字提取、问答与写作，也可独立配置各用途 Provider。密钥由服务端持有，不进入前端或 Git。

上海话凭据独立于 DeepSeek，在私有 `.env.speech.local` 或托管平台的服务端变量配置。文字与语音分别授权。见 [上海话实录与评估规范](reports/shanghai-validation-guide.md)。

## 验证

```sh
npm run check
npm test
npm run check:release
npm run benchmark
```

Docker 就绪时，`npm run test:deploy` 使用独立数据、临时口令和本地 HTTPS 证书检查镜像、登录、原声、重启持久化与备份恢复，再清理本次测试资源。GitHub Actions 在 Windows / Linux 运行测试，并在 Linux 运行容器演练。

`tests/holdout.json` 与 [基准报告](reports/benchmark.json) 是开发者编写的合成回归数据，**不是老人访谈、独立实录或上海话识别准确率**。真实评估须获讲述者同意，并按说话人划分调试与留出集。

## 数据边界

一个实例由同一家人共用，家庭成员可查看所有故事和录音；不同家庭使用独立实例。当前没有公开注册或跨家庭权限。

`.env*`、`.private/`、数据库、录音、本机截图、运行报告与备份受 Git 忽略。Docker 仅复制列出的源码。运行中的数据库由服务器账户保护；加密备份不代表数据库本身已加密，历史备份按保留规则轮换。

## 结构

```text
public/      网页、适老化界面、录音与实时语音
server/      HTTP / WebSocket API、登录、数据库、独立 Provider
scripts/     检查、评估、启动、备份恢复
tests/       合成测试与隔离部署验证
deploy/      服务器部署与 Caddy 配置
railway.json 云端部署配置
```

视觉为“旧日午后”复古黄色主题，内置生成的银杏院落与静物插画，见 [设计记录](reports/retro-design.md)。项目为独立实现。