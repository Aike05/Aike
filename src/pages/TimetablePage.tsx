import { useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Plus,
  Table2,
} from "lucide-react";
import { PageHeader } from "../components/AppShell";
import { DomainIcon, TimeSlotIcon } from "../components/Icons";
import { PlanEditorModal } from "../components/PlanEditorModal";
import { useAuth } from "../context/AuthContext";
import {
  DOMAINS,
  TIME_SLOTS,
  formatMinutes,
  getArchetype,
  getDomain,
  getTimeSlot,
  resolvePlanTimeSlot,
  totalMinutes,
  totalTaskXp,
} from "../lib/catalog";
import {
  addDays,
  endDateFor,
  formatMonthDay,
  startOfWeek,
  weekdayIndex,
} from "../lib/date";
import type { DomainId, Plan, TimeSlotId } from "../types";

type ViewId = "all" | DomainId;

interface PlanBlockData {
  plan: Plan;
  slotId: TimeSlotId;
  doneToday: boolean;
}

const WEEKDAY_NAMES = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

function currentSlotByHour(hour: number): TimeSlotId {
  if (hour < 8) return "wakeup";
  if (hour < 12) return "morning";
  if (hour < 14) return "noon";
  if (hour < 18) return "afternoon";
  if (hour < 21) return "evening";
  return "night";
}

function PlanBlock({ plan, slotId, doneToday }: PlanBlockData) {
  const domain = getDomain(plan.domain);
  const slot = getTimeSlot(slotId);
  const minutes = totalMinutes(plan.tasks);
  const xp = totalTaskXp(plan.tasks);
  return (
    <Link
      to={`/app/plans/${plan.id}`}
      className={`tt-block ${doneToday ? "is-done" : ""}`}
      data-accent={domain.accent}
      aria-label={`${plan.title}，${domain.label}，${slot.label} ${slot.time}，每天 ${plan.tasks.length} 项任务，约 ${minutes} 分钟，+${xp} XP${doneToday ? "，今日已完成" : ""}`}
    >
      <span className="tt-block__top">
        <span className="tt-block__icon">
          <DomainIcon domain={plan.domain} size={14} />
        </span>
        <span className="tt-block__domain">{domain.label}</span>
        {doneToday ? (
          <span className="tt-block__done" title="今日已完成">
            <Check size={11} strokeWidth={3} aria-hidden="true" />
          </span>
        ) : null}
      </span>
      <strong className="tt-block__title">{plan.title}</strong>
      <span className="tt-block__meta">
        <span>
          <Clock size={10} aria-hidden="true" /> {minutes} 分钟
        </span>
        <span>{plan.tasks.length} 项</span>
      </span>
    </Link>
  );
}

export default function TimetablePage() {
  const { state } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [weekOffset, setWeekOffset] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorDomain, setEditorDomain] = useState<DomainId | undefined>(undefined);

  if (!state) return null;

  const { plans, today, stats, user } = state;
  const rawView = searchParams.get("view");
  const activeView: ViewId = rawView === "all" || DOMAINS.some((domain) => domain.id === rawView)
    ? (rawView as ViewId)
    : "all";
  const activePlans = plans.filter((plan) => plan.status === "active");
  const scopedPlans = activeView === "all"
    ? activePlans
    : activePlans.filter((plan) => plan.domain === activeView);
  const domainCounts = new Map<string, number>();
  for (const plan of activePlans) domainCounts.set(plan.domain, (domainCounts.get(plan.domain) ?? 0) + 1);

  const tabs: Array<{ id: ViewId; label: string; shortLabel: string; count: number; accent?: string }> = [
    { id: "all", label: "总课表", shortLabel: "总表", count: activePlans.length },
    ...DOMAINS.map((domain) => ({
      id: domain.id as ViewId,
      label: `${domain.label}课表`,
      shortLabel: domain.label,
      count: domainCounts.get(domain.id) ?? 0,
      accent: domain.accent,
    })),
  ];
  const activeTab = tabs.find((tab) => tab.id === activeView) ?? tabs[0];
  const selectedDomain = activeView === "all" ? null : getDomain(activeView);

  const weekStart = addDays(startOfWeek(today), weekOffset * 7);
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const weekEnd = weekDays[6];
  const isCurrentWeek = weekOffset === 0;
  const activeSlotNow = currentSlotByHour(new Date().getHours());
  const relativeWeekLabel = weekOffset === 0
    ? "本周"
    : weekOffset === -1
      ? "上周"
      : weekOffset === 1
        ? "下周"
        : weekOffset < 0
          ? `${Math.abs(weekOffset)} 周前`
          : `${weekOffset} 周后`;
  const startYear = weekStart.slice(0, 4);
  const endYear = weekEnd.slice(0, 4);
  const yearLabel = startYear === endYear ? `${startYear} 年` : `${startYear} / ${endYear}`;
  const rangeLabel = `${formatMonthDay(weekStart)} – ${formatMonthDay(weekEnd)}`;

  const agendaByPlan = new Map(stats.agenda.map((group) => [group.planId, group]));
  const buckets: PlanBlockData[][][] = TIME_SLOTS.map(() => Array.from({ length: 7 }, () => []));

  for (const plan of scopedPlans) {
    const slotId = resolvePlanTimeSlot(plan);
    const slotIndex = TIME_SLOTS.findIndex((slot) => slot.id === slotId);
    if (slotIndex < 0) continue;
    const planEnd = endDateFor(plan.startDate, plan.weeks);
    const agendaGroup = agendaByPlan.get(plan.id);
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const date = weekDays[dayIndex];
      if (date < plan.startDate || date > planEnd) continue;
      if (!plan.daysOfWeek.includes(weekdayIndex(date))) continue;
      const doneToday = date === today && agendaGroup !== undefined && agendaGroup.total > 0 && agendaGroup.done >= agendaGroup.total;
      buckets[slotIndex][dayIndex].push({ plan, slotId, doneToday });
    }
  }

  const weeklyBlocks = buckets.flat(2);
  const blockCount = weeklyBlocks.length;
  const weeklyMinutes = weeklyBlocks.reduce((sum, block) => sum + totalMinutes(block.plan.tasks), 0);
  const weekTitleText = activeView === "all" ? "全部计划的一周" : `${selectedDomain?.label} · 每周安排`;
  const weekSummaryText = scopedPlans.length === 0
    ? "还没有进行中的计划"
    : blockCount > 0
      ? `${scopedPlans.length} 个进行中的计划 · 本周 ${blockCount} 个安排 · 预计 ${formatMinutes(weeklyMinutes)}`
      : `${scopedPlans.length} 个进行中的计划 · 这一周没有安排`;

  function setView(next: ViewId) {
    const nextParams = new URLSearchParams(searchParams);
    if (next === "all") nextParams.delete("view");
    else nextParams.set("view", next);
    setSearchParams(nextParams, { replace: true });
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    const nextId = tabs[nextIndex].id;
    setView(nextId);
    window.setTimeout(() => document.getElementById(`tt-tab-${nextId}`)?.focus(), 0);
  }

  function openCreate(domain?: DomainId) {
    const fallbackDomain = getArchetype(user.archetypeId)?.domainId;
    setEditorDomain(domain ?? fallbackDomain);
    setEditorOpen(true);
  }

  return (
    <div className="page timetable-page">
      <PageHeader
        eyebrow="WEEKLY TIMETABLE"
        title="我的课表"
        subtitle="像看课程表一样，看清自己的一周。总课表收纳全部计划，分课表按领域拆开；每个计划都有一个固定的时段。"
        actions={
          <button type="button" className="btn btn--primary btn--lg" onClick={() => openCreate(activeView === "all" ? undefined : activeView)}>
            <Plus size={18} aria-hidden="true" /> 新建计划
          </button>
        }
      />

      <div className="tt-toolbar">
        <div className="tt-tabs" role="tablist" aria-label="课表视图">
          {tabs.map((tab, index) => (
            <button
              key={tab.id}
              id={`tt-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeView === tab.id}
              aria-controls="tt-panel"
              tabIndex={activeView === tab.id ? 0 : -1}
              className={`tt-tab ${activeView === tab.id ? "is-active" : ""} ${tab.id === "all" ? "tt-tab--all" : ""}`}
              data-accent={tab.accent}
              onClick={() => setView(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {tab.id === "all" ? <Table2 size={15} aria-hidden="true" /> : <span className="tt-tab__dot" aria-hidden="true" />}
              <span>{tab.label}</span>
              <span className="tt-tab__count num">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="tt-week-nav" aria-label="切换查看的周">
          <button type="button" className="icon-btn icon-btn--bordered icon-btn--sm" aria-label="上一周" onClick={() => setWeekOffset((value) => value - 1)}>
            <ChevronLeft size={18} />
          </button>
          <div className="tt-week-nav__label" aria-live="polite">
            <span className="tt-week-nav__year">{yearLabel}</span>
            <strong className="num">{rangeLabel}</strong>
            <em className={isCurrentWeek ? "is-now" : ""}>{relativeWeekLabel}</em>
          </div>
          <button type="button" className="icon-btn icon-btn--bordered icon-btn--sm" aria-label="下一周" onClick={() => setWeekOffset((value) => value + 1)}>
            <ChevronRight size={18} />
          </button>
          {!isCurrentWeek ? (
            <button type="button" className="tt-week-nav__today" onClick={() => setWeekOffset(0)}>
              回到本周
            </button>
          ) : null}
        </div>
      </div>

      <section
        id="tt-panel"
        role="tabpanel"
        aria-labelledby={`tt-tab-${activeView}`}
        className="tt-panel"
        data-accent={selectedDomain?.accent}
        key={`${activeView}-${weekOffset}`}
      >
        <div className="tt-summary">
          <div className="tt-summary__copy">
            <span className="tt-summary__icon">
              <CalendarRange size={19} />
            </span>
            <div>
              <strong>{weekTitleText}</strong>
              <span>{weekSummaryText}</span>
            </div>
          </div>
          <div className="tt-summary__tips">
            <span className="tt-swipe-hint">
              左右滑动查看整周 <ArrowRight size={14} aria-hidden="true" />
            </span>
            <span className="tt-click-hint">
              <Info size={13} aria-hidden="true" /> 点击计划卡片查看详情
            </span>
          </div>
        </div>

        {scopedPlans.length === 0 ? (
          <div className="tt-empty-banner">
            <span className="tt-empty-banner__icon">
              <CalendarRange size={22} />
            </span>
            <div>
              <strong>{activeView === "all" ? "课表还是空的。" : `还没有${selectedDomain?.label}类的计划。`}</strong>
              <p>
                {activeView === "all"
                  ? "新建一份计划并选好时段，它就会出现在这张周课表里。"
                  : `给${selectedDomain?.label}留一个固定时段，它会在每周的课表里准时出现。`}
              </p>
            </div>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => openCreate(activeView === "all" ? undefined : activeView)}>
              <Plus size={15} aria-hidden="true" />
              {activeView === "all" ? "制定第一份计划" : `新建${selectedDomain?.label}计划`}
            </button>
          </div>
        ) : blockCount === 0 ? (
          <div className="tt-empty-banner tt-empty-banner--soft">
            <span className="tt-empty-banner__icon">
              <Info size={20} />
            </span>
            <div>
              <strong>这一周没有安排。</strong>
              <p>可以切换到其他周，或到「我的计划」里调整开始日期、周期与练习日。</p>
            </div>
            <Link to="/app/plans" className="btn btn--secondary btn--sm">
              去我的计划 <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        ) : null}

        <div className="tt-scroll" tabIndex={0} role="region" aria-label={`${activeTab.label}，可横向滚动查看整周`}>
          <table className="tt-table">
            <caption className="sr-only">
              {rangeLabel}，{weekTitleText}：周一至周日，每天按起床早餐、上午、中午、下午、晚上、睡前六个时段排列。
            </caption>
            <thead>
              <tr>
                <th scope="col" className="tt-corner">
                  <span className="tt-corner__en">TIME</span>
                  <span className="tt-corner__cn">时间</span>
                </th>
                {weekDays.map((date, dayIndex) => {
                  const isToday = date === today;
                  return (
                    <th key={date} scope="col" className={`tt-day ${isToday ? "is-today" : ""} ${dayIndex >= 5 ? "is-weekend" : ""}`}>
                      <span className="tt-day__name">{WEEKDAY_NAMES[dayIndex]}</span>
                      <span className="tt-day__date num">
                        {Number(date.slice(5, 7))} / {Number(date.slice(8, 10))}
                      </span>
                      {isToday ? <span className="tt-day__today">今天</span> : null}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {TIME_SLOTS.map((slot, slotIndex) => {
                const isNow = isCurrentWeek && slot.id === activeSlotNow;
                return (
                  <tr key={slot.id} className={isNow ? "is-now" : ""}>
                    <th scope="row" className={`tt-time ${isNow ? "is-now" : ""}`}>
                      <span className="tt-time__icon">
                        <TimeSlotIcon slot={slot.id} size={18} />
                      </span>
                      <div className="tt-time__copy">
                        <strong>{slot.label}</strong>
                        <span className="num">{slot.time}</span>
                        {isNow ? <em>此刻</em> : null}
                      </div>
                    </th>
                    {weekDays.map((date, dayIndex) => {
                      const entries = buckets[slotIndex][dayIndex];
                      const isToday = date === today;
                      const isLiveCell = isNow && isToday;
                      return (
                        <td
                          key={date}
                          className={`tt-cell ${isToday ? "is-today" : ""} ${isLiveCell ? "is-now" : ""}`}
                          data-slot={slot.id}
                          data-day={dayIndex}
                        >
                          {entries.length > 0 ? (
                            <div className="tt-cell__stack">
                              {entries.map((entry) => (
                                <PlanBlock
                                  key={entry.plan.id}
                                  plan={entry.plan}
                                  slotId={entry.slotId}
                                  doneToday={entry.doneToday}
                                />
                              ))}
                            </div>
                          ) : (
                            <span className="tt-cell__empty" aria-hidden="true" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="tt-legend">
          {activeView === "all" ? (
            <div className="tt-legend__domains">
              {DOMAINS.map((domain) => (
                <span key={domain.id} data-accent={domain.accent}>
                  <i aria-hidden="true" /> {domain.label}
                </span>
              ))}
            </div>
          ) : (
            <div className="tt-legend__domains">
              <span data-accent={selectedDomain?.accent}>
                <i aria-hidden="true" /> {selectedDomain?.label}计划
              </span>
            </div>
          )}
          <p>
            <Info size={13} aria-hidden="true" />
            只展示进行中的计划；暂停或归档的计划会暂时离开课表。每个计划按所属时段安排在一周中。
          </p>
        </div>
      </section>

      <PlanEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        defaultDomain={editorDomain ?? getArchetype(user.archetypeId)?.domainId}
      />
    </div>
  );
}
