import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import {
  assertApiError,
  createClient,
  day,
  isoAt,
  makeTempWorkspace,
  planInput,
  readStore,
  shanghaiToday,
  startServer,
  writeStore,
} from "./helpers.mjs";
import { addDays, dateToDay, getShanghaiToday, isoAtUtc, weekdayOf, weekdayLabelOf } from "../server/dates.mjs";
import {
  buildAttributeStats,
  computeStreaks,
  getLevelInfo,
  isPlanScheduledOn,
  levelStart,
  xpForMinutes,
} from "../server/growth.mjs";

const catalog = JSON.parse(fs.readFileSync(new URL("../shared/catalog.json", import.meta.url), "utf8"));
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function expectApiError(response, status, code, field) {
  assertApiError(assert, response, status, code, field);
}

function assertIso(value) {
  assert.equal(typeof value, "string");
  assert.ok(!Number.isNaN(Date.parse(value)), `not an ISO timestamp: ${value}`);
}

function assertClose(actual, expected, epsilon = 1e-12) {
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);
}

function weekStartOf(dateValue) {
  return addDays(dateValue, -((weekdayOf(dateValue) + 6) % 7));
}

async function registerUser(client, overrides = {}) {
  const email = overrides.email ?? `user-${crypto.randomUUID()}@example.com`;
  const payload = { name: "测试用户", email, password: "password123", ...overrides };
  const response = await client.post("/api/auth/register", payload);
  assert.equal(response.status, 201, response.text);
  return { response, email: payload.email.trim().toLowerCase(), password: payload.password, state: response.body.state };
}

async function createPlan(client, today, overrides = {}) {
  const response = await client.post("/api/plans", { ...planInput(today, overrides), date: today });
  assert.equal(response.status, 201, response.text);
  return response.body.plan;
}

function attributeById(state, id) {
  return state.stats.attributes.find((attribute) => attribute.id === id);
}

function achievementById(state, id) {
  return state.stats.achievements.find((achievement) => achievement.id === id);
}

function sortedIds(list) {
  return list.map((item) => item.id).sort();
}

test("注册、Cookie 会话与初始 AppState", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  const server = await startServer(t, { dataFile, serveStatic: false });
  const client = createClient(server.baseUrl);

  const health = await client.get("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  assertIso(health.body.time);
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal(health.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(health.headers.get("x-frame-options"), "SAMEORIGIN");

  const meta = await client.get("/api/meta");
  assert.equal(meta.status, 200);
  assert.deepEqual(meta.body, catalog);

  const registered = await client.post("/api/auth/register", {
    name: "  小光  ",
    email: "  Hello@Example.COM ",
    password: "  password123  ",
    date: "2026-05-20",
  });
  assert.ok([200, 201].includes(registered.status), registered.text);
  assert.equal(registered.status, 201);
  const state = registered.body.state;
  assert.deepEqual(Object.keys(state).sort(), ["checkins", "plans", "stats", "today", "user"]);
  assert.equal(state.today, "2026-05-20");
  assert.deepEqual(Object.keys(state.user).sort(), ["archetypeId", "createdAt", "email", "id", "motto", "name", "onboardingComplete"]);
  assert.match(state.user.id, UUID_RE);
  assert.equal(state.user.name, "小光");
  assert.equal(state.user.email, "hello@example.com");
  assert.equal(state.user.archetypeId, null);
  assert.equal(state.user.motto, "");
  assert.equal(state.user.onboardingComplete, false);
  assertIso(state.user.createdAt);
  assert.deepEqual(state.plans, []);
  assert.deepEqual(state.checkins, []);

  const stats = state.stats;
  assert.equal(stats.xp, 0);
  assert.deepEqual(stats.levelInfo, {
    level: 1,
    title: "初行者",
    xp: 0,
    currentLevelXp: 0,
    nextLevelXp: 120,
    xpToNext: 120,
    progress: 0,
  });
  assert.equal(stats.currentStreak, 0);
  assert.equal(stats.bestStreak, 0);
  assert.equal(stats.totalDays, 0);
  assert.equal(stats.totalCheckins, 0);
  assert.equal(stats.todayXp, 0);
  assert.equal(stats.weekXp, 0);
  assert.equal(stats.perfectDays, 0);
  assert.equal(stats.todayDone, 0);
  assert.equal(stats.todayTotal, 0);
  assert.equal(stats.todayProgress, 0);
  assert.equal(stats.todayChecked, false);
  assert.deepEqual(stats.attributes.map((attribute) => attribute.id), ["body", "mind", "focus", "craft", "spirit"]);
  for (const attribute of stats.attributes) {
    assert.equal(attribute.xp, 0);
    assert.equal(attribute.level, 1);
    assert.equal(attribute.progress, 0);
    assert.equal(attribute.xpToNext, 80);
    assert.equal(typeof attribute.label, "string");
    assert.equal(typeof attribute.color, "string");
  }
  assert.deepEqual(stats.achievements.map((achievement) => achievement.id), catalog.achievements.map((achievement) => achievement.id));
  for (const achievement of stats.achievements) {
    assert.equal(achievement.unlocked, false);
    assert.equal(achievement.progress, 0);
    assert.equal(achievement.unlockedAt, null);
    assert.equal(typeof achievement.target, "number");
  }
  assert.equal(stats.week.length, 7);
  assert.deepEqual(stats.week.map((item) => item.weekday), ["一", "二", "三", "四", "五", "六", "日"]);
  const weekStart = weekStartOf("2026-05-20");
  assert.deepEqual(stats.week.map((item) => item.date), Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)));
  const todayIndex = (weekdayOf("2026-05-20") + 6) % 7;
  stats.week.forEach((item, index) => {
    assert.equal(item.xp, 0);
    assert.equal(item.count, 0);
    assert.equal(item.planned, 0);
    assert.equal(item.done, 0);
    assert.equal(item.isToday, index === todayIndex);
    assert.equal(item.isFuture, index > todayIndex);
  });
  assert.deepEqual(stats.daily, {});
  assert.deepEqual(stats.agenda, []);
  assert.deepEqual(stats.planStats, {});
  assert.deepEqual(stats.recentActivity, []);

  assert.equal(registered.setCookies.length, 1);
  const setCookie = registered.setCookies[0];
  assert.match(setCookie, /^xg_session=[0-9a-f]{64};/);
  assert.match(setCookie, /;\s*Path=\//i);
  assert.match(setCookie, /;\s*HttpOnly/i);
  assert.match(setCookie, /;\s*SameSite=Lax/i);
  assert.match(setCookie, /;\s*Max-Age=2592000/i);
  assert.match(setCookie, /;\s*Expires=/i);
  assert.doesNotMatch(setCookie, /;\s*Secure(?:;|$)/i);
  assert.ok(client.getCookie());

  const restored = await client.get("/api/state?date=2026-06-01");
  assert.equal(restored.status, 200);
  assert.equal(restored.body.today, "2026-06-01");
  assert.deepEqual(restored.body.user, state.user);
  assert.deepEqual(restored.body.plans, []);
  assert.deepEqual(restored.body.checkins, []);

  const fallback = await client.get("/api/state?date=2026-02-30");
  assert.equal(fallback.status, 200);
  assert.equal(fallback.body.today, getShanghaiToday(new Date()));

  const anonymous = createClient(server.baseUrl);
  expectApiError(await anonymous.get("/api/state"), 401, "UNAUTHORIZED");

  const duplicate = await anonymous.post("/api/auth/register", {
    name: "另一个人",
    email: "  HELLO@example.com ",
    password: "password456",
  });
  expectApiError(duplicate, 409, "EMAIL_TAKEN");
  assert.equal(duplicate.body.error.message, "这个邮箱已经注册过了，直接登录吧");
  assert.equal(duplicate.setCookies.length, 0);

  const validationCases = [
    { payload: { name: "", email: "new@example.com", password: "password123" }, field: "name" },
    { payload: { name: "长".repeat(21), email: "new@example.com", password: "password123" }, field: "name" },
    { payload: { name: "有效", email: "invalid-email", password: "password123" }, field: "email" },
    { payload: { name: "有效", email: "a@b", password: "password123" }, field: "email" },
    { payload: { name: "有效", email: "new@example.com", password: "short7!" }, field: "password" },
    { payload: { name: "有效", email: "new@example.com", password: "x".repeat(73) }, field: "password" },
  ];
  for (const item of validationCases) {
    const response = await anonymous.post("/api/auth/register", item.payload);
    expectApiError(response, 400, "VALIDATION_ERROR", item.field);
  }

  const disk = readStore(dataFile);
  assert.equal(disk.users.length, 1);
  const stored = disk.users[0];
  assert.equal(stored.password, undefined);
  assert.match(stored.passwordSalt, /^[0-9a-f]{32}$/);
  assert.match(stored.passwordHash, /^[0-9a-f]{128}$/);
  assert.equal(stored.isDemo, false);
  assert.deepEqual(stored.meta, { totalPlansCreated: 0 });
  const derived = crypto.scryptSync("password123", Buffer.from(stored.passwordSalt, "hex"), 64);
  assert.equal(derived.toString("hex"), stored.passwordHash);
  const rawDisk = fs.readFileSync(dataFile, "utf8");
  assert.ok(!rawDisk.includes("password123"));
  assert.ok(!rawDisk.includes(client.getCookie()));
  assert.equal(disk.sessions.length, 1);
  assert.equal(disk.sessions[0].tokenHash, crypto.createHash("sha256").update(client.getCookie()).digest("hex"));
  assert.equal(Date.parse(disk.sessions[0].expiresAt) - Date.parse(disk.sessions[0].createdAt), 30 * 24 * 60 * 60 * 1000);
  assert.ok(!fs.existsSync(`${dataFile}.tmp`));

  const boundaryClient = createClient(server.baseUrl);
  const boundary = await boundaryClient.post("/api/auth/register", {
    name: "名".repeat(20),
    email: "  Boundary@Example.com ",
    password: "12345678",
  });
  assert.equal(boundary.status, 201, boundary.text);
  assert.equal(boundary.body.state.user.name, "名".repeat(20));
  assert.equal(boundary.body.state.user.email, "boundary@example.com");
});

test("登录、退出与受保护接口鉴权", async (t) => {
  const dir = makeTempWorkspace(t);
  const server = await startServer(t, { dataFile: path.join(dir, "store.json"), serveStatic: false });
  const client = createClient(server.baseUrl);
  await registerUser(client, { email: "auth@example.com", password: "correct-horse" });
  const firstToken = client.getCookie();
  assert.ok(firstToken);

  let response = await client.post("/api/auth/logout");
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { ok: true });
  assert.equal(client.getCookie(), null);
  assert.match(response.setCookies[0], /Max-Age=0/i);
  assert.match(response.setCookies[0], /Expires=Thu, 01 Jan 1970 00:00:00 GMT/);
  expectApiError(await client.get("/api/state"), 401, "UNAUTHORIZED");

  response = await client.post("/api/auth/logout");
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { ok: true });

  response = await client.post("/api/auth/login", { email: "auth@example.com", password: "wrong-password" });
  expectApiError(response, 401, "INVALID_CREDENTIALS");
  assert.equal(response.body.error.message, "邮箱或密码不正确");
  assert.equal(response.setCookies.length, 0);
  response = await client.post("/api/auth/login", { email: "nobody@example.com", password: "whatever-long" });
  expectApiError(response, 401, "INVALID_CREDENTIALS");
  assert.equal(response.body.error.message, "邮箱或密码不正确");

  response = await client.post("/api/auth/login", {
    email: "  AUTH@Example.COM ",
    password: "  correct-horse  ",
    date: "2026-06-15",
  });
  assert.equal(response.status, 200, response.text);
  assert.equal(response.body.state.today, "2026-06-15");
  assert.equal(response.body.state.user.email, "auth@example.com");
  assert.ok(client.getCookie());
  assert.ok(client.getCookie() !== firstToken, "login should issue a fresh session token");
  assert.match(response.setCookies[0], /HttpOnly/i);
  const restored = await client.get("/api/state?date=2026-06-16");
  assert.equal(restored.status, 200);
  assert.equal(restored.body.today, "2026-06-16");
  assert.equal(restored.body.user.email, "auth@example.com");

  const anonymous = createClient(server.baseUrl);
  const today = shanghaiToday();
  const protectedCalls = [
    ["GET", "/api/state"],
    ["PATCH", "/api/me", { name: "未登录用户" }],
    ["POST", "/api/plans", planInput(today)],
    ["PATCH", "/api/plans/not-a-real-plan", { title: "未登录修改" }],
    ["DELETE", "/api/plans/not-a-real-plan"],
    ["POST", "/api/checkins/toggle", { planId: "p", taskId: "t", date: today }],
  ];
  for (const [method, pathname, body] of protectedCalls) {
    const call = await anonymous.request(method, pathname, { body });
    expectApiError(call, 401, "UNAUTHORIZED");
  }
  assert.equal((await anonymous.get("/api/health")).status, 200);
  assert.equal((await anonymous.get("/api/meta")).status, 200);
  assert.equal((await anonymous.post("/api/auth/logout")).status, 200);
});

test("登录失败限流：10 分钟窗口、按 IP+邮箱隔离、成功清空计数", async (t) => {
  const dir = makeTempWorkspace(t);
  const server = await startServer(t, { dataFile: path.join(dir, "store.json"), serveStatic: false });
  for (const [email, password] of [
    ["limit@example.com", "limit-password"],
    ["other@example.com", "other-password"],
    ["reset@example.com", "reset-password"],
  ]) {
    const setupClient = createClient(server.baseUrl);
    const registered = await setupClient.post("/api/auth/register", { name: "限流测试", email, password });
    assert.equal(registered.status, 201, registered.text);
  }

  const attacker = createClient(server.baseUrl);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await attacker.post("/api/auth/login", { email: "LIMIT@example.com ", password: "wrong-password" });
    expectApiError(response, 401, "INVALID_CREDENTIALS");
  }
  const blocked = await attacker.post("/api/auth/login", { email: "limit@example.com", password: "limit-password" });
  expectApiError(blocked, 429, "TOO_MANY_ATTEMPTS");
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);

  const other = await attacker.post("/api/auth/login", { email: "other@example.com", password: "other-password" });
  assert.equal(other.status, 200, "another email from the same IP must not be blocked");

  const resetClient = createClient(server.baseUrl);
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const response = await resetClient.post("/api/auth/login", { email: "reset@example.com", password: "wrong-password" });
    expectApiError(response, 401, "INVALID_CREDENTIALS");
  }
  assert.equal((await resetClient.post("/api/auth/login", { email: "reset@example.com", password: "reset-password" })).status, 200);
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const response = await resetClient.post("/api/auth/login", { email: "reset@example.com", password: "wrong-password" });
    expectApiError(response, 401, "INVALID_CREDENTIALS");
  }
  const afterReset = await resetClient.post("/api/auth/login", { email: "reset@example.com", password: "reset-password" });
  assert.equal(afterReset.status, 200, "a successful login must clear the failure counter");
});

test("PATCH /api/me：资料更新、日期优先级与字段校验", async (t) => {
  const dir = makeTempWorkspace(t);
  const server = await startServer(t, { dataFile: path.join(dir, "store.json"), serveStatic: false });
  const client = createClient(server.baseUrl);
  await registerUser(client);

  let response = await client.patch("/api/me?date=2026-03-02", {
    archetypeId: "scholar",
    onboardingComplete: true,
    date: "2026-03-01",
  });
  assert.equal(response.status, 200, response.text);
  assert.equal(response.body.state.today, "2026-03-02", "query date takes precedence over body date");
  assert.equal(response.body.state.user.archetypeId, "scholar");
  assert.equal(response.body.state.user.onboardingComplete, true);

  response = await client.patch("/api/me", { name: "  追光者  ", motto: "  慢慢来，比较快。  " });
  assert.equal(response.status, 200);
  assert.equal(response.body.state.user.name, "追光者");
  assert.equal(response.body.state.user.motto, "慢慢来，比较快。");

  const invalids = [
    [{ name: "   ", archetypeId: "not-a-real-archetype" }, "name"],
    [{ onboardingComplete: "yes" }, "onboardingComplete"],
    [{ motto: "字".repeat(61) }, "motto"],
    [{ archetypeId: "wanderer", motto: "座右铭", onboardingComplete: false, name: "新名字" }, null],
  ];
  for (const invalid of invalids.slice(0, 3)) {
    response = await client.patch("/api/me", invalid[0]);
    expectApiError(response, 400, "VALIDATION_ERROR", invalid[1]);
  }
  assert.equal((await client.get("/api/state")).body.user.archetypeId, "scholar");
  response = await client.patch("/api/me", { archetypeId: "not-a-real-archetype" });
  expectApiError(response, 400, "VALIDATION_ERROR", "archetypeId");

  for (const payload of [{}, { date: "2026-03-01" }, { xp: 999999, level: 99, email: "hacker@example.com", meta: { totalPlansCreated: 99 } }]) {
    response = await client.patch("/api/me", payload);
    expectApiError(response, 400, "VALIDATION_ERROR");
  }

  response = await client.patch("/api/me", { name: "合规改名", xp: 999999, level: 99 });
  assert.equal(response.status, 200);
  assert.equal(response.body.state.user.name, "合规改名");
  assert.equal(response.body.state.user.email.includes("hacker"), false);
  assert.equal(response.body.state.stats.xp, 0);
  assert.equal(response.body.state.stats.levelInfo.level, 1);

  response = await client.patch("/api/me", { archetypeId: null, motto: "" });
  assert.equal(response.status, 200);
  assert.equal(response.body.state.user.archetypeId, null);
  assert.equal(response.body.state.user.motto, "");
});

test("计划创建：字段校验、服务端 XP 与议程/周统计/计划统计", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  const server = await startServer(t, { dataFile, serveStatic: false });
  const client = createClient(server.baseUrl);
  const owner = await registerUser(client, { email: "planner@example.com" });
  const today = shanghaiToday();
  const base = planInput(today, { startDate: today, weeks: 1 });
  const nineTasks = Array.from({ length: 9 }, (_, index) => ({ title: `任务${index}`, minutes: 10 }));
  const invalidCases = [
    ["缺少标题", { ...base, title: undefined }, "title"],
    ["空白标题", { ...base, title: "   " }, "title"],
    ["标题过长", { ...base, title: "题".repeat(31) }, "title"],
    ["领域非法", { ...base, domain: "sports" }, "domain"],
    ["初心过长", { ...base, why: "初".repeat(81) }, "why"],
    ["日期非法", { ...base, startDate: "2026-02-30" }, "startDate"],
    ["周期为 0", { ...base, weeks: 0 }, "weeks"],
    ["周期为 53", { ...base, weeks: 53 }, "weeks"],
    ["周期非整数", { ...base, weeks: 2.5 }, "weeks"],
    ["星期为空", { ...base, daysOfWeek: [] }, "daysOfWeek"],
    ["星期重复", { ...base, daysOfWeek: [1, 1] }, "daysOfWeek"],
    ["星期越界", { ...base, daysOfWeek: [7] }, "daysOfWeek"],
    ["任务为空", { ...base, tasks: [] }, "tasks"],
    ["任务超过 8 个", { ...base, tasks: nineTasks }, "tasks"],
    ["任务名过长", { ...base, tasks: [{ title: "务".repeat(25), minutes: 10 }] }, "tasks"],
    ["任务时长为 0", { ...base, tasks: [{ title: "任务", minutes: 0 }] }, "tasks"],
    ["任务时长超过 180", { ...base, tasks: [{ title: "任务", minutes: 181 }] }, "tasks"],
    ["任务时长非数字", { ...base, tasks: [{ title: "任务", minutes: "20" }] }, "tasks"],
    ["状态非法", { ...base, status: "done" }, "status"],
  ];
  for (const [label, payload, field] of invalidCases) {
    const response = await client.post("/api/plans", { ...payload, date: today });
    try {
      expectApiError(response, 400, "VALIDATION_ERROR", field);
    } catch (error) {
      error.message = `${label}: ${error.message}`;
      throw error;
    }
  }
  const emptyState = (await client.get(`/api/state?date=${today}`)).body;
  assert.equal(emptyState.plans.length, 0);
  assert.equal(emptyState.stats.achievements.find((item) => item.id === "planner").unlocked, false);
  assert.equal(readStore(dataFile).users[0].meta.totalPlansCreated, 0);

  const input = planInput(today, {
    title: "  晨间计划  ",
    domain: "study",
    why: "  让心更静  ",
    startDate: today,
    weeks: 1,
    tasks: [
      { title: "  阅读  ", minutes: 10, xp: 9999 },
      { title: "听力", minutes: 20.4 },
      { title: "写作", minutes: 40 },
      { title: "复盘", minutes: 60 },
    ],
  });
  const created = await client.post("/api/plans", { ...input, date: today });
  assert.equal(created.status, 201, created.text);
  const plan = created.body.plan;
  const state = created.body.state;
  assert.match(plan.id, UUID_RE);
  assert.equal(plan.title, "晨间计划");
  assert.equal(plan.domain, "study");
  assert.equal(plan.why, "让心更静");
  assert.equal(plan.startDate, today);
  assert.equal(plan.weeks, 1);
  assert.deepEqual(plan.daysOfWeek, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(plan.status, "active");
  assertIso(plan.createdAt);
  assert.equal(plan.updatedAt, plan.createdAt);
  assert.equal(Object.hasOwn(plan, "userId"), false);
  assert.equal(Object.hasOwn(plan, "meta"), false);
  assert.deepEqual(plan.tasks.map((task) => task.title), ["阅读", "听力", "写作", "复盘"]);
  assert.deepEqual(plan.tasks.map((task) => task.minutes), [10, 20, 40, 60]);
  assert.deepEqual(plan.tasks.map((task) => task.xp), [10, 15, 20, 25]);
  assert.equal(new Set(plan.tasks.map((task) => task.id)).size, 4);
  for (const task of plan.tasks) assert.match(task.id, UUID_RE);
  assert.equal(state.today, today);
  assert.equal(state.plans.length, 1);
  assert.deepEqual(state.plans[0], plan);
  assert.equal(state.plans[0].userId, undefined);
  assert.equal(readStore(dataFile).users[0].meta.totalPlansCreated, 1);

  const stats = state.stats;
  assert.equal(stats.xp, 0);
  assert.equal(stats.levelInfo.level, 1);
  assert.equal(stats.agenda.length, 1);
  assert.deepEqual(stats.agenda, [{
    planId: plan.id,
    planTitle: "晨间计划",
    domain: "study",
    why: "让心更静",
    done: 0,
    total: 4,
    tasks: plan.tasks.map((task) => ({
      taskId: task.id,
      title: task.title,
      minutes: task.minutes,
      xp: task.xp,
      done: false,
      checkinId: null,
    })),
  }]);
  assert.equal(stats.todayDone, 0);
  assert.equal(stats.todayTotal, 4);
  assert.equal(stats.todayProgress, 0);
  assert.equal(stats.todayChecked, false);
  assert.equal(stats.todayXp, 0);
  assert.equal(stats.weekXp, 0);
  assert.equal(stats.totalDays, 0);
  assert.equal(stats.totalCheckins, 0);
  assert.equal(stats.currentStreak, 0);
  assert.equal(stats.bestStreak, 0);
  assert.equal(stats.perfectDays, 0);

  const planStat = stats.planStats[plan.id];
  assert.deepEqual(Object.keys(planStat).sort(), [
    "checkedDays", "completionRate", "isActiveToday", "planId", "progressPercent",
    "scheduledDaysSoFar", "scheduledDaysTotal", "todayDone", "todayTotal", "totalCheckins", "totalXp",
  ].sort());
  assert.equal(planStat.planId, plan.id);
  assert.equal(planStat.scheduledDaysTotal, 7);
  assert.equal(planStat.scheduledDaysSoFar, 1);
  assert.equal(planStat.checkedDays, 0);
  assert.equal(planStat.completionRate, 0);
  assertClose(planStat.progressPercent, (1 / 7) * 100);
  assert.equal(planStat.todayDone, 0);
  assert.equal(planStat.todayTotal, 4);
  assert.equal(planStat.totalXp, 0);
  assert.equal(planStat.totalCheckins, 0);
  assert.equal(planStat.isActiveToday, true);

  const weekStart = weekStartOf(today);
  assert.equal(stats.week.length, 7);
  stats.week.forEach((item, index) => {
    const date = addDays(weekStart, index);
    const offset = dateToDay(date) - dateToDay(today);
    assert.equal(item.date, date);
    assert.equal(item.weekday, weekdayLabelOf(date));
    assert.equal(item.xp, 0);
    assert.equal(item.count, 0);
    assert.equal(item.planned, offset >= 0 && offset <= 6 ? 4 : 0);
    assert.equal(item.done, 0);
    assert.equal(item.isToday, date === today);
    assert.equal(item.isFuture, offset > 0);
  });
  assert.deepEqual(stats.daily, {});
  assert.deepEqual(stats.recentActivity, []);

  assert.equal(stats.attributes.length, 5);
  for (const attribute of stats.attributes) assert.equal(attribute.xp, 0);
  const unlocked = stats.achievements.filter((item) => item.unlocked).map((item) => item.id);
  assert.deepEqual(unlocked, ["planner"]);
  const planner = achievementById(state, "planner");
  assert.equal(planner.progress, 1);
  assertIso(planner.unlockedAt);
  assert.equal(achievementById(state, "first-step").unlockedAt, null);
  assert.equal(state.user.email, owner.email);
});

test("计划 PATCH/DELETE：暂停恢复、任务 ID 复用、旧打卡保留与权限隔离", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  const server = await startServer(t, { dataFile, serveStatic: false });
  const baseUrl = server.baseUrl;
  const client = createClient(baseUrl);
  const owner = await registerUser(client, { email: "owner@example.com" });
  const today = shanghaiToday();
  const plan = await createPlan(client, today, {
    startDate: day(-2, today),
    weeks: 2,
    tasks: [{ title: "拉伸一", minutes: 10 }, { title: "慢跑二", minutes: 20 }],
  });
  const [taskA, taskB] = plan.tasks;

  let response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: taskA.id, date: today });
  assert.equal(response.status, 200, response.text);
  response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: taskB.id, date: today });
  assert.equal(response.status, 200, response.text);
  let state = response.body.state;
  assert.equal(state.stats.xp, 25);
  assert.equal(state.stats.todayDone, 2);
  assert.equal(state.stats.todayTotal, 2);
  assert.equal(attributeById(state, "body").xp, 25);

  response = await client.patch(`/api/plans/${plan.id}`, { status: "paused", date: today });
  assert.equal(response.status, 200, response.text);
  let paused = response.body.plan;
  state = response.body.state;
  assert.equal(paused.status, "paused");
  assert.equal(paused.id, plan.id);
  assert.equal(paused.createdAt, plan.createdAt);
  assertIso(paused.updatedAt);
  assert.ok(Date.parse(paused.updatedAt) >= Date.parse(plan.createdAt));
  assert.equal(state.today, today);
  assert.equal(state.plans[0].status, "paused");
  assert.deepEqual(state.stats.agenda, []);
  assert.equal(state.stats.todayDone, 0);
  assert.equal(state.stats.todayTotal, 0);
  assert.equal(state.stats.todayProgress, 0);
  assert.equal(state.stats.todayChecked, true);
  assert.equal(state.stats.todayXp, 25);
  assert.equal(state.stats.xp, 25);
  let ps = state.stats.planStats[plan.id];
  assert.equal(ps.checkedDays, 1);
  assert.equal(ps.scheduledDaysSoFar, 3);
  assert.equal(ps.scheduledDaysTotal, 14);
  assert.equal(ps.completionRate, 1 / 3);
  assertClose(ps.progressPercent, (3 / 14) * 100);
  assert.equal(ps.todayDone, 0);
  assert.equal(ps.todayTotal, 0);
  assert.equal(ps.totalXp, 25);
  assert.equal(ps.totalCheckins, 2);
  assert.equal(ps.isActiveToday, false);
  let todayEntry = state.stats.week.find((item) => item.isToday);
  assert.equal(todayEntry.planned, 0);
  assert.equal(todayEntry.done, 0);
  assert.equal(todayEntry.xp, 25);
  assert.equal(todayEntry.count, 2);

  response = await client.patch(`/api/plans/${plan.id}`, { status: "active" });
  assert.equal(response.status, 200, response.text);
  state = response.body.state;
  assert.equal(response.body.plan.status, "active");
  assert.equal(state.stats.agenda.length, 1);
  assert.equal(state.stats.agenda[0].done, 2);
  assert.equal(state.stats.agenda[0].total, 2);
  assert.equal(state.stats.todayDone, 2);
  assert.equal(state.stats.todayTotal, 2);
  assert.equal(state.stats.todayProgress, 1);
  ps = state.stats.planStats[plan.id];
  assert.equal(ps.isActiveToday, true);
  assert.equal(ps.todayDone, 2);
  assert.equal(ps.todayTotal, 2);
  todayEntry = state.stats.week.find((item) => item.isToday);
  assert.equal(todayEntry.planned, 2);
  assert.equal(todayEntry.done, 2);

  response = await client.patch(`/api/plans/${plan.id}`, {
    date: today,
    tasks: [
      { title: "拉伸升级", minutes: 40, xp: 9999 },
      { title: "核心训练", minutes: 60 },
    ],
  });
  assert.equal(response.status, 200, response.text);
  let updated = response.body.plan;
  state = response.body.state;
  assert.equal(updated.tasks.length, 2);
  assert.equal(updated.tasks[0].id, taskA.id, "same index should reuse the old task id");
  assert.equal(updated.tasks[1].id, taskB.id);
  assert.deepEqual(updated.tasks.map((task) => task.xp), [20, 25]);
  assert.equal(updated.tasks[0].title, "拉伸升级");
  assert.equal(updated.tasks[1].title, "核心训练");
  assert.equal(state.stats.xp, 25, "old checkins keep their stored xp");
  assert.deepEqual(state.checkins.map((checkin) => checkin.xp).sort((a, b) => a - b), [10, 15]);
  assert.equal(state.stats.agenda[0].done, 2, "reused task ids keep old checkins attached");
  assert.equal(state.stats.agenda[0].tasks[0].title, "拉伸升级");
  ps = state.stats.planStats[plan.id];
  assert.equal(ps.totalXp, 25);
  assert.equal(ps.totalCheckins, 2);
  assert.equal(ps.checkedDays, 1);
  assert.deepEqual(new Set(state.stats.recentActivity.map((item) => item.taskTitle)), new Set(["拉伸升级", "核心训练"]));

  response = await client.patch(`/api/plans/${plan.id}`, { tasks: [{ title: "无效任务", minutes: 0 }] });
  expectApiError(response, 400, "VALIDATION_ERROR", "tasks");
  assert.equal((await client.get(`/api/state?date=${today}`)).body.plans[0].tasks[0].title, "拉伸升级");

  response = await client.patch(`/api/plans/${plan.id}`, { tasks: [{ title: "唯一任务", minutes: 10 }] });
  assert.equal(response.status, 200, response.text);
  updated = response.body.plan;
  state = response.body.state;
  assert.equal(updated.tasks.length, 1);
  assert.equal(updated.tasks[0].id, taskA.id);
  assert.equal(updated.tasks[0].xp, 10);
  assert.equal(state.checkins.length, 2, "checkins of removed tasks are retained");
  assert.equal(state.stats.xp, 25);
  assert.equal(state.stats.todayDone, 1);
  assert.equal(state.stats.todayTotal, 1);
  assert.equal(state.stats.agenda[0].total, 1);
  ps = state.stats.planStats[plan.id];
  assert.equal(ps.totalXp, 25);
  assert.equal(ps.totalCheckins, 2);
  assert.equal(ps.checkedDays, 1);
  const removedActivity = state.stats.recentActivity.find((item) => item.taskId === taskB.id);
  assert.ok(removedActivity, "the removed task checkin should still appear in recent activity");
  assert.equal(removedActivity.taskTitle, "已移除任务");
  assert.equal(removedActivity.planTitle, "晨间成长计划");
  const keptActivity = state.stats.recentActivity.find((item) => item.taskId === taskA.id);
  assert.equal(keptActivity.taskTitle, "唯一任务");

  response = await client.patch(`/api/plans/${plan.id}`, {
    tasks: [{ title: "任务A", minutes: 10 }, { title: "任务C", minutes: 20 }],
  });
  assert.equal(response.status, 200, response.text);
  updated = response.body.plan;
  state = response.body.state;
  assert.equal(updated.tasks[0].id, taskA.id);
  assert.notEqual(updated.tasks[1].id, taskB.id, "a newly appended item gets a new id");
  assert.ok(![taskA.id, taskB.id].includes(updated.tasks[1].id));
  assert.equal(updated.tasks[1].xp, 15);
  assert.equal(state.stats.todayDone, 1);
  assert.equal(state.stats.todayTotal, 2);
  assert.equal(state.stats.xp, 25);
  assert.equal(state.stats.planStats[plan.id].totalCheckins, 2);

  const invalidPatches = [
    [{}, null],
    [{ date: today }, null],
    [{ status: "done" }, "status"],
    [{ title: "题".repeat(31) }, "title"],
    [{ weeks: 53 }, "weeks"],
    [{ tasks: [] }, "tasks"],
    [{ daysOfWeek: [1, 1] }, "daysOfWeek"],
  ];
  for (const [payload, field] of invalidPatches) {
    response = await client.patch(`/api/plans/${plan.id}`, payload);
    expectApiError(response, 400, "VALIDATION_ERROR", field);
  }
  response = await client.patch(`/api/plans/${crypto.randomUUID()}`, { title: "不存在" });
  expectApiError(response, 404, "PLAN_NOT_FOUND");

  const other = createClient(baseUrl);
  await registerUser(other, { email: "other-owner@example.com" });
  response = await other.patch(`/api/plans/${plan.id}`, { title: "被篡改", date: today });
  expectApiError(response, 404, "PLAN_NOT_FOUND");
  response = await other.del(`/api/plans/${plan.id}?date=${today}`);
  expectApiError(response, 404, "PLAN_NOT_FOUND");
  assert.equal((await other.get(`/api/state?date=${today}`)).body.plans.length, 0);
  const ownerBeforeDelete = (await client.get(`/api/state?date=${today}`)).body;
  assert.equal(ownerBeforeDelete.plans.length, 1);
  assert.equal(ownerBeforeDelete.plans[0].title, "晨间成长计划");
  assert.equal(ownerBeforeDelete.stats.xp, 25);

  response = await client.del(`/api/plans/${plan.id}?date=2026-07-01`);
  assert.equal(response.status, 200, response.text);
  state = response.body.state;
  assert.equal(state.today, "2026-07-01");
  assert.deepEqual(state.plans, []);
  assert.deepEqual(state.checkins, []);
  assert.equal(state.stats.xp, 0);
  assert.equal(state.stats.levelInfo.level, 1);
  assert.equal(state.stats.totalDays, 0);
  assert.equal(state.stats.totalCheckins, 0);
  assert.equal(state.stats.currentStreak, 0);
  assert.equal(state.stats.bestStreak, 0);
  assert.equal(state.stats.todayXp, 0);
  assert.equal(state.stats.weekXp, 0);
  assert.equal(state.stats.todayChecked, false);
  assert.equal(state.stats.perfectDays, 0);
  assert.deepEqual(state.stats.agenda, []);
  assert.deepEqual(state.stats.planStats, {});
  assert.deepEqual(state.stats.recentActivity, []);
  assert.deepEqual(state.stats.daily, {});
  for (const attribute of state.stats.attributes) assert.equal(attribute.xp, 0);
  assert.equal(achievementById(state, "first-step").unlocked, false);
  assert.equal(achievementById(state, "planner").unlocked, true);
  assert.equal(achievementById(state, "planner").progress, 1);
  const afterDeleteDisk = readStore(dataFile);
  assert.equal(afterDeleteDisk.plans.length, 0);
  assert.equal(afterDeleteDisk.checkins.length, 0);
  assert.equal(afterDeleteDisk.users.find((user) => user.email === owner.email).meta.totalPlansCreated, 1);

  response = await client.del(`/api/plans/${plan.id}`);
  expectApiError(response, 404, "PLAN_NOT_FOUND");
  response = await client.post("/api/plans", { ...planInput(today, { title: "重新开始" }), date: today });
  assert.equal(response.status, 201, response.text);
  assert.equal(response.body.plan.status, "active");
  assert.equal(readStore(dataFile).users.find((user) => user.email === owner.email).meta.totalPlansCreated, 2);
});

test("计划数量上限 30（含归档）与 totalPlansCreated 不回退", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  const server = await startServer(t, { dataFile, serveStatic: false });
  const client = createClient(server.baseUrl);
  await registerUser(client, { email: "many@example.com" });
  const today = shanghaiToday();
  const ids = [];
  for (let index = 0; index < 30; index += 1) {
    const response = await client.post("/api/plans", {
      ...planInput(today, {
        title: `计划 ${index + 1}`,
        startDate: today,
        weeks: 1,
        tasks: [{ title: "每日一步", minutes: 10 }],
      }),
      date: today,
    });
    assert.equal(response.status, 201, response.text);
    ids.push(response.body.plan.id);
  }
  let state = (await client.get(`/api/state?date=${today}`)).body;
  assert.equal(state.plans.length, 30);
  assert.equal(state.stats.achievements.find((item) => item.id === "planner").progress, 1);
  const triPlan = state.stats.achievements.find((item) => item.id === "tri-plan");
  assert.equal(triPlan.unlocked, true);
  assert.equal(triPlan.progress, 3);
  assert.equal(readStore(dataFile).users[0].meta.totalPlansCreated, 30);

  let response = await client.post("/api/plans", { ...planInput(today, { title: "第 31 个" }), date: today });
  expectApiError(response, 409, "PLAN_LIMIT");
  assert.equal((await client.get(`/api/state?date=${today}`)).body.plans.length, 30);

  response = await client.patch(`/api/plans/${ids[0]}`, { status: "archived", date: today });
  assert.equal(response.status, 200, response.text);
  response = await client.post("/api/plans", { ...planInput(today, { title: "归档不计入上限" }), date: today });
  expectApiError(response, 409, "PLAN_LIMIT");
  response = await client.del(`/api/plans/${ids[0]}?date=${today}`);
  assert.equal(response.status, 200, response.text);
  response = await client.post("/api/plans", { ...planInput(today, { title: "新计划" }), date: today });
  assert.equal(response.status, 201, response.text);
  assert.equal(response.body.state.plans.length, 30);
  const disk = readStore(dataFile);
  assert.equal(disk.plans.length, 30);
  assert.equal(disk.users[0].meta.totalPlansCreated, 31);
  state = response.body.state;
  assert.equal(state.stats.achievements.find((item) => item.id === "planner").progress, 1);
});

test("打卡 toggle：XP 与统计同步、撤销扣回、日期和排期校验、用户隔离", async (t) => {
  const dir = makeTempWorkspace(t);
  const server = await startServer(t, { dataFile: path.join(dir, "store.json"), serveStatic: false });
  const baseUrl = server.baseUrl;
  const client = createClient(baseUrl);
  await registerUser(client, { email: "toggle@example.com" });
  const today = shanghaiToday();
  const plan = await createPlan(client, today, {
    startDate: day(-2, today),
    weeks: 2,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    tasks: [
      { title: "拉伸", minutes: 10 },
      { title: "慢跑", minutes: 20 },
      { title: "阅读", minutes: 40 },
    ],
  });
  const [task1, task2, task3] = plan.tasks;

  let response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: task1.id, date: today });
  assert.equal(response.status, 200, response.text);
  assert.deepEqual(response.body.event, {
    action: "checked",
    xpDelta: 10,
    taskId: task1.id,
    planId: plan.id,
    date: today,
    leveledUp: false,
    levelBefore: 1,
    levelAfter: 1,
  });
  let state = response.body.state;
  assert.equal(state.today, today);
  assert.equal(state.checkins.length, 1);
  const checkin = state.checkins[0];
  assert.deepEqual(Object.keys(checkin).sort(), ["createdAt", "date", "id", "planId", "taskId", "xp"]);
  assert.match(checkin.id, UUID_RE);
  assert.equal(checkin.planId, plan.id);
  assert.equal(checkin.taskId, task1.id);
  assert.equal(checkin.date, today);
  assert.equal(checkin.xp, 10);
  assertIso(checkin.createdAt);
  assert.equal(state.stats.xp, 10);
  assert.deepEqual(state.stats.levelInfo, {
    level: 1, title: "初行者", xp: 10, currentLevelXp: 0, nextLevelXp: 120, xpToNext: 110, progress: 10 / 120,
  });
  assert.equal(state.stats.currentStreak, 1);
  assert.equal(state.stats.bestStreak, 1);
  assert.equal(state.stats.totalDays, 1);
  assert.equal(state.stats.totalCheckins, 1);
  assert.equal(state.stats.todayXp, 10);
  assert.equal(state.stats.weekXp, 10);
  assert.equal(state.stats.perfectDays, 0);
  assert.equal(state.stats.todayDone, 1);
  assert.equal(state.stats.todayTotal, 3);
  assert.equal(state.stats.todayProgress, 1 / 3);
  assert.equal(state.stats.todayChecked, true);
  const bodyAttribute = attributeById(state, "body");
  assert.equal(bodyAttribute.xp, 10);
  assert.equal(bodyAttribute.level, 1);
  assert.equal(bodyAttribute.progress, 10 / 80);
  assert.equal(bodyAttribute.xpToNext, 70);
  for (const attribute of state.stats.attributes.filter((item) => item.id !== "body")) {
    assert.equal(attribute.xp, 0);
    assert.equal(attribute.level, 1);
    assert.equal(attribute.progress, 0);
    assert.equal(attribute.xpToNext, 80);
  }
  assert.equal(achievementById(state, "first-step").unlocked, true);
  assert.equal(achievementById(state, "first-step").progress, 1);
  assertIso(achievementById(state, "first-step").unlockedAt);
  assert.equal(achievementById(state, "xp-300").progress, 10);
  assert.equal(achievementById(state, "xp-300").unlocked, false);
  assert.equal(achievementById(state, "streak-3").progress, 1);
  assert.equal(achievementById(state, "streak-3").unlocked, false);
  assert.equal(achievementById(state, "perfect-day").unlocked, false);
  assert.equal(achievementById(state, "perfect-day").progress, 0);
  assert.equal(achievementById(state, "all-round").progress, 1);
  assert.equal(achievementById(state, "all-round").unlocked, false);
  assert.deepEqual(state.stats.daily, { [today]: { xp: 10, count: 1 } });
  assert.deepEqual(state.stats.agenda, [{
    planId: plan.id, planTitle: plan.title, domain: plan.domain, why: plan.why, done: 1, total: 3,
    tasks: plan.tasks.map((task, index) => ({
      taskId: task.id, title: task.title, minutes: task.minutes, xp: task.xp,
      done: index === 0, checkinId: index === 0 ? checkin.id : null,
    })),
  }]);
  let planStat = state.stats.planStats[plan.id];
  assert.equal(planStat.completionRate, 1 / 3);
  assert.equal(planStat.checkedDays, 1);
  assert.equal(planStat.scheduledDaysSoFar, 3);
  assert.equal(planStat.scheduledDaysTotal, 14);
  assertClose(planStat.progressPercent, (3 / 14) * 100);
  assert.equal(planStat.todayDone, 1);
  assert.equal(planStat.todayTotal, 3);
  assert.equal(planStat.totalXp, 10);
  assert.equal(planStat.totalCheckins, 1);
  assert.equal(planStat.isActiveToday, true);
  let todayEntry = state.stats.week.find((item) => item.isToday);
  assert.equal(todayEntry.xp, 10);
  assert.equal(todayEntry.count, 1);
  assert.equal(todayEntry.planned, 3);
  assert.equal(todayEntry.done, 1);
  assert.deepEqual(state.stats.recentActivity, [{
    id: checkin.id, planId: plan.id, planTitle: plan.title, taskId: task1.id, taskTitle: "拉伸",
    date: today, xp: 10, createdAt: checkin.createdAt,
  }]);

  response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: task1.id, date: today });
  assert.equal(response.status, 200, response.text);
  assert.deepEqual(response.body.event, {
    action: "unchecked", xpDelta: -10, taskId: task1.id, planId: plan.id, date: today,
    leveledUp: false, levelBefore: 1, levelAfter: 1,
  });
  state = response.body.state;
  assert.deepEqual(state.checkins, []);
  assert.equal(state.stats.xp, 0);
  assert.equal(state.stats.levelInfo.level, 1);
  assert.equal(state.stats.todayDone, 0);
  assert.equal(state.stats.todayChecked, false);
  assert.deepEqual(state.stats.daily, {});
  assert.deepEqual(state.stats.recentActivity, []);
  assert.equal(state.stats.agenda[0].tasks[0].done, false);
  assert.equal(state.stats.agenda[0].tasks[0].checkinId, null);
  assert.equal(attributeById(state, "body").xp, 0);
  assert.equal(achievementById(state, "first-step").unlocked, false);
  assert.equal(achievementById(state, "first-step").progress, 0);
  planStat = state.stats.planStats[plan.id];
  assert.equal(planStat.checkedDays, 0);
  assert.equal(planStat.totalXp, 0);
  assert.equal(planStat.totalCheckins, 0);

  for (const task of [task1, task2, task3]) {
    response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: task.id, date: today });
    assert.equal(response.status, 200, response.text);
  }
  state = response.body.state;
  assert.equal(state.stats.xp, 45);
  assert.equal(state.stats.todayXp, 45);
  assert.equal(state.stats.todayDone, 3);
  assert.equal(state.stats.todayTotal, 3);
  assert.equal(state.stats.todayProgress, 1);
  assert.equal(state.stats.perfectDays, 1);
  assert.equal(achievementById(state, "perfect-day").unlocked, true);
  assert.equal(achievementById(state, "perfect-day").progress, 1);
  assert.equal(state.stats.totalCheckins, 3);
  assert.equal(state.stats.totalDays, 1);
  assert.equal(attributeById(state, "body").xp, 45);
  for (let index = 1; index < state.checkins.length; index += 1) {
    assert.ok(state.checkins[index].createdAt >= state.checkins[index - 1].createdAt);
  }
  assert.deepEqual(state.checkins.map((item) => item.taskId).sort(), [task1.id, task2.id, task3.id].sort());

  const yesterday = addDays(today, -1);
  response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: task1.id, date: yesterday });
  assert.equal(response.status, 200, response.text);
  assert.equal(response.body.event.action, "checked");
  assert.equal(response.body.event.xpDelta, 10);
  assert.equal(response.body.event.date, yesterday);
  state = response.body.state;
  assert.equal(state.today, yesterday, "toggle date doubles as the state today");
  assert.equal(state.stats.xp, 55);
  assert.equal(state.stats.todayXp, 10);
  assert.equal(state.stats.todayDone, 1);
  assert.equal(state.stats.todayTotal, 3);
  assert.equal(state.stats.currentStreak, 1);
  assert.equal(state.stats.bestStreak, 2);
  assert.equal(state.stats.totalDays, 2);
  assert.equal(state.stats.totalCheckins, 4);

  const tomorrow = addDays(today, 1);
  response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: task2.id, date: tomorrow });
  assert.equal(response.status, 200, response.text);
  assert.equal(response.body.event.xpDelta, 15);
  state = response.body.state;
  assert.equal(state.today, tomorrow);
  assert.equal(state.stats.xp, 70);
  assert.equal(state.stats.todayXp, 15);
  assert.equal(state.stats.todayDone, 1);
  assert.equal(state.stats.todayTotal, 3);
  assert.equal(state.stats.currentStreak, 3);
  assert.equal(state.stats.bestStreak, 3);
  assert.equal(state.stats.totalDays, 3);
  assert.equal(state.stats.totalCheckins, 5);

  for (const badDate of [addDays(today, 2), addDays(today, -2), "2026-02-30", "not-a-date", undefined]) {
    const payload = { planId: plan.id, taskId: task1.id };
    if (badDate !== undefined) payload.date = badDate;
    response = await client.post("/api/checkins/toggle", payload);
    expectApiError(response, 400, "INVALID_DATE");
  }
  response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: "missing-task", date: today });
  expectApiError(response, 400, "TASK_NOT_FOUND");
  const frozen = (await client.get(`/api/state?date=${today}`)).body;
  assert.equal(frozen.stats.xp, 70);
  assert.equal(frozen.checkins.length, 5);

  const futurePlan = await createPlan(client, today, {
    title: "未来才开始",
    startDate: addDays(today, 1),
    weeks: 1,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    tasks: [{ title: "未来任务", minutes: 10 }],
  });
  response = await client.post("/api/checkins/toggle", { planId: futurePlan.id, taskId: futurePlan.tasks[0].id, date: today });
  expectApiError(response, 400, "NOT_SCHEDULED");
  assert.equal(response.body.error.message, "今天不是这个计划的练习日");

  const wrongWeekday = (weekdayOf(today) + 1) % 7;
  const wrongDayPlan = await createPlan(client, today, {
    title: "今天不排期",
    startDate: today,
    weeks: 1,
    daysOfWeek: [wrongWeekday],
    tasks: [{ title: "明日任务", minutes: 10 }],
  });
  response = await client.post("/api/checkins/toggle", { planId: wrongDayPlan.id, taskId: wrongDayPlan.tasks[0].id, date: today });
  expectApiError(response, 400, "NOT_SCHEDULED");

  response = await client.patch(`/api/plans/${plan.id}`, { status: "paused", date: today });
  assert.equal(response.status, 200, response.text);
  response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: task1.id, date: tomorrow });
  expectApiError(response, 400, "NOT_SCHEDULED");
  assert.equal(response.body.error.message, "今天不是这个计划的练习日");

  const other = createClient(baseUrl);
  await registerUser(other, { email: "other-toggle@example.com" });
  response = await other.post("/api/checkins/toggle", { planId: plan.id, taskId: task1.id, date: today });
  expectApiError(response, 404, "PLAN_NOT_FOUND");
  response = await other.post("/api/checkins/toggle", { planId: crypto.randomUUID(), taskId: task1.id, date: today });
  expectApiError(response, 404, "PLAN_NOT_FOUND");
  assert.equal((await other.get(`/api/state?date=${today}`)).body.stats.xp, 0);
  assert.equal((await other.get(`/api/state?date=${today}`)).body.plans.length, 0);
  const finalState = (await client.get(`/api/state?date=${today}`)).body;
  assert.equal(finalState.stats.xp, 70);
  assert.equal(finalState.stats.totalCheckins, 5);
});

test("连续天数与历史种子：同日多任务、断签重置、昨日连续、bestStreak", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  let server = await startServer(t, { dataFile, serveStatic: false });
  let client = createClient(() => server.baseUrl);
  await registerUser(client, { email: "streak@example.com" });
  const today = shanghaiToday();
  const plan = await createPlan(client, today, {
    title: "连续测试计划",
    startDate: addDays(today, -20),
    weeks: 4,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    tasks: [{ title: "任务一", minutes: 10 }, { title: "任务二", minutes: 20 }],
  });
  const [task0, task1] = plan.tasks;
  await server.close();

  const data = readStore(dataFile);
  const addCheckin = (offset, task, xp, hour = 8) => {
    data.checkins.push({
      id: crypto.randomUUID(),
      planId: plan.id,
      taskId: task.id,
      date: addDays(today, offset),
      xp,
      createdAt: isoAtUtc(addDays(today, offset), hour, 0, 0),
    });
  };
  addCheckin(-6, task0, 10);
  addCheckin(-5, task0, 10);
  addCheckin(-4, task0, 10, 8);
  addCheckin(-4, task1, 15, 9);
  addCheckin(-2, task0, 10);
  addCheckin(-1, task0, 10);
  writeStore(dataFile, data);

  server = await startServer(t, { dataFile, serveStatic: false });
  client = createClient(server.baseUrl);
  const login = await client.post("/api/auth/login", { email: "streak@example.com", password: "password123", date: today });
  assert.equal(login.status, 200, login.text);
  const state = (await client.get(`/api/state?date=${today}`)).body;
  assert.equal(state.today, today);
  assert.equal(state.checkins.length, 6);
  assert.deepEqual(state.checkins.map((item) => item.date), [
    day(-6, today), day(-5, today), day(-4, today), day(-4, today), day(-2, today), day(-1, today),
  ]);
  assert.deepEqual(state.checkins.slice(2, 4).map((item) => item.taskId), [task0.id, task1.id]);
  assert.deepEqual(state.checkins.slice(2, 4).map((item) => item.xp), [10, 15]);

  const stats = state.stats;
  assert.equal(stats.xp, 65);
  assert.equal(stats.totalCheckins, 6);
  assert.equal(stats.totalDays, 5, "two tasks on the same day must count as one day");
  assert.equal(stats.todayXp, 0);
  assert.equal(stats.todayChecked, false);
  assert.equal(stats.currentStreak, 2, "today is unchecked but yesterday and the day before form a 2-day streak");
  assert.equal(stats.bestStreak, 3, "the earlier 3-day run remains the best streak");
  assert.equal(stats.levelInfo.level, 1);
  assert.equal(stats.attributes.find((item) => item.id === "body").xp, 65);
});

test("成长算法单元测试：等级边界、连续天数与五维属性", () => {
  assert.deepEqual(
    Array.from({ length: 11 }, (_, index) => levelStart(index + 1)),
    [0, 120, 300, 540, 840, 1200, 1620, 2100, 2640, 3240, 3900],
  );
  assert.equal(xpForMinutes(10), 10);
  assert.equal(xpForMinutes(19), 10);
  assert.equal(xpForMinutes(20), 15);
  assert.equal(xpForMinutes(40), 20);
  assert.equal(xpForMinutes(60), 25);
  assert.equal(xpForMinutes(180), 25);

  assert.deepEqual(
    [0, 119, 120, 299, 300, 539, 540, 839, 840, 1199, 1200, 1619, 1620, 3239, 3240].map((xp) => getLevelInfo(xp).level),
    [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 9, 10],
  );
  assert.equal(getLevelInfo(0).title, "初行者");
  assert.equal(getLevelInfo(120).title, "初行者");
  assert.equal(getLevelInfo(300).title, "进阶者");
  assert.equal(getLevelInfo(840).title, "探索者");
  assert.equal(getLevelInfo(1620).title, "领航者");
  assert.equal(getLevelInfo(3240).title, "传光者");
  const boundary = getLevelInfo(120);
  assert.equal(boundary.currentLevelXp, 120);
  assert.equal(boundary.nextLevelXp, 300);
  assert.equal(boundary.xpToNext, 180);
  assert.equal(boundary.progress, 0);
  assert.equal(getLevelInfo(210).progress, 0.5);

  assert.deepEqual(computeStreaks([], "2026-01-10"), { currentStreak: 0, bestStreak: 0 });
  assert.deepEqual(computeStreaks(["2026-01-07", "2026-01-08", "2026-01-09"], "2026-01-10"), { currentStreak: 3, bestStreak: 3 });
  assert.deepEqual(computeStreaks(["2026-01-08", "2026-01-09", "2026-01-10"], "2026-01-10"), { currentStreak: 3, bestStreak: 3 });
  assert.deepEqual(computeStreaks(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-06", "2026-01-08", "2026-01-09"], "2026-01-10"), { currentStreak: 2, bestStreak: 3 });
  assert.deepEqual(computeStreaks(["2025-12-30", "2025-12-31", "2026-01-01"], "2026-01-02"), { currentStreak: 3, bestStreak: 3 });
  assert.deepEqual(computeStreaks(["2024-02-28", "2024-02-29", "2024-03-01"], "2024-03-01"), { currentStreak: 3, bestStreak: 3 });

  const plans = [
    { id: "p1", domain: "fitness" },
    { id: "p2", domain: "study" },
    { id: "p3", domain: "discipline" },
  ];
  const attributes = buildAttributeStats(plans, [
    { planId: "p1", xp: 30 },
    { planId: "p1", xp: 50 },
    { planId: "p2", xp: 40 },
    { planId: "p3", xp: 10 },
    { planId: "unknown", xp: 999 },
  ], catalog);
  assert.deepEqual(attributes.map((item) => item.id), ["body", "mind", "focus", "craft", "spirit"]);
  assert.deepEqual(
    attributes.map((item) => ({ xp: item.xp, level: item.level, progress: item.progress, xpToNext: item.xpToNext })),
    [
      { xp: 80, level: 2, progress: 0, xpToNext: 80 },
      { xp: 40, level: 1, progress: 0.5, xpToNext: 40 },
      { xp: 10, level: 1, progress: 0.125, xpToNext: 70 },
      { xp: 0, level: 1, progress: 0, xpToNext: 80 },
      { xp: 0, level: 1, progress: 0, xpToNext: 80 },
    ],
  );
});

test("等级越过 120 XP 边界：升级事件、称号与撤销回退", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  const server = await startServer(t, { dataFile, serveStatic: false });
  const client = createClient(server.baseUrl);
  await registerUser(client, { email: "levelup@example.com" });
  const today = shanghaiToday();
  const plan = await createPlan(client, today, {
    title: "升级测试",
    weeks: 1,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    tasks: Array.from({ length: 5 }, (_, index) => ({ title: `深度任务${index + 1}`, minutes: 60 })),
  });
  assert.equal(plan.timeSlot, "evening", "fitness plans default to the evening slot");
  for (let index = 0; index < 4; index += 1) {
    const response = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: plan.tasks[index].id, date: today });
    assert.equal(response.status, 200, response.text);
    assert.equal(response.body.event.action, "checked");
    assert.equal(response.body.event.xpDelta, 25);
    assert.equal(response.body.event.leveledUp, false);
    assert.equal(response.body.event.levelBefore, 1);
    assert.equal(response.body.event.levelAfter, 1);
    assert.equal(response.body.state.stats.xp, (index + 1) * 25);
    assert.equal(response.body.state.stats.levelInfo.level, 1);
  }
  const before = await client.get(`/api/state?date=${today}`);
  assert.equal(before.body.stats.levelInfo.progress, 100 / 120);
  assert.equal(before.body.stats.levelInfo.xpToNext, 20);
  const fifth = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: plan.tasks[4].id, date: today });
  assert.equal(fifth.status, 200, fifth.text);
  assert.deepEqual(fifth.body.event, {
    action: "checked", xpDelta: 25, taskId: plan.tasks[4].id, planId: plan.id, date: today,
    leveledUp: true, levelBefore: 1, levelAfter: 2,
  });
  assert.equal(fifth.body.state.stats.xp, 125);
  assert.deepEqual(fifth.body.state.stats.levelInfo, {
    level: 2, title: "初行者", xp: 125, currentLevelXp: 120, nextLevelXp: 300, xpToNext: 175, progress: 5 / 180,
  });
  const undo = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: plan.tasks[4].id, date: today });
  assert.equal(undo.status, 200, undo.text);
  assert.deepEqual(undo.body.event, {
    action: "unchecked", xpDelta: -25, taskId: plan.tasks[4].id, planId: plan.id, date: today,
    leveledUp: false, levelBefore: 2, levelAfter: 1,
  });
  assert.equal(undo.body.state.stats.xp, 100);
  assert.equal(undo.body.state.stats.levelInfo.level, 1);
  assert.equal(undo.body.state.stats.todayDone, 4);
});

test("演示账号：独立角色、时段安排、丰富历史且不能密码登录", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  const server = await startServer(t, { dataFile, serveStatic: false });
  const client = createClient(server.baseUrl);
  const today = shanghaiToday();
  const first = await client.post(`/api/auth/demo?date=${today}`, {});
  assert.equal(first.status, 200, first.text);
  const state = first.body.state;
  assert.equal(state.user.name, "林知夏");
  assert.equal(state.user.archetypeId, "scholar");
  assert.equal(state.user.onboardingComplete, true);
  assert.equal(state.user.motto, "把想成为的自己，过成日常。");
  assert.deepEqual(state.plans.map((plan) => plan.title), ["晨间觉醒", "深度专注 45 分钟", "慢晚仪式"]);
  assert.deepEqual(state.plans.map((plan) => plan.status), ["active", "active", "active"]);
  assert.deepEqual(state.plans.map((plan) => plan.domain), ["fitness", "study", "lifestyle"]);
  assert.deepEqual(state.plans.map((plan) => plan.timeSlot), ["wakeup", "morning", "night"]);
  assert.deepEqual(state.plans.map((plan) => plan.weeks), [4, 6, 4]);
  assert.deepEqual(state.plans.map((plan) => plan.startDate), [addDays(today, -20), addDays(today, -20), addDays(today, -12)]);
  const stats = state.stats;
  assert.ok(stats.currentStreak >= 10, `demo streak should be rich, got ${stats.currentStreak}`);
  assert.ok(stats.bestStreak >= stats.currentStreak);
  assert.ok(stats.levelInfo.level >= 5, `demo level should be >= 5, got ${stats.levelInfo.level}`);
  assert.ok(stats.xp > 1000);
  assert.ok(stats.totalCheckins > 50);
  assert.equal(stats.todayChecked, true);
  assert.equal(stats.todayTotal - stats.todayDone, 2, "two slow-evening tasks are left for the visitor");
  const slow = stats.agenda.find((group) => group.planTitle === "慢晚仪式");
  assert.ok(slow, "slow-evening agenda group should exist on every weekday");
  assert.deepEqual(slow.tasks.map((task) => task.done), [true, false, false]);
  assert.ok(stats.recentActivity.length > 0 && stats.recentActivity.length <= 12);
  assert.ok(stats.achievements.some((achievement) => achievement.id === "streak-7" && achievement.unlocked));
  assert.equal(stats.achievements.some((achievement) => achievement.unlocked && achievement.unlockedAt === null), false);

  const session = await client.get(`/api/auth/session?date=${today}`);
  assert.equal(session.status, 200);
  assert.equal(session.body.state.user.id, state.user.id);

  const second = await client.post(`/api/auth/demo?date=${today}`, {});
  assert.equal(second.status, 200, second.text);
  assert.notEqual(second.body.state.user.id, state.user.id);
  assert.notEqual(second.body.state.user.email, state.user.email);
  assert.equal(second.body.state.plans.every((plan) => !state.plans.some((old) => old.id === plan.id)), true);

  const demoLogin = await client.post("/api/auth/login", { email: state.user.email, password: "password123", date: today });
  expectApiError(demoLogin, 401, "INVALID_CREDENTIALS");
  const store = readStore(dataFile);
  assert.equal(store.users.filter((user) => user.isDemo).length, 2);
});

test("会话探测接口与静态托管：SPA 回退、缓存、安全头、JSON 错误与体积限制", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  const distDir = path.join(dir, "dist");
  fs.mkdirSync(path.join(distDir, "assets"), { recursive: true });
  fs.writeFileSync(path.join(distDir, "index.html"), '<!doctype html><html><body><div id="root">Aike SPA</div></body></html>');
  fs.writeFileSync(path.join(distDir, "assets", "app-abc.js"), 'console.log("aike");');
  fs.writeFileSync(path.join(distDir, "sw.js"), "// service worker");
  fs.writeFileSync(path.join(distDir, "manifest.webmanifest"), "{}");
  const server = await startServer(t, { dataFile, distDir, serveStatic: true });
  const baseUrl = server.baseUrl;
  const client = createClient(baseUrl);
  const today = shanghaiToday();

  const anonymousSession = await client.get(`/api/auth/session?date=${today}`);
  assert.equal(anonymousSession.status, 200, anonymousSession.text);
  assert.deepEqual(anonymousSession.body, { state: null });

  const root = await fetch(`${baseUrl}/`);
  assert.equal(root.status, 200);
  assert.ok((await root.text()).includes("Aike SPA"));
  assert.equal(root.headers.get("cache-control"), "no-cache");
  assert.equal(root.headers.get("x-content-type-options"), "nosniff");
  assert.equal(root.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(root.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.equal(root.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  assert.match(root.headers.get("permissions-policy") ?? "", /camera=\(\)/);
  assert.match(root.headers.get("content-security-policy") ?? "", /script-src 'self'/);
  assert.match(root.headers.get("content-security-policy") ?? "", /frame-ancestors 'self'/);

  const asset = await fetch(`${baseUrl}/assets/app-abc.js`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get("cache-control") ?? "", /max-age=31536000/);
  assert.match(asset.headers.get("cache-control") ?? "", /immutable/);
  assert.ok((await asset.text()).includes("aike"));

  const fallback = await fetch(`${baseUrl}/app/plans/anything`, { headers: { accept: "text/html" } });
  assert.equal(fallback.status, 200);
  assert.ok((await fallback.text()).includes("Aike SPA"));
  assert.equal(fallback.headers.get("cache-control"), "no-cache");
  const sw = await fetch(`${baseUrl}/sw.js`);
  assert.equal(sw.headers.get("cache-control"), "no-cache");
  const manifest = await fetch(`${baseUrl}/manifest.webmanifest`);
  assert.equal(manifest.headers.get("cache-control"), "no-cache");

  const missingApi = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(missingApi.status, 404);
  const missingBody = await missingApi.json();
  assert.equal(missingBody.error.code, "NOT_FOUND");

  const badJson = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST", headers: { "content-type": "application/json" }, body: '{"bad":',
  });
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.code, "INVALID_JSON");

  const big = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "a@b.co", password: "x".repeat(210 * 1024) }),
  });
  assert.equal(big.status, 400);
  assert.equal((await big.json()).error.code, "PAYLOAD_TOO_LARGE");

  await registerUser(client, { email: "session-probe@example.com" });
  const authedSession = await client.get(`/api/auth/session?date=${today}`);
  assert.equal(authedSession.status, 200);
  assert.equal(authedSession.body.state.user.email, "session-probe@example.com");
  assert.deepEqual(Object.keys(authedSession.body.state).sort(), ["checkins", "plans", "stats", "today", "user"]);
  const logout = await client.post("/api/auth/logout", {});
  assert.equal(logout.status, 200);
  const afterLogout = await client.get(`/api/auth/session?date=${today}`);
  assert.deepEqual(afterLogout.body, { state: null });
  const protectedAfterLogout = await client.get(`/api/state?date=${today}`);
  expectApiError(protectedAfterLogout, 401, "UNAUTHORIZED");
});

test("持久化与健壮性：重启恢复、原子写、损坏/缺失主文件与 COOKIE_SECURE", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  let server = await startServer(t, { dataFile, serveStatic: false });
  let client = createClient(server.baseUrl);
  await registerUser(client, { email: "persist@example.com" });
  const today = shanghaiToday();
  const plan = await createPlan(client, today, {
    title: "持久化计划", weeks: 1, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], tasks: [{ title: "持久任务", minutes: 20 }],
  });
  const toggled = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: plan.tasks[0].id, date: today });
  assert.equal(toggled.status, 200, toggled.text);
  assert.equal(toggled.body.state.stats.xp, 15);
  assert.ok(fs.existsSync(dataFile));
  assert.ok(!fs.existsSync(`${dataFile}.tmp`), "no temporary file should remain after a successful write");
  const firstDisk = readStore(dataFile);
  assert.equal(firstDisk.users.length, 1);
  assert.equal(firstDisk.plans.length, 1);
  assert.equal(firstDisk.checkins.length, 1);
  await server.close();

  server = await startServer(t, { dataFile, serveStatic: false });
  client = createClient(server.baseUrl);
  const login = await client.post("/api/auth/login", { email: "persist@example.com", password: "password123", date: today });
  assert.equal(login.status, 200, login.text);
  assert.equal(login.body.state.stats.xp, 15);
  assert.equal(login.body.state.plans[0].title, "持久化计划");
  assert.equal(login.body.state.plans[0].timeSlot, "evening");
  assert.equal(login.body.state.checkins.length, 1);
  await server.close();

  // Corrupt main file: server must not crash and must start from a clean store.
  fs.writeFileSync(dataFile, "{ this is not json", "utf8");
  const corruptServer = await startServer(t, { dataFile, serveStatic: false });
  const corruptClient = createClient(corruptServer.baseUrl);
  const corrupted = await corruptClient.post("/api/auth/register", { name: "新生", email: "after-corrupt@example.com", password: "password123" });
  assert.equal(corrupted.status, 201, corrupted.text);
  assert.deepEqual(corrupted.body.state.plans, []);
  const repaired = readStore(dataFile);
  assert.equal(repaired.users.length, 1);
  assert.equal(repaired.users[0].email, "after-corrupt@example.com");
  assert.ok(!fs.existsSync(`${dataFile}.tmp`));

  // Missing main file with a stray tmp must start empty and never resurrect the temp file.
  const missingDir = path.join(dir, "missing");
  fs.mkdirSync(missingDir, { recursive: true });
  const missingFile = path.join(missingDir, "store.json");
  fs.writeFileSync(`${missingFile}.tmp`, JSON.stringify(firstDisk), "utf8");
  const missingServer = await startServer(t, { dataFile: missingFile, serveStatic: false });
  const missingClient = createClient(missingServer.baseUrl);
  const fresh = await missingClient.post("/api/auth/register", { name: "空白用户", email: "fresh@example.com", password: "password123" });
  assert.equal(fresh.status, 201, fresh.text);
  assert.deepEqual(fresh.body.state.plans, []);
  assert.deepEqual(fresh.body.state.checkins, []);
  assert.equal(fresh.body.state.stats.xp, 0);
  const missingDisk = readStore(missingFile);
  assert.equal(missingDisk.users.length, 1);
  assert.equal(missingDisk.plans.length, 0);

  // COOKIE_SECURE=1 adds the Secure attribute without breaking other cookie flags.
  const previous = process.env.COOKIE_SECURE;
  process.env.COOKIE_SECURE = "1";
  try {
    const secureServer = await startServer(t, { dataFile: path.join(dir, "secure.json"), serveStatic: false });
    const secureRaw = await fetch(`${secureServer.baseUrl}/api/auth/register`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "安全用户", email: "secure@example.com", password: "password123" }),
    });
    assert.equal(secureRaw.status, 201);
    const cookie = secureRaw.headers.get("set-cookie") ?? "";
    assert.match(cookie, /xg_session=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.match(cookie, /; Secure/i);
  } finally {
    if (previous === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = previous;
  }
});

test("运行中直接编辑 store.json 注入历史记录也能生效（测试种子友好）", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  const server = await startServer(t, { dataFile, serveStatic: false });
  const client = createClient(server.baseUrl);
  await registerUser(client, { email: "live-seed@example.com" });
  const today = shanghaiToday();
  const plan = await createPlan(client, today, {
    startDate: addDays(today, -5), weeks: 1, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], tasks: [{ title: "历史任务", minutes: 10 }],
  });
  const before = (await client.get(`/api/state?date=${today}`)).body;
  assert.equal(before.stats.xp, 0);
  const disk = readStore(dataFile);
  disk.checkins.push({
    id: crypto.randomUUID(), planId: plan.id, taskId: plan.tasks[0].id,
    date: addDays(today, -1), xp: 10, createdAt: isoAt(addDays(today, -1), 9, 0),
  });
  writeStore(dataFile, disk);
  const after = (await client.get(`/api/state?date=${today}`)).body;
  assert.equal(after.checkins.length, 1);
  assert.equal(after.stats.xp, 10);
  assert.equal(after.stats.currentStreak, 1);
  assert.equal(after.stats.totalDays, 1);
  assert.equal(after.stats.planStats[plan.id].checkedDays, 1);
  const toggle = await client.post("/api/checkins/toggle", { planId: plan.id, taskId: plan.tasks[0].id, date: today });
  assert.equal(toggle.status, 200, toggle.text);
  assert.equal(toggle.body.state.stats.xp, 20);
  assert.equal(readStore(dataFile).checkins.length, 2);
  assert.ok(!fs.existsSync(`${dataFile}.tmp`));
});

test("周课表时段：默认值、显式设置、校验、编辑保留与旧数据回退", async (t) => {
  const dir = makeTempWorkspace(t);
  const dataFile = path.join(dir, "store.json");
  const server = await startServer(t, { dataFile, serveStatic: false });
  const client = createClient(server.baseUrl);
  await registerUser(client, { email: "timetable-slots@example.com" });
  const today = shanghaiToday();

  const defaults = { fitness: "evening", study: "morning", discipline: "morning", creative: "afternoon", lifestyle: "night" };
  const createdByDomain = {};
  for (const [domain, expectedSlot] of Object.entries(defaults)) {
    createdByDomain[domain] = await createPlan(client, today, { title: `${domain}默认时段`, domain });
    assert.equal(createdByDomain[domain].timeSlot, expectedSlot, `${domain} should default to ${expectedSlot}`);
  }

  const explicit = await createPlan(client, today, { title: "午间拉伸", domain: "fitness", timeSlot: "noon" });
  assert.equal(explicit.timeSlot, "noon");
  const invalid = await client.post("/api/plans", {
    ...planInput(today, { title: "错误时段", domain: "study", timeSlot: "midnight" }), date: today,
  });
  expectApiError(invalid, 400, "VALIDATION_ERROR", "timeSlot");

  const patched = await client.patch(`/api/plans/${explicit.id}`, { timeSlot: "afternoon", date: today });
  assert.equal(patched.status, 200, patched.text);
  assert.equal(patched.body.plan.timeSlot, "afternoon");
  const titleOnly = await client.patch(`/api/plans/${explicit.id}`, { title: "午间拉伸 · 改名", date: today });
  assert.equal(titleOnly.body.plan.timeSlot, "afternoon", "PATCH without timeSlot must preserve the current slot");
  const badPatch = await client.patch(`/api/plans/${explicit.id}`, { timeSlot: "lunch", date: today });
  expectApiError(badPatch, 400, "VALIDATION_ERROR", "timeSlot");

  const state = (await client.get(`/api/state?date=${today}`)).body;
  for (const [domain, expectedSlot] of Object.entries(defaults)) {
    assert.equal(state.plans.find((plan) => plan.id === createdByDomain[domain].id).timeSlot, expectedSlot);
  }
  assert.equal(state.plans.find((plan) => plan.id === explicit.id).timeSlot, "afternoon");

  // A plan saved before timeSlot existed must still read and save with its domain default.
  const disk = readStore(dataFile);
  const legacyFitness = disk.plans.find((plan) => plan.id === createdByDomain.fitness.id);
  delete legacyFitness.timeSlot;
  writeStore(dataFile, disk);
  const legacyState = (await client.get(`/api/state?date=${today}`)).body;
  assert.equal(legacyState.plans.find((plan) => plan.id === legacyFitness.id).timeSlot, "evening");
  const legacyPatch = await client.patch(`/api/plans/${legacyFitness.id}`, { title: "旧计划改名", date: today });
  assert.equal(legacyPatch.status, 200, legacyPatch.text);
  assert.equal(legacyPatch.body.plan.timeSlot, "evening");
  assert.equal(readStore(dataFile).plans.find((plan) => plan.id === legacyFitness.id).timeSlot, "evening");
});
