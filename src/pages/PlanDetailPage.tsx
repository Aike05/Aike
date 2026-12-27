import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CalendarRange,
  Check,
  Clock,
  Compass,
  Flame,
  Layers,
  ListChecks,
  Pause,
  Pencil,
  Play,
  Sparkles,
  Trash2,
  TrendingUp,
  Zap,
} from "lucide-react";
import { DomainIcon, TimeSlotIcon } from "../components/Icons";
import { FocusRitual } from "../components/FocusRitual";
import { TaskRow } from "../components/TaskRow";
import { PlanEditorModal } from "../components/PlanEditorModal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useCheckin } from "../hooks/useCheckin";
import { api } from "../lib/api";
import {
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
  diffDays,
  endDateFor,
  formatFullDateCN,
  formatMonthDay,
  formatRelativeDay,
  orderedWeekdays,
  scheduleDescription,
  shortWeekday,
  weekdayIndex,
  weekdayLabel,
} from "../lib/date";
import type { Plan, PlanStatus } from "../types";

interface JourneyStage {
  label: string;
  pct: number;
  day: number;
  desc: string;
}

function findNextPracticeDate(plan: Plan, fromDate: string): string | null {
  const end = endDateFor(plan.startDate, plan.weeks);
  let cursor = plan.startDate > fromDate ? plan.startDate : addDays(fromDate, 1);
  for (let i = 0; i < 24 && cursor <= end; i += 1) {
    if (plan.daysOfWeek.includes(weekdayIndex(cursor))) return cursor;
    cursor = addDays(cursor, 1);
  }
  return null;
}

export default function PlanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { state, applyState } = useAuth();
  const { toast } = useToast();
  const { toggle, pendingKey } = useCheckin();

  const [editOpen, setEditOpen] = useState(false);
  const [ritualOpen, setRitualOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const plan = state?.plans.find((item) => item.id === id) ?? null;

  if (!state) return null;

  if (!plan) {
    return (
      <div className="page plan-detail-page">
        <div className="not-found-card">
          <span className="not-found-card__icon">
            <Compass size={28} />
          </span>
          <h1>这份计划不在这里。</h1>
          <p>它可能已经被删除，或者属于另一个账号。回到「我的计划」，看看正在进行的旅程吧。</p>
          <Link to="/app/plans" className="btn btn--primary">
            <ArrowLeft size={16} aria-hidden="true" /> 返回我的计划
          </Link>
        </div>
      </div>
    );
  }

  const { stats, today } = state;
  const domain = getDomain(plan.domain);
  const slotDef = getTimeSlot(resolvePlanTimeSlot(plan));
  const planStat = stats.planStats[plan.id];
  const agendaGroup = stats.agenda.find((group) => group.planId === plan.id) ?? null;
  const pending = agendaGroup ? agendaGroup.total - agendaGroup.done : 0;
  const allDoneToday = Boolean(agendaGroup) && pending === 0;
  const endDate = endDateFor(plan.startDate, plan.weeks);
  const totalDays = plan.weeks * 7;
  const progress = Math.min(100, Math.max(0, planStat?.progressPercent ?? 0));
  const progressRounded = Math.round(progress);
  const completion = Math.round((planStat?.completionRate ?? 0) * 100);
  const started = plan.startDate <= today;
  const ended = endDate < today;
  const paused = plan.status === "paused";
  const archived = plan.status === "archived";
  const rawDay = diffDays(today, plan.startDate) + 1;
  const currentDay = Math.max(1, Math.min(totalDays, rawDay));
  const nextPracticeDate = !paused && !archived && !ended && !agendaGroup
    ? findNextPracticeDate(plan, plan.startDate > today ? addDays(plan.startDate, -1) : today)
    : null;

  const stages: JourneyStage[] = [
    { label: "启程", pct: 0, day: 1, desc: "迈出第一步" },
    { label: "扎根", pct: 25, day: Math.max(1, Math.ceil(totalDays * 0.25)), desc: "把行动变成习惯" },
    { label: "成形", pct: 50, day: Math.max(1, Math.ceil(totalDays * 0.5)), desc: "走过一半的路" },
    { label: "进阶", pct: 75, day: Math.max(1, Math.ceil(totalDays * 0.75)), desc: "看见变化发生" },
    { label: "加冕", pct: 100, day: totalDays, desc: "完成这段旅程" },
  ];
  const stageReached = (index: number) =>
    index === 0 ? started : progress + 0.01 >= stages[index].pct;
  const nextStageIndex = stages.findIndex((_, index) => !stageReached(index));
  const nextStage = nextStageIndex >= 0 ? stages[nextStageIndex] : null;

  const planHistory = state.checkins
    .filter((checkin) => checkin.planId === plan.id)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)
    .map((checkin) => ({
      ...checkin,
      taskTitle: plan.tasks.find((task) => task.id === checkin.taskId)?.title ?? "已移除的任务",
    }));

  async function changeStatus(next: PlanStatus) {
    if (statusBusy || !plan) return;
    setStatusBusy(true);
    try {
      const response = await api.updatePlan(plan.id, { status: next });
      applyState(response.state);
      toast(
        next === "active"
          ? `「${plan.title}」已恢复进行。`
          : next === "paused"
            ? `「${plan.title}」已暂停，想回来时随时恢复。`
            : `「${plan.title}」已归档。`,
        "default",
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : "状态没有更新成功，请再试一次", "error");
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleDelete() {
    if (!plan || deleting) return;
    setDeleting(true);
    try {
      const response = await api.deletePlan(plan.id);
      applyState(response.state);
      toast(`「${plan.title}」已删除。`, "default");
      setDeleteOpen(false);
      navigate("/app/plans", { replace: true });
    } catch (error) {
      toast(error instanceof Error ? error.message : "删除没有成功，请再试一次", "error");
      setDeleting(false);
    }
  }

  const statusText = archived ? "已归档" : paused ? "已暂停" : ended ? "已收官" : plan.startDate > today ? "即将开始" : "进行中";

  return (
    <div className="page plan-detail-page" data-accent={domain.accent}>
      <div className="plan-detail__back">
        <Link to="/app/plans" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> 全部计划
        </Link>
      </div>

      <section className="plan-detail__hero">
        <span className="plan-detail__watermark" aria-hidden="true">
          <DomainIcon domain={plan.domain} size={310} strokeWidth={0.85} />
        </span>
        <div className="plan-detail__hero-copy">
          <div className="plan-detail__tags">
            <span className="plan-detail__domain">
              <DomainIcon domain={plan.domain} size={17} /> {domain.label}计划
            </span>
            <span className={`plan-status plan-status--${plan.status}`}>
              <span className="plan-status__dot" /> {statusText}
            </span>
          </div>
          <h1>{plan.title}</h1>
          <p className="plan-detail__why">{plan.why || "一步一步，把日子过成想要的样子。"}</p>
          <div className="plan-detail__meta">
            <span>
              <CalendarRange size={15} aria-hidden="true" /> {formatMonthDay(plan.startDate)} – {formatMonthDay(endDate)}
            </span>
            <span>
              <ListChecks size={15} aria-hidden="true" /> {scheduleDescription(plan.daysOfWeek)} · 共 {plan.weeks} 周
            </span>
            <span>
              <TimeSlotIcon slot={slotDef.id} size={15} /> {slotDef.label} · {slotDef.time}
            </span>
            <span>
              <Zap size={14} fill="currentColor" aria-hidden="true" /> 每个练习日 +{totalTaskXp(plan.tasks)} XP
            </span>
          </div>
        </div>
        <div className="plan-detail__hero-side">
          <div className="plan-detail__progress">
            <strong className="num">{progressRounded}%</strong>
            <span>{ended ? "本周期已走完" : plan.startDate > today ? "尚未启程" : "旅程进度"}</span>
          </div>
          <div className="plan-detail__actions">
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setEditOpen(true)}>
              <Pencil size={15} aria-hidden="true" /> 编辑计划
            </button>
            {plan.status === "active" ? (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => changeStatus("paused")} disabled={statusBusy}>
                <Pause size={15} aria-hidden="true" /> 暂停
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--sm" onClick={() => changeStatus("active")} disabled={statusBusy}>
                <Play size={15} fill="currentColor" aria-hidden="true" /> 恢复
              </button>
            )}
            <button
              type="button"
              className="icon-btn icon-btn--bordered icon-btn--sm"
              aria-label={archived ? "取消归档" : "归档计划"}
              title={archived ? "取消归档" : "归档计划"}
              onClick={() => changeStatus(archived ? "active" : "archived")}
              disabled={statusBusy}
            >
              <Layers size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--bordered icon-btn--sm plan-detail__delete"
              aria-label="删除计划"
              title="删除计划"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      </section>

      <div className="plan-detail__grid">
        <div className="plan-detail__main">
          <section className="dash-card plan-today" aria-labelledby="plan-today-title">
            <div className="dash-card__head">
              <div>
                <span className="eyebrow">TODAY&apos;S PRACTICE · 今日练习</span>
                <h2 id="plan-today-title">
                  {agendaGroup
                    ? allDoneToday
                      ? "今天的练习，已经全部完成。"
                      : "今天，只专注这几件小事。"
                    : paused
                      ? "计划正在暂停中。"
                      : archived
                        ? "这份计划已归档。"
                        : ended
                          ? "这段旅程，已经走到终点。"
                          : plan.startDate > today
                            ? "这份计划还在起点等你。"
                            : "今天是休息日。"}
                </h2>
              </div>
              {agendaGroup && pending > 0 ? (
                <button type="button" className="btn btn--primary btn--sm" onClick={() => setRitualOpen(true)}>
                  <Play size={13} fill="currentColor" aria-hidden="true" /> 开始专注
                </button>
              ) : null}
            </div>

            {agendaGroup ? (
              <>
                <div className="plan-today__status">
                  <span className={`plan-today__pill ${allDoneToday ? "is-done" : ""}`}>
                    {allDoneToday ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />}
                    {allDoneToday ? "今日已圆满" : `还剩 ${pending} 件小事`}
                  </span>
                  <span className="plan-today__xp">
                    <Zap size={13} fill="currentColor" aria-hidden="true" /> 今天已收集 {stats.todayXp} XP
                  </span>
                </div>
                <div className="plan-today__list">
                  {agendaGroup.tasks.map((task) => (
                    <TaskRow
                      key={task.taskId}
                      title={task.title}
                      minutes={task.minutes}
                      xp={task.xp}
                      done={task.done}
                      pending={pendingKey === `${plan.id}:${task.taskId}`}
                      onToggle={() => toggle(plan.id, task.taskId)}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="plan-today__notice">
                <span className="plan-today__notice-icon" aria-hidden="true">
                  {paused ? <Pause size={24} /> : archived ? <Layers size={24} /> : ended ? <Check size={26} /> : plan.startDate > today ? <Clock size={24} /> : <Sparkles size={24} />}
                </span>
                <div className="plan-today__notice-copy">
                  <strong>
                    {paused
                      ? "暂停不是放弃，只是给节奏留一点余地。"
                      : archived
                        ? "它被好好收进了归档箱。"
                        : ended
                          ? `${plan.weeks} 周的约定，已经完整走过。`
                          : plan.startDate > today
                            ? `${formatMonthDay(plan.startDate)} 正式启程，先准备好心情。`
                            : nextPracticeDate
                              ? `下一次练习：${formatMonthDay(nextPracticeDate)} · 周${weekdayLabel(nextPracticeDate)}`
                              : "这个周期里还没有安排后续的练习日。"}
                  </strong>
                  <p>
                    {paused
                      ? "恢复计划后，今天若正好是练习日，就可以继续打卡。已有的记录都会好好保留。"
                      : archived
                        ? "恢复为进行中后，它会重新出现在今日清单里。"
                        : ended
                          ? "你可以编辑计划，延长周期或制定一份新的计划，开启下一段旅程。"
                          : plan.startDate > today
                            ? `每周${orderedWeekdays(plan.daysOfWeek).map((day) => shortWeekday(day)).join("、")}练习，每次约 ${formatMinutes(totalMinutes(plan.tasks))}。`
                            : "没有任务的休息日，就放心休息。想调整节奏的话，随时可以编辑练习日。"}
                  </p>
                </div>
                <div className="plan-today__notice-actions">
                  {paused || archived ? (
                    <button type="button" className="btn btn--primary btn--sm" onClick={() => changeStatus("active")} disabled={statusBusy}>
                      <Play size={14} fill="currentColor" aria-hidden="true" /> {archived ? "恢复为进行中" : "恢复计划"}
                    </button>
                  ) : (
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => setEditOpen(true)}>
                      <Pencil size={14} aria-hidden="true" /> 调整计划
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          <section className="dash-card plan-journey" aria-labelledby="plan-journey-title">
            <div className="dash-card__head">
              <div>
                <span className="eyebrow">THE JOURNEY · 计划旅程</span>
                <h2 id="plan-journey-title">一步一步，走到这里。</h2>
              </div>
              <span className="plan-journey__day">
                {ended ? `共 ${totalDays} 天 · 已收官` : !started ? "尚未启程" : `第 ${currentDay} 天 / 共 ${totalDays} 天`}
              </span>
            </div>
            <div className="plan-journey__track">
              <div className="plan-journey__line" aria-hidden="true">
                <span style={{ width: `${progressRounded}%` }} />
              </div>
              {stages.map((stage, index) => {
                const reached = stageReached(index);
                const current = index === nextStageIndex;
                return (
                  <div key={stage.label} className={`journey-stage ${reached ? "is-done" : ""} ${current ? "is-current" : ""}`}>
                    <span className="journey-stage__node" aria-hidden="true">
                      {reached ? <Check size={15} strokeWidth={3} /> : index + 1}
                    </span>
                    <strong>{stage.label}</strong>
                    <span className="journey-stage__day">第 {stage.day} 天</span>
                    <p>{stage.desc}</p>
                  </div>
                );
              })}
            </div>
            <div className="plan-journey__foot">
              <span>
                <Flame size={15} aria-hidden="true" /> 已完成打卡 <strong>{planStat?.checkedDays ?? 0}</strong> 天
              </span>
              {nextStage ? (
                <span>
                  下一站：<strong>{nextStage.label}</strong> · 第 {nextStage.day} 天
                </span>
              ) : (
                <span className="plan-journey__complete">
                  <Sparkles size={15} aria-hidden="true" /> 这段旅程的每个节点都已点亮
                </span>
              )}
            </div>
          </section>
        </div>

        <aside className="plan-detail__side">
          <section className="dash-card plan-stats" aria-labelledby="plan-stats-title">
            <div className="dash-card__eyebrow-row">
              <span className="eyebrow">OVERVIEW</span>
              <span className="pill pill--soft">{plan.weeks} 周约定</span>
            </div>
            <h2 id="plan-stats-title">这段旅程的刻度</h2>
            <div className="plan-stats__grid">
              <div>
                <span>累计打卡</span>
                <strong className="num">{planStat?.totalCheckins ?? 0}<small>次</small></strong>
              </div>
              <div>
                <span>累计获得</span>
                <strong className="num">{planStat?.totalXp ?? 0}<small>XP</small></strong>
              </div>
              <div>
                <span>打卡天数</span>
                <strong className="num">{planStat?.checkedDays ?? 0}<small>天</small></strong>
              </div>
              <div>
                <span>完成率</span>
                <strong className="num">{completion}<small>%</small></strong>
              </div>
            </div>
            <div className="plan-stats__note">
              <TrendingUp size={15} aria-hidden="true" />
              <p>
                {completion >= 80
                  ? "节奏很稳。继续保持这份从容的持续力。"
                  : (planStat?.scheduledDaysSoFar ?? 0) === 0
                    ? "还没有到第一个练习日，准备好就可以出发。"
                    : "完成率 = 已打卡的排期日 ÷ 已到来的排期日。断了一两天也没关系，回来就好。"}
              </p>
            </div>
          </section>

          <section className="dash-card plan-rhythm" aria-labelledby="plan-rhythm-title">
            <div className="dash-card__eyebrow-row">
              <span className="eyebrow">RHYTHM</span>
            </div>
            <h2 id="plan-rhythm-title">你的节奏</h2>
            <div className="plan-rhythm__week" aria-label={`练习日：${scheduleDescription(plan.daysOfWeek)}`}>
              {orderedWeekdays([0, 1, 2, 3, 4, 5, 6]).map((day) => (
                <div key={day} className={plan.daysOfWeek.includes(day) ? "is-on" : ""}>
                  <span>{shortWeekday(day)}</span>
                  <i aria-hidden="true" />
                </div>
              ))}
            </div>
            <p className="plan-rhythm__legend">
              <span aria-hidden="true" /> 实心圆代表练习日，打卡完成情况见上方统计
            </p>
            <ul className="plan-rhythm__info">
              <li>
                <CalendarRange size={15} aria-hidden="true" />
                <span>开始于 {formatFullDateCN(plan.startDate)}</span>
              </li>
              <li>
                <TimeSlotIcon slot={slotDef.id} size={15} aria-hidden="true" />
                <span>{slotDef.label} · {slotDef.time}</span>
              </li>
              <li>
                <Clock size={15} aria-hidden="true" />
                <span>每次约 {formatMinutes(totalMinutes(plan.tasks))} · {plan.tasks.length} 项任务</span>
              </li>
              <li>
                <Sparkles size={15} aria-hidden="true" />
                <span>{plan.weeks} 周 · 共 {totalDays} 天 · 每个练习日 +{totalTaskXp(plan.tasks)} XP</span>
              </li>
            </ul>
          </section>

          <section className="dash-card plan-history" aria-labelledby="plan-history-title">
            <div className="dash-card__eyebrow-row">
              <span className="eyebrow">FOOTPRINTS</span>
              <Link to="/app/rhythm" className="text-link plan-history__all">
                全部足迹 <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <h2 id="plan-history-title">最近的足迹</h2>
            {planHistory.length === 0 ? (
              <div className="plan-history__empty">
                <Sparkles size={20} aria-hidden="true" />
                <p>还没有打卡记录。完成第一次练习，这里会留下你的第一束光。</p>
              </div>
            ) : (
              <ul className="activity-list">
                {planHistory.map((item) => (
                  <li key={item.id} className="activity-item" data-accent={domain.accent}>
                    <span className="activity-item__icon">
                      <Check size={15} strokeWidth={2.8} />
                    </span>
                    <div className="activity-item__copy">
                      <strong>{item.taskTitle}</strong>
                      <span>{formatRelativeDay(item.date, today)} · {formatMonthDay(item.date)}</span>
                    </div>
                    <span className="activity-item__xp num">+{item.xp}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <PlanEditorModal open={editOpen} onClose={() => setEditOpen(false)} plan={plan} defaultDomain={getArchetype(state.user.archetypeId)?.domainId} />
      <FocusRitual open={ritualOpen} onClose={() => setRitualOpen(false)} planId={plan.id} />
      <ConfirmDialog
        open={deleteOpen}
        title={`删除「${plan.title}」？`}
        description="计划会和它的全部打卡记录一起被永久删除。已获得的 XP、连续天数与属性也会相应回退，这个操作无法撤销。如果只是暂时不想做，可以先暂停或归档。"
        confirmLabel="删除计划"
        cancelLabel="先留着"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => { if (!deleting) setDeleteOpen(false); }}
      />
    </div>
  );
}
