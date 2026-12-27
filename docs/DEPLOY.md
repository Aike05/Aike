# Aike · 公网云部署指南

> 目标：让任何人在任何时间、任何地点，用任何联网设备通过 **HTTPS 稳定访问 Aike**，而不是依赖一台开着机的个人电脑或临时的内网穿透地址。

## 1. 部署架构

```
任意设备 ──HTTPS 443──▶ Caddy（自动申请/续期 TLS 证书，gzip/zstd 压缩）
                              │  Docker 内网，不直接暴露 8787
                              ▼
                      Node 24 · Aike 服务（:8787）
                              │  原子写入
                              ▼
                     持久卷 /data
                      ├─ store.json       用户、会话、计划、打卡
                      └─ backups/         带时间戳的 JSON 快照（默认保留 14 份）
```

- **一个容器跑应用，一个 Caddy 容器负责 HTTPS**：`docker-compose.yml` 已配好自动重启、健康检查、日志上限、非 root 运行与持久卷。
- **数据不放在镜像里**：`/data` 是 Docker 命名卷 `aike_data`。重新部署、重启容器、更新镜像都不会清除用户数据。
- **公网安全**：HTTPS 下 Cookie 自动带 `Secure; HttpOnly; SameSite=Lax`；已添加 HSTS、CSP、Permissions-Policy；反向代理后通过 `TRUST_PROXY=1` 让登录限流识别真实访客 IP。
- **备份**：应用进程默认每 24 小时自动把数据写成带时间戳的快照到 `/data/backups`（保留 14 份），同时提供手动备份与先保全后恢复的恢复脚本。

## 2. 上线前需要准备

| 需要项 | 说明 |
| --- | --- |
| 一台公网云服务器（推荐） | 任意云厂商（阿里云、腾讯云、华为云、AWS Lightsail、Oracle Cloud 等）的 Linux x64 实例；1 vCPU / 1 GB 内存 / 20 GB 磁盘足够当前规模；Ubuntu 22.04/24.04 或 Debian 12。 |
| 公网 IPv4 与安全组 | 放行入站 TCP 22、80、443（UDP 443 可选，HTTP/3 用）。不要在公网安全组放行 8787。 |
| 一个指向该 IP 的域名（推荐） | 例如 `aike.example.com`，添加 A 记录。Caddy 会通过 Let's Encrypt / ZeroSSL 自动签发并续期证书。暂无域名时可以用 `<公网IP横线连接>.sslip.io`（如 `203-0-113-10.sslip.io`）临时获得可信 HTTPS；长期仍建议自己的域名。 |
| 云服务器访问方式 | SSH 密钥或密码、公网 IP、用户名；或云平台网页终端。也可以使用有持久卷的容器 PaaS（见第 4 节）。 |

> 本机需要 `docker compose` 才能本地重建镜像；本仓库的 GitHub Actions 会自动在云端构建并推送镜像到 `ghcr.io/aike05/aike:latest`，所以服务器上只需要 Docker，不需要 Node 或构建工具。

## 3. 推荐方案：云服务器 + Docker Compose + Caddy 自动 HTTPS

### 3.1 安装 Docker（以 Ubuntu/Debian 为例）

```bash
ssh root@<你的服务器公网IP>
apt-get update && apt-get install -y git curl ca-certificates
curl -fsSL https://get.docker.com | sh
systemctl enable --now docker
docker compose version   # 需要 Compose v2
```

其他系统请按 Docker 官方文档安装 Docker Engine 与 Compose v2。

### 3.2 拉取代码并配置

```bash
git clone https://github.com/Aike05/Aike.git /opt/aike
cd /opt/aike
cp .env.example .env
```

编辑 `.env`（只被 Docker Compose 读取用于变量替换，不会进入镜像，也已被 .gitignore 排除）：

```dotenv
# 必填：已经解析到服务器公网 IP 的域名；暂无域名时用 <IP横线>.sslip.io
AIKE_SITE_ADDRESS=aike.example.com
# 可选：使用 GitHub Actions 预构建的公开镜像；如无法拉取则执行 docker compose up -d --build --wait
AIKE_IMAGE=ghcr.io/aike05/aike:latest
# 可选：备份周期（小时）与保留份数
BACKUP_INTERVAL_HOURS=24
BACKUP_KEEP=14
```

### 3.3 启动

```bash
docker compose pull app
docker compose up -d --wait
docker compose ps
```

- 首次启动 Caddy 会在 80/443 端口上申请 TLS 证书；请确认域名 A 记录已经生效、云安全组/本机防火墙已放行 80 和 443。证书申请通常 10–60 秒；失败时看 `docker compose logs --tail=100 caddy`，排除 DNS/防火墙后 `docker compose restart caddy`。
- 若 `docker compose pull app` 拉取失败（例如镜像尚未公开），用源码在本机构建：`docker compose up -d --build --wait`。
- 服务启动后访问 `https://<AIKE_SITE_ADDRESS>`，API 健康检查为 `https://<AIKE_SITE_ADDRESS>/api/health`（应返回 `{"ok":true,...}`）。

### 3.4 必备环境变量

| 变量 | 生产值 | 说明 |
| --- | --- | --- |
| `AIKE_SITE_ADDRESS` | 你的域名 | 仅 Compose 用；传给 Caddy 作为 HTTPS 站点地址。默认 `localhost` 只用于本地测试，公网必须设置。 |
| `AIKE_IMAGE` | `ghcr.io/aike05/aike:latest` | 仅 Compose 用；应用镜像。 |
| `COOKIE_SECURE` | `1` | 镜像/Compose 已内置。为会话 Cookie 加 Secure，必须在 HTTPS 下使用。 |
| `TRUST_PROXY` | `1` | 信任一层反向代理，让 `req.ip` 与 HTTPS 判断读取 Caddy 的转发头；不要直连暴露 8787。 |
| `DATA_FILE` | `/data/store.json` | 数据文件位于持久卷内。 |
| `BACKUP_INTERVAL_HOURS` | `24` | 自动快照间隔小时；设为 `0` 关闭。 |
| `BACKUP_KEEP` | `14` | 保留快照份数（按文件名时间排序，保留最新 N 份）。 |
| `PORT` | `8787` | 容器内部端口，仅 Docker 网络可见。 |

## 4. 其他容器平台 / PaaS 备选（含无卷 Bucket 模式）

任何支持 **Dockerfile / 预构建镜像 + 持续运行 + 自定义健康检查** 的平台都可以运行 Aike。数据持久化有两种模式：

**模式 A：挂载持久卷到 `/data`（VPS、Railway Hobby 等）**
1. 使用 GitHub 仓库 `Aike05/Aike` 或镜像 `ghcr.io/aike05/aike:latest` 创建服务；
2. 挂载持久卷到 `/data`；
3. 设置 `DATA_FILE=/data/store.json`、`COOKIE_SECURE=1`、`TRUST_PROXY=1`、`BACKUP_INTERVAL_HOURS=24`、`BACKUP_KEEP=14`；
4. 健康检查 `/api/health`，容器端口 `8787`，由平台终止 HTTPS。

**模式 B：无卷时使用 S3 兼容 Bucket（当前 Railway Free 实际采用）**
- 设置 `AIKE_S3_BUCKET`、`AIKE_S3_ENDPOINT`、`AIKE_S3_REGION`、`AIKE_S3_ACCESS_KEY_ID`、`AIKE_S3_SECRET_ACCESS_KEY`、`AIKE_S3_URL_STYLE`（Railway Bucket 的 `railway bucket credentials --json` 可直接给出 accessKeyId / secretAccessKey / bucketName / endpoint / region / urlStyle）。
- 应用启动时在监听前先从 Bucket 读取 `store.json`；之后每次本地原子事务写完成后把同一份 JSON 顺序 PUT 回 Bucket；定时快照同时上传到 `backups/store-*.json`。未配置 `AIKE_S3_*` 时完全沿用本地/卷模式，不影响测试。
- 免费实例可能空闲休眠，首次访问需要几秒到十几秒唤醒；Bucket 中数据仍在。不同平台免费卷/存储/休眠/出网额度不同，以平台当前页面为准。

> Cloudflare Workers/Pages 等边缘平台不能直接运行本项目的 Node 运行时，需另行改写为 D1/KV 等架构；本指南不将其视为即开即用方案。

## 5. 运维手册

### 状态与日志

```bash
cd /opt/aike
docker compose ps
docker compose logs --tail=100 app caddy
```

### 更新版本

```bash
cd /opt/aike
git pull --ff-only
docker compose pull app
docker compose up -d --wait
```

使用本地构建时：`docker compose up -d --build --wait`。`aike_data` 与 Caddy 证书卷会保留；不要执行 `docker compose down -v`。

### 备份与恢复

自动快照位于持久卷 `/data/backups`，每次启动 60 秒后做一次启动检查点，之后每 `BACKUP_INTERVAL_HOURS` 小时一次。建议同时做云硬盘快照或定期把 `/data/backups` 下载到异地。

```bash
# 立即手动备份
docker compose exec app node scripts/backup.mjs

# 查看 / 下载快照
docker compose exec app ls -lh /data/backups
docker compose cp app:/data/backups/store-<时间>.json ./aike-backup.json

# 恢复（停止应用 → 校验并恢复 → 启动；恢复前会先把当前数据另存为安全快照）
docker compose stop app
docker compose run --rm --no-deps app node scripts/restore.mjs /data/backups/store-<时间>.json
docker compose up -d --wait
```

也可以用 `docker compose exec app node scripts/backup.mjs` 设置宿主机 cron 做额外副本。数据文件是单文件 JSON，脚本会拒绝无效 JSON，不会拿脏数据覆盖好快照。

### 安全与容量

- 不要把 `app` 的 8787 端口直接映射到公网；对外只暴露 Caddy 的 80/443。`TRUST_PROXY=1` 只在确认前面恰有一层受信代理时使用。
- 登录失败限流为内存 Map（10 分钟内同一 IP+邮箱 10 次失败）；进程重启后清零。当前规模够用，多实例高并发需要外部限流/数据库。
- 单个 JSON 存储适合个人、朋友和小规模使用；请保留备份。用户数据存于云服务器所在地，按当地法规与用户知情同意处理。
- HTTPS 证书由 Caddy 自动续期；Caddy 的数据在 `caddy_data` 卷中。
- Docker 日志已限制为单容器 `10m × 3`。

## 6. 上线验收清单

- [ ] `curl -fsS https://<域名>/api/health` 返回 `ok: true`，HTTP 自动跳转 HTTPS；
- [ ] 响应包含 `Strict-Transport-Security`、`Content-Security-Policy`、`X-Content-Type-Options: nosniff`；
- [ ] 在桌面 Chrome 注册一个新账号 → 创建计划 → 打卡 → 刷新仍在；
- [ ] 用另一台设备（如手机关闭 Wi‑Fi、使用蜂窝网络）打开同一网址登录同一账号，数据一致；
- [ ] 连续访问「课表」/「成长」/「节奏」、安装 PWA、退出再登录正常；
- [ ] `docker compose restart app` 后账号与数据仍在；
- [ ] 手动备份与恢复演练成功，`docker compose logs` 无 error。

## 7. 构建与自动化

- `Dockerfile`：Node 24 多阶段构建；运行用户 `node`；带 `HEALTHCHECK`。
- `docker-compose.yml`：`app` + `caddy`，命名卷 `aike_data` / `caddy_data` / `caddy_config`。
- `deploy/Caddyfile`：自动 HTTPS、HTTP→HTTPS、压缩、去 Server 头、访问日志。
- `.github/workflows/docker.yml`：每次 push 到 `main` 自动构建并推送 `ghcr.io/aike05/aike:latest`；不需要在服务器上安装 Node/pnpm。
- 本地预检：`node --test tests/api.test.mjs tests/deploy.test.mjs`、`node tests/e2e.mjs`、`docker compose config`、`docker compose up -d --build --wait`。

### 已验证的交付物（2026-12-27）

- **GitHub Actions 成功**：[run #52116859670](https://github.com/Aike05/Aike/actions/runs/52116859670) 完成了 Compose / Caddyfile 校验、Docker 多阶段构建与 GHCR 推送，并用 Compose + Caddy 启动了正式镜像做冒烟测试（`/api/health`、首页包含 Aike、CSP 响应头）。
- **公开镜像**：`ghcr.io/aike05/aike:latest` 已发布，匿名 registry manifest 请求返回 200，可直接被云服务器或容器平台拉取。
- **本地 HTTPS 反代冒烟**：Node HTTPS 测试代理 → Aike 生产进程验证了 Secure Cookie、重启进程后登录与计划仍在、`TRUST_PROXY=1` 下按真实客户端 IP 隔离登录限流；恢复与备份脚本也已通过 3 项自动化测试。
- **正式上线**：Railway Free（新加坡）服务已上线，入口 **https://aike-production.up.railway.app**；持久化为 Railway Bucket 模式，重启后数据恢复已实测（详见第 8 节）。


## 8. Railway 正式部署记录（2026-12-27 已上线）

### 在线地址与资源

- **正式地址：https://aike-production.up.railway.app**
- **平台**：Railway **Free 计划**，workspace `aike05's Projects`（项目 `selfless-connection` 内新增服务 `aike`；旧 `web` / `MySQL` / `mysql-volume` 保留原样、未删除、未修改）
- **区域**：Singapore — `asia-southeast1-eqsg3a`
- **镜像**：`ghcr.io/aike05/aike:latest`（GitHub Actions 从提交 `5c6b5e7` 构建，已包含 S3 Bucket 持久化）
- **服务配置**：`targetPort=8787`、健康检查 `/api/health`（timeout 60s）、`restartPolicyType=ON_FAILURE`、`sleepApplication=true`（Free 计划强制）、1 个副本
- **归属**：域名 `aike-production.up.railway.app` 由服务的 service domain 自动生成；Free 计划无自定义域名额度，因此不绑定自定义域名。

### 为什么用 Bucket 而非卷

Railway Free 限制：**1 个项目、每项目最多 3 个服务、1 个 0.5GB 卷（每项目最多 1 个）、0.5GB 内存、1 vCPU**。已有项目恰好占用唯一项目名额，且旧 `mysql-volume` 占用唯一卷名额。为避免删除用户旧项目，Aike 作为第三个服务加入，并用 Free 计划同样包含的 **1 个 Railway Bucket（10GB，S3 兼容）** 保存数据，不占卷额度。

- 本次创建：`railway bucket create aike-data --region sin --json`（bucket id `476b0c94-c722-456b-8897-9683e583ef03`；S3 endpoint `https://t3.storageapi.dev`；urlStyle `virtual-host`）。
- Bucket 凭据只保存在 Railway 服务变量和本机被 gitignore 的 `qa-artifacts/deploy/` 中，**未写入仓库**。变量名：`AIKE_S3_BUCKET`、`AIKE_S3_ENDPOINT`、`AIKE_S3_REGION`、`AIKE_S3_ACCESS_KEY_ID`、`AIKE_S3_SECRET_ACCESS_KEY`、`AIKE_S3_URL_STYLE`；另设 `NODE_ENV=production`、`PORT=8787`、`DATA_FILE=/data/store.json`、`COOKIE_SECURE=1`、`TRUST_PROXY=1`、`BACKUP_INTERVAL_HOURS=24`、`BACKUP_KEEP=14`。
- 对象：`store.json`（当前数据）、`backups/store-*.json`（启动 60 秒后首个检查点，之后每日；保留 `BACKUP_KEEP` 份）。
- 启动恢复：`node server/index.mjs` 在 `createApp()` 前 `hydrateStoreFromS3(dataFile)`；每次 `Store.transaction` 本地原子写后调用 `createS3Writer().schedule()` 顺序写回 S3；收到 SIGTERM 时 `server.close` 后 `flush()` 上传队列。未设置 `AIKE_S3_*` 时完全关闭。

### 实际验收证据

- 部署 `35d45571-183b-4dd8-9057-bca135832655` 状态 `SUCCESS`；`https://aike-production.up.railway.app/api/health` 返回 200；首页 HTTP 200 且带 `Content-Security-Policy`、`Strict-Transport-Security`、`Permissions-Policy`、`X-Content-Type-Options: nosniff` 等。
- 公网 Chrome（1440×1000 桌面 / 390×844 手机）：Aike 官网标题与品牌图加载、演示登录、今日页、课表（6 行 × 7 天，18 个块、6 个标签）、PWA Service Worker 全部正常；0 页面报错；无横向溢出；Session Cookie 为 `Secure; HttpOnly; SameSite=Lax`。
- **重启持久化**：首次启动日志显示「从 Railway Bucket 恢复数据（31254 字节）」；重新触发部署（deployment `c8b83164-8495-4c90-8a7c-a1eadf4b4168`，`SUCCESS`）后日志显示「从 Railway Bucket 恢复数据（93576 字节）」，旧 demo 会话请求 `/api/state` 仍返回同一账号、3 个计划、XP 1215。Bucket 同时存在 `store.json` 与启动快照 `backups/store-2026-12-27T14-42-21-915Z.json`。
- 旧服务仍在且未产生新部署（仅历史 3 次失败部署）；Aike 服务部署成功。

### 日常操作

- **更新代码后重新发布**：push 到 `main` → 等 GitHub Actions 成功推送新镜像 → 在 Railway 服务页面点 **Redeploy**（或使用 Railway API `serviceInstanceDeployV2` / 已 link 的 CLI 等效命令）。由于服务源是容器镜像，push 代码不会自动更新线上；需触发一次重新部署。
- **查看状态/日志**：已执行 `railway link` 的本机可直接 `railway logs --service aike`、`railway status --json`；或 Railway 控制台。
- **Bucket 管理**：`railway bucket info --bucket aike-data --json`、`railway bucket credentials --bucket aike-data --json`（**含密钥，勿公开**）。
- **免费计划注意**：空闲 5–10 分钟后服务休眠（首次访问冷启动需要数秒至十几秒）；无自定义域名、无卷备份快照；若免费额度/政策变化以 Railway 当前页面为准。长期更稳可升级 Hobby（$5/月）或按第 3 节迁到自备 VPS，数据可从 Bucket `store.json` 导出后导入 `/data/store.json`。
