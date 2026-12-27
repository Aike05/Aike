import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import { PageHeader } from "../components/AppShell";
import { DomainIcon } from "../components/Icons";
import { useAuth } from "../context/AuthContext";
import { formatNumber, getDomain } from "../lib/catalog";
import {
  addDays,
  formatDateWithWeekday,
  formatMonthDay,
  formatRelativeDay,
  getMonthGrid,
  pad2,
  startOfWeek,
  weekdayLabel,
} from "../lib/date";
import type { Plan, Stats } from "../types";

const CALENDAR_WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

function CalendarCard({
  stats,
  plans: _plans,
  today,
  checkins,
  planMap,
  className,
}: {
  stats: Stats;
  plans: Plan[];
  today: string;
  checkins: import("../types").Checkin[];
  planMap: Map<string, Plan>;
  className?: string;
}) {
  const [ty, tm] = today.split("-").map(Number);
  const [cursor, setCursor] = useState({ year: ty, month: tm - 1 });
  const [selectedDate, setSelectedDate] = useState<string | null>(today);

  const cells = getMonthGrid(cursor.year, cursor.month);
  const isCurrentMonth = cursor.year === ty && cursor.month === tm - 1;
  const monthPrefix = `${cursor.year}-${pad2(cursor.month + 1)}`;
  const monthEntries = Object.entries(stats.daily).filter(([date]) => date.startsWith(monthPrefix));
  const monthXp = monthEntries.reduce((sum, [, value]) => sum + value.xp, 0);
  const monthDays = monthEntries.length;
  const monthItems = monthEntries.reduce((sum, [, value]) => sum + value.count, 0);
  const selectedStat = selectedDate ? stats.daily[selectedDate] : undefined;

  const selectedItems = selectedDate
    ? checkins
        .filter((item) => item.date === selectedDate)
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((item) => {
          const plan = planMap.get(item.planId);
          return {
            ...item,
            planTitle: plan?.title ?? "已归档计划",
            taskTitle: plan?.tasks.find((task) => task.id === item.taskId)?.title ?? "已移除的任务",
            domain: plan?.domain ?? "lifestyle",
          };
        })
    : [];

  function changeMonth(delta: number) {
    const next = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
    const ny = next.getUTCFullYear();
    const nm = next.getUTCMonth();
    if (ny > ty || (ny === ty && nm > tm - 1)) return;
    setCursor({ year: ny, month: nm });
    if (selectedDate && !selectedDate.startsWith(`${ny}-${pad2(nm + 1)}`)) setSelectedDate(null);
  }

  function goToday() {
    setCursor({ year: ty, month: tm - 1 });
    setSelectedDate(today);
  }

  return (
    <section className={`dash-card rhythm-calendar ${className ?? ""}`} aria-labelledby="calendar-title">
      <div className="rhythm-card-head rhythm-calendar__head">
        <div>
          <span className="eyebrow">GROWTH CALENDAR</span>
          <h2 id="calendar-title">打卡日历</h2>
        </div>
        <div className="calendar-nav">
          <button type="button" className="icon-btn icon-btn--bordered icon-btn--sm" aria-label="上个月" onClick={() => changeMonth(-1)}>
            <ChevronLeft size={18} />
          </button>
          <strong className="num" aria-live="polite">
            {cursor.year} 年 {cursor.month + 1} 月
          </strong>
          <button
            type="button"
            className="icon-btn icon-btn--bordered icon-btn--sm"
            aria-label="下个月"
            onClick={() => changeMonth(1)}
            disabled={isCurrentMonth}
          >
            <ChevronRight size={18} />
          </button>
          {!isCurrentMonth ? (
            <button type="button" className="calendar-nav__today" onClick={goToday}>
              今天
            </button>
          ) : null}
        </div>
      </div>

      <div className="calendar-weekdays" aria-hidden="true">
        {CALENDAR_WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="calendar-grid" role="group" aria-label={`${cursor.year} 年 ${cursor.month + 1} 月打卡日历`}>
        {cells.map((cell, index) => {
          if (!cell.date || cell.day === null) {
            return <span key={`blank-${index}`} className="calendar-cell calendar-cell--blank" aria-hidden="true" />;
          }
          const date = cell.date;
          const daily = stats.daily[date];
          const count = daily?.count ?? 0;
          const xp = daily?.xp ?? 0;
          const level = count === 0 ? 0 : count === 1 ? 1 : count <= 2 ? 2 : count <= 4 ? 3 : 4;
          const isToday = date === today;
          const isFuture = date > today;
          const isSelected = selectedDate === date;
          return (
            <button
              key={date}
              type="button"
              className={`calendar-cell ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""} ${isFuture ? "is-future" : ""}`}
              data-level={level}
              disabled={isFuture}
              aria-pressed={isSelected}
              aria-label={`${formatDateWithWeekday(date)}，完成 ${count} 项，获得 ${xp} XP`}
              onClick={() => setSelectedDate(date)}
            >
              <span className="calendar-cell__day num">{cell.day}</span>
              {count > 0 ? (
                <span className="calendar-cell__count num">
                  {xp} <small>XP</small>
                </span>
              ) : null}
              {isToday ? <span className="calendar-cell__today-dot" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      <div className="calendar-legend" aria-hidden="true">
        <span>少</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <i key={level} data-level={level} />
        ))}
        <span>多</span>
        <small>颜色越深，代表当天完成的小事越多</small>
      </div>

      <div className="calendar-detail" aria-live="polite">
        {selectedDate ? (
          <>
            <div className="calendar-detail__head">
              <div>
                <span className="eyebrow">{selectedDate === today ? "TODAY · 今天" : `周${weekdayLabel(selectedDate)} · 回望`}</span>
                <h3>{formatDateWithWeekday(selectedDate)}</h3>
              </div>
              <div className="calendar-detail__stats">
                <span>
                  <CheckCircle2 size={14} aria-hidden="true" /> {selectedStat?.count ?? 0} 项
                </span>
                <span className="calendar-detail__xp">
                  <Zap size={13} fill="currentColor" aria-hidden="true" /> {selectedStat?.xp ?? 0} XP
                </span>
              </div>
            </div>
            {selectedItems.length > 0 ? (
              <ul className="calendar-detail__list">
                {selectedItems.slice(0, 4).map((item) => (
                  <li key={item.id}>
                    <span className="calendar-detail__check" aria-hidden="true">
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <span className="calendar-detail__task">{item.taskTitle}</span>
                    <span className="calendar-detail__plan">{item.planTitle}</span>
                    <span className="calendar-detail__item-xp num">+{item.xp}</span>
                  </li>
                ))}
                {selectedItems.length > 4 ? (
                  <li className="calendar-detail__more">还有 {selectedItems.length - 4} 项完成，已记入成长档案。</li>
                ) : null}
              </ul>
            ) : (
              <p className="calendar-detail__empty">
                {selectedDate === today
                  ? "今天还没有打卡记录。从最小的一步开始，就能点亮这里。"
                  : "这一天没有打卡记录。休息、停一停，也是节奏的一部分。"}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="calendar-detail__head">
              <div>
                <span className="eyebrow">MONTH IN REVIEW</span>
                <h3>{cursor.year} 年 {cursor.month + 1} 月小结</h3>
              </div>
              <div className="calendar-detail__stats">
                <span>
                  <CalendarDays size={14} aria-hidden="true" /> {monthDays} 天有光
                </span>
                <span className="calendar-detail__xp">
                  <Zap size={13} fill="currentColor" aria-hidden="true" /> {monthXp} XP
                </span>
              </div>
            </div>
            <p className="calendar-detail__empty">
              {monthItems > 0
                ? `这个月一共完成了 ${monthItems} 件小事，在 ${monthDays} 天里留下了足迹。点一个日期，回看那天的自己。`
                : "这个月还没有打卡记录。点选一个日期，或者回到今天，写下第一束光。"}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

function WeekSummaryCard({ stats, today }: { stats: Stats; today: string }) {
  const maxXp = Math.max(...stats.week.map((day) => day.xp), 10);
  const thisWeekStart = startOfWeek(today);
  const lastWeekStart = addDays(thisWeekStart, -7);
  let lastWeekXp = 0;
  for (let i = 0; i < 7; i += 1) {
    lastWeekXp += stats.daily[addDays(lastWeekStart, i)]?.xp ?? 0;
  }
  const delta = stats.weekXp - lastWeekXp;
  const weekCheckins = stats.week.reduce((sum, day) => sum + day.count, 0);
  const activeDays = stats.week.filter((day) => day.count > 0).length;

  let deltaText = "新的一周，从第一束光开始。";
  if (lastWeekXp > 0 || stats.weekXp > 0) {
    if (delta > 0) deltaText = `比上周多 ${delta} XP，节奏正在升温。`;
    else if (delta < 0) deltaText = `比上周少 ${Math.abs(delta)} XP，慢慢来，回来就好。`;
    else deltaText = "和上周持平，稳稳地走在自己的节奏里。";
  }

  return (
    <section className="dash-card rhythm-week" aria-labelledby="week-summary-title">
      <div className="rhythm-card-head">
        <div>
          <span className="eyebrow">THIS WEEK</span>
          <h2 id="week-summary-title">本周节奏</h2>
        </div>
        <div className="rhythm-week__total">
          <strong className="num">{formatNumber(stats.weekXp)}</strong>
          <span>XP</span>
        </div>
      </div>

      <div className="rhythm-week__chart" role="img" aria-label={`本周共获得 ${stats.weekXp} XP`}>
        {stats.week.map((day) => {
          const height = day.xp > 0 ? Math.max(10, Math.round((day.xp / maxXp) * 100)) : 0;
          return (
            <div key={day.date} className={`rhythm-bar ${day.isToday ? "is-today" : ""}`}>
              <span className={`rhythm-bar__xp num ${day.xp === 0 ? "is-zero" : ""}`}>
                {day.xp > 0 ? day.xp : "·"}
              </span>
              <div className="rhythm-bar__track">
                <span className={day.xp === 0 ? "is-empty" : ""} style={{ height: `${height}%` }} />
              </div>
              <span className="rhythm-bar__day">{day.weekday}</span>
            </div>
          );
        })}
      </div>

      <p className="rhythm-week__delta">
        <TrendingUp size={15} aria-hidden="true" /> {deltaText}
      </p>

      <div className="rhythm-week__mini">
        <div>
          <span>本周完成</span>
          <strong className="num">{weekCheckins} <small>项</small></strong>
        </div>
        <div>
          <span>本周有光</span>
          <strong className="num">{activeDays} <small>/ 7 天</small></strong>
        </div>
      </div>
    </section>
  );
}

function PlanDistributionCard({ stats, plans }: { stats: Stats; plans: Plan[] }) {
  const rows = plans
    .map((plan) => ({
      plan,
      domain: getDomain(plan.domain),
      xp: stats.planStats[plan.id]?.totalXp ?? 0,
      checkins: stats.planStats[plan.id]?.totalCheckins ?? 0,
    }))
    .filter((row) => row.xp > 0)
    .sort((a, b) => b.xp - a.xp);
  const total = rows.reduce((sum, row) => sum + row.xp, 0);
  const visible = rows.slice(0, 5);
  const rest = rows.slice(5).reduce((sum, row) => sum + row.xp, 0);

  return (
    <section className="dash-card rhythm-plans" aria-labelledby="plan-distribution-title">
      <div className="rhythm-card-head">
        <div>
          <span className="eyebrow">WHERE THE LIGHT COMES FROM</span>
          <h2 id="plan-distribution-title">计划贡献</h2>
        </div>
        <span className="pill pill--soft">按累计 XP</span>
      </div>

      {rows.length === 0 ? (
        <div className="rhythm-empty">
          <span>
            <Sparkles size={22} />
          </span>
          <h3>还没有可统计的经验。</h3>
          <p>完成第一次打卡后，这里会告诉你，成长的光从哪里来。</p>
          <Link to="/app/plans?new=1" className="btn btn--secondary btn--sm">
            去制定一份计划 <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="distribution-bar" role="img" aria-label="各计划累计 XP 占比">
            {visible.map((row) => (
              <span
                key={row.plan.id}
                data-accent={row.domain.accent}
                style={{ width: `${Math.max(2, (row.xp / total) * 100)}%` }}
                title={`${row.plan.title}：${row.xp} XP`}
              />
            ))}
            {rest > 0 ? <span className="distribution-bar__rest" style={{ width: `${Math.max(2, (rest / total) * 100)}%` }} /> : null}
          </div>
          <ul className="distribution-list">
            {visible.map((row) => {
              const pct = Math.round((row.xp / total) * 100);
              return (
                <li key={row.plan.id} data-accent={row.domain.accent}>
                  <span className="distribution-list__icon">
                    <DomainIcon domain={row.plan.domain} size={17} />
                  </span>
                  <div className="distribution-list__copy">
                    <div>
                      <Link to={`/app/plans/${row.plan.id}`}>{row.plan.title}</Link>
                      <span className="num">{row.xp} XP · {pct}%</span>
                    </div>
                    <div className="distribution-list__bar" aria-hidden="true">
                      <span style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </li>
              );
            })}
            {rest > 0 ? (
              <li className="distribution-list__rest">
                <span className="distribution-list__icon">+</span>
                <div className="distribution-list__copy">
                  <div>
                    <span>其他 {rows.length - 5} 个计划</span>
                    <span className="num">{rest} XP · {Math.round((rest / total) * 100)}%</span>
                  </div>
                </div>
              </li>
            ) : null}
          </ul>
        </>
      )}
    </section>
  );
}

function ActivityLogCard({ stats, today, planMap }: { stats: Stats; today: string; planMap: Map<string, Plan> }) {
  const items = stats.recentActivity.slice(0, 8);

  return (
    <section className={`dash-card rhythm-log ${items.length > 4 ? "rhythm-log--grid" : ""}`} aria-labelledby="activity-log-title">
      <div className="rhythm-card-head">
        <div>
          <span className="eyebrow">FOOTPRINTS · 成长足迹</span>
          <h2 id="activity-log-title">每一步，都算数。</h2>
        </div>
        <span className="pill pill--soft">最近 8 条</span>
      </div>

      {items.length === 0 ? (
        <div className="rhythm-empty">
          <span>
            <Flame size={22} />
          </span>
          <h3>足迹还等着被写下。</h3>
          <p>回到今日，完成一件小事。它会带着时间、任务与 XP，出现在这里。</p>
          <Link to="/app" className="btn btn--primary btn--sm">
            开始今日仪式 <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <ol className="footprint-list">
          {items.map((item) => {
            const plan = planMap.get(item.planId);
            const domain = getDomain(plan?.domain);
            const isToday = item.date === today;
            return (
              <li key={item.id} className="footprint" data-accent={domain.accent}>
                <span className="footprint__line" aria-hidden="true" />
                <span className="footprint__icon">
                  <DomainIcon domain={domain.id} size={17} />
                </span>
                <div className="footprint__copy">
                  <strong>{item.taskTitle}</strong>
                  <span>
                    {item.planTitle} · {isToday ? "今天" : formatRelativeDay(item.date, today)} · {formatMonthDay(item.date)}
                  </span>
                </div>
                <span className="footprint__xp num">
                  <Zap size={12} fill="currentColor" aria-hidden="true" /> +{item.xp}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export default function RhythmPage() {
  const { state } = useAuth();
  if (!state) return null;
  const { stats, plans, today, checkins } = state;
  const planMap = new Map(plans.map((plan) => [plan.id, plan]));
  const checkedToday = stats.todayChecked;

  return (
    <div className="page rhythm-page">
      <PageHeader
        eyebrow="GROWTH RHYTHM"
        title="节奏"
        subtitle="把时间，变成看得见的积累。回望不是为了比较，而是为了看见自己走过的路。"
        actions={
          <Link to="/app" className="btn btn--primary">
            <Zap size={16} fill="currentColor" aria-hidden="true" /> 回到今日仪式
          </Link>
        }
      />

      <div className="rhythm-kpis">
        <div className="rhythm-kpi">
          <span className="rhythm-kpi__icon rhythm-kpi__icon--lime">
            <Zap size={19} fill="currentColor" />
          </span>
          <span className="rhythm-kpi__label">累计获得</span>
          <strong className="num">{formatNumber(stats.xp)} <small>XP</small></strong>
          <span className="rhythm-kpi__note">Lv.{stats.levelInfo.level} · {stats.levelInfo.title}</span>
        </div>
        <div className="rhythm-kpi">
          <span className="rhythm-kpi__icon rhythm-kpi__icon--coral">
            <Flame size={19} fill="currentColor" />
          </span>
          <span className="rhythm-kpi__label">当前连续</span>
          <strong className="num">{stats.currentStreak} <small>天</small></strong>
          <span className="rhythm-kpi__note">{checkedToday ? "今天已点亮，继续保持。" : stats.currentStreak > 0 ? "今天还没打卡，别让火苗熄灭。" : "从今天的第一件小事开始。"}</span>
        </div>
        <div className="rhythm-kpi">
          <span className="rhythm-kpi__icon rhythm-kpi__icon--amber">
            <TrendingUp size={19} />
          </span>
          <span className="rhythm-kpi__label">最长连续</span>
          <strong className="num">{stats.bestStreak} <small>天</small></strong>
          <span className="rhythm-kpi__note">每一次回来，都算数。</span>
        </div>
        <div className="rhythm-kpi">
          <span className="rhythm-kpi__icon rhythm-kpi__icon--moss">
            <CalendarDays size={19} />
          </span>
          <span className="rhythm-kpi__label">打卡天数</span>
          <strong className="num">{stats.totalDays} <small>天</small></strong>
          <span className="rhythm-kpi__note">共完成 {stats.totalCheckins} 次打卡。</span>
        </div>
      </div>

      <div className="rhythm-grid">
        <CalendarCard className="rhythm-area-calendar" stats={stats} plans={plans} today={today} checkins={checkins} planMap={planMap} />
        <div className="rhythm-area-week">
          <WeekSummaryCard stats={stats} today={today} />
        </div>
        <div className="rhythm-area-plans">
          <PlanDistributionCard stats={stats} plans={plans} />
        </div>
        <div className="rhythm-area-log">
          <ActivityLogCard stats={stats} today={today} planMap={planMap} />
        </div>
      </div>
    </div>
  );
}
