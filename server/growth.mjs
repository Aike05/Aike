import {
  addDays,
  dateToDay,
  dayToDate,
  weekdayFromDay,
  weekdayLabelOf,
  weekdayOf,
} from "./dates.mjs";

export function xpForMinutes(minutes) {
  return 10 + Math.min(3, Math.floor(minutes / 20)) * 5;
}

export function levelStart(level) {
  const n = level - 1;
  return 120 * n + 30 * n * (n - 1);
}

export function levelTitleFor(level) {
  if (level <= 2) return "初行者";
  if (level <= 4) return "进阶者";
  if (level <= 6) return "探索者";
  if (level <= 9) return "领航者";
  return "传光者";
}

export function getLevelInfo(xp) {
  const safeXp = typeof xp === "number" && Number.isFinite(xp) ? xp : 0;
  let level = 1;
  while (levelStart(level + 1) <= safeXp) level += 1;
  const currentLevelXp = levelStart(level);
  const nextLevelXp = levelStart(level + 1);
  const progress = Math.max(0, Math.min(1, (safeXp - currentLevelXp) / (nextLevelXp - currentLevelXp)));
  return {
    level,
    title: levelTitleFor(level),
    xp: safeXp,
    currentLevelXp,
    nextLevelXp,
    xpToNext: nextLevelXp - safeXp,
    progress,
  };
}

function isScheduledDay(plan, epochDay) {
  if (!plan || !Array.isArray(plan.daysOfWeek) || !Array.isArray(plan.tasks)) return false;
  const startDay = dateToDay(plan.startDate);
  const length = plan.weeks * 7;
  if (epochDay < startDay || epochDay >= startDay + length) return false;
  return plan.daysOfWeek.includes(weekdayFromDay(epochDay));
}

export function isPlanScheduledOn(plan, date) {
  return isScheduledDay(plan, dateToDay(date));
}

export function planEndDate(plan) {
  return addDays(plan.startDate, plan.weeks * 7 - 1);
}

export function computeStreaks(checkinDates, today) {
  const dates = checkinDates instanceof Set ? checkinDates : new Set(checkinDates);
  let currentStreak = 0;
  let cursor = dates.has(today) ? today : addDays(today, -1);
  if (dates.has(cursor)) {
    while (dates.has(cursor)) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    }
  }
  let bestStreak = 0;
  let run = 0;
  let previous = null;
  const sortedDays = [...dates].map((date) => dateToDay(date)).sort((a, b) => a - b);
  for (const day of sortedDays) {
    if (previous !== null && day === previous + 1) run += 1;
    else run = 1;
    if (run > bestStreak) bestStreak = run;
    previous = day;
  }
  return { currentStreak, bestStreak };
}

export function buildAttributeStats(plans, checkins, catalog) {
  const planById = new Map(plans.map((plan) => [plan.id, plan]));
  const attributeByDomain = new Map(catalog.domains.map((domain) => [domain.id, domain.attributeId]));
  const xpByAttribute = new Map(catalog.attributes.map((attribute) => [attribute.id, 0]));
  for (const checkin of checkins) {
    const plan = planById.get(checkin.planId);
    if (!plan) continue;
    const attributeId = attributeByDomain.get(plan.domain);
    if (!attributeId || !xpByAttribute.has(attributeId)) continue;
    xpByAttribute.set(attributeId, xpByAttribute.get(attributeId) + checkin.xp);
  }
  return catalog.attributes.map((attribute) => {
    const xp = xpByAttribute.get(attribute.id) || 0;
    const remainder = xp % 80;
    return {
      ...attribute,
      xp,
      level: 1 + Math.floor(xp / 80),
      progress: remainder / 80,
      xpToNext: 80 - remainder,
    };
  });
}

function comparePlanCreated(a, b) {
  const left = String(a.createdAt ?? "");
  const right = String(b.createdAt ?? "");
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareCheckin(a, b) {
  const byDate = dateToDay(a.date) - dateToDay(b.date);
  if (byDate !== 0) return byDate;
  const left = String(a.createdAt ?? "");
  const right = String(b.createdAt ?? "");
  return left < right ? -1 : left > right ? 1 : 0;
}

function checkinKey(planId, taskId, date) {
  return `${planId}|${taskId}|${date}`;
}

export function buildStats({ user, plans: inputPlans, checkins: inputCheckins, today, catalog }) {
  const plans = [...inputPlans].sort(comparePlanCreated);
  const checkins = [...inputCheckins].sort(compareCheckin);
  const todayDay = dateToDay(today);
  const totalXp = checkins.reduce((sum, checkin) => sum + checkin.xp, 0);
  const levelInfo = getLevelInfo(totalXp);
  const dateSet = new Set(checkins.map((checkin) => checkin.date));
  const { currentStreak, bestStreak } = computeStreaks(dateSet, today);
  const totalDays = dateSet.size;
  const totalCheckins = checkins.length;
  const todayChecked = dateSet.has(today);

  const dailyMap = new Map();
  for (const checkin of checkins) {
    let stat = dailyMap.get(checkin.date);
    if (!stat) {
      stat = { xp: 0, count: 0 };
      dailyMap.set(checkin.date, stat);
    }
    stat.xp += checkin.xp;
    stat.count += 1;
  }
  const daily = {};
  for (const [date, stat] of [...dailyMap.entries()].sort((a, b) => dateToDay(a[0]) - dateToDay(b[0]))) {
    daily[date] = stat;
  }
  const todayXp = dailyMap.get(today)?.xp ?? 0;

  const checkinByKey = new Map();
  const checkinsByPlan = new Map();
  const planById = new Map();
  for (const plan of plans) {
    planById.set(plan.id, plan);
    checkinsByPlan.set(plan.id, []);
  }
  for (const checkin of checkins) {
    const key = checkinKey(checkin.planId, checkin.taskId, checkin.date);
    if (!checkinByKey.has(key)) checkinByKey.set(key, checkin);
    const bucket = checkinsByPlan.get(checkin.planId);
    if (bucket) bucket.push(checkin);
  }

  const agenda = [];
  for (const plan of plans) {
    if (plan.status !== "active" || !isPlanScheduledOn(plan, today)) continue;
    const tasksInPlan = Array.isArray(plan.tasks) ? plan.tasks : [];
    if (tasksInPlan.length === 0) continue;
    let done = 0;
    const tasks = tasksInPlan.map((task) => {
      const checkin = checkinByKey.get(checkinKey(plan.id, task.id, today)) || null;
      if (checkin) done += 1;
      return {
        taskId: task.id,
        title: task.title,
        minutes: task.minutes,
        xp: task.xp,
        done: Boolean(checkin),
        checkinId: checkin ? checkin.id : null,
      };
    });
    agenda.push({
      planId: plan.id,
      planTitle: plan.title,
      domain: plan.domain,
      why: plan.why,
      done,
      total: tasks.length,
      tasks,
    });
  }
  const todayDone = agenda.reduce((sum, group) => sum + group.done, 0);
  const todayTotal = agenda.reduce((sum, group) => sum + group.total, 0);
  const todayProgress = todayTotal > 0 ? todayDone / todayTotal : 0;

  const weekStart = addDays(today, -((weekdayOf(today) + 6) % 7));
  const week = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDays(weekStart, offset);
    const stat = dailyMap.get(date);
    let planned = 0;
    let done = 0;
    for (const plan of plans) {
      if (plan.status !== "active" || !isPlanScheduledOn(plan, date)) continue;
      const tasksInPlan = Array.isArray(plan.tasks) ? plan.tasks : [];
      planned += tasksInPlan.length;
      for (const task of tasksInPlan) {
        if (checkinByKey.has(checkinKey(plan.id, task.id, date))) done += 1;
      }
    }
    week.push({
      date,
      weekday: weekdayLabelOf(date),
      xp: stat ? stat.xp : 0,
      count: stat ? stat.count : 0,
      planned,
      done,
      isToday: date === today,
      isFuture: dateToDay(date) > todayDay,
    });
  }
  const weekXp = week.reduce((sum, day) => sum + day.xp, 0);

  const attributes = buildAttributeStats(plans, checkins, catalog);
  const attributesWithXp = attributes.filter((attribute) => attribute.xp > 0).length;

  const perfectDays = (() => {
    if (checkins.length === 0) return 0;
    let earliestDay = Infinity;
    for (const checkin of checkins) earliestDay = Math.min(earliestDay, dateToDay(checkin.date));
    const scheduledByDate = new Map();
    for (const plan of plans) {
      if (plan.status === "archived") continue;
      if (!Array.isArray(plan.tasks) || plan.tasks.length === 0) continue;
      const startDay = dateToDay(plan.startDate);
      const endDay = startDay + plan.weeks * 7 - 1;
      const from = Math.max(startDay, earliestDay);
      const to = Math.min(endDay, todayDay);
      for (let day = from; day <= to; day += 1) {
        if (!isScheduledDay(plan, day)) continue;
        const date = dayToDate(day);
        let tasks = scheduledByDate.get(date);
        if (!tasks) {
          tasks = [];
          scheduledByDate.set(date, tasks);
        }
        for (const task of plan.tasks) tasks.push(checkinKey(plan.id, task.id, date));
      }
    }
    let perfect = 0;
    for (const tasks of scheduledByDate.values()) {
      if (tasks.length > 0 && tasks.every((key) => checkinByKey.has(key))) perfect += 1;
    }
    return perfect;
  })();

  const planStats = {};
  const agendaById = new Map(agenda.map((group) => [group.planId, group]));
  for (const plan of plans) {
    const planCheckins = checkinsByPlan.get(plan.id) || [];
    const startDay = dateToDay(plan.startDate);
    const totalDaysInPlan = plan.weeks * 7;
    const endDay = startDay + totalDaysInPlan - 1;
    let scheduledDaysTotal = 0;
    for (let day = startDay; day <= endDay; day += 1) {
      if (isScheduledDay(plan, day)) scheduledDaysTotal += 1;
    }
    let scheduledDaysSoFar = 0;
    const soFarEnd = Math.min(todayDay, endDay);
    for (let day = startDay; day <= soFarEnd; day += 1) {
      if (isScheduledDay(plan, day)) scheduledDaysSoFar += 1;
    }
    const checkedDates = new Set();
    for (const checkin of planCheckins) {
      const day = dateToDay(checkin.date);
      if (day <= todayDay && isScheduledDay(plan, day)) checkedDates.add(day);
    }
    const checkedDays = checkedDates.size;
    const completionRate = scheduledDaysSoFar > 0 ? Math.min(1, checkedDays / scheduledDaysSoFar) : 0;
    const progressPercent = Math.max(0, Math.min(1, (todayDay - startDay + 1) / totalDaysInPlan)) * 100;
    const isActiveToday = plan.status === "active" && isScheduledDay(plan, todayDay);
    const group = agendaById.get(plan.id);
    planStats[plan.id] = {
      planId: plan.id,
      completionRate,
      checkedDays,
      scheduledDaysSoFar,
      scheduledDaysTotal,
      progressPercent,
      todayDone: isActiveToday && group ? group.done : 0,
      todayTotal: isActiveToday && group ? group.total : 0,
      totalXp: planCheckins.reduce((sum, checkin) => sum + checkin.xp, 0),
      totalCheckins: planCheckins.length,
      isActiveToday,
    };
  }

  const metrics = {
    checkins: totalCheckins,
    bestStreak,
    xp: totalXp,
    plansCreated: user?.meta?.totalPlansCreated ?? 0,
    perfectDays,
    activePlans: plans.filter((plan) => plan.status === "active").length,
    attributes: attributesWithXp,
  };
  let firstCheckinAt = null;
  for (const checkin of checkins) {
    if (typeof checkin.createdAt !== "string" || !checkin.createdAt) continue;
    if (firstCheckinAt === null || checkin.createdAt < firstCheckinAt) firstCheckinAt = checkin.createdAt;
  }
  const fallbackAt = user?.createdAt || new Date().toISOString();
  const achievements = (catalog.achievements || []).map((definition) => {
    const value = metrics[definition.metric] ?? 0;
    const unlocked = value >= definition.target;
    let unlockedAt = null;
    if (unlocked) {
      if (definition.metric === "plansCreated" || definition.metric === "activePlans") unlockedAt = fallbackAt;
      else unlockedAt = firstCheckinAt || fallbackAt;
    }
    return {
      ...definition,
      unlocked,
      progress: Math.min(value, definition.target),
      unlockedAt,
    };
  });

  const recentActivity = checkins
    .map((checkin, index) => ({ checkin, index }))
    .sort((left, right) => {
      const leftTime = Date.parse(left.checkin.createdAt);
      const rightTime = Date.parse(right.checkin.createdAt);
      if (!Number.isNaN(leftTime) && !Number.isNaN(rightTime) && leftTime !== rightTime) return rightTime - leftTime;
      return right.index - left.index;
    })
    .slice(0, 12)
    .map(({ checkin }) => {
      const plan = planById.get(checkin.planId);
      const task = plan && Array.isArray(plan.tasks) ? plan.tasks.find((item) => item.id === checkin.taskId) : null;
      return {
        id: checkin.id,
        planId: checkin.planId,
        planTitle: plan ? plan.title : "已归档计划",
        taskId: checkin.taskId,
        taskTitle: task ? task.title : "已移除任务",
        date: checkin.date,
        xp: checkin.xp,
        createdAt: checkin.createdAt,
      };
    });

  return {
    xp: totalXp,
    levelInfo,
    currentStreak,
    bestStreak,
    totalDays,
    totalCheckins,
    todayXp,
    weekXp,
    perfectDays,
    todayDone,
    todayTotal,
    todayProgress,
    todayChecked,
    attributes,
    achievements,
    week,
    daily,
    agenda,
    planStats,
    recentActivity,
  };
}

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    archetypeId: user.archetypeId ?? null,
    motto: user.motto ?? "",
    onboardingComplete: Boolean(user.onboardingComplete),
    createdAt: user.createdAt,
  };
}

export function publicPlan(plan, catalog) {
  const slotIds = new Set((catalog?.timeSlots || []).map((slot) => slot.id));
  const fallbackSlot = (catalog?.domains || []).find((domain) => domain.id === plan.domain)?.defaultTimeSlot;
  const timeSlot = slotIds.has(plan.timeSlot)
    ? plan.timeSlot
    : (fallbackSlot && slotIds.has(fallbackSlot) ? fallbackSlot : (catalog?.timeSlots?.[0]?.id ?? "morning"));
  return {
    id: plan.id,
    title: plan.title,
    domain: plan.domain,
    why: plan.why,
    startDate: plan.startDate,
    weeks: plan.weeks,
    daysOfWeek: [...plan.daysOfWeek],
    timeSlot,
    tasks: plan.tasks.map((task) => ({ id: task.id, title: task.title, minutes: task.minutes, xp: task.xp })),
    status: plan.status,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}

export function publicCheckin(checkin) {
  return {
    id: checkin.id,
    planId: checkin.planId,
    taskId: checkin.taskId,
    date: checkin.date,
    xp: checkin.xp,
    createdAt: checkin.createdAt,
  };
}

export function buildAppState({ user, plans, checkins, today, catalog }) {
  const ownedPlans = plans.filter((plan) => plan.userId === user.id);
  const ownedPlanIds = new Set(ownedPlans.map((plan) => plan.id));
  const ownedCheckins = checkins.filter((checkin) => ownedPlanIds.has(checkin.planId));
  const sortedPlans = [...ownedPlans].sort(comparePlanCreated);
  const sortedCheckins = [...ownedCheckins].sort(compareCheckin);
  const stats = buildStats({ user, plans: sortedPlans, checkins: sortedCheckins, today, catalog });
  return {
    today,
    user: publicUser(user),
    plans: sortedPlans.map((plan) => publicPlan(plan, catalog)),
    checkins: sortedCheckins.map(publicCheckin),
    stats,
  };
}

export function totalXpForUser(data, userId) {
  const planIds = new Set(data.plans.filter((plan) => plan.userId === userId).map((plan) => plan.id));
  let total = 0;
  for (const checkin of data.checkins) {
    if (planIds.has(checkin.planId)) total += checkin.xp;
  }
  return total;
}
