# Aike

> **把想成为的自己，过成日常。**

**在线访问（正式部署）**：**[https://aike-production.up.railway.app](https://aike-production.up.railway.app)** · 托管于 Railway（新加坡区域，Free 计划）

Aike 是一套面向个人成长的**角色养成式网站**：把健身、学习、自律、创造与生活目标，变成一份做得到的计划；把每天的打卡，变成角色经验、五维属性与连续天数；让「想变好」不再停留在愿望里，而是长成看得见的轨迹。还配有一张按周一到周日排列的**周课表**：总课表收纳全部计划，分课表按领域拆开。

网站采用类似 Apple 官网的留白、大标题与克制色彩，以深墨黑、暖纸白与一抹青柠作为品牌语言；所有页面从 320px 手机到桌面大屏响应式适配，并支持安装为 PWA。

![Aike 品牌板：特殊 A 图形标识、透明底 Aike 字标与品牌色](docs/brand/aike-brand-board.png)

**Aike 品牌识别**：以用户原稿中的**特殊 A** 为图形标识，以第一张原稿的**斜体衬线 Aike 字标**为文字标识；字标只保留字形、采用 RGBA 透明底，不使用原稿的纯白画布。深色舞台使用青柠底特殊 A + 象牙白字标，浅色页面使用墨色底特殊 A + 墨色字标。三张原稿保留在 [brand-source/](brand-source/)，全部网页素材由 [generate_brand_assets.py](scripts/generate_brand_assets.py) 生成；完整规范见 [docs/DESIGN.md](docs/DESIGN.md#1-品牌识别)。

![Aike 官网桌面端首屏](docs/screenshots/landing-desktop.png)

---

## 目录

- [你可以用它做什么](#你可以用它做什么)
- [页面与功能](#页面与功能)
- [三步开始](#三步开始)
- [技术架构](#技术架构)
- [设计系统与三阶贝塞尔曲线](#设计系统与三阶贝塞尔曲线)
- [全端适配与跨平台](#全端适配与跨平台)
- [公网云部署](#公网云部署)
- [本地运行与测试](#本地运行与测试)
- [目录结构](#目录结构)
- [数据、安全与边界](#数据安全与边界)
- [验收记录](#验收记录)

---

## 你可以用它做什么

- **像角色养成一样成长**：五种角色原型（破晓行者 / 星图学者 / 静水流深 / 灵感造物者 / 生活艺术家），每种角色有专属主色、格言、推荐起点与称号路线。
- **把目标拆成今天做得到的小事**：三步计划编辑器，自由设定领域、任务、时长、练习日、周期与开始日期；每个任务按投入时长自动换算 XP。
- **多邻国式的无压力打卡**：既可以一键勾选，也可以进入「今日仪式」一次只专注一件事，逐项完成，即时看到 XP、进度条、连续天数与完成庆祝。
- **成长有迹可循**：等级与称号、五维能量雷达、连续打卡、最长连续、打卡日历、计划贡献、成长足迹、10 枚可解锁徽章。
- **可以随时调整，而非一锤定音**：计划支持编辑、暂停、恢复、归档、删除；删除时同步清理对应打卡并回退统计。
- **像课程表一样安排一周**：每个计划可选起床·早餐、上午、中午、下午、晚上、睡前 6 个时段；总课表收纳全部进行中的计划，分课表按健身 / 学习 / 自律 / 创造 / 生活拆开；支持周切换、今天与「此刻」高亮、分类空状态、点击计划块进入详情；手机端表内横向滑动且时间列吸附。
- **一个网址，处处可用**：响应式布局、iOS 安全区、底部手机导航、悬停守卫、16px 输入框（避免 iOS 自动放大）、可安装 PWA。

| 今日主页 | 专注打卡 |
| --- | --- |
| ![今日主页](docs/screenshots/dashboard-desktop.png) | ![专注打卡](docs/screenshots/focus-ritual.png) |

| 角色成长档案 | 节奏与日历 |
| --- | --- |
| ![成长档案](docs/screenshots/growth-desktop.png) | ![节奏](docs/screenshots/rhythm-desktop.png) |

| 手机官网 | 手机主页 |
| --- | --- |
| ![手机官网](docs/screenshots/mobile-hero.png) | ![手机主页](docs/screenshots/mobile-dashboard.png) |

| 周课表 · 总课表 | 手机周课表 |
| --- | --- |
| ![周课表](docs/screenshots/timetable-desktop.png) | ![手机周课表](docs/screenshots/mobile-timetable.png) |

---

## 页面与功能

| 路由 | 说明 |
| --- | --- |
| `/` | **注册前官网**：品牌首屏、产品预览、理念 Bento、四步说明、可交互角色图谱、可交互打卡演示、全端展示、FAQ、最终 CTA。已登录访问会自动进入应用。 |
| `/login`、`/register` | 登录与注册。前后端双重校验、清晰错误反馈、密码可见切换；登录页可直接 **体验演示空间**。支持 `/register?role=scholar` 预选角色。 |
| `/welcome` | 新用户三步引导：选择角色 → 选择推荐起点（默认选中第一个，可多选或全部不选）→ 准备就绪。完成后生成真实计划并进入主页。 |
| `/app` | **今日主页**：问候、今日仪式进度环、角色等级、今日清单、本周节奏、进行中的计划、最近成长。按时间段与当天排期动态变化。 |
| `/app/timetable` | **我的课表**：总课表 + 健身 / 学习 / 自律 / 创造 / 生活五个分课表；6 个时间段 × 周一至周日；可切换上一周 / 下一周 / 回到本周；显示今天、当前时段与今日完成标记；分类为空时给出对应领域的新建入口。 |
| `/app/plans` | **我的计划**：状态筛选（进行中 / 已暂停 / 已归档）、计划卡片（含时段徽标）、菜单操作（编辑、暂停/恢复、归档、删除）、12 个灵感模板（精选 6 个可展开全部）。 |
| `/app/plans/:id` | **计划详情**：今日练习、计划旅程时间线、累计数据、每周节奏、最近足迹；可编辑、暂停/恢复、归档、删除；可开启只属于该计划的专注打卡。 |
| `/app/growth` | **成长档案**：角色主视觉、等级与经验条、等级之路、五维能量雷达 + 属性详情、徽章墙（已解锁 / 进行中 / 未解锁）。 |
| `/app/rhythm` | **节奏**：累计 XP、当前/最长连续、打卡天数；月历热力打卡、按月切换、日期详情；本周柱状图与上周对比；计划贡献占比；最近成长足迹。 |
| `/app/me` | **个人资料**：个人卡片、昵称/个性签名、角色切换、数据与隐私说明、退出登录。 |
| 其他 | 404 页面、未登录/未完成引导的自动路由保护、服务异常重试页。 |

**真实业务规则（前后端一致）**

- 等级阈值：`120 × (n−1) + 30 × (n−1)(n−2)`，即 Lv.2 = 120 XP、Lv.3 = 300 XP、Lv.4 = 540 XP……
- 称号：Lv.1–2 初行者 → Lv.3–4 进阶者 → Lv.5–6 探索者 → Lv.7–9 领航者 → Lv.10+ 传光者。
- 任务 XP 由服务端计算：10 分钟 +10、20 分钟 +15、40 分钟 +20、60 分钟及以上 +25。
- 五维属性：体魄、智识、专注、创造、心境，分别由健身、学习、自律、创造、生活五个领域的打卡 XP 累积（对应关系见 `shared/catalog.json`）；每 80 XP 提升 1 级。
- 连续打卡：当天有任意一次打卡即点亮；今天未打卡但昨天有，连续天数仍保留；断签后重新计数；历史最长连续单独保留。
- 删除计划会删除其全部打卡记录，XP、等级、连续天数、属性与徽章会如实回退。

---

## 三步开始

1. **注册**：点击「免费开启我的成长」，30 秒创建账号；或在登录页点击「直接体验演示空间」。
2. **选角色与起点**：选择最想靠近的角色，从推荐计划里选择起点，也可以先不选、进去自己制定。每个计划在「节奏安排」里选择一个一天中的时段——起床·早餐、上午、中午·午休、下午、晚上或睡前。
3. **完成今天的仪式**：在首页清单逐项勾选，或点击「开始专注」逐项进入专注仪式；完成全部任务，点亮「今日圆满」。想从一周的尺度看安排，就打开侧边栏（手机底部 Dock）里的「课表」：先看总课表，再切到健身、学习、自律、创造、生活等分课表。

> 演示空间：每次点击「直接体验演示空间」都会生成一个**独立**的演示角色（林知夏），带有 3 个计划、20 天历史与约 12 天连续打卡，不会影响其他访客，也不可被普通登录方式重新进入。演示中的修改会被保存到该演示角色本身。

---

## 技术架构

- **前端**：React 19 + TypeScript 7 + Vite 8 + React Router 7 + 原生 CSS 设计系统 + lucide-react 图标。
- **后端**：Node.js 24 + Express 5（ESM），`scrypt` 密码哈希、HttpOnly 会话 Cookie、哈希存储的 session token、登录限流、输入校验、统一错误响应。
- **持久化**：单文件 JSON（`data/store.json`），同步事务 + 临时文件 `fsync` + 原子替换写入；支持运行中外部修改后热重载（用于测试与演示数据种子）。**Railway 线上**再用 **S3 兼容的 Railway Bucket** 作为耐久层：启动时从 Bucket 的 `store.json` 恢复数据，之后按顺序写回每次事务，每日把快照写入 `backups/store-*.json`；容器重启/重新部署不丢数据。**不缓存任何 API 响应**。
- **PWA**：`manifest.webmanifest` + 手写 Service Worker（应用外壳缓存、导航网络优先离线回退、带 hash 的静态资源缓存优先；API 永不缓存）+ 由特殊 A 生成的 192/512/maskable/apple-touch/favicon 图标；`aike-v1` 缓存版本在激活时清理旧缓存。
- **品牌资产**：字标 PNG 全部为 RGBA 透明底；特殊 A 生成标准墨底图标、青柠反白图标、maskable 全幅图标与官方品牌板，可用 `python scripts/generate_brand_assets.py` 从 `brand-source/` 原稿重复生成。
- **构建产物**：`dist/`，可由 Express 直接托管（长缓存静态资源、no-cache 入口/清单/Service Worker、SPA 路由回退）。
- **零外部服务依赖（本地）**：本地运行无需数据库、云服务、第三方字体或支付 SDK，断网也能打开官网外壳（登录与数据读写需要网络）；Railway 线上模式使用其内置的 S3 兼容 Bucket，无需另开数据库或第三方对象存储账号。

```
src/
  App.tsx                 路由、守卫、登录后布局
  pages/                  Landing / Auth / Onboarding / Dashboard / Plans / PlanDetail / Growth / Rhythm / Profile
  components/             AppShell、AuraEmblem、FocusRitual、PlanEditorModal、LevelUpOverlay、TaskRow、Modal、Logo…
  context/                AuthContext（会话与 AppState）、ToastContext
  hooks/useCheckin.ts     打卡切换、XP 通知、升级事件
  lib/                    api.ts、catalog.ts、date.ts
  styles/                 global / landing / auth / onboarding / app / pages
  types.ts                共享 TypeScript 类型
server/
  index.mjs               createApp + 全部路由 + 静态托管
  growth.mjs              等级/属性/streak/成就/agenda/统计的唯一计算入口
  store.mjs               JSON 持久化与热载入
  s3-sync.mjs             Railway Bucket（S3 兼容）恢复、顺序写入与远程备份
  backup.mjs              自动快照、保留与恢复
  auth.mjs / demo.mjs / validation.mjs / dates.mjs / errors.mjs
shared/catalog.json       领域、角色、属性、模板、成就（前后端共用）
docs/API.md               API 契约
docs/DESIGN.md            设计系统与三阶贝塞尔曲线说明
tests/api.test.mjs        后端自动化测试（node:test）
tests/e2e.mjs             真实 Chrome 端到端 + 截图验收
public/                   manifest、sw.js、图标、favicon
```

---

## 设计系统与三阶贝塞尔曲线

Aike 参考 Apple 官网的**内容优先、克制层级、精密细节**，但不照搬其视觉资产：

- **品牌识别**：特殊 A（几何切面、向上的斜边与弧形横画）负责识别度，Aike 斜体衬线字标负责温度；两者均为原稿提取的透明底素材。页面头图与侧边栏使用横向组合，登录/深色舞台使用青柠底反白版，小尺寸或 favicon 只保留特殊 A；从不把字标放进纯白矩形背景。
- **暖纸白 + 深墨黑 + Aike 青柠**：`#f6f5f1` 纸面、`#171815` 墨色、`#d6f36a` 青柠；五个领域各有柔和但可区分的强调色（珊瑚、钴蓝、苔绿、鸢尾紫、琥珀），并派生 `accent-soft / accent-strong / accent-wash`。
- **字体**：不请求外部字体，使用系统原生字体栈 —— `SF Pro / PingFang SC`（Apple）、`HarmonyOS Sans SC`（鸿蒙）、`MiSans / Noto Sans CJK`（Android）、`Microsoft YaHei`（Windows），保证各系统上都是熟悉的字形与舒适的行高；品牌名 Aike 本身始终使用原稿字形提取的字标素材。
- **三阶贝塞尔曲线**：
  - 统一动效曲线：主曲线 `cubic-bezier(0.22, 1, 0.36, 1)`（快速启动、平缓落位），弹簧曲线 `cubic-bezier(0.34, 1.56, 0.64, 1)` 用于勾选、升级与徽章等「有回弹的确认感」，标准曲线 `cubic-bezier(0.4, 0, 0.2, 1)` 用于常规状态过渡。
  - 圆角与控件轮廓采用同心、可预测的阶梯（8 / 12 / 18 / 24 / 32 / 40 / pill），任何卡片、弹层、输入框与按钮之间的圆角都保持「外大内小」比例协调，让边界如同用三阶贝塞尔曲线打磨出的连续曲面。
  - 按钮、标签页、卡片悬停、弹层入场、清单勾选与等级提升使用同一套曲线，不用生硬的线性动画；在 `prefers-reduced-motion: reduce` 下全部降级。
- **空间与质感**：大留白、非对称 Bento 网格、细发丝边框、多层低对比阴影、玻璃质感的少量使用；不使用重渐变堆叠或花哨插画。
- **微交互**：任务勾选的弹跳 + 「+XP」浮起、打卡圆环、逐项专注仪式、完成页、升级弹层与彩纸、Toast、FAQ 展开、角色标签页切换、首页仪式互动演示、计划编辑器分步进度。
- **无障碍**：语义地标与标题、跳过导航、可见焦点环、弹层焦点圈定与 Esc 关闭、`aria-pressed / aria-selected / aria-current`、`aria-live` 状态播报、44px 触控目标、对比度审查、图标均装饰性 `aria-hidden`。

完整设计规范与参数见 [docs/DESIGN.md](docs/DESIGN.md)。

---

## 全端适配与跨平台

- **断点**：手机小屏 320px → 390px → 大屏手机 → 761px 平板 → 1040px 切换为桌面侧边栏 → 1440px 宽屏。超宽屏内容最大宽度 1260px，不拉伸变形。
- **已验证视口**：1440×1000 桌面、834×1112 平板、390×844 手机、320×640 小屏、844×390 横屏。全部无横向溢出；关键弹层在手机上全屏且可从底部安全区滚动。
- **操作系统适配**：
  - **iOS / iPadOS（Safari、PWA）**：`viewport-fit=cover` + `env(safe-area-inset-*)`；底部 Dock 避开 Home Indicator；所有输入框字号 16px 防止自动放大；Apple Touch Icon 与 standalone 元信息；-webkit-backdrop-filter 回退仍可读。
  - **Android / 国产 Android（Chrome、Edge、厂商浏览器、HarmonyOS 浏览器）**：系统字体回退、标准 `dvh`/`env()`、PWA 安装、触控热区、不依赖悬停。
  - **Windows / macOS 桌面浏览器**：原生字体栈（微软雅黑 / PingFang）、鼠标与键盘操作、可见焦点、滚动条占位补偿；不依赖特定系统 API。
- **渐进增强**：在支持 `color-mix()`、`backdrop-filter`、`dvh` 的现代浏览器中获得完整质感；旧浏览器可退回基础颜色与布局，核心流程仍可用。
- **PWA 说明**：这是可安装的响应式 Web 应用（PWA），不是上架 App Store / 应用商店的原生安装包。移动端可通过浏览器「添加到主屏幕」获得近原生体验。

---

## 公网云部署

从本机演示升级为可长期公网访问的生产服务，部署与运维手册见 **[docs/DEPLOY.md](docs/DEPLOY.md)**。

### 正式在线地址

## 🌐 [https://aike-production.up.railway.app](https://aike-production.up.railway.app)

- **平台与区域**：Railway **Free** 计划，服务 `aike`，新加坡区域（`asia-southeast1-eqsg3a`）；Free 套餐限制了唯一项目名额，因此 Aike 作为新服务加入已有项目（旧 `web` / `MySQL` 服务保持原样、未删除、未改动）。
- **HTTPS**：Railway 边缘自动提供受信 HTTPS 证书；应用设置 `COOKIE_SECURE=1`、`TRUST_PROXY=1`、HSTS、CSP、Permissions-Policy。
- **持久化**：Free 套餐的 0.5 GB 卷名额被旧 MySQL 占用，因此 Aike 使用 **Railway Bucket** `aike-data`（新加坡，S3 兼容，Free 自带 10 GB 额度）保存 `store.json` 与每日快照 `backups/store-*.json`。应用启动先 hydrate，之后按顺序写回 S3；重新部署后的日志确认从 Bucket 恢复了数据，旧会话也仍然有效。
- **自动重启与休眠**：Railway 守护进程 + `/api/health` 健康检查 + `restartPolicyType=ON_FAILURE`。Free 计划服务空闲 5–10 分钟后自动休眠（节省额度），下次 HTTP 请求会自动唤醒，首次响应可能有冷启动延迟；数据在 Bucket 中不丢。
- **每日快照**：启动 60 秒后做第一个检查点，之后每 `BACKUP_INTERVAL_HOURS=24` 小时一次，写本地 + Bucket `backups/`，保留 `BACKUP_KEEP=14` 份。
- **镜像自动构建**：推送到 GitHub `main` 后，[.github/workflows/docker.yml](.github/workflows/docker.yml) 自动构建并发布 `ghcr.io/aike05/aike:latest`；Railway 直接从该公开镜像部署。

### 其他可选方案（自备 VPS / 其他平台）

- **云服务器 + Docker Compose + Caddy**：配置 `.env` 中的 `AIKE_SITE_ADDRESS`（域名或 `<IP>.sslip.io`）后执行 `docker compose up -d --wait`，Caddy 自动申请 HTTPS，用户数据保存在命名卷 `/data`；容器带健康检查、失败自动重启、非 root 用户与日志轮转。该方案仍随仓库提供，并已通过 GitHub Actions 构建与 Compose+Caddy 冒烟。
- **其他有持久卷的容器 PaaS**：也可直接使用本仓库 Dockerfile，必须把持久卷挂载到 `/data`；若使用 Railway Bucket 模式，设置部署指南第 8 节列出的 `AIKE_S3_*` 变量即可，无需卷。

完整步骤、变量、备份恢复与 Railway 实际操作记录见 **[docs/DEPLOY.md](docs/DEPLOY.md)**。

---

## 本地运行与测试

**环境**：Node.js ≥ 22（本项目在 Node 24.16.0 / pnpm 11 下开发）；Chrome 或 Edge（仅端到端测试需要）。

```bash
pnpm install
pnpm build          # tsc --noEmit && vite build
pnpm start          # http://localhost:8787
```

打开 <http://localhost:8787>。默认数据保存在 `data/store.json`（首次运行自动创建）。

**开发模式（热更新）**

```bash
pnpm dev
# Vite: http://localhost:5173  →  /api 代理至 http://127.0.0.1:8787
```

**自动化测试**

```bash
pnpm test:api       # 后端 API 测试；16 个测试
pnpm test:deploy    # 备份保留、脏数据保护与恢复；3 个测试
pnpm test:e2e       # 真实 Chrome 无头端到端 + 截图；29 组断言
pnpm test           # 依次执行以上三项
```

E2E 默认使用系统已安装的 Chrome/Edge，可用环境变量 `CHROME_PATH` 指向其他 Chromium 可执行文件。E2E 通过 `createApp({ dataFile })` 启动临时端口与临时数据文件，不会污染正式数据。截图输出到 `qa-artifacts/final/`。

**环境变量**（全部可选；复制 [.env.example](.env.example) 为 `.env` 即可生效，已存在的系统环境变量优先）

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8787` | 生产服务端口 |
| `DATA_FILE` | `./data/store.json` | 数据文件路径（相对路径按启动目录解析） |
| `COOKIE_SECURE` | 未设置（容器内置 `1`） | 设为 `1` 强制会话 Cookie 带 `Secure`（HTTPS 部署必须） |
| `TRUST_PROXY` | 未设置（容器内置 `1`） | 位于一层反向代理后设为 `1`，正确识别真实 IP 与 HTTPS |
| `BACKUP_INTERVAL_HOURS` / `BACKUP_KEEP` | `24` / `14` | 自动快照周期（小时）与保留份数；`0` 关闭定时备份 |
| `AIKE_SITE_ADDRESS` / `AIKE_IMAGE` | — | Docker Compose 用：Caddy 对外域名、预构建镜像地址（见部署指南） |

**API 契约**：见 [docs/API.md](docs/API.md)。所有状态响应 `AppState` 的统计由 `server/growth.mjs` 统一计算，前端不重复推导 XP／等级／连续天数。

---

## 目录结构

```
aike/
├─ src/                   前端源码（页面、组件、上下文、样式、类型）
├─ server/                后端源码（Express 应用、统计、持久化、认证、校验）
├─ shared/catalog.json    领域 / 角色 / 属性 / 模板 / 成就
├─ public/                PWA 资产（manifest、sw.js、icons、favicon、brand 透明字标与图标）
├─ docs/                  API 契约、设计系统、品牌板、截图、DEPLOY.md 部署手册
├─ Dockerfile / docker-compose.yml / deploy/Caddyfile  公网容器化部署
├─ .github/workflows/     GitHub Actions 构建并发布容器镜像
├─ brand-source/          用户提供的三张品牌原稿（字标 / 图标 / 特殊 A）
├─ tests/                 api.test.mjs、deploy.test.mjs、e2e.mjs、helpers.mjs
├─ scripts/               本地开发脚本、备份/恢复脚本、Aike 品牌资产生成脚本
├─ dist/                  构建产物（构建后生成）
├─ data/                  运行时数据（运行后生成，已 gitignore）
└─ qa-artifacts/          测试截图与临时 store（已 gitignore）
```

---

## 数据、安全与边界

- **密码**：`scrypt` 加盐哈希（随机 16 字节盐、64 字节摘要），永不保存或返回明文；登录失败统一返回「邮箱或密码不正确」。
- **会话**：HttpOnly、SameSite=Lax Cookie，30 天有效；服务端仅存 token 的 SHA-256 摘要；支持退出与过期清理。
- **隔离**：所有计划、打卡、资料操作都按当前登录用户校验归属；访问或修改他人的计划统一返回 404。
- **输入校验**：字段长度、邮箱格式、领域、周期、练习日、任务时长、状态枚举、日期范围等均在服务端校验；错误以统一中文结构与可选字段提示返回。
- **其它**：安全响应头（nosniff / Referrer-Policy / X-Frame-Options）、200KB 请求体限制、每 IP+邮箱登录限流、统一错误处理、SPA 回退不会吞掉 `/api` 的 JSON 404。
- **演示账号**：每次调用生成独立角色与唯一邮箱；旧演示角色与过期会话在后续请求中清理。演示邮箱无法用于普通密码登录。
- **当前范围说明（诚实声明）**：
  - 邮箱验证码、找回密码、修改密码、通知提醒、社交/排行榜、支付均不在本轮范围内。
  - 单进程单文件持久化适合个人使用、演示与小规模部署；多实例水平扩展、高并发写入与审计场景应替换为 PostgreSQL / Redis 等持久层。
  - 本网站是响应式 PWA，不是原生 APK / IPA；「兼容所有操作系统」指现代浏览器与可安装 PWA 的跨平台体验，不承诺已停止维护的旧浏览器。
  - 前端与服务端按 `Asia/Shanghai` 默认日期运行并接受浏览器本地日期参数；跨时区使用（日期差超过 ±1 天）未作为首版核心场景。

---

## 验收记录

最终验收（2026-12-27，本机真实 Chrome；部署加固后回归）：

| 项目 | 结果 |
| --- | --- |
| `pnpm build`（`tsc --noEmit` + Vite 生产构建） | 通过 |
| 后端 API 测试 `node --test tests/api.test.mjs` | **16 / 16 通过** |
| 部署与备份测试 `node --test tests/deploy.test.mjs` | **3 / 3 通过**（备份保留、脏数据保护、恢复前保全） |
| 端到端测试 `node tests/e2e.mjs` | **29 组通过，57 张截图，0 浏览器报错** |
| 正式公网部署（Railway） | **[aike-production.up.railway.app](https://aike-production.up.railway.app)** — Railway Free（新加坡），部署 `SUCCESS`，`/api/health` 200，HSTS/CSP 等安全头生效；桌面 1440 与手机 390 公网 Chrome 实测首页、演示登录、今日页、课表、PWA SW 全部通过，0 页面报错、无横向溢出 |
| 云端数据持久化与重启 | 数据写入 Railway Bucket `aike-data`：`store.json`（约 94 KB）+ `backups/store-*.json`；重新部署后日志显示从 Bucket 恢复 93,576 字节，旧 demo 会话的 `/api/state` 仍返回同一账号与 3 个计划（XP 1215） |
| 公网部署配置（备选 VPS） | Dockerfile、Compose + Caddy 自动 HTTPS、持久卷、健康检查、自动备份/恢复、GitHub Actions 镜像构建流程已就绪（见 [DEPLOY.md](docs/DEPLOY.md)） |
| 云端容器构建与冒烟 | GitHub Actions [#52116859670](https://github.com/Aike05/Aike/actions/runs/52116859670) 成功：校验 Compose/Caddyfile → 构建并推送 `ghcr.io/aike05/aike:latest`（匿名可拉取）→ 用 Compose + Caddy 启动 → `/api/health`、首页含 Aike、CSP 响应头全部通过 |
| 本地 HTTPS 反代冒烟 | Node HTTPS 代理（自签证书）→ Aike：Cookie `Secure; HttpOnly; SameSite=Lax`、杀进程重启后账号和计划仍在、`TRUST_PROXY=1` 下登录限流按真实转发 IP 隔离、无页面报错 |
| 视口覆盖 | 1440×1000、834×1112、390×844、320×640、844×390，全部无横向溢出 |
| PWA | manifest、三种图标、Service Worker 激活与 no-cache 头均验证 |
| 已实测核心闭环 | 官网交互 → 注册 → 引导选角色/计划 → 主页 → 勾选打卡 → 专注仪式 → 刷新持久化 → 新建计划（选择时段）→ 总课表/分课表/周切换/计划块跳转 → 编辑 → 暂停/恢复 → 真实跨等级（Lv.1→Lv.2）弹层 → 删除回退 → 成长档案 → 日历/月切换 → 修改资料/切换角色 → 退出登录 → 再次登录 → 演示空间完整打卡 → 手机课表横向滑动与首列吸附 → 平板/横屏。Aike 品牌已覆盖官网、登录/注册、引导、应用侧栏、PWA 名称与图标，并验证字标透明底、A 图标与暗底反白版。 |

API 测试覆盖：注册登录鉴权、Cookie 会话、会话探测接口、登录限流、资料更新与日期优先级、计划校验/CRUD/上限/任务 ID 复用/旧打卡保留、计划时段默认值/显式设置/非法值校验/编辑保留/旧数据回退、打卡 toggle 所有分支与权限隔离、连续天数与断签、等级边界与跨级事件、五维属性、成就、演示账号独立性与时段安排、静态托管与回退、缓存与安全头、JSON 解析与体积限制、持久化重启与损坏数据恢复、Cookie Secure、运行中热载入。E2E 测试覆盖：真实浏览器视觉截图、Aike 品牌锁定的页面标题与深/浅底 Logo、特殊 A 图标的透明圆角、Aike 字标 PNG 的透明底（非白底）、键盘 Tab 切换角色、官网互动打卡演示、注册、引导、实时打卡与升级、计划编辑器（含时段选择）、计划详情、删除级联、总课表/分课表/空状态/周切换/键盘切换/计划块跳转、移动课表横向滑动与首列吸附、平板整周展示、成长/节奏/资料/退出/登录、演示角色、PWA（含 Aike manifest 与嵌入特殊 A 的 favicon）与上述视口。

> 本 README 中的截图来自 `qa-artifacts/final/` 的端到端验收输出，已复制到 `docs/screenshots/` 供预览；实际页面以运行结果为准。线上 Railway Free 实例在空闲 5–10 分钟后会休眠，首次访问需等待冷启动；自定义域名需要付费的 Hobby/Pro 计划，当前正式入口为 Railway 提供的 HTTPS 子域名。
