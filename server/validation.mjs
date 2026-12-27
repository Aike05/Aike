import { validationError } from "./errors.mjs";
import { isValidDateString } from "./dates.mjs";
import { xpForMinutes } from "./growth.mjs";

export const PLAN_STATUSES = ["active", "paused", "archived"];
export const PLAN_EDITABLE_FIELDS = ["title", "domain", "why", "startDate", "weeks", "daysOfWeek", "timeSlot", "tasks", "status"];
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function charLength(value) {
  return Array.from(value).length;
}

export function trimmed(value) {
  return typeof value === "string" ? value.trim() : null;
}

export function isValidEmail(email) {
  if (typeof email !== "string" || email.length < 3 || email.length > 254) return false;
  const at = email.indexOf("@");
  if (at < 1 || at > 64) return false;
  return EMAIL_RE.test(email);
}

export function normalizeRegisterInput(body) {
  const input = isPlainObject(body) ? body : {};
  const errors = {};
  const name = trimmed(input.name);
  if (name === null || charLength(name) < 1 || charLength(name) > 20) errors.name = "名字需要 1–20 个字";
  let email = trimmed(input.email);
  if (email !== null) email = email.toLowerCase();
  if (email === null || !isValidEmail(email)) errors.email = "请输入合法的邮箱地址";
  const password = trimmed(input.password);
  if (password === null || charLength(password) < 8 || charLength(password) > 72) errors.password = "密码需要 8–72 个字符";
  if (Object.keys(errors).length > 0) throw validationError(errors);
  return { name, email, password };
}

export function readLoginInput(body) {
  const input = isPlainObject(body) ? body : {};
  const email = trimmed(input.email);
  const password = trimmed(input.password);
  return { email: email === null ? "" : email.toLowerCase(), password: password === null ? "" : password };
}

export function normalizeMePatch(body, catalog) {
  if (!isPlainObject(body)) throw validationError({}, "请求体需要是 JSON 对象");
  const allowed = ["name", "motto", "archetypeId", "onboardingComplete"].filter((key) => Object.hasOwn(body, key));
  if (allowed.length === 0) throw validationError({}, "请至少提供一个要更新的字段");
  const errors = {};
  const result = {};
  if (allowed.includes("name")) {
    const name = trimmed(body.name);
    if (name === null || charLength(name) < 1 || charLength(name) > 20) errors.name = "名字需要 1–20 个字";
    else result.name = name;
  }
  if (allowed.includes("motto")) {
    const motto = trimmed(body.motto);
    if (motto === null || charLength(motto) > 60) errors.motto = "座右铭最多 60 个字";
    else result.motto = motto;
  }
  if (allowed.includes("archetypeId")) {
    if (body.archetypeId === null) {
      result.archetypeId = null;
    } else {
      const id = trimmed(body.archetypeId);
      if (id === null || !catalog.archetypes.some((item) => item.id === id)) errors.archetypeId = "请选择有效的成长原型";
      else result.archetypeId = id;
    }
  }
  if (allowed.includes("onboardingComplete")) {
    if (typeof body.onboardingComplete !== "boolean") errors.onboardingComplete = "onboardingComplete 必须是布尔值";
    else result.onboardingComplete = body.onboardingComplete;
  }
  if (Object.keys(errors).length > 0) throw validationError(errors);
  return result;
}

function parseTasks(rawTasks, errors) {
  if (!Array.isArray(rawTasks) || rawTasks.length < 1 || rawTasks.length > 8) {
    errors.tasks = "请添加 1–8 个任务";
    return null;
  }
  const tasks = [];
  let invalid = false;
  rawTasks.forEach((item, index) => {
    const object = isPlainObject(item);
    const title = object ? trimmed(item.title) : null;
    const rawMinutes = object ? item.minutes : null;
    const minutes = typeof rawMinutes === "number" && Number.isFinite(rawMinutes) ? Math.round(rawMinutes) : null;
    let valid = true;
    if (title === null || charLength(title) < 1 || charLength(title) > 24) {
      errors[`tasks.${index}.title`] = "任务名称需要 1–24 个字";
      valid = false;
    }
    if (minutes === null || minutes < 1 || minutes > 180) {
      errors[`tasks.${index}.minutes`] = "任务时长需要 1–180 分钟";
      valid = false;
    }
    if (!valid) {
      invalid = true;
      return;
    }
    tasks.push({ title, minutes, xp: xpForMinutes(minutes) });
  });
  if (invalid || tasks.length !== rawTasks.length) {
    errors.tasks = errors.tasks || "任务信息有误，请检查名称和时长";
    return null;
  }
  return tasks;
}

function validateCompletePlan(raw, catalog) {
  const errors = {};
  const domainIds = new Set(catalog.domains.map((domain) => domain.id));
  let title = typeof raw.title === "string" ? raw.title.trim() : null;
  if (title === null || charLength(title) < 1 || charLength(title) > 30) errors.title = "标题需要 1–30 个字";
  let domain = typeof raw.domain === "string" ? raw.domain.trim() : null;
  if (domain === null || !domainIds.has(domain)) errors.domain = "请选择有效的计划领域";
  let why = raw.why;
  if (typeof why === "string") why = why.trim();
  else errors.why = "初心需要是 0–80 个字的文字";
  if (typeof why === "string" && charLength(why) > 80) errors.why = "初心最多 80 个字";
  let startDate = typeof raw.startDate === "string" ? raw.startDate.trim() : null;
  if (!isValidDateString(startDate)) errors.startDate = "请选择合法的开始日期";
  const weeks = raw.weeks;
  if (!(typeof weeks === "number" && Number.isInteger(weeks) && weeks >= 1 && weeks <= 52)) errors.weeks = "周期需要是 1–52 的整数";
  let daysOfWeek = null;
  if (!Array.isArray(raw.daysOfWeek) || raw.daysOfWeek.length < 1 || raw.daysOfWeek.length > 7) {
    errors.daysOfWeek = "每周至少选择一天（0–6，不重复）";
  } else {
    const seen = new Set();
    let valid = true;
    for (const value of raw.daysOfWeek) {
      if (!(typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6) || seen.has(value)) {
        valid = false;
        break;
      }
      seen.add(value);
    }
    if (!valid) errors.daysOfWeek = "每周至少选择一天（0–6，不重复）";
    else daysOfWeek = [...raw.daysOfWeek];
  }
  const slotIds = new Set((catalog.timeSlots || []).map((slot) => slot.id));
  const timeSlot = typeof raw.timeSlot === "string" ? raw.timeSlot.trim() : null;
  if (timeSlot === null || !slotIds.has(timeSlot)) errors.timeSlot = "请选择一天中的有效时段";
  const tasks = parseTasks(raw.tasks, errors);
  const status = raw.status;
  if (!PLAN_STATUSES.includes(status)) errors.status = "状态不合法";
  if (Object.keys(errors).length > 0) throw validationError(errors);
  return { title, domain, why, startDate, weeks, daysOfWeek, timeSlot, tasks, status };
}

function defaultTimeSlotFor(catalog, domain) {
  const domainDef = (catalog.domains || []).find((item) => item.id === domain);
  const fallback = domainDef?.defaultTimeSlot;
  const slots = catalog.timeSlots || [];
  if (fallback && slots.some((slot) => slot.id === fallback)) return fallback;
  return slots[0]?.id ?? "morning";
}

export function normalizePlanCreate(body, catalog) {
  if (!isPlainObject(body)) throw validationError({}, "请求体需要是 JSON 对象");
  const raw = {
    title: body.title,
    domain: body.domain,
    why: body.why === undefined ? "" : body.why,
    startDate: body.startDate,
    weeks: body.weeks,
    daysOfWeek: body.daysOfWeek,
    timeSlot: body.timeSlot === undefined ? defaultTimeSlotFor(catalog, body.domain) : body.timeSlot,
    tasks: body.tasks,
    status: body.status === undefined ? "active" : body.status,
  };
  const normalized = validateCompletePlan(raw, catalog);
  // Plans always start their life as active; status transitions use PATCH.
  normalized.status = "active";
  return normalized;
}

export function normalizePlanPatch(body, currentPlan, catalog) {
  if (!isPlainObject(body)) throw validationError({}, "请求体需要是 JSON 对象");
  const present = PLAN_EDITABLE_FIELDS.filter((field) => Object.hasOwn(body, field));
  if (present.length === 0) throw validationError({}, "请至少提供一个要修改的字段");
  const raw = {
    title: currentPlan.title,
    domain: currentPlan.domain,
    why: currentPlan.why ?? "",
    startDate: currentPlan.startDate,
    weeks: currentPlan.weeks,
    daysOfWeek: currentPlan.daysOfWeek,
    timeSlot: currentPlan.timeSlot === undefined ? defaultTimeSlotFor(catalog, currentPlan.domain) : currentPlan.timeSlot,
    tasks: (currentPlan.tasks || []).map((task) => ({ title: task.title, minutes: task.minutes })),
    status: currentPlan.status,
  };
  for (const field of present) raw[field] = body[field];
  return validateCompletePlan(raw, catalog);
}

export function pickTodayFromRequest(req, fallback) {
  const candidates = [req.query && req.query.date, req.body && req.body.date];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const value = candidate.trim();
    if (isValidDateString(value)) return value;
  }
  return fallback;
}
