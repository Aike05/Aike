# Aike · API 契约（v1）

服务端：Node.js 24 + Express 5，ESM（`.mjs`）。无需数据库，使用单个 JSON 文件持久化（默认 `data/store.json`，可用 `DATA_FILE` 覆盖）。字段类型以 `src/types.ts` 与 `shared/catalog.json` 为准。

## 约定

- 所有接口以 `/api` 开头，请求和响应均为 JSON。
- 时间为日期字符串 `YYYY-MM-DD`（用户本地日期，由前端传入）；ISO 时间戳为 UTC 字符串。
- 「今天」优先取查询参数 `date` 或请求体 `date`（若是合法日期）；否则使用服务器 Asia/Shanghai 的当天。
- 错误统一为 `{ "error": { "code": "...", "message": "中文提示", "fields"?: { "字段": "提示" } } }`，HTTP 状态 400/401/403/404/409/429/500。
- 登录态通过 HttpOnly Cookie `xg_session`（30 天，Path=/，SameSite=Lax，使用 HTTPS 或 `COOKIE_SECURE=1` 时加 Secure）。服务端只保存 token 的 SHA-256 摘要。
- 除注册、登录、演示登录、退出、`GET /api/health` 外，所有接口必须登录，否则 401 `UNAUTHORIZED`。
- 请求体上限 200kb。所有字符串做 trim，长度校验。不得信任客户端传入的 xp / 等级。
- 用户间数据严格隔离：只能修改自己的 plans / checkins。访问不属于自己的 plan 统一返回 404 `PLAN_NOT_FOUND`。

## 数据模型

**User（公开字段）**：`id, name, email, archetypeId (string|null), motto, onboardingComplete, createdAt`。内部额外保存 `passwordHash, passwordSalt, isDemo, meta: { totalPlansCreated }`。绝不返回密码字段。

**Plan**：`id, title, domain, why, startDate, weeks, daysOfWeek, timeSlot, tasks: [{ id, title, minutes, xp }], status, createdAt, updatedAt`。
- `domain ∈ fitness|study|discipline|creative|lifestyle`；`status ∈ active|paused|archived`。
- `title` 1–30 字；`why` 0–80 字；`weeks` 1–52 的整数；`daysOfWeek` 为不重复的 0–6 整数（0=周日）且至少 1 个；`tasks` 1–8 项，每项 `title` 1–24 字，`minutes` 1–180 的整数（可四舍五入）。
- `timeSlot` 为一天中的时间段 id，取自 `catalog.timeSlots`：`wakeup`（起床 · 早餐 06:30–08:00）、`morning`（上午 08:00–12:00）、`noon`（中午 · 午休 12:00–14:00）、`afternoon`（下午 14:00–18:00）、`evening`（晚上 18:00–21:00）、`night`（睡前 21:00–23:00）。创建时省略则按领域默认：fitness→evening、study→morning、discipline→morning、creative→afternoon、lifestyle→night；显式传入非法值返回 400 `VALIDATION_ERROR`（fields.timeSlot）。更新时省略则保留原值；旧数据缺少该字段时，读取/更新自动回退到领域默认时段。
- `startDate` 任意合法日期；`xp` 由服务端按 minutes 计算并存储：`10 + Math.min(3, Math.floor(minutes / 20)) * 5`（10/15/20/25）。`id` 用 `crypto.randomUUID()`。
- 计划有效区间：`[startDate, startDate + weeks*7 - 1 天]`（按 UTC 日历日计算）；当天星期在 `daysOfWeek` 中才算排期日。即使计划在当天显示为已排期，`status !== 'active'` 也不出现在今日清单。

**Checkin**：`id, planId, taskId, date, xp, createdAt`。同一用户同一 `(planId, taskId, date)` 最多一条。删除计划时同时删除该计划的 checkins。

**Catalog**：`shared/catalog.json` 包含 `domains, archetypes, attributes, templates, achievements`，前后端共用。后端读取该文件并据此计算属性、成就。

## 等级与属性

- 等级阈值：`levelStart(n) = 120*(n-1) + 30*(n-1)*(n-2)`，n 从 1 开始。即 L1=0, L2=120, L3=300, L4=540, L5=840, L6=1200, L7=1620 ……
- 称号：1–2「初行者」；3–4「进阶者」；5–6「探索者」；7–9「领航者」；10+「传光者」。
- 由总 XP 求不超过阈值的最大 level。`levelInfo = { level, title, xp, currentLevelXp, nextLevelXp, xpToNext, progress }`，`progress = clamp((xp-currentLevelXp)/(nextLevelXp-currentLevelXp), 0, 1)`。
- **XP 唯一来源 = checkins 的 xp 之和**（取消打卡立即扣回）。个人资料、成就本身不额外加 XP。删除计划会删除对应 checkins，XP 随之减少。
- 五维属性：`xp` = 该 domain 对应 `attributeId` 的所有 checkins 的 xp 之和。`level = 1 + Math.floor(xp / 80)`；`xpToNext = 80 - (xp % 80)`（若余数为 0，进度 0 且 xpToNext=80；xp=0 时 level=1, progress=0, xpToNext=80）；`progress = (xp % 80) / 80`。返回顺序按 catalog 的 attributes。

## 连续打卡与成就

- 有任一 checkin 的日期视为打卡日。`currentStreak`：若今天有打卡，从今天往前数连续天数；否则若昨天有打卡，从昨天往前数；否则 0。`bestStreak`：全部历史中最长连续打卡天数（基于 UTC 日历日差 1 天）。
- 成就指标（catalog 中 metric）：
  - `checkins` = 全部 checkins 条数
  - `bestStreak` = `bestStreak`
  - `xp` = 当前总 XP
  - `plansCreated` = user.meta.totalPlansCreated（创建计划时 +1，不因删除回退）
  - `perfectDays` = 从最早打卡日到今天，对每个存在至少一项排期任务且所有排期任务均被打卡的日期计数。排期任务按「当前所有非 archived 计划」在该日期的区间、星期、任务计算。
  - `activePlans` = 当前 `status === 'active'` 的计划数量
  - `attributes` = 五维属性中 xp > 0 的维度数量
- 每个成就返回 `{...catalog定义, unlocked, progress: min(指标, target), unlockedAt: ISO|null}`。`unlockedAt` 可取近似值（如最早打卡时间、今天零点、用户创建时间等），没有合适值时 unlocked 时返回当前时间/对应日期零点、未解锁返回 null。

## AppState（读接口与大部分写接口的核心响应）

```json
{
  "today": "2026-12-26",
  "user": { "id": "...", "name": "...", "email": "...", "archetypeId": "scholar", "motto": "...", "onboardingComplete": true, "createdAt": "..." },
  "plans": [ /* 所有计划，包含 paused / archived，按 createdAt 升序 */ ],
  "checkins": [ /* 当前用户全部打卡，按 date 升序、createdAt 升序 */ ],
  "stats": {
    "xp": 0, "levelInfo": {}, "currentStreak": 0, "bestStreak": 0, "totalDays": 0, "totalCheckins": 0,
    "todayXp": 0, "weekXp": 0, "perfectDays": 0, "todayDone": 0, "todayTotal": 0, "todayProgress": 0, "todayChecked": false,
    "attributes": [], "achievements": [],
    "week": [{ "date": "YYYY-MM-DD", "weekday": "一", "xp": 0, "count": 0, "planned": 0, "done": 0, "isToday": false, "isFuture": false }],
    "daily": { "YYYY-MM-DD": { "xp": 0, "count": 0 } },
    "agenda": [{ "planId": "...", "planTitle": "...", "domain": "study", "why": "...", "done": 0, "total": 2, "tasks": [{ "taskId": "...", "title": "...", "minutes": 45, "xp": 20, "done": false, "checkinId": null }] }],
    "planStats": { "planId": { "planId": "...", "completionRate": 0.5, "checkedDays": 2, "scheduledDaysSoFar": 4, "scheduledDaysTotal": 20, "progressPercent": 25, "todayDone": 0, "todayTotal": 2, "totalXp": 40, "totalCheckins": 2, "isActiveToday": true } },
    "recentActivity": [{ "id": "...", "planId": "...", "planTitle": "...", "taskId": "...", "taskTitle": "...", "date": "YYYY-MM-DD", "xp": 10, "createdAt": "..." }]
  }
}
```

统计口径补充：
- `totalDays` = 有打卡的不同日期数；`todayXp` / `weekXp` = 今天 / 本周（周一起始）checkins 的 xp 之和；`todayChecked` = 今天是否至少一条 checkin。
- `week` 固定 7 天，从本周一连续到周日，`weekday` 为「一」「二」「三」「四」「五」「六」「日」；`planned` = 当天的 active 计划排期任务数，`done` = 这些排期任务中已打卡的数量；`xp` / `count` = 当天全部 checkins 的 xp 之和 / 条数；`isFuture` 为日期晚于今天。
- `agenda`：今天 `status === 'active'` 且在区间/星期内、至少一个任务的计划分组，按 plan.createdAt 升序；`done/total` 为该组已打卡/总任务数；`todayDone` / `todayTotal` 为所有组汇总；`todayProgress = todayTotal ? todayDone/todayTotal : 0`。
- `daily` 只包含有打卡记录的日期，键为日期。
- `planStats` 为每个计划计算：`scheduledDaysTotal` = 计划区间内所有排期日数量；`scheduledDaysSoFar` = 从开始日到 min(今天, 结束日) 的排期日数量（未来开始为 0）；`checkedDays` = 截止今天（含今天）在排期日内且至少有一条 checkin 的日期数；`completionRate = scheduledDaysSoFar ? min(1, checkedDays/scheduledDaysSoFar) : 0`；`progressPercent = clamp((今天 - 开始日 + 1) / 总天数, 0, 1)*100`（开始日前 0，结束后 100）；`todayDone/todayTotal` = 若计划 active 且今日排期则为 agenda 中的值，否则 0/0；`isActiveToday` 表示 active 且今日排期；`totalXp` / `totalCheckins` 按该计划全部 checkins 汇总。
- `recentActivity`：所有 checkins 按 createdAt 倒序取前 12 条，附带对应计划和任务标题（找不到时用「已归档计划」「已移除任务」占位）。

## 接口清单

### 公共

- `GET /api/health` → `{ ok: true, time: ISO }`
- `GET /api/meta` → 返回 `shared/catalog.json`（无需登录，供调试/扩展）

### 认证

- `POST /api/auth/register`，body `{ name, email, password }`（可带 date）：
  - name 1–20 字；email 合法且 ≤254，统一转小写；password 8–72 字符（scrypt 加盐哈希，salt 16 字节随机，hash 64 字节）。
  - 邮箱已存在 → 409 `EMAIL_TAKEN`（「这个邮箱已经注册过了，直接登录吧」）。
  - 校验失败 400 `VALIDATION_ERROR`，尽量附 fields。
  - 创建用户：archetypeId=null, motto="", onboardingComplete=false, meta.totalPlansCreated=0。写 session 并 Set-Cookie。返回 `{ state }`（200 或 201）。
- `POST /api/auth/login`，body `{ email, password, date? }`：成功写 session、返回 `{ state }`；失败统一 401 `INVALID_CREDENTIALS`「邮箱或密码不正确」。同一 IP+邮箱 10 分钟内失败超过 10 次返回 429 `TOO_MANY_ATTEMPTS`。成功清空失败计数。
- `POST /api/auth/demo`（可带 date 查询/body）：每次生成一个独立的演示用户并登录，返回 `{ state }`。演示数据见下。旧的 isDemo 用户超过 24 小时可清理（同时清理其 sessions）。
- `POST /api/auth/logout`：删除当前 session，清 Cookie，返回 `{ ok: true }`；未登录也返回 ok。
- `GET /api/auth/session?date=YYYY-MM-DD`：无须登录的会话探测接口。存在有效会话时返回 `{ state: AppState }`，否则返回 `{ state: null }`（HTTP 200），前端启动时用它判断登录态，避免游客访问官网时产生 401 控制台噪音。
- 会话有效期 30 天，过期清理；每次请求校验 session 对应用户存在。

### 状态

- `GET /api/state?date=YYYY-MM-DD` → 直接返回 `AppState`（需要登录）。这是登录后前端刷新恢复状态的唯一接口。

### 个人资料

- `PATCH /api/me`，body `{ name?, motto?, archetypeId?, onboardingComplete?, date? }`（至少一个字段）：
  - name 1–20；motto 0–60（默认空串）；archetypeId 必须是 catalog 中存在的 id 或 null；onboardingComplete 布尔。
  - 返回 `{ state }`。

### 计划

- `POST /api/plans`，body `PlanInput & { date? }`：校验并创建 active 计划；`meta.totalPlansCreated + 1`；每个用户最多 30 个计划（含归档），超出 409 `PLAN_LIMIT`。返回 201 `{ state, plan }`。
- `PATCH /api/plans/:id`，body 为 PlanInput 的任意子集（可包含 status，仅允许 active|paused|archived），必须至少一个字段；校验合并后的完整计划；保留 id、createdAt、updatedAt 更新；任务数组替换时，保留旧任务 id（先按顺序匹配同 id 的标题/分钟数；简化：同下标复用旧 id，新项生成新 id；被删除任务的旧 checkins 保留，计划统计照常）。返回 `{ state, plan }`。
- `DELETE /api/plans/:id`：删除计划及其 checkins，返回 `{ state }`。不存在/非本人 404。
- 创建/编辑字段错误 → 400 `VALIDATION_ERROR` 附 fields（如 `title`, `tasks`, `daysOfWeek`）。status 等非法 → 400。

### 打卡

- `POST /api/checkins/toggle`，body `{ planId, taskId, date, dateNormalized? }`，其中 `date` 是本次打卡归属日期（客户端本地今天）。
  - date 必须为合法 YYYY-MM-DD，且与服务端今天相差不超过 1 天，否则 400 `INVALID_DATE`。
  - 计划必须属于当前用户（404）、`status === 'active'`、该日期为排期日且在计划区间内（400 `NOT_SCHEDULED`「今天不是这个计划的练习日」）。任务必须存在于该计划（400 `TASK_NOT_FOUND`）。
  - 已存在同 (planId, taskId, date) 记录 → 删除（unchecked）；否则新增（checked），xp 取任务当前 xp，createdAt=当前 ISO。
  - 事件 `{ action, xpDelta (+xp 或 -xp), taskId, planId, date, leveledUp, levelBefore, levelAfter }`。`level*` 为打卡前后总 XP 对应等级。注意：若传入 date 不是今天（例如昨天的补卡），streak 的基准今天仍为服务端/参数 date 的「今天」；统计状态一律基于请求里的 `date` 返回，以保持前后端日期一致。当 body 带 date 时即作为「今天」传给 buildState，并同时作为打卡日期。为简化：**toggle 接受的 date 既作为打卡日期，也作为统计的今天**；请仅允许在今天 ±1 天内。前端永远传今天，所以无需单独的 dateNormalized 字段。
  - 返回 `{ state, event }`。
- 同一事务内同步完成持久化（`store.json.tmp` 写入 + rename；启动时若主文件损坏/不存在以空 store 启动，tmp 不覆盖主文件）。

### 演示数据（POST /api/auth/demo）

以传入 date 为「今天」（下记 t=0），创建一个演示用户：
- name「林知夏」，email 唯一（如 `demo+<timestamp>-<rand>@aike.demo`，符合邮箱格式即可），password 随机不可登录，archetypeId=`scholar`，motto「把想成为的自己，过成日常。」，onboardingComplete=true，isDemo=true，createdAt = (今天-20天) 的 08:00 UTC 左右。
- 三个计划（均 active，startDate 分别如下，createdAt 依次递增）：
  1. 「晨间觉醒」模板 morning-awake，startDate=t-20，weeks=4，daysOfWeek=[1,2,3,4,5,6]，timeSlot=wakeup，title 可保持「晨间觉醒」，why 用模板 why，任务同模板 → 每排期日 20 XP。
  2. 「深度专注 45 分钟」模板 deep-focus，startDate=t-20，weeks=6，daysOfWeek=[1,2,3,4,5]，timeSlot=morning，why 用模板 why → 每排期日 40 XP。
  3. 「慢晚仪式」模板 slow-evening，startDate=t-12，weeks=4，daysOfWeek=[0..6]，timeSlot=night，why 用模板 why → 每天 35 XP。
- 打卡历史：
  - 区间 t-20..t-16：三个计划凡当天排期的任务全部打卡。
  - t-15..t-12：不打任何卡（形成断点）。
  - t-11..t-1：三个计划凡当天排期的任务全部打卡。
  - 今天 t：慢晚仪式只完成第一项「整理桌面与随身物品」，其余两项留空；其余计划今天排期的任务全部打卡。这样当前连续天数约为 12 天，留 1–2 项待用户亲手完成体验多邻国式打卡与升级。
  - 打卡 createdAt 用对应日期 07:30/12:30/21:30 UTC 等错开，确保 unique。
- `meta.totalPlansCreated=3`。

### 静态文件与运行

- `server/index.mjs` 导出 `createApp({ dataFile, serveStatic = true })`，并在直接运行（`node server/index.mjs`）时监听 `process.env.PORT || 8787`（host 0.0.0.0），打印可访问地址。测试可通过 createApp + app.listen(0) 使用临时数据文件。
- 如果存在 `dist/` 且 serveStatic 为 true：托管静态文件；`/assets/*` 可设长缓存（immutable）；`index.html` 与 `sw.js`、`manifest.webmanifest` 设 no-cache；非 `/api` 的 GET 导航请求回退到 `dist/index.html`（Express 5 注意通配符写法，用中间件或 `/{*splat}`）。`/api/*` 未匹配返回 JSON 404。
- 安全响应头：nosniff、Referrer-Policy: strict-origin-when-cross-origin、X-Frame-Options: SAMEORIGIN（或 CSP frame-ancestors）。不要加会阻断 Vite 构建产物的 CSP。
- 优雅处理 JSON 解析错误为 400 JSON 错误响应。

## 必须覆盖的后端测试（`tests/api.test.mjs`，Node 内置 node:test + fetch）

1. 注册成功 → Set-Cookie → /api/state 返回空状态、等级 1、onboardingComplete=false；重复邮箱 409；弱密码/非法邮箱 400。
2. 登录/退出/错误密码 401；未登录访问受保护接口 401。
3. PATCH /api/me 修改 archetype 与 onboardingComplete；非法 archetype 400。
4. 创建计划：校验失败 400；成功后 totalPlansCreated、attributes、agenda、planStats 正确；PATCH 暂停/恢复/修改任务；DELETE 后相关 checkins 一并删除、XP 回落。
5. 打卡 toggle：首次 checked 增加 XP、再次 unchecked 扣回；不对应排期日 / 非 active / 不存在的任务 / 越界日期 400；不同用户不能操作对方计划（404）。
6. 连续天数：通过服务端策略插入历史记录或用可控 date 参数测试（注意 toggle 的 date 同时作为 today，且限制 ±1 天；测试连续天数最好直接构造 store 文件中的 checkins 或通过 seed 工具函数；如果导出 helper 可测试）。至少验证同日多任务不重复计天、断签后重置、bestStreak 保留、今日未打卡但昨日有打卡时 currentStreak 仍连续。
7. 成就与五维属性：XP 阈值、等级边界（0/120/300/540…）、属性等级/进度、解锁状态。
8. 演示账号：POST /api/auth/demo 返回非空数据，连续天数 ≥ 10、当前等级 ≥ 5、今日有未完成任务、最近活动完整；多次请求得到不同用户 id。
9. 静态回退（如果 dist 已构建则测，否则跳过）：GET /app/xxx 返回 index.html。
