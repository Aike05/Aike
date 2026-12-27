import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Flame,
  LayoutGrid,
  Play,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import { AuraEmblem } from "../components/AuraEmblem";
import { DomainIcon } from "../components/Icons";
import { FocusRitual } from "../components/FocusRitual";
import { TaskRow } from "../components/TaskRow";
import { useAuth } from "../context/AuthContext";
import { useCheckin } from "../hooks/useCheckin";
import {
  formatNumber,
  getArchetype,
  getDomain,
  getTimeSlot,
  resolvePlanTimeSlot,
} from "../lib/catalog";
import {
  formatRelativeDay,
  greetingForNow,
  scheduleDescription,
} from "../lib/date";

export default function DashboardPage() {
  const { state } = useAuth();
  const { toggle, pendingKey } = useCheckin();
  const [ritualOpen, setRitualOpen] = useState(false);

  if (!state) return null;
  const { stats, user, plans, today } = state;
  const archetype = getArchetype(user.archetypeId);
  const activePlans = plans.filter((plan) => plan.status === "active");
  const planMap = new Map(plans.map((plan) => [plan.id, plan]));
  const pendingToday = Math.max(0, stats.todayTotal - stats.todayDone);
  const hasAgenda = stats.todayTotal > 0;
  const allDone = hasAgenda && pendingToday === 0;

  const subtitle = pendingToday > 0
    ? `今天还有 ${pendingToday} 件小事，慢慢来，一件一件完成。`
    : allDone
      ? "今天的仪式已经全部完成，给自己一点掌声。"
      : activePlans.length > 0
        ? "今天是留白日，给身体和思绪留一点呼吸的空间。"
        : "从一份小小的计划开始，给想成为的自己一个起点。";

  return (
    <div className="page dashboard-page">
      <header className="dash-head">
        <div>
          <span className="eyebrow">YOUR DAILY RHYTHM</span>
          <h1>
            {greetingForNow()}，{user.name}。
          </h1>
          <p>{subtitle}</p>
        </div>
        <div className="dash-head__mark" aria-hidden="true">
          <span className="dash-head__mark-line" />
          <span>{today.replaceAll("-", " · ")}</span>
        </div>
      </header>

      <div className="dash-grid">
        <TodayHero
          className="dash-area-hero"
          userArchetypeName={archetype?.name}
          onStart={() => setRitualOpen(true)}
        />
        <RoleOverviewCard className="dash-area-role" />
        <AgendaCard
          className="dash-area-agenda"
          pendingKey={pendingKey}
          onToggle={toggle}
          onStart={() => setRitualOpen(true)}
        />
        <WeekRhythmCard className="dash-area-week" />
        <ActivePlansCard className="dash-area-plans" activePlans={activePlans} />
        <RecentActivityCard className="dash-area-recent" planMap={planMap} />
      </div>

      <FocusRitual open={ritualOpen} onClose={() => setRitualOpen(false)} />
    </div>
  );
}

function TodayHero({
  className,
  userArchetypeName,
  onStart,
}: {
  className?: string;
  userArchetypeName?: string;
  onStart: () => void;
}) {
  const { state } = useAuth();
  if (!state) return null;
  const { stats, plans } = state;
  const activeCount = plans.filter((plan) => plan.status === "active").length;
  const pending = Math.max(0, stats.todayTotal - stats.todayDone);
  const hasAgenda = stats.todayTotal > 0;
  const allDone = hasAgenda && pending === 0;
  const pct = Math.round(stats.todayProgress * 100);
  const ringDeg = Math.round(stats.todayProgress * 360);

  let line1 = "从最小的一步开始，";
  let line2 = "让今天有了刻度。";
  let desc = `不用一次做完所有事。先选一件，专注完成它。`;

  if (!hasAgenda && activeCount === 0) {
    line1 = "从一份小小的计划，";
    line2 = "开始第一章。";
    desc = "选一个方向，定一份做得到的节奏。今天，就是起点。";
  } else if (!hasAgenda && activeCount > 0) {
    line1 = "今天是留白日，";
    line2 = "也很好。";
    desc = "没有排期的日子，就放心休息。想多走一步，也可以给自己加一个小计划。";
  } else if (allDone) {
    line1 = "今天的仪式，";
    line2 = "圆满收官。";
    desc = "每一件小事都已完成。把这份确定感，带去明天。";
  } else if (stats.todayDone > 0) {
    line1 = "已经走了很远，";
    line2 = `再完成 ${pending} 小步。`;
    desc = `每一次微小的完成，都在为「${userArchetypeName ?? "你的角色"}」积累经验。`;
  }

  return (
    <section className={`today-hero on-dark ${allDone ? "is-complete" : ""} ${className ?? ""}`} aria-labelledby="today-hero-title">
      <div className="today-hero__backdrop" aria-hidden="true">
        <span className="today-hero__glow" />
        <span className="today-hero__arc today-hero__arc--a" />
        <span className="today-hero__arc today-hero__arc--b" />
        <span className="today-hero__grain" />
      </div>

      <div className="today-hero__top">
        <span className="eyebrow eyebrow--light">
          <span className="today-hero__dot" /> TODAY&apos;S RITUAL · 今日仪式
        </span>
        <span className="today-hero__streak">
          <Flame size={15} fill={stats.currentStreak > 0 ? "currentColor" : "none"} aria-hidden="true" />
          连续 <strong className="num">{stats.currentStreak}</strong> 天
        </span>
      </div>

      <div className="today-hero__main">
        <div
          className="today-ring"
          style={{ "--ring-deg": `${ringDeg}deg` } as CSSProperties}
          role="img"
          aria-label={hasAgenda ? `今日已完成 ${stats.todayDone} 项，共 ${stats.todayTotal} 项，进度 ${pct}%` : "今天没有排期任务"}
        >
          <div className="today-ring__inner">
            {hasAgenda ? (
              <>
                <span className="today-ring__num num">
                  {stats.todayDone}
                  <small> / {stats.todayTotal}</small>
                </span>
                <span className="today-ring__label">{allDone ? "ALL CLEAR" : `${pct}% 完成`}</span>
              </>
            ) : (
              <>
                <Sparkles size={28} aria-hidden="true" />
                <span className="today-ring__label">自在呼吸</span>
              </>
            )}
          </div>
        </div>
        <div className="today-hero__copy">
          <h2 id="today-hero-title">
            {line1}
            <br />
            {line2}
          </h2>
          <p>{desc}</p>
        </div>
      </div>

      <div className="today-hero__foot">
        <div className="today-hero__actions">
          {pending > 0 && hasAgenda ? (
            <button type="button" className="btn btn--lime btn--lg" onClick={onStart}>
              继续今日仪式 <ArrowRight size={18} aria-hidden="true" />
            </button>
          ) : allDone ? (
            <Link to="/app/growth" className="btn btn--lime btn--lg">
              看看成长档案 <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          ) : (
            <Link to="/app/plans?new=1" className="btn btn--lime btn--lg">
              制定一份新计划 <Plus size={18} aria-hidden="true" />
            </Link>
          )}
          {hasAgenda && pending > 0 ? (
            <Link to="/app/plans" className="btn btn--ghost-light">
              看看我的计划
            </Link>
          ) : null}
          {allDone ? (
            <Link to="/app/rhythm" className="btn btn--ghost-light">
              回望本周节奏
            </Link>
          ) : null}
        </div>
        <div className="today-hero__totals">
          <span>
            <Zap size={14} fill="currentColor" aria-hidden="true" /> 今日 +{stats.todayXp} XP
          </span>
          <span>本周 {formatNumber(stats.weekXp)} XP</span>
        </div>
      </div>
    </section>
  );
}

function RoleOverviewCard({ className }: { className?: string }) {
  const { state } = useAuth();
  if (!state) return null;
  const { user, stats } = state;
  const { levelInfo } = stats;
  const archetype = getArchetype(user.archetypeId);
  const domain = archetype ? getDomain(archetype.domainId) : null;

  return (
    <section
      className={`dash-card role-card ${className ?? ""}`}
      data-accent={domain?.accent ?? "moss"}
      aria-labelledby="role-card-title"
    >
      <div className="dash-card__eyebrow-row">
        <span className="eyebrow">MY ARCHETYPE · 当前角色</span>
        <Link to="/app/me" className="icon-btn icon-btn--sm" aria-label="更换或设置角色">
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
      {archetype ? (
        <>
          <div className="role-card__main">
            <AuraEmblem archetypeId={archetype.id} level={levelInfo.level} size={106} showLevel={false} className="aura--pulse" />
            <div className="role-card__text">
              <span className="role-card__en">{archetype.en}</span>
              <h2 id="role-card-title">{archetype.name}</h2>
              <p>{archetype.tagline}</p>
            </div>
          </div>
          <div className="role-card__level">
            <div className="role-card__level-row">
              <span>
                Lv.{levelInfo.level} · {levelInfo.title}
              </span>
              <small className="num">
                {formatNumber(levelInfo.xp)} / {formatNumber(levelInfo.nextLevelXp)} XP
              </small>
            </div>
            <div className="role-card__bar" aria-hidden="true">
              <span style={{ width: `${Math.round(levelInfo.progress * 100)}%` }} />
            </div>
          </div>
          <div className="role-card__foot">
            <span>距离 Lv.{levelInfo.level + 1} 还差 {levelInfo.xpToNext} XP</span>
            <Link to="/app/growth" className="text-link">
              成长档案 <ChevronRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </>
      ) : (
        <div className="role-card__empty">
          <span className="role-card__empty-icon">
            <Sparkles size={24} />
          </span>
          <h2 id="role-card-title">你的角色还没定。</h2>
          <p>从五种原型里，选一个此刻最想靠近的自己。它会决定你的成长轨迹与称号。</p>
          <Link to="/app/me" className="btn btn--primary btn--sm">
            选择我的角色 <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      )}
    </section>
  );
}

function AgendaCard({
  className,
  pendingKey,
  onToggle,
  onStart,
}: {
  className?: string;
  pendingKey: string | null;
  onToggle: (planId: string, taskId: string) => Promise<import("../types").CheckinEvent | null>;
  onStart: () => void;
}) {
  const { state } = useAuth();
  if (!state) return null;
  const { stats, plans } = state;
  const pending = Math.max(0, stats.todayTotal - stats.todayDone);
  const activeCount = plans.filter((plan) => plan.status === "active").length;

  return (
    <section className={`dash-card agenda-card ${className ?? ""}`} aria-labelledby="agenda-title">
      <div className="dash-card__head">
        <div>
          <span className="eyebrow">CHECK IN · 今日清单</span>
          <h2 id="agenda-title">把今天，一件件点亮。</h2>
        </div>
        {stats.todayTotal > 0 ? (
          <div className="agenda-card__summary">
            <span className={`agenda-card__count ${pending === 0 ? "is-done" : ""}`}>
              {pending === 0 ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : null}
              <span className="num">
                {stats.todayDone} / {stats.todayTotal}
              </span>
              {pending === 0 ? "全部完成" : "已完成"}
            </span>
            {pending > 0 ? (
              <button type="button" className="btn btn--primary btn--sm agenda-card__start" onClick={onStart}>
                <Play size={13} fill="currentColor" aria-hidden="true" /> 开始专注
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {stats.agenda.length === 0 ? (
        <div className="agenda-empty">
          <div className="agenda-empty__art" aria-hidden="true">
            <span className="agenda-empty__sun" />
            <span className="agenda-empty__line" />
            <span className="agenda-empty__ring agenda-empty__ring--a" />
            <span className="agenda-empty__ring agenda-empty__ring--b" />
          </div>
          <h3>{activeCount === 0 ? "今天还是一片空白。" : "今天没有排期，给生活留点白。"}</h3>
          <p>
            {activeCount === 0
              ? "定一份做得到的小计划。不用很大，从每天五分钟开始也可以。"
              : "没有任务的休息日，不是停滞，是节奏的一部分。想多走一步，也可以随时添加一项新计划。"}
          </p>
          <div className="agenda-empty__actions">
            {activeCount === 0 ? (
              <>
                <Link to="/app/plans?new=1" className="btn btn--primary">
                  <Plus size={16} aria-hidden="true" /> 制定第一份计划
                </Link>
                <Link to="/app/plans?tab=templates" className="btn btn--ghost">
                  看看灵感模板
                </Link>
              </>
            ) : (
              <>
                <Link to="/app/plans?new=1" className="btn btn--secondary btn--sm">
                  <Plus size={15} aria-hidden="true" /> 添加新计划
                </Link>
                <Link to="/app/rhythm" className="btn btn--ghost btn--sm">
                  看看往日节奏 <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="agenda-list">
          {stats.agenda.map((group) => {
            const domain = getDomain(group.domain);
            const plan = state.plans.find((item) => item.id === group.planId);
            const slot = getTimeSlot(resolvePlanTimeSlot(plan));
            const allGroupDone = group.done >= group.total;
            return (
              <div className="agenda-group" key={group.planId} data-accent={domain.accent}>
                <div className="agenda-group__head">
                  <span className="agenda-group__icon">
                    <DomainIcon domain={group.domain} size={18} />
                  </span>
                  <div className="agenda-group__title">
                    <Link to={`/app/plans/${group.planId}`}>{group.planTitle}</Link>
                    <span>
                      {domain.label} · {slot.shortLabel} · {group.done} / {group.total}
                    </span>
                  </div>
                  {allGroupDone ? (
                    <span className="agenda-group__done">
                      <Check size={12} strokeWidth={3} aria-hidden="true" /> 完成
                    </span>
                  ) : null}
                  <Link
                    to={`/app/plans/${group.planId}`}
                    className="icon-btn icon-btn--sm agenda-group__link"
                    aria-label={`查看「${group.planTitle}」详情`}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </Link>
                </div>
                <div className="agenda-group__tasks">
                  {group.tasks.map((task) => (
                    <TaskRow
                      key={task.taskId}
                      title={task.title}
                      minutes={task.minutes}
                      xp={task.xp}
                      done={task.done}
                      pending={pendingKey === `${group.planId}:${task.taskId}`}
                      onToggle={() => onToggle(group.planId, task.taskId)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function WeekRhythmCard({ className }: { className?: string }) {
  const { state } = useAuth();
  if (!state) return null;
  const { stats } = state;
  const maxXp = Math.max(...stats.week.map((day) => day.xp), 10);

  return (
    <section className={`dash-card week-card ${className ?? ""}`} aria-labelledby="week-title">
      <div className="dash-card__head week-card__head">
        <div>
          <span className="eyebrow">THIS WEEK</span>
          <h2 id="week-title">本周节奏</h2>
        </div>
        <div className="week-card__total">
          <strong className="num">{formatNumber(stats.weekXp)}</strong>
          <span>XP</span>
        </div>
      </div>
      <div className="week-chart" role="img" aria-label={`本周共获得 ${stats.weekXp} XP`}>
        {stats.week.map((day) => {
          const height = day.xp > 0 ? Math.max(12, Math.round((day.xp / maxXp) * 100)) : 0;
          return (
            <div key={day.date} className={`week-bar ${day.isToday ? "is-today" : ""}`}>
              <span className={`week-bar__xp num ${day.xp === 0 ? "is-zero" : ""}`}>
                {day.xp > 0 ? day.xp : "·"}
              </span>
              <div className="week-bar__track">
                <span
                  className={`week-bar__fill ${day.xp === 0 ? "is-empty" : ""}`}
                  style={{ height: `${height}%` }}
                />
              </div>
              <span className="week-bar__day">{day.weekday}</span>
            </div>
          );
        })}
      </div>
      <div className="week-card__foot">
        <span>
          <Flame size={14} aria-hidden="true" /> 当前连续 <strong className="num">{stats.currentStreak}</strong> 天
        </span>
        <span>最长 <strong className="num">{stats.bestStreak}</strong> 天</span>
      </div>
    </section>
  );
}

function ActivePlansCard({
  className,
  activePlans,
}: {
  className?: string;
  activePlans: import("../types").Plan[];
}) {
  const { state } = useAuth();
  if (!state) return null;
  const { stats } = state;
  const visible = activePlans.slice(0, 3);

  return (
    <section className={`dash-card plans-card ${className ?? ""}`} aria-labelledby="active-plans-title">
      <div className="dash-card__head">
        <div>
          <span className="eyebrow">IN PROGRESS</span>
          <h2 id="active-plans-title">进行中的计划</h2>
        </div>
        <Link to="/app/plans" className="text-link">
          全部计划 <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      {visible.length === 0 ? (
        <div className="plans-empty">
          <span className="plans-empty__icon">
            <LayoutGrid size={22} />
          </span>
          <div>
            <h3>还没有进行中的计划。</h3>
            <p>从灵感模板开始，或者按自己的节奏定一份。小一点没关系，重要的是开始。</p>
          </div>
          <Link to="/app/plans?new=1" className="btn btn--primary btn--sm">
            <Plus size={15} aria-hidden="true" /> 新建计划
          </Link>
        </div>
      ) : (
        <div className="mini-plans">
          {visible.map((plan) => {
            const domain = getDomain(plan.domain);
            const planStat = stats.planStats[plan.id];
            const progress = Math.round(planStat?.progressPercent ?? 0);
            const completion = Math.round((planStat?.completionRate ?? 0) * 100);
            return (
              <Link
                key={plan.id}
                to={`/app/plans/${plan.id}`}
                className="mini-plan"
                data-accent={domain.accent}
                aria-label={`查看计划「${plan.title}」，当前进度 ${progress}%`}
              >
                <div className="mini-plan__top">
                  <span className="mini-plan__icon">
                    <DomainIcon domain={plan.domain} size={18} />
                  </span>
                  <span className="mini-plan__domain">{domain.label}</span>
                  {planStat?.isActiveToday ? (
                    <span className={`mini-plan__today ${planStat.todayDone >= planStat.todayTotal && planStat.todayTotal > 0 ? "is-done" : ""}`}>
                      {planStat.todayTotal > 0 && planStat.todayDone >= planStat.todayTotal ? (
                        <>
                          <Check size={11} strokeWidth={3} aria-hidden="true" /> 今日完成
                        </>
                      ) : (
                        `今日 ${planStat.todayDone}/${planStat.todayTotal}`
                      )}
                    </span>
                  ) : (
                    <span className="mini-plan__today mini-plan__today--rest">今日休息</span>
                  )}
                </div>
                <h3>{plan.title}</h3>
                <p>{scheduleDescription(plan.daysOfWeek)} · 共 {plan.weeks} 周</p>
                <div className="mini-plan__bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
                </div>
                <div className="mini-plan__foot">
                  <span>旅程 {progress}%</span>
                  <span>完成率 {completion}%</span>
                </div>
              </Link>
            );
          })}
          {activePlans.length > 3 ? (
            <Link to="/app/plans" className="mini-plan mini-plan--more">
              <span>还有 {activePlans.length - 3} 个计划</span>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      )}
    </section>
  );
}

function RecentActivityCard({
  className,
  planMap,
}: {
  className?: string;
  planMap: Map<string, import("../types").Plan>;
}) {
  const { state } = useAuth();
  if (!state) return null;
  const { stats, today } = state;
  const items = stats.recentActivity.slice(0, 4);

  return (
    <section className={`dash-card activity-card ${className ?? ""}`} aria-labelledby="activity-title">
      <div className="dash-card__head">
        <div>
          <span className="eyebrow">GROWTH LOG</span>
          <h2 id="activity-title">最近成长</h2>
        </div>
        <Link to="/app/rhythm" className="icon-btn icon-btn--sm" aria-label="查看全部成长足迹">
          <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
      {items.length === 0 ? (
        <div className="activity-empty">
          <span>
            <Sparkles size={20} />
          </span>
          <p>完成第一次打卡后，这里会留下你的第一束光。</p>
        </div>
      ) : (
        <ul className="activity-list">
          {items.map((item) => {
            const plan = planMap.get(item.planId);
            const domain = getDomain(plan?.domain);
            return (
              <li key={item.id} className="activity-item" data-accent={domain.accent}>
                <span className="activity-item__icon">
                  <DomainIcon domain={domain.id} size={16} />
                </span>
                <div className="activity-item__copy">
                  <strong>{item.taskTitle}</strong>
                  <span>
                    {item.planTitle} · {formatRelativeDay(item.date, today)}
                  </span>
                </div>
                <span className="activity-item__xp num">+{item.xp}</span>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > 0 ? (
        <div className="activity-card__foot">
          <span>
            <Target size={14} aria-hidden="true" /> 累计完成 {stats.totalCheckins} 次打卡
          </span>
          <TrendingUp size={15} aria-hidden="true" />
        </div>
      ) : null}
    </section>
  );
}
