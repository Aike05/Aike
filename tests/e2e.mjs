import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import { createApp } from "../server/index.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "qa-artifacts", "final");
const STORE = path.join(ROOT, "qa-artifacts", "e2e-store.json");
fs.mkdirSync(OUT, { recursive: true });
for (const existing of fs.readdirSync(OUT)) {
  if (existing.endsWith(".png") || existing === "summary.json") fs.unlinkSync(path.join(OUT, existing));
}
try { fs.unlinkSync(STORE); } catch {}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
assert.ok(executablePath, "No Chrome/Edge executable found for browser checks");

const app = createApp({ dataFile: STORE, serveStatic: true });
const server = await new Promise((resolve) => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ executablePath, headless: true, args: ["--force-device-scale-factor=1"] });
const problems = [];
const results = [];
let pageCounter = 0;

function todayString() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
}
function shiftDate(date, days) {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}
function record(name) {
  results.push(name);
  console.log("PASS", name);
}
async function makePage(viewport, label) {
  const context = await browser.newContext({ viewport, locale: "zh-CN", timezoneId: "Asia/Shanghai", deviceScaleFactor: 1 });
  const page = await context.newPage();
  pageCounter += 1;
  const prefix = `[${label}]`;
  page.on("pageerror", (err) => problems.push(`${prefix} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`${prefix} console.error: ${msg.text()}`);
  });
  page.on("response", (res) => {
    if (res.status() >= 500) problems.push(`${prefix} HTTP ${res.status()}: ${res.url()}`);
  });
  return { context, page, label };
}
async function shot(page, name, fullPage = false) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, name), fullPage, animations: "disabled" });
}
async function overflow(page, label) {
  const value = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
    bodySw: document.body.scrollWidth,
  }));
  assert.ok(value.sw <= value.iw + 1 && value.bodySw <= value.iw + 1, `${label}: horizontal overflow ${JSON.stringify(value)}`);
}
async function waitNum(page, selector, expected) {
  await page.waitForFunction(
    ([sel, value]) => (document.querySelector(sel)?.textContent ?? "").replace(/\s+/g, " ").trim() === value,
    [selector, expected],
    { timeout: 8000 },
  );
}
async function signIn(page, email, password) {
  await page.goto(base + "/login", { waitUntil: "networkidle" });
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-password").fill(password);
  await page.locator(".auth-submit").click();
  await page.waitForURL("**/app", { timeout: 15000 });
  await page.locator(".dashboard-page").waitFor({ state: "visible" });
}
async function mobileNav(page, label) {
  await page.locator(".mobile-dock").getByRole("link", { name: label, exact: true }).click();
}

const email = `traveller+${Date.now()}@example.com`;
const password = "TestPass123";
let page;
let context;

try {
  // ------------------------------------------------------------------
  // 1. Desktop public site
  // ------------------------------------------------------------------
  ({ context, page } = await makePage({ width: 1440, height: 1000 }, "desktop-public"));
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.locator("h1").filter({ hasText: "把想成为的自己" }).waitFor();
  assert.equal(await page.title(), "Aike · 把想成为的自己，过成日常");
  const brandInfo = await page.evaluate(async () => {
    const mark = document.querySelector(".site-nav .brand .logo-mark");
    const word = document.querySelector(".site-nav .brand-wordmark");
    await Promise.all([mark.decode(), word.decode()]);
    const pixelInfo = (img) => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let transparent = 0, opaque = 0;
      for (let i = 3; i < data.length; i += 4) { if (data[i] === 0) transparent += 1; if (data[i] === 255) opaque += 1; }
      return { src: img.getAttribute("src"), width: img.naturalWidth, height: img.naturalHeight, cornerAlpha: ctx.getImageData(2, 2, 1, 1).data[3], transparent, opaque, total: data.length / 4 };
    };
    return {
      label: document.querySelector(".site-nav .brand").getAttribute("aria-label"),
      mark: pixelInfo(mark),
      word: pixelInfo(word),
      lightWordmark: (await fetch("/brand/aike-wordmark-light.png")).status,
    };
  });
  assert.equal(brandInfo.label, "Aike 首页");
  assert.equal(brandInfo.mark.src, "/brand/aike-mark.png");
  assert.equal(brandInfo.mark.width, 512);
  assert.equal(brandInfo.word.src, "/brand/aike-wordmark.png");
  assert.equal(brandInfo.lightWordmark, 200);
  assert.ok(brandInfo.mark.opaque > 0 && brandInfo.mark.opaque / brandInfo.mark.total > 0.75, "special A tile should be predominantly solid");
  assert.ok(brandInfo.mark.transparent > 0 && brandInfo.mark.cornerAlpha === 0, "special A tile should have transparent rounded corners");
  assert.ok(brandInfo.word.transparent > brandInfo.word.total * 0.35, "wordmark PNG must carry transparency, not a white rectangle");
  assert.equal(brandInfo.word.cornerAlpha, 0, "Aike wordmark must have no white background");
  await overflow(page, "landing desktop");
  await shot(page, "01-landing-hero-desktop.png");
  await shot(page, "02-landing-full-desktop.png", true);
  record("landing desktop renders without horizontal overflow");

  const roleTab = page.getByRole("tab", { name: /静水流深/ });
  await roleTab.scrollIntoViewIfNeeded();
  await roleTab.focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector("[role=tab][aria-selected=true]")?.textContent?.includes("灵感造物者"));
  await roleTab.click();
  await page.locator("#role-panel").filter({ hasText: "静水流深" }).waitFor();
  await shot(page, "03-landing-roles-desktop.png");
  record("landing archetype tabs work with mouse and keyboard");

  await page.locator("#rhythm").scrollIntoViewIfNeeded();
  await shot(page, "04-landing-ritual-desktop.png");
  const demoNext = page.locator("#rhythm").getByRole("button", { name: /完成，下一项/ });
  await demoNext.click();
  await page.waitForFunction(() => document.querySelector("#rhythm .ritual-card__title")?.textContent === "用三句话复盘");
  await page.locator("#rhythm").getByRole("button", { name: /完成，下一项/ }).click();
  await page.waitForFunction(() => document.querySelector("#rhythm .ritual-card__title")?.textContent === "写下今日小确幸");
  await page.locator("#rhythm").getByRole("button", { name: /完成，点亮今天/ }).click();
  await page.locator("#rhythm").getByRole("heading", { name: "今日圆满。" }).waitFor();
  await shot(page, "05-landing-ritual-done-desktop.png");
  await page.locator("#rhythm").getByRole("button", { name: "再体验一次" }).click();
  await page.locator("#rhythm").getByRole("heading", { name: "无干扰深度学习" }).waitFor();
  record("landing interactive check-in demo runs through to completion and resets");

  const faqDetails = page.locator("#faq details");
  assert.equal(await faqDetails.count(), 6);
  await faqDetails.nth(1).locator("summary").click();
  assert.ok(await faqDetails.nth(1).getAttribute("open") !== null);
  record("landing FAQ accordion expands");

  await page.goto(base + "/login", { waitUntil: "networkidle" });
  assert.equal(await page.locator(".auth-page .brand--light .brand-wordmark").getAttribute("src"), "/brand/aike-wordmark-light.png");
  assert.equal(await page.locator(".auth-page .brand--light .logo-mark").getAttribute("src"), "/brand/aike-mark-light.png");
  await shot(page, "06-login-desktop.png");
  await page.goto(base + "/register?role=scholar", { waitUntil: "networkidle" });
  await shot(page, "07-register-desktop.png");
  assert.equal(await page.locator("#auth-name").count(), 1);
  record("login and register pages render with light-on-dark Aike lockup");

  await context.close();

  // ------------------------------------------------------------------
  // 2. Register, onboarding, persistence, focus ritual
  // ------------------------------------------------------------------
  ({ context, page } = await makePage({ width: 1440, height: 1000 }, "desktop-app"));
  await page.goto(base + "/register?role=scholar", { waitUntil: "networkidle" });
  await page.locator("#auth-name").fill("测试旅人");
  await page.locator("#auth-email").fill(email);
  await page.locator("#auth-password").fill(password);
  await page.locator(".auth-submit").click();
  await page.waitForURL(/\/welcome(\?.*)?$/, { timeout: 15000 });
  await page.locator(".welcome-roles").waitFor();
  assert.equal(await page.locator(".welcome-role.is-selected").count(), 1);
  assert.ok((await page.locator(".welcome-role.is-selected").innerText()).includes("星图学者"));
  await shot(page, "08-onboarding-role-desktop.png");
  await page.locator(".welcome__footer .welcome-next").click();
  await page.locator(".welcome-template").first().waitFor();
  assert.equal(await page.locator(".welcome-template.is-selected").count(), 1);
  await page.locator(".welcome-template.is-selected").click();
  await page.locator(".welcome-template").filter({ hasText: "外语日常" }).click();
  assert.equal(await page.locator(".welcome-template.is-selected").count(), 1);
  assert.ok((await page.locator(".welcome-template.is-selected").innerText()).includes("外语日常"));
  await shot(page, "09-onboarding-templates-desktop.png");
  await page.locator(".welcome__footer .welcome-next").click();
  await page.locator(".welcome-ready h1").filter({ hasText: "星图学者" }).waitFor({ timeout: 15000 });
  await shot(page, "10-onboarding-ready-desktop.png");
  await page.locator(".welcome__footer .welcome-next").click();
  await page.waitForURL("**/app", { timeout: 15000 });
  await page.locator(".dashboard-page").waitFor();
  await page.locator(".dash-head h1").filter({ hasText: "测试旅人" }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll(".agenda-group").length === 1);
  assert.equal((await page.locator(".topbar-pill--xp .num").innerText()).trim(), "0");
  await shot(page, "11-dashboard-new-user-desktop.png", true);
  record("register + onboarding creates archetype and starter plans, lands on dashboard");

  // inline check-in
  const firstCount = await page.locator(".agenda-card .task-check").count();
  assert.equal(firstCount, 2);
  await page.locator(".agenda-card .task-check").first().click();
  await waitNum(page, ".topbar-pill--xp .num", "10");
  await page.locator(".agenda-card .task-row.is-done").first().waitFor();
  await page.locator(".toast-stack").filter({ hasText: "+10 XP" }).waitFor();
  record("inline check-in updates XP and checked state immediately");

  // focus ritual
  await page.locator(".agenda-card__start").click();
  const ritualDialog = page.getByRole("dialog");
  await ritualDialog.waitFor();
  await ritualDialog.getByRole("heading", { name: "听力精听" }).waitFor();
  await shot(page, "12-focus-ritual-task-desktop.png");
  await ritualDialog.getByRole("button", { name: /完成，点亮今天/ }).click();
  await ritualDialog.getByRole("heading", { name: "今日仪式，圆满。" }).waitFor({ timeout: 8000 });
  await shot(page, "13-focus-ritual-done-desktop.png");
  await waitNum(page, ".topbar-pill--xp .num", "20");
  await ritualDialog.getByRole("button", { name: /收下今日成长/ }).click();
  await ritualDialog.waitFor({ state: "detached" });
  await page.locator(".today-hero__copy h2").filter({ hasText: "圆满收官" }).waitFor();
  await page.locator(".agenda-card__count.is-done").waitFor();
  record("focus ritual completes remaining tasks and shows completion state");

  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".dashboard-page").waitFor();
  await page.locator(".dash-head h1").filter({ hasText: "测试旅人" }).waitFor();
  await waitNum(page, ".topbar-pill--xp .num", "20");
  await page.locator(".agenda-card__count.is-done").waitFor();
  record("state persists across a full page reload");

  // ------------------------------------------------------------------
  // 3. Plans library, plan builder, plan detail, edit, status, delete
  // ------------------------------------------------------------------
  await page.locator(".sidebar").getByRole("link", { name: "计划", exact: true }).click();
  await page.waitForURL("**/app/plans");
  await page.locator(".plans-toolbar").waitFor();
  await page.waitForFunction(() => document.querySelectorAll(".plan-card").length === 1);
  assert.ok((await page.locator(".template-card").count()) === 6);
  await shot(page, "14-plans-desktop.png", true);
  await overflow(page, "plans desktop");
  record("plans library lists created plans and curated templates");

  await page.getByRole("button", { name: /新建计划/ }).first().click();
  const editor = page.getByRole("dialog");
  await editor.locator("#plan-title").waitFor();
  assert.ok((await editor.locator(".domain-option.is-selected").innerText()).includes("学习"));
  await editor.locator(".domain-option").filter({ hasText: "健身" }).click();
  await editor.locator("#plan-title").fill("晚间舒展");
  await editor.locator("#plan-why").fill("睡前给身体一点松弛。");
  await shot(page, "15-plan-editor-step1-desktop.png");
  await editor.getByRole("button", { name: /下一步/ }).click();
  await editor.locator(".day-picker").waitFor();
  await editor.getByRole("button", { name: "每天", exact: true }).click();
  await editor.locator("#plan-weeks").fill("2");
  await editor.getByRole("radio", { name: /^中午 · 午休/ }).click();
  assert.ok((await editor.locator(".slot-option.is-selected").innerText()).includes("中午"));
  await shot(page, "16-plan-editor-step2-desktop.png");
  await editor.getByRole("button", { name: /下一步/ }).click();
  await editor.locator(".task-edit").first().waitFor();
  await editor.locator(".task-edit__title").first().fill("全身拉伸");
  await editor.locator(".task-edit__minutes input").first().fill("20");
  await editor.getByRole("button", { name: /再加一项/ }).click();
  await editor.locator(".task-edit__title").nth(1).fill("深呼吸 5 分钟");
  await editor.locator(".task-edit__minutes input").nth(1).fill("5");
  await editor.locator(".task-edit__xp").first().filter({ hasText: "+15 XP" }).waitFor();
  await editor.locator(".task-edit__xp").nth(1).filter({ hasText: "+10 XP" }).waitFor();
  await shot(page, "17-plan-editor-step3-desktop.png");
  await editor.getByRole("button", { name: /创建计划/ }).click();
  await editor.waitFor({ state: "detached", timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll(".plan-card").length === 2);
  await page.locator(".plan-card h3").filter({ hasText: "晚间舒展" }).waitFor();
  await shot(page, "18-plans-after-create-desktop.png", true);
  record("three-step plan builder validates, creates a plan, and updates the library");

  // The newly created plan picked the noon slot, so it must appear in that row of the timetable.
  await page.locator(".sidebar").getByRole("link", { name: "课表", exact: true }).click();
  await page.waitForURL("**/app/timetable");
  await page.locator(".tt-table").waitFor();
  const noonRow = page.locator(".tt-table tbody tr").nth(2);
  await noonRow.locator(".tt-block").filter({ hasText: "晚间舒展" }).first().waitFor();
  assert.equal(await page.locator(".tt-table tbody tr").nth(1).locator(".tt-block").filter({ hasText: "晚间舒展" }).count(), 0);
  await page.locator(".tt-tab").filter({ hasText: "健身课表" }).click();
  await page.waitForFunction(() => document.querySelector(".tt-panel")?.textContent?.includes("晚间舒展"));
  assert.equal(await page.locator(".tt-block").filter({ hasText: "外语日常" }).count(), 0);
  await page.locator(".tt-tab").filter({ hasText: "总课表" }).click();
  await page.waitForFunction(() => document.querySelector(".tt-panel")?.textContent?.includes("外语日常"));
  await page.locator(".sidebar").getByRole("link", { name: "计划", exact: true }).click();
  await page.waitForURL("**/app/plans");
  await page.waitForFunction(() => document.querySelectorAll(".plan-card").length === 2);
  record("plan time-slot choice places a new plan in the matching timetable row and category");

  await page.locator(".plan-card h3 a").filter({ hasText: "晚间舒展" }).click();
  await page.waitForURL("**/app/plans/*");
  await page.locator(".plan-detail__hero h1").filter({ hasText: "晚间舒展" }).waitFor();
  await page.locator(".plan-detail__meta").filter({ hasText: "中午 · 午休 · 12:00–14:00" }).waitFor();
  await page.waitForFunction(() => document.querySelectorAll(".plan-today__list .task-row").length === 2);
  await shot(page, "19-plan-detail-desktop.png", true);
  await overflow(page, "plan detail desktop");

  // edit plan
  await page.locator(".plan-detail__actions").getByRole("button", { name: /编辑计划/ }).click();
  const editDialog = page.getByRole("dialog");
  await editDialog.locator("#plan-title").waitFor();
  assert.equal(await editDialog.locator("#plan-title").inputValue(), "晚间舒展");
  await editDialog.locator("#plan-title").fill("晚间舒展 · 升级版");
  await editDialog.getByRole("button", { name: /下一步/ }).click();
  await editDialog.locator(".day-picker").waitFor();
  await editDialog.getByRole("button", { name: /下一步/ }).click();
  await editDialog.locator(".task-edit").first().waitFor();
  await editDialog.getByRole("button", { name: /保存修改/ }).click();
  await editDialog.waitFor({ state: "detached", timeout: 10000 });
  await page.locator(".plan-detail__hero h1").filter({ hasText: "升级版" }).waitFor();
  record("plan editor also edits an existing plan and reflects changes");

  // pause & resume
  await page.locator(".plan-detail__actions").getByRole("button", { name: /^\s*暂停\s*$/ }).click();
  await page.locator(".plan-detail__hero .plan-status").filter({ hasText: "已暂停" }).waitFor();
  await page.locator(".plan-today__notice").filter({ hasText: "暂停不是放弃" }).waitFor();
  await page.locator(".plan-detail__actions").getByRole("button", { name: /恢复/ }).click();
  await page.locator(".plan-detail__hero .plan-status").filter({ hasText: "进行中" }).waitFor();
  await page.locator(".plan-today__list").waitFor();
  record("plan can be paused and resumed from its detail page");

  // Inject 90 XP of historical check-ins to test the real UI level-up path.
  const store = JSON.parse(fs.readFileSync(STORE, "utf8"));
  const user = store.users.find((item) => item.email === email);
  assert.ok(user, "test user should exist in the store");
  const words = store.plans.find((p) => p.userId === user.id && p.title === "外语日常");
  const newPlan = store.plans.find((p) => p.userId === user.id && p.title === "晚间舒展 · 升级版");
  assert.ok(words && newPlan, "starter plan and edited plan should exist in the store");
  assert.equal(words.tasks[0].xp, 10);
  assert.equal(newPlan.tasks[0].xp, 15);
  const today = todayString();
  const inject = [
    { plan: newPlan, task: newPlan.tasks[0], date: shiftDate(today, -2) },
    { plan: newPlan, task: newPlan.tasks[0], date: shiftDate(today, -3) },
    { plan: newPlan, task: newPlan.tasks[0], date: shiftDate(today, -4) },
    { plan: newPlan, task: newPlan.tasks[0], date: shiftDate(today, -5) },
    { plan: words, task: words.tasks[0], date: shiftDate(today, -2) },
    { plan: words, task: words.tasks[0], date: shiftDate(today, -3) },
    { plan: words, task: words.tasks[0], date: shiftDate(today, -4) },
  ];
  for (const item of inject) {
    assert.ok(item.task, "injection task should exist");
    store.checkins.push({
      id: crypto.randomUUID(),
      planId: item.plan.id,
      taskId: item.task.id,
      date: item.date,
      xp: item.task.xp,
      createdAt: item.date + "T08:00:00.000Z",
    });
  }
  assert.equal(inject.reduce((sum, item) => sum + item.task.xp, 0), 90);
  fs.writeFileSync(STORE, JSON.stringify(store, null, 2));
  await page.waitForTimeout(100);

  await page.locator(".plan-today__list .task-check").first().click();
  const levelDialog = page.locator(".levelup-panel");
  await levelDialog.waitFor({ timeout: 10000 });
  await levelDialog.filter({ hasText: "Lv.2" }).waitFor();
  await levelDialog.filter({ hasText: "初行者" }).waitFor();
  await shot(page, "20-level-up-overlay-desktop.png");
  await waitNum(page, ".topbar-pill--xp .num", "125");
  await levelDialog.getByRole("button", { name: /继续向前/ }).click();
  await levelDialog.waitFor({ state: "detached" });
  await page.locator(".plan-today__list .task-row.is-done").first().waitFor();
  record("crossing 120 XP fires a real level-up event and shows the celebration overlay");

  // delete plan via card menu -> confirm dialog
  await page.locator(".plan-detail__back .back-link").click();
  await page.waitForURL("**/app/plans");
  await page.waitForFunction(() => document.querySelectorAll(".plan-card").length === 2);
  await page.getByRole("button", { name: "「晚间舒展 · 升级版」的更多操作" }).click();
  await page.getByRole("menuitem", { name: "删除计划" }).click();
  const confirm = page.getByRole("dialog");
  await confirm.locator(".confirm-dialog").filter({ hasText: "晚间舒展 · 升级版" }).waitFor();
  await shot(page, "21-delete-confirm-desktop.png");
  await confirm.locator(".btn--danger").click();
  await confirm.waitFor({ state: "detached", timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll(".plan-card").length === 1);
  await waitNum(page, ".topbar-pill--xp .num", "50");
  record("deleting a plan cascades its check-ins and recalculates XP/level in the UI");

  // ------------------------------------------------------------------
  // 4. Growth, rhythm, profile, logout, login
  // ------------------------------------------------------------------
  await page.locator(".sidebar").getByRole("link", { name: "成长", exact: true }).click();
  await page.waitForURL("**/app/growth");
  await page.locator(".growth-hero").filter({ hasText: "星图学者" }).waitFor();
  await page.locator(".radar-chart").waitFor();
  const unlockedCount = await page.locator(".achievement-card.is-unlocked").count();
  assert.ok(unlockedCount >= 3, `expected at least 3 unlocked achievements, got ${unlockedCount}`);
  await shot(page, "22-growth-desktop.png", true);
  await overflow(page, "growth desktop");
  record("growth archive renders character, level path, radar, and achievements");

  await page.locator(".sidebar").getByRole("link", { name: "节奏", exact: true }).click();
  await page.waitForURL("**/app/rhythm");
  await page.locator(".rhythm-calendar").waitFor();
  await page.locator(".calendar-detail").filter({ hasText: "新词记忆" }).waitFor();
  await page.locator(".calendar-detail").filter({ hasText: "听力精听" }).waitFor();
  await shot(page, "23-rhythm-desktop.png", true);
  await overflow(page, "rhythm desktop");
  const monthBefore = await page.locator(".calendar-nav strong").innerText();
  await page.getByRole("button", { name: "上个月" }).click();
  await page.waitForFunction((before) => document.querySelector(".calendar-nav strong")?.textContent !== before, monthBefore);
  await page.getByRole("button", { name: "今天", exact: true }).click();
  await page.waitForFunction((before) => document.querySelector(".calendar-nav strong")?.textContent === before, monthBefore);
  await page.locator(".calendar-detail").filter({ hasText: "新词记忆" }).waitFor();
  record("rhythm calendar shows today's records and month navigation works");

  await page.locator(".sidebar").getByRole("link", { name: "个人资料", exact: true }).click();
  await page.waitForURL("**/app/me");
  await page.locator(".profile-form").waitFor();
  await page.locator("#profile-motto").fill("把每一天，过成喜欢的样子。");
  await page.locator(".profile-role").filter({ hasText: "破晓行者" }).click();
  await page.locator(".profile-role.is-selected").filter({ hasText: "破晓行者" }).waitFor();
  await shot(page, "24-profile-dirty-desktop.png");
  await page.locator(".profile-form").getByRole("button", { name: /保存修改/ }).click();
  await page.locator(".profile-card__chips").filter({ hasText: "破晓行者" }).waitFor({ timeout: 10000 });
  await page.locator(".sidebar-role").filter({ hasText: "破晓行者" }).waitFor();
  await waitNum(page, ".topbar-pill--xp .num", "50");
  await shot(page, "25-profile-saved-desktop.png", true);
  await overflow(page, "profile desktop");
  record("profile updates role and motto without touching XP or streak");

  await page.locator(".profile-logout").click();
  await page.waitForURL(base + "/", { timeout: 10000 });
  await page.locator(".landing").waitFor();
  await signIn(page, email, password);
  await page.locator(".dash-head h1").filter({ hasText: "测试旅人" }).waitFor();
  await waitNum(page, ".topbar-pill--xp .num", "50");
  await page.locator(".sidebar-role").filter({ hasText: "破晓行者" }).waitFor();
  await page.goto(base + "/app/me", { waitUntil: "networkidle" });
  assert.equal(await page.locator("#profile-motto").inputValue(), "把每一天，过成喜欢的样子。");
  record("logout, login, and profile changes persist correctly");
  await context.close();

  // ------------------------------------------------------------------
  // 5. Demo account, focus flow, PWA
  // ------------------------------------------------------------------
  ({ context, page } = await makePage({ width: 1440, height: 1000 }, "desktop-demo"));
  await page.goto(base + "/login", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /直接体验演示空间/ }).click();
  await page.waitForURL("**/app", { timeout: 15000 });
  await page.locator(".dash-head h1").filter({ hasText: "林知夏" }).waitFor();
  await page.locator(".today-hero__copy h2").filter({ hasText: "再完成 2 小步" }).waitFor();
  await waitNum(page, ".topbar-pill--streak .num", "12");
  const demoXpStart = Number((await page.locator(".topbar-pill--xp .num").innerText()).replace(/,/g, "").trim());
  assert.ok(Number.isFinite(demoXpStart) && demoXpStart > 1000, "demo account should start with rich XP history");
  const demoXpAfter = new Intl.NumberFormat("zh-CN").format(demoXpStart + 25);
  await overflow(page, "dashboard demo desktop");
  await shot(page, "26-dashboard-demo-desktop.png", true);
  record("demo account creates a rich role with streak, XP, and today's agenda");

  // Weekly timetable: master grid + domain grids, week navigation, keyboard tabs & block links.
  await page.locator(".sidebar").getByRole("link", { name: "课表", exact: true }).click();
  await page.waitForURL("**/app/timetable");
  await page.locator(".tt-table").waitFor();
  assert.equal(await page.title(), "我的课表 · Aike");
  assert.equal(await page.locator(".tt-tab").count(), 6);
  const timetableTabs = (await page.locator(".tt-tab").allInnerTexts()).map((text) => text.replace(/\s+/g, " ").trim());
  assert.deepEqual(timetableTabs, ["总课表 3", "健身课表 1", "学习课表 1", "自律课表 0", "创造课表 0", "生活课表 1"]);
  assert.equal(await page.locator(".tt-table thead th").count(), 8);
  assert.deepEqual(await page.locator(".tt-table thead th.tt-day .tt-day__name").allInnerTexts(), ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]);
  assert.deepEqual(await page.locator(".tt-table tbody th.tt-time .tt-time__copy strong").allInnerTexts(), ["起床 · 早餐", "上午", "中午 · 午休", "下午", "晚上", "睡前"]);
  assert.deepEqual(await page.locator(".tt-table tbody th.tt-time .tt-time__copy span").allInnerTexts(), ["06:30–08:00", "08:00–12:00", "12:00–14:00", "14:00–18:00", "18:00–21:00", "21:00–23:00"]);
  await page.locator(".tt-day.is-today").filter({ hasText: "今天" }).waitFor();
  const ttRows = page.locator(".tt-table tbody tr");
  await ttRows.nth(0).locator(".tt-block").filter({ hasText: "晨间觉醒" }).first().waitFor();
  await ttRows.nth(1).locator(".tt-block").filter({ hasText: "深度专注 45 分钟" }).first().waitFor();
  await ttRows.nth(5).locator(".tt-block").filter({ hasText: "慢晚仪式" }).first().waitFor();
  if (new Date().getDay() !== 0) {
    // Morning Awake runs Monday–Saturday; on those days its completed Saturday/today block carries a check.
    await page.locator(".tt-block").filter({ hasText: "晨间觉醒" }).filter({ has: page.locator(".tt-block__done") }).first().waitFor();
  }
  await overflow(page, "timetable desktop");
  await shot(page, "41-timetable-all-desktop.png", true);
  record("timetable master grid uses Mon–Sun columns and six day periods with plan blocks in the right slots");

  await page.locator(".tt-tab").filter({ hasText: "健身课表" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".tt-block").length > 0 && Array.from(document.querySelectorAll(".tt-block__domain")).every((el) => el.textContent?.trim() === "健身"));
  assert.ok(page.url().includes("view=fitness"));
  assert.equal(await page.locator(".tt-block").filter({ hasText: "深度专注 45 分钟" }).count(), 0);
  await shot(page, "42-timetable-fitness-desktop.png", true);

  await page.locator(".tt-tab").filter({ hasText: "创造课表" }).click();
  await page.locator(".tt-empty-banner").filter({ hasText: "还没有创造类的计划。" }).waitFor();
  await shot(page, "43-timetable-empty-desktop.png", true);
  await page.locator(".tt-empty-banner").getByRole("button", { name: /新建创造计划/ }).click();
  const categoryEditor = page.getByRole("dialog");
  await categoryEditor.locator("#plan-title").waitFor();
  assert.ok((await categoryEditor.locator(".domain-option.is-selected").innerText()).includes("创造"));
  await categoryEditor.getByRole("button", { name: "关闭计划编辑器" }).click();
  await categoryEditor.waitFor({ state: "detached" });
  await page.locator(".tt-tab").filter({ hasText: "总课表" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".tt-block").length > 0);

  const weekBefore = (await page.locator(".tt-week-nav__label strong").innerText()).trim();
  await page.getByRole("button", { name: "上一周" }).click();
  await page.locator(".tt-week-nav__today").waitFor();
  assert.notEqual((await page.locator(".tt-week-nav__label strong").innerText()).trim(), weekBefore);
  await page.getByRole("button", { name: "回到本周" }).click();
  await page.waitForFunction((expected) => document.querySelector(".tt-week-nav__label strong")?.textContent?.trim() === expected, weekBefore);
  await page.getByRole("button", { name: "下一周" }).click();
  await page.waitForFunction((before) => document.querySelector(".tt-week-nav__label strong")?.textContent?.trim() !== before, weekBefore);
  await page.getByRole("button", { name: "回到本周" }).click();
  await page.waitForFunction((expected) => document.querySelector(".tt-week-nav__label strong")?.textContent?.trim() === expected, weekBefore);

  await page.locator("#tt-tab-all").focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector("[role=tab][aria-selected=true]")?.id === "tt-tab-fitness");
  assert.ok(page.url().includes("view=fitness"));
  await page.locator("#tt-tab-all").click();
  await page.waitForFunction(() => document.querySelectorAll(".tt-block").length > 0);

  await ttRows.nth(0).locator(".tt-block").filter({ hasText: "晨间觉醒" }).first().click();
  await page.waitForURL("**/app/plans/*");
  await page.locator(".plan-detail__hero h1").filter({ hasText: "晨间觉醒" }).waitFor();
  await page.locator(".sidebar").getByRole("link", { name: "课表", exact: true }).click();
  await page.waitForURL("**/app/timetable");
  await page.locator(".tt-table").waitFor();
  await page.locator(".sidebar__nav a[href=\"/app\"]").click();
  await page.waitForURL("**/app");
  await page.locator(".dashboard-page").waitFor();
  record("timetable category filters, empty-state CTA, week navigation, keyboard tabs, and block links work");

  await page.locator(".today-hero__actions").getByRole("button", { name: /继续今日仪式/ }).click();
  const demoRitual = page.getByRole("dialog");
  await demoRitual.getByRole("heading", { name: "无屏独处" }).waitFor();
  await shot(page, "27-focus-ritual-demo-desktop.png");
  await demoRitual.getByRole("button", { name: /完成，下一项/ }).click();
  await demoRitual.getByRole("heading", { name: "写下今日小确幸" }).waitFor({ timeout: 8000 });
  await demoRitual.getByRole("button", { name: /完成，点亮今天/ }).click();
  await demoRitual.getByRole("heading", { name: "今日仪式，圆满。" }).waitFor({ timeout: 8000 });
  await waitNum(page, ".topbar-pill--xp .num", demoXpAfter);
  await demoRitual.getByRole("button", { name: /收下今日成长/ }).click();
  await demoRitual.waitFor({ state: "detached" });
  await page.locator(".today-hero__copy h2").filter({ hasText: "圆满收官" }).waitFor();
  await shot(page, "28-dashboard-demo-complete-desktop.png", true);
  record("demo focus ritual completes both pending tasks, awards 25 XP, and completes today");

  const swState = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return { supported: false };
    const timeout = new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), 8000));
    const ready = navigator.serviceWorker.ready.then((reg) => ({ scope: reg.scope, active: Boolean(reg.active) }));
    return Promise.race([ready, timeout]);
  });
  assert.ok(swState.scope && swState.active, "service worker should be active: " + JSON.stringify(swState));
  const manifestRes = await fetch(base + "/manifest.webmanifest");
  assert.equal(manifestRes.status, 200);
  const manifest = await manifestRes.json();
  assert.equal(manifest.short_name, "Aike");
  assert.ok(manifest.name.includes("Aike"));
  assert.equal(manifest.display, "standalone");
  const faviconRes = await fetch(base + "/favicon.svg");
  assert.equal(faviconRes.status, 200);
  assert.ok((await faviconRes.text()).includes("data:image/png;base64,"), "favicon should embed the special A artwork");
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  for (const icon of manifest.icons) {
    const res = await fetch(base + icon.src);
    assert.equal(res.status, 200, "icon should be served: " + icon.src);
  }
  const swHead = await fetch(base + "/sw.js").then((res) => ({ status: res.status, cache: res.headers.get("cache-control") }));
  assert.equal(swHead.status, 200);
  assert.equal(swHead.cache, "no-cache");
  record("PWA manifest, icons, and service worker are served and active");
  await context.close();

  // ------------------------------------------------------------------
  // 6. Mobile 390, tiny 320, tablet 834, landscape 844
  // ------------------------------------------------------------------
  const mobileSizes = [
    { width: 390, height: 844, key: "390" },
    { width: 320, height: 640, key: "320" },
  ];
  for (const size of mobileSizes) {
    const mobile = await makePage({ width: size.width, height: size.height }, `mobile-${size.key}`);
    const m = mobile.page;
    await m.goto(base + "/", { waitUntil: "networkidle" });
    await m.locator(".hero").waitFor();
    await overflow(m, `landing-${size.key}`);
    await shot(m, `29-landing-${size.key}.png`, true);
    await m.locator(".hero").screenshot({ path: path.join(OUT, `30-landing-hero-${size.key}.png`), animations: "disabled" });
    await m.getByRole("button", { name: "打开菜单" }).click();
    await m.locator(".mobile-menu.is-open").waitFor();
    await shot(m, `31-landing-menu-${size.key}.png`);
    await m.getByRole("button", { name: "关闭菜单" }).click();
    await signIn(m, email, password);
    await overflow(m, `dashboard-${size.key}`);
    await shot(m, `32-dashboard-${size.key}.png`, true);
    await mobileNav(m, "计划");
    await m.waitForURL("**/app/plans");
    await m.waitForFunction(() => document.querySelectorAll(".plan-card").length === 1);
    await overflow(m, `plans-${size.key}`);
    await shot(m, `33-plans-${size.key}.png`, true);
    await m.getByRole("button", { name: /新建计划/ }).first().click();
    const mobileEditor = m.getByRole("dialog");
    await mobileEditor.locator("#plan-title").waitFor();
    const box = await mobileEditor.boundingBox();
    assert.ok(box && box.height >= size.height - 2, `plan editor should fill the mobile viewport on ${size.key}: ${JSON.stringify(box)}`);
    await overflow(m, `plan-editor-${size.key}`);
    await shot(m, `34-plan-editor-${size.key}.png`);
    await mobileEditor.getByRole("button", { name: "关闭计划编辑器" }).click();
    await mobileEditor.waitFor({ state: "detached" });
    await mobileNav(m, "课表");
    await m.waitForURL("**/app/timetable");
    await m.locator(".tt-table").waitFor();
    await overflow(m, `timetable-${size.key}`);
    const ttMetrics = await m.evaluate(() => {
      const scroll = document.querySelector(".tt-scroll");
      return { sw: scroll.scrollWidth, cw: scroll.clientWidth };
    });
    assert.ok(ttMetrics.sw > ttMetrics.cw + 100, `timetable should scroll inside its card on ${size.key}px`);
    await m.locator(".tt-scroll").evaluate((el) => { el.scrollLeft = el.scrollWidth; });
    await m.waitForTimeout(250);
    const stickyCheck = await m.evaluate(() => {
      const scroller = document.querySelector(".tt-scroll").getBoundingClientRect();
      const stickyTime = document.querySelector(".tt-table tbody tr:nth-child(2) th.tt-time").getBoundingClientRect();
      return { dx: Math.abs(stickyTime.left - scroller.left), visible: stickyTime.left >= scroller.left - 1 && stickyTime.right <= scroller.right + 1 };
    });
    assert.ok(stickyCheck.visible && stickyCheck.dx < 24, `time column should stay pinned on ${size.key}px: ${JSON.stringify(stickyCheck)}`);
    await shot(m, `44-timetable-right-${size.key}.png`);
    await m.locator(".tt-scroll").evaluate((el) => { el.scrollLeft = 0; });
    await m.waitForTimeout(250);
    await shot(m, `45-timetable-${size.key}.png`, true);
    await mobileNav(m, "成长");
    await m.waitForURL("**/app/growth");
    await m.locator(".growth-hero").waitFor();
    await overflow(m, `growth-${size.key}`);
    await shot(m, `35-growth-${size.key}.png`, true);
    await mobileNav(m, "节奏");
    await m.waitForURL("**/app/rhythm");
    await m.locator(".rhythm-calendar").waitFor();
    await overflow(m, `rhythm-${size.key}`);
    await shot(m, `36-rhythm-${size.key}.png`, true);
    await mobileNav(m, "我的");
    await m.waitForURL("**/app/me");
    await m.locator(".profile-form").waitFor();
    await overflow(m, `profile-${size.key}`);
    await shot(m, `37-profile-${size.key}.png`, true);
    await mobile.context.close();
    record(`mobile ${size.key}px: landing, dashboard, plans, editor, timetable, growth, rhythm, profile fit with no overflow`);
  }

  const tablet = await makePage({ width: 834, height: 1112 }, "tablet");
  await tablet.page.goto(base + "/", { waitUntil: "networkidle" });
  await tablet.page.locator(".hero").waitFor();
  await overflow(tablet.page, "landing tablet");
  await shot(tablet.page, "38-landing-tablet-full.png", true);
  await tablet.page.goto(base + "/login", { waitUntil: "networkidle" });
  await tablet.page.getByRole("button", { name: /直接体验演示空间/ }).click();
  await tablet.page.waitForURL("**/app", { timeout: 15000 });
  await tablet.page.locator(".dash-head h1").filter({ hasText: "林知夏" }).waitFor();
  await overflow(tablet.page, "dashboard tablet");
  await shot(tablet.page, "39-dashboard-tablet.png", true);
  await tablet.page.goto(base + "/app/timetable", { waitUntil: "networkidle" });
  await tablet.page.locator(".tt-table").waitFor();
  await overflow(tablet.page, "timetable tablet");
  const tabletTable = await tablet.page.evaluate(() => {
    const scroll = document.querySelector(".tt-scroll");
    return { sw: scroll.scrollWidth, cw: scroll.clientWidth };
  });
  assert.ok(tabletTable.sw <= tabletTable.cw + 1, `timetable should fit the tablet card without inner scroll: ${JSON.stringify(tabletTable)}`);
  await shot(tablet.page, "46-timetable-tablet.png", true);
  await tablet.context.close();
  record("tablet 834px: landing, dashboard, and full-week timetable fit with no overflow");

  const landscape = await makePage({ width: 844, height: 390 }, "landscape");
  await landscape.page.goto(base + "/login", { waitUntil: "networkidle" });
  await landscape.page.getByRole("button", { name: /直接体验演示空间/ }).click();
  await landscape.page.waitForURL("**/app", { timeout: 15000 });
  await landscape.page.locator(".dashboard-page").waitFor();
  await overflow(landscape.page, "dashboard landscape");
  await shot(landscape.page, "40-dashboard-landscape.png");
  await landscape.context.close();
  record("landscape phone 844x390: dashboard fits with no overflow");

  // Final assertions
  if (problems.length > 0) {
    console.log("BROWSER PROBLEMS:", JSON.stringify(problems, null, 2));
  }
  assert.equal(problems.length, 0, "browser console errors found");
  fs.writeFileSync(path.join(OUT, "summary.json"), JSON.stringify({ base, passed: results, problems, screenshots: fs.readdirSync(OUT).filter((f) => f.endsWith(".png")).length }, null, 2));
  console.log(`\nE2E OK — ${results.length} groups passed, ${fs.readdirSync(OUT).filter((f) => f.endsWith(".png")).length} screenshots saved to ${OUT}`);
} catch (error) {
  try {
    if (page && !page.isClosed()) await page.screenshot({ path: path.join(OUT, "FAILURE.png"), fullPage: true });
  } catch {}
  console.error("E2E FAILED:", error);
  if (problems.length) console.error("BROWSER PROBLEMS:", JSON.stringify(problems, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
