import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

import { getShanghaiToday, isValidDateString, dateToDay } from "./dates.mjs";
import { HttpError, httpError, sendError } from "./errors.mjs";
import {
  isPlainObject,
  normalizeMePatch,
  normalizePlanCreate,
  normalizePlanPatch,
  normalizeRegisterInput,
  pickTodayFromRequest,
  readLoginInput,
} from "./validation.mjs";
import { buildAppState, getLevelInfo, isPlanScheduledOn, publicPlan, totalXpForUser } from "./growth.mjs";
import {
  SESSION_COOKIE,
  buildClearCookie,
  buildSessionCookie,
  createLoginLimiter,
  createSessionRecord,
  hashPassword,
  hashToken,
  isSecureRequest,
  readCookie,
  verifyPassword,
} from "./auth.mjs";
import { Store } from "./store.mjs";
import { buildDemoData, makeDemoEmail } from "./demo.mjs";
import { startBackupSchedule } from "./backup.mjs";
import { createS3Writer, hydrateStoreFromS3, isS3StoreConfigured } from "./s3-sync.mjs";

const SELF_FILE = fileURLToPath(import.meta.url);
const ROOT_DIR = path.resolve(path.dirname(SELF_FILE), "..");
try {
  // Optional local configuration. Existing process environment variables win.
  process.loadEnvFile(path.join(ROOT_DIR, ".env"));
} catch (error) {
  if (error?.code !== "ENOENT") {
    console.warn("[Aike] 无法读取 .env，已使用默认配置：", error?.message ?? error);
  }
}
const DEFAULT_DATA_FILE = path.join(ROOT_DIR, "data", "store.json");
const DEFAULT_DIST_DIR = path.join(ROOT_DIR, "dist");
const CATALOG_FILE = path.join(ROOT_DIR, "shared", "catalog.json");
const MAX_PLANS = 30;
const EMAIL_TAKEN_MESSAGE = "这个邮箱已经注册过了，直接登录吧";

function nextIsoAfter(...timestamps) {
  let ms = Date.now();
  for (const value of timestamps) {
    const previous = Date.parse(value);
    if (Number.isFinite(previous) && ms <= previous) ms = previous + 1;
  }
  return new Date(ms).toISOString();
}

function loadCatalog() {
  return JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8"));
}

export function createApp(options = {}) {
  const useStatic = options.serveStatic !== false;
  const dataFile = path.resolve(options.dataFile || process.env.DATA_FILE || DEFAULT_DATA_FILE);
  const distDir = path.resolve(options.distDir || DEFAULT_DIST_DIR);
  const catalog = loadCatalog();
  const store = new Store(dataFile);
  const remoteStore = createS3Writer();
  if (remoteStore) store.onAfterWrite = (text) => { void remoteStore.schedule(text); };
  store.purgeExpired(Date.now());
  const loginLimiter = createLoginLimiter();

  const app = express();
  app.locals.remoteStore = remoteStore;
  app.disable("x-powered-by");
  // Behind Caddy / another single reverse proxy, trust its X-Forwarded-* headers so
  // req.ip (login limiter) and req.secure (Secure cookie) reflect the real visitor.
  const trustProxy = options.trustProxy ?? process.env.TRUST_PROXY;
  if (trustProxy === "1" || trustProxy === true || trustProxy === "true") app.set("trust proxy", 1);
  else if (typeof trustProxy === "string" && /^\d+$/.test(trustProxy)) app.set("trust proxy", Number(trustProxy));

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; object-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'",
    );
    next();
  });
  app.use(express.json({ limit: "200kb" }));

  const api = express.Router();
  api.use((req, res, next) => {
    store.refreshFromDisk();
    store.purgeExpired(Date.now());
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  function resolveToday(req) {
    return pickTodayFromRequest(req, getShanghaiToday(new Date()));
  }

  function stateFor(user, today) {
    return buildAppState({
      user,
      plans: store.data.plans,
      checkins: store.data.checkins,
      today,
      catalog,
    });
  }

  function currentUser(userId) {
    return store.data.users.find((user) => user.id === userId);
  }

  function requireAuth(req, res, next) {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (!token) return sendError(res, 401, "UNAUTHORIZED", "请先登录后再试");
    const tokenHash = hashToken(token);
    const now = Date.now();
    const session = store.data.sessions.find((item) => item.tokenHash === tokenHash);
    if (!session || !(Date.parse(session.expiresAt) > now)) return sendError(res, 401, "UNAUTHORIZED", "登录已失效，请重新登录");
    const user = store.data.users.find((item) => item.id === session.userId);
    if (!user) return sendError(res, 401, "UNAUTHORIZED", "登录已失效，请重新登录");
    req.auth = { userId: user.id, tokenHash, session };
    next();
  }

  api.get("/health", (req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  api.get("/meta", (req, res) => {
    res.json(catalog);
  });

  api.post("/auth/register", (req, res) => {
    const input = normalizeRegisterInput(req.body);
    if (store.data.users.some((user) => user.email === input.email)) {
      throw httpError(409, "EMAIL_TAKEN", EMAIL_TAKEN_MESSAGE);
    }
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const password = hashPassword(input.password);
    const userId = crypto.randomUUID();
    const token = store.transaction((draft) => {
      if (draft.users.some((user) => user.email === input.email)) {
        throw httpError(409, "EMAIL_TAKEN", EMAIL_TAKEN_MESSAGE);
      }
      const user = {
        id: userId,
        name: input.name,
        email: input.email,
        archetypeId: null,
        motto: "",
        onboardingComplete: false,
        createdAt: nowIso,
        passwordSalt: password.passwordSalt,
        passwordHash: password.passwordHash,
        isDemo: false,
        meta: { totalPlansCreated: 0 },
      };
      draft.users.push(user);
      return createSessionRecord(draft, user.id, nowMs).token;
    });
    res.status(201);
    res.setHeader("Set-Cookie", buildSessionCookie(token, nowMs, isSecureRequest(req)));
    res.json({ state: stateFor(currentUser(userId), resolveToday(req)) });
  });

  api.post("/auth/login", (req, res) => {
    const input = readLoginInput(req.body);
    const nowMs = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${ip}|${input.email}`;
    const limit = loginLimiter.check(key, nowMs);
    if (limit.blocked) {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil(limit.retryAfterMs / 1000))));
      throw httpError(429, "TOO_MANY_ATTEMPTS", "尝试次数过多，请 10 分钟后再试");
    }
    const user = store.data.users.find((item) => item.email === input.email);
    const valid = Boolean(user) && !user.isDemo && input.password.length > 0 && verifyPassword(input.password, user);
    if (!valid) {
      loginLimiter.recordFailure(key, nowMs);
      throw httpError(401, "INVALID_CREDENTIALS", "邮箱或密码不正确");
    }
    loginLimiter.reset(key);
    const token = store.transaction((draft) => createSessionRecord(draft, user.id, nowMs).token);
    res.setHeader("Set-Cookie", buildSessionCookie(token, nowMs, isSecureRequest(req)));
    res.json({ state: stateFor(currentUser(user.id), resolveToday(req)) });
  });

  api.post("/auth/demo", (req, res) => {
    const today = resolveToday(req);
    const now = new Date();
    const nowMs = now.getTime();
    store.purgeExpired(nowMs);
    const demo = buildDemoData({ today, catalog, now });
    while (store.data.users.some((user) => user.email === demo.user.email)) {
      demo.user.email = makeDemoEmail(nowMs);
    }
    const token = store.transaction((draft) => {
      draft.users.push(demo.user);
      draft.plans.push(...demo.plans);
      draft.checkins.push(...demo.checkins);
      return createSessionRecord(draft, demo.user.id, nowMs).token;
    });
    res.setHeader("Set-Cookie", buildSessionCookie(token, nowMs, isSecureRequest(req)));
    res.json({ state: stateFor(demo.user, today) });
  });

  api.post("/auth/logout", (req, res) => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (token) {
      const tokenHash = hashToken(token);
      if (store.data.sessions.some((session) => session.tokenHash === tokenHash)) {
        store.transaction((draft) => {
          draft.sessions = draft.sessions.filter((session) => session.tokenHash !== tokenHash);
        });
      }
    }
    res.setHeader("Set-Cookie", buildClearCookie(isSecureRequest(req)));
    res.json({ ok: true });
  });

  api.get("/auth/session", (req, res) => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    let user = null;
    if (token) {
      const tokenHash = hashToken(token);
      const now = Date.now();
      const session = store.data.sessions.find((item) => item.tokenHash === tokenHash);
      if (session && Date.parse(session.expiresAt) > now) {
        user = store.data.users.find((item) => item.id === session.userId) ?? null;
      }
    }
    res.json({ state: user ? stateFor(user, resolveToday(req)) : null });
  });

  api.get("/state", requireAuth, (req, res) => {
    res.json(stateFor(currentUser(req.auth.userId), resolveToday(req)));
  });

  api.patch("/me", requireAuth, (req, res) => {
    const patch = normalizeMePatch(req.body, catalog);
    store.transaction((draft) => {
      const user = draft.users.find((item) => item.id === req.auth.userId);
      if (!user) throw httpError(401, "UNAUTHORIZED", "登录已失效，请重新登录");
      Object.assign(user, patch);
    });
    res.json({ state: stateFor(currentUser(req.auth.userId), resolveToday(req)) });
  });

  api.post("/plans", requireAuth, (req, res) => {
    const input = normalizePlanCreate(req.body, catalog);
    const nowIso = new Date().toISOString();
    const userId = req.auth.userId;
    const created = store.transaction((draft) => {
      const user = draft.users.find((item) => item.id === userId);
      if (!user) throw httpError(401, "UNAUTHORIZED", "登录已失效，请重新登录");
      if (draft.plans.filter((plan) => plan.userId === userId).length >= MAX_PLANS) {
        throw httpError(409, "PLAN_LIMIT", "最多只能创建 30 个计划");
      }
      const plan = {
        id: crypto.randomUUID(),
        userId,
        title: input.title,
        domain: input.domain,
        why: input.why,
        startDate: input.startDate,
        weeks: input.weeks,
        daysOfWeek: [...input.daysOfWeek],
        timeSlot: input.timeSlot,
        tasks: input.tasks.map((task) => ({
          id: crypto.randomUUID(),
          title: task.title,
          minutes: task.minutes,
          xp: task.xp,
        })),
        status: "active",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      draft.plans.push(plan);
      if (!user.meta || typeof user.meta !== "object") user.meta = {};
      user.meta.totalPlansCreated = (Number.isFinite(user.meta.totalPlansCreated) ? user.meta.totalPlansCreated : 0) + 1;
      return plan;
    });
    res.status(201).json({
      state: stateFor(currentUser(userId), resolveToday(req)),
      plan: publicPlan(created, catalog),
    });
  });

  api.patch("/plans/:id", requireAuth, (req, res) => {
    const userId = req.auth.userId;
    const existing = store.data.plans.find((plan) => plan.id === req.params.id && plan.userId === userId);
    if (!existing) throw httpError(404, "PLAN_NOT_FOUND", "找不到这个计划");
    const input = normalizePlanPatch(req.body, existing, catalog);
    const nowIso = nextIsoAfter(existing.createdAt, existing.updatedAt);
    const updated = store.transaction((draft) => {
      const plan = draft.plans.find((item) => item.id === existing.id && item.userId === userId);
      if (!plan) throw httpError(404, "PLAN_NOT_FOUND", "找不到这个计划");
      const tasks = input.tasks.map((task, index) => ({
        id: plan.tasks[index]?.id ?? crypto.randomUUID(),
        title: task.title,
        minutes: task.minutes,
        xp: task.xp,
      }));
      plan.title = input.title;
      plan.domain = input.domain;
      plan.why = input.why;
      plan.startDate = input.startDate;
      plan.weeks = input.weeks;
      plan.daysOfWeek = [...input.daysOfWeek];
      plan.timeSlot = input.timeSlot;
      plan.tasks = tasks;
      plan.status = input.status;
      plan.updatedAt = nowIso;
      return plan;
    });
    res.json({ state: stateFor(currentUser(userId), resolveToday(req)), plan: publicPlan(updated, catalog) });
  });

  api.delete("/plans/:id", requireAuth, (req, res) => {
    const userId = req.auth.userId;
    const existing = store.data.plans.find((plan) => plan.id === req.params.id && plan.userId === userId);
    if (!existing) throw httpError(404, "PLAN_NOT_FOUND", "找不到这个计划");
    store.transaction((draft) => {
      if (!draft.plans.some((plan) => plan.id === existing.id && plan.userId === userId)) {
        throw httpError(404, "PLAN_NOT_FOUND", "找不到这个计划");
      }
      draft.plans = draft.plans.filter((plan) => plan.id !== existing.id);
      draft.checkins = draft.checkins.filter((checkin) => checkin.planId !== existing.id);
    });
    res.json({ state: stateFor(currentUser(userId), resolveToday(req)) });
  });

  api.post("/checkins/toggle", requireAuth, (req, res) => {
    const body = isPlainObject(req.body) ? req.body : {};
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const serverToday = getShanghaiToday(new Date());
    if (!isValidDateString(date) || Math.abs(dateToDay(date) - dateToDay(serverToday)) > 1) {
      throw httpError(400, "INVALID_DATE", "打卡日期无效，只能为今天或前后一天");
    }
    const userId = req.auth.userId;
    const planId = typeof body.planId === "string" ? body.planId.trim() : body.planId;
    const taskId = typeof body.taskId === "string" ? body.taskId.trim() : body.taskId;
    const plan = store.data.plans.find((item) => item.id === planId && item.userId === userId);
    if (!plan) throw httpError(404, "PLAN_NOT_FOUND", "找不到这个计划");
    if (plan.status !== "active" || !isPlanScheduledOn(plan, date)) {
      throw httpError(400, "NOT_SCHEDULED", "今天不是这个计划的练习日");
    }
    if (!plan.tasks.some((task) => task.id === taskId)) {
      throw httpError(400, "TASK_NOT_FOUND", "找不到这个任务");
    }
    const nowIso = new Date().toISOString();
    const event = store.transaction((draft) => {
      const draftPlan = draft.plans.find((item) => item.id === planId && item.userId === userId);
      if (!draftPlan) throw httpError(404, "PLAN_NOT_FOUND", "找不到这个计划");
      const draftTask = draftPlan.tasks.find((task) => task.id === taskId);
      if (!draftTask) throw httpError(400, "TASK_NOT_FOUND", "找不到这个任务");
      const levelBefore = getLevelInfo(totalXpForUser(draft, userId)).level;
      const existing = draft.checkins.filter((checkin) => checkin.planId === planId && checkin.taskId === taskId && checkin.date === date);
      let action;
      let xpDelta;
      if (existing.length > 0) {
        action = "unchecked";
        xpDelta = -existing.reduce((sum, checkin) => sum + checkin.xp, 0);
        draft.checkins = draft.checkins.filter((checkin) => !(checkin.planId === planId && checkin.taskId === taskId && checkin.date === date));
      } else {
        action = "checked";
        xpDelta = draftTask.xp;
        draft.checkins.push({
          id: crypto.randomUUID(),
          planId,
          taskId,
          date,
          xp: draftTask.xp,
          createdAt: nowIso,
        });
      }
      const levelAfter = getLevelInfo(totalXpForUser(draft, userId)).level;
      return {
        action,
        xpDelta,
        taskId,
        planId,
        date,
        leveledUp: levelAfter > levelBefore,
        levelBefore,
        levelAfter,
      };
    });
    res.json({ state: stateFor(currentUser(userId), date), event });
  });

  api.use((req, res) => {
    sendError(res, 404, "NOT_FOUND", "接口不存在");
  });
  app.use("/api", api);

  if (useStatic) {
    let distExists = false;
    try {
      distExists = fs.statSync(distDir).isDirectory();
    } catch {
      distExists = false;
    }
    if (distExists) {
      app.use(express.static(distDir, {
        index: false,
        fallthrough: true,
        setHeaders(res, filePath) {
          const relative = path.relative(distDir, filePath).split(path.sep).join("/");
          if (relative.startsWith("assets/")) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else if (relative === "index.html" || relative === "sw.js" || relative === "manifest.webmanifest") {
            res.setHeader("Cache-Control", "no-cache");
          }
        },
      }));
    }
    const indexFile = path.join(distDir, "index.html");
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      if (req.path === "/api" || req.path.startsWith("/api/")) return next();
      let hasIndex = false;
      try {
        hasIndex = fs.statSync(indexFile).isFile();
      } catch {
        hasIndex = false;
      }
      if (!hasIndex) return next();
      const accept = String(req.headers.accept || "");
      const lastSegment = req.path.split("/").pop() || "";
      const hasExtension = /\.[A-Za-z0-9]+$/.test(lastSegment);
      if (accept.includes("text/html") || !hasExtension) {
        res.setHeader("Cache-Control", "no-cache");
        res.sendFile(indexFile, { cacheControl: false });
        return;
      }
      next();
    });
  }

  app.use((req, res) => {
    sendError(res, 404, "NOT_FOUND", "资源不存在");
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof HttpError) {
      return sendError(res, error.status, error.code, error.message, error.fields);
    }
    if (error?.type === "entity.too.large") {
      return sendError(res, 400, "PAYLOAD_TOO_LARGE", "请求内容过大，上限为 200KB");
    }
    if (error?.type === "entity.parse.failed" || (error instanceof SyntaxError && error.status === 400)) {
      return sendError(res, 400, "INVALID_JSON", "请求体不是有效的 JSON");
    }
    if (error?.type === "charset.unsupported" || error?.type === "encoding.unsupported") {
      return sendError(res, 400, "INVALID_REQUEST", "请求格式不正确");
    }
    if (error?.status === 400 && error?.expose) {
      return sendError(res, 400, "INVALID_REQUEST", "请求格式不正确");
    }
    console.error("[aike] unexpected error:", error);
    return sendError(res, 500, "INTERNAL_ERROR", "服务器开小差了，请稍后再试");
  });

  return app;
}

const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
const isMain = invokedFile.length > 0 && (process.platform === "win32"
  ? SELF_FILE.toLowerCase() === invokedFile.toLowerCase()
  : SELF_FILE === invokedFile);

if (isMain) {
  const parsedPort = Number.parseInt(process.env.PORT ?? "8787", 10);
  const port = Number.isFinite(parsedPort) ? parsedPort : 8787;
  const dataFile = path.resolve(process.env.DATA_FILE || DEFAULT_DATA_FILE);
  if (isS3StoreConfigured()) await hydrateStoreFromS3(dataFile);
  const app = createApp();
  const stopBackups = startBackupSchedule(dataFile, {
    onSnapshot: app.locals.remoteStore ? (text) => app.locals.remoteStore.snapshot(text, { keep: Number(process.env.BACKUP_KEEP || 14) }) : undefined,
  });
  const server = app.listen(port, "0.0.0.0", () => {
    const address = server.address();
    const actualPort = address && typeof address === "object" ? address.port : port;
    console.log(`[Aike] API 已启动：http://localhost:${actualPort}`);
    console.log(`[Aike] 健康检查：http://localhost:${actualPort}/api/health`);
  });
  server.on("error", (error) => {
    console.error("[Aike] 启动失败：", error.message);
    process.exitCode = 1;
  });
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Aike] 收到 ${signal}，正在安全停止…`);
    stopBackups();
    server.close(async () => {
      try { await app.locals.remoteStore?.flush(); } catch {}
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}

export default createApp;
