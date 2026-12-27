import crypto from "node:crypto";
import { addDays, dateToDay, isoAtUtc } from "./dates.mjs";
import { hashPassword } from "./auth.mjs";
import { isPlanScheduledOn, xpForMinutes } from "./growth.mjs";

const DEMO_MOTTO = "把想成为的自己，过成日常。";

export function makeDemoEmail(nowMs = Date.now()) {
  return `demo+${nowMs}-${crypto.randomBytes(6).toString("hex")}@aike.demo`;
}

function eachDate(from, to, callback) {
  const last = dateToDay(to);
  let cursor = from;
  while (dateToDay(cursor) <= last) {
    callback(cursor);
    cursor = addDays(cursor, 1);
  }
}

export function buildDemoData({ today, catalog, now = new Date() }) {
  const templates = new Map(catalog.templates.map((template) => [template.id, template]));
  const getTemplate = (id) => {
    const template = templates.get(id);
    if (!template) throw new Error(`catalog 缺少模板: ${id}`);
    return template;
  };
  const definitions = [
    {
      templateId: "morning-awake",
      title: "晨间觉醒",
      startDate: addDays(today, -20),
      weeks: 4,
      daysOfWeek: [1, 2, 3, 4, 5, 6],
    },
    {
      templateId: "deep-focus",
      title: "深度专注 45 分钟",
      startDate: addDays(today, -20),
      weeks: 6,
      daysOfWeek: [1, 2, 3, 4, 5],
    },
    {
      templateId: "slow-evening",
      title: "慢晚仪式",
      startDate: addDays(today, -12),
      weeks: 4,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    },
  ];
  const nowMs = now.getTime();
  const password = hashPassword(crypto.randomBytes(24).toString("base64url"));
  const user = {
    id: crypto.randomUUID(),
    name: "林知夏",
    email: makeDemoEmail(nowMs),
    archetypeId: "scholar",
    motto: DEMO_MOTTO,
    onboardingComplete: true,
    createdAt: isoAtUtc(addDays(today, -20), 8, 0, 0),
    passwordSalt: password.passwordSalt,
    passwordHash: password.passwordHash,
    isDemo: true,
    demoCreatedAt: new Date(nowMs).toISOString(),
    meta: { totalPlansCreated: 3 },
  };
  const plans = definitions.map((definition, index) => {
    const template = getTemplate(definition.templateId);
    const createdAt = isoAtUtc(addDays(today, -20), 8, 5 + index, 0);
    return {
      id: crypto.randomUUID(),
      userId: user.id,
      title: definition.title,
      domain: template.domainId,
      why: template.why,
      startDate: definition.startDate,
      weeks: definition.weeks,
      daysOfWeek: [...definition.daysOfWeek],
      timeSlot: template.timeSlot ?? catalog.domains.find((domain) => domain.id === template.domainId)?.defaultTimeSlot ?? "morning",
      tasks: template.tasks.map((task) => ({
        id: crypto.randomUUID(),
        title: task.title,
        minutes: task.minutes,
        xp: xpForMinutes(task.minutes),
      })),
      status: "active",
      createdAt,
      updatedAt: createdAt,
    };
  });
  const checkins = [];
  const addDay = (date) => {
    plans.forEach((plan, planIndex) => {
      if (!isPlanScheduledOn(plan, date)) return;
      plan.tasks.forEach((task, taskIndex) => {
        // 今天只完成「慢晚仪式」的第一项，其余两项留给用户亲手完成。
        if (date === today && planIndex === 2 && taskIndex > 0) return;
        const hour = [7, 12, 21][planIndex];
        const minute = 30 + taskIndex;
        checkins.push({
          id: crypto.randomUUID(),
          planId: plan.id,
          taskId: task.id,
          date,
          xp: task.xp,
          createdAt: isoAtUtc(date, hour, minute, 0),
        });
      });
    });
  };
  eachDate(addDays(today, -20), addDays(today, -16), addDay);
  eachDate(addDays(today, -11), addDays(today, -1), addDay);
  addDay(today);
  return { user, plans, checkins };
}
