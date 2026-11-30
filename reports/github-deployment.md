# 私有源码与完整软件在线试用

代码仓库：https://github.com/Sunnyxinrong/shiguang-memories 。仓库为私有，不上传本机配置、口令、数据库、录音、个人故事或操作截图。

GitHub 保存源码并运行 CI；Railway 运行同一个 Node 后端，后端同时提供网页与 API。电脑关闭后，只要云端服务运行，浏览器仍能访问完整软件。[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) 只能托管静态内容。

[Railway 免费方案](https://docs.railway.com/pricing/free-plan) 的额度、休眠和资源限制以账户页面为准。本次仅使用无需信用卡的免费试用，不开通付费计划。额度耗尽可能停机。

## 准备好的文件

- `railway.json`：Docker 构建、云端启动、健康检查、失败重试。
- `scripts/start-railway.mjs`：强制家庭登录与 HTTPS 域名；缺少持久化卷时拒绝启动；自动加密备份，保留最近 7 份。
- `npm run cloud:init`：私有环境变量写入本机 `.private/railway-vars.env`，家庭口令写入 `.private/cloud-login.txt`。不打印口令，不复用本机试用库登录信息。
- GitHub Actions：Windows / Linux 检查，Linux 容器部署演练。使用合成内容和临时口令。

## 第一次部署

1. 使用 Sunnyxinrong 账号登录 [Railway](https://railway.com/login)。新账号注册、条款确认、账号验证与 GitHub 授权由账号本人完成。
2. 新建项目，从私有仓库 `Sunnyxinrong/shiguang-memories` 部署。GitHub App 只授权这个仓库。
3. 添加一个持久化 Volume，挂载 `/data`，容量选择免费额度允许的规格。数据库和原声都使用这里的空间。
4. 在 Variables 导入本机 `.private/railway-vars.env`。不要发到聊天、Issues 或仓库。`RAILWAY_RUN_UID=0` 用于准备平台 root 所有卷；入口完成自己子目录的权限设置后，将应用降到 UID 1000 运行。
5. 在 Networking 生成 Railway HTTPS 域名，端口 3210。平台的 `RAILWAY_PUBLIC_DOMAIN` 用于构造严格匹配的来源地址；自定义域名另设 `PUBLIC_ORIGIN=https://完整域名`。
6. 重新部署，等待健康检查成功。网站应先显示家庭登录页，口令在本机 `.private/cloud-login.txt`。
7. 用无敏感内容测试文字、录音、回听、退出登录。重启云服务后确认数据还在，再正式试用。

新云端空间是空白的，本机数据保持原样。当前不自动迁移本机原声、故事、DeepSeek 密钥或语音凭据。需要云端 AI 时在服务端变量另行配置并授权；未配置时显示本地规则模式。

## 备份和额度

数据库：`/data/shiguang/data`。加密备份：`/data/shiguang/backups`。独立备份口令：`/data/shiguang/.backup-password`。备份和口令应另行下载到可信设备，不能只依靠同一卷。删除云服务或卷前先验证备份；取出口令与下载备份只在平台的私有控制台进行。

参考：[持久化卷与 UID](https://docs.railway.com/volumes)、[配置文件](https://docs.railway.com/config-as-code)。免费额度有限，模型 API 费用独立计费。平台若要求付款或升级，先停在该步骤，不自动订阅。
