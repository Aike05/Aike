import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  CalendarRange,
  Check,
  Clock,
  Layers,
  ListChecks,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  Zap,
} from "lucide-react";
import { PageHeader } from "../components/AppShell";
import { DomainIcon, TimeSlotIcon } from "../components/Icons";
import { PlanEditorModal } from "../components/PlanEditorModal";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { api } from "../lib/api";
import {
  TEMPLATES,
  formatMinutes,
  getArchetype,
  getDomain,
  getTemplate,
  getTimeSlot,
  resolvePlanTimeSlot,
  totalMinutes,
  totalTaskXp,
} from "../lib/catalog";
import {
  endDateFor,
  formatMonthDay,
  orderedWeekdays,
  scheduleDescription,
  shortWeekday,
  todayString,
} from "../lib/date";
import type { Plan, PlanStatus, PlanTemplateDef } from "../types";

const STATUS_TABS: Array<{ id: PlanStatus; label: string }> = [
  { id: "active", label: "进行中" },
  { id: "paused", label: "已暂停" },
  { id: "archived", label: "已归档" },
];

export default function PlansPage() {
  const { state, applyState } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [statusFilter, setStatusFilter] = useState<PlanStatus>("active");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [editorTemplate, setEditorTemplate] = useState<PlanTemplateDef | null>(null);
  const [menuPlanId, setMenuPlanId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Plan | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [allTemplates, setAllTemplates] = useState(searchParams.get("tab") === "templates");
  const templatesRef = useRef<HTMLElement>(null);
  const handledQuery = useRef("");

  function openCreate(template: PlanTemplateDef | null = null) {
    setEditingPlan(null);
    setEditorTemplate(template);
    setEditorOpen(true);
    setMenuPlanId(null);
  }

  function openEdit(plan: Plan) {
    setEditingPlan(plan);
    setEditorTemplate(null);
    setEditorOpen(true);
    setMenuPlanId(null);
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditingPlan(null);
    setEditorTemplate(null);
  }

  useEffect(() => {
    const key = searchParams.toString();
    if (!key || handledQuery.current === key) return;
    const isNew = searchParams.get("new") === "1";
    const templateParam = searchParams.get("template");
    const template = getTemplate(templateParam);
    const wantsTemplates = searchParams.get("tab") === "templates";

    if (wantsTemplates) {
      setAllTemplates(true);
      window.setTimeout(() => templatesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 160);
    }
    if (isNew || template) {
      handledQuery.current = key;
      openCreate(template);
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      next.delete("template");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!menuPlanId) return undefined;
    const handlePointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(`[data-plan-menu-root="${menuPlanId}"]`)) setMenuPlanId(null);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuPlanId(null);
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuPlanId]);

  const today = state?.today ?? todayString();
  const defaultDomain = getArchetype(state?.user.archetypeId)?.domainId;

  const grouped = useMemo(() => {
    const result: Record<PlanStatus, Plan[]> = { active: [], paused: [], archived: [] };
    for (const plan of state?.plans ?? []) result[plan.status].push(plan);
    return result;
  }, [state?.plans]);
  const visiblePlans = grouped[statusFilter];
  const activePlanCount = grouped.active.length;

  if (!state) return null;

  async function handleStatusChange(plan: Plan, next: PlanStatus) {
    setMenuPlanId(null);
    try {
      const response = await api.updatePlan(plan.id, { status: next });
      applyState(response.state);
      toast(
        next === "paused"
          ? `「${plan.title}」已暂停，随时可以回来。`
          : next === "archived"
            ? `「${plan.title}」已归档。`
            : `「${plan.title}」已恢复进行。`,
        "default",
      );
    } catch (error) {
      toast(error instanceof Error ? error.message : "状态没有更新成功，请再试一次", "error");
    }
  }

  async function handleDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const response = await api.deletePlan(deleteTarget.id);
      applyState(response.state);
      toast(`「${deleteTarget.title}」已删除。`, "default");
      setDeleteTarget(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : "删除没有成功，请再试一次", "error");
    } finally {
      setDeleting(false);
    }
  }

  const featuredIds = ["morning-awake", "deep-focus", "digital-sunset", "morning-pages", "slow-evening", "home-strength"];
  const displayedTemplates = allTemplates
    ? TEMPLATES
    : featuredIds.map((templateId) => getTemplate(templateId)).filter((item): item is PlanTemplateDef => Boolean(item));

  return (
    <div className="page plans-page">
      <PageHeader
        eyebrow="GROWTH PLANS"
        title="我的计划"
        subtitle="把大目标拆成今天做得到的小事。这里的每一份计划，都是你想靠近的生活。"
        actions={
          <button type="button" className="btn btn--primary btn--lg" onClick={() => openCreate()}>
            <Plus size={18} aria-hidden="true" /> 新建计划
          </button>
        }
      />

      <div className="plans-toolbar">
        <div className="segmented" role="tablist" aria-label="按状态筛选计划">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.id}
              className={`segmented__item ${statusFilter === tab.id ? "is-active" : ""}`}
              onClick={() => {
                setStatusFilter(tab.id);
                setMenuPlanId(null);
              }}
            >
              {tab.label}
              <span className="segmented__count num">{grouped[tab.id].length}</span>
            </button>
          ))}
        </div>
        <span className="plans-toolbar__hint">
          {statusFilter === "active"
            ? activePlanCount > 0
              ? `${activePlanCount} 个计划正在生长`
              : "新的章节，等你落笔"
            : `共 ${visiblePlans.length} 个计划`}
        </span>
      </div>

      {visiblePlans.length === 0 ? (
        <div className="plans-empty-state">
          <div className="plans-empty-state__art" aria-hidden="true">
            <span className="plans-empty-state__sheet plans-empty-state__sheet--back" />
            <span className="plans-empty-state__sheet plans-empty-state__sheet--front">
              <span className="plans-empty-state__sun" />
              <span className="plans-empty-state__line" />
              <span className="plans-empty-state__line plans-empty-state__line--short" />
            </span>
            <span className="plans-empty-state__plus">
              <Plus size={20} />
            </span>
          </div>
          <h2>
            {statusFilter === "active"
              ? "还没有进行中的计划。"
              : statusFilter === "paused"
                ? "没有暂停中的计划。"
                : "归档箱还是空的。"}
          </h2>
          <p>
            {statusFilter === "active"
              ? "从下面的灵感模板挑一个，或者按自己的节奏亲手制定。小一点没关系，重要的是开始。"
              : statusFilter === "paused"
                ? "暂时停下不是放弃。想把某个计划先放一放时，可以在计划菜单里选择「暂停计划」。"
                : "已经结束的旅程，可以在这里被好好收藏。"}
          </p>
          {statusFilter === "active" ? (
            <div className="plans-empty-state__actions">
              <button type="button" className="btn btn--primary" onClick={() => openCreate()}>
                <Plus size={16} aria-hidden="true" /> 制定第一份计划
              </button>
              <button type="button" className="btn btn--secondary" onClick={() => { setAllTemplates(true); templatesRef.current?.scrollIntoView({ behavior: "smooth" }); }}>
                浏览灵感模板 <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn--secondary" onClick={() => setStatusFilter("active")}>
              返回进行中的计划 <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        <div className="plans-grid">
          {visiblePlans.map((plan) => {
            const planStat = state.stats.planStats[plan.id];
            const menuOpen = menuPlanId === plan.id;
            return (
              <PlanCard
                key={plan.id}
                plan={plan}
                planStat={planStat}
                today={today}
                menuOpen={menuOpen}
                onToggleMenu={() => setMenuPlanId(menuOpen ? null : plan.id)}
                onEdit={() => openEdit(plan)}
                onStatusChange={(next) => handleStatusChange(plan, next)}
                onDelete={() => {
                  setMenuPlanId(null);
                  setDeleteTarget(plan);
                }}
              />
            );
          })}
        </div>
      )}

      <section className="plans-templates" id="templates" ref={templatesRef} aria-labelledby="templates-title">
        <div className="plans-templates__head">
          <div>
            <span className="eyebrow">CURATED STARTERS · 灵感模板</span>
            <h2 id="templates-title">不知道从哪开始？先挑一个起点。</h2>
            <p>由 Aike 打磨的 {TEMPLATES.length} 个成长路径。选中后仍可自由改名字、节奏和任务。</p>
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setAllTemplates((value) => !value)}>
            {allTemplates ? "收起，只看精选" : `展开全部 ${TEMPLATES.length} 个`}
          </button>
        </div>

        <div className="template-grid">
          {displayedTemplates.map((tpl) => {
            const domain = getDomain(tpl.domainId);
            const xp = totalTaskXp(tpl.tasks);
            const slot = getTimeSlot(tpl.timeSlot);
            return (
              <article key={tpl.id} className="template-card" data-accent={domain.accent}>
                <div className="template-card__top">
                  <span className="template-card__icon">
                    <DomainIcon domain={tpl.domainId} size={21} />
                  </span>
                  <span className="pill pill--accent">{domain.label}</span>
                  <span className="template-card__days">{scheduleDescription(tpl.daysOfWeek)}</span>
                </div>
                <h3>{tpl.name}</h3>
                <p className="template-card__blurb">{tpl.blurb}</p>
                <div className="template-card__meta">
                  <span>
                    <TimeSlotIcon slot={slot.id} size={13} aria-hidden="true" /> {slot.shortLabel}
                  </span>
                  <span>
                    <CalendarRange size={13} aria-hidden="true" /> {tpl.weeks} 周
                  </span>
                  <span>
                    <Clock size={13} aria-hidden="true" /> 约 {formatMinutes(totalMinutes(tpl.tasks))}
                  </span>
                  <span className="template-card__xp">
                    <Zap size={12} fill="currentColor" aria-hidden="true" /> +{xp} XP / 天
                  </span>
                </div>
                <div className="template-card__tasks" aria-hidden="true">
                  {tpl.tasks.map((task) => (
                    <span key={task.title}>{task.title}</span>
                  ))}
                </div>
                <button type="button" className="btn btn--soft btn--sm template-card__use" onClick={() => openCreate(tpl)}>
                  用这个模板 <ArrowRight size={15} aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <PlanEditorModal
        open={editorOpen}
        onClose={closeEditor}
        plan={editingPlan}
        template={editorTemplate}
        defaultDomain={defaultDomain}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget ? `删除「${deleteTarget.title}」？` : "删除计划？"}
        description="计划会和它的全部打卡记录一起被永久删除。已获得的 XP、连续天数与属性也会相应回退，这个操作无法撤销。如果只是暂时不想做，可以先暂停或归档。"
        confirmLabel="删除计划"
        cancelLabel="先留着"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => { if (!deleting) setDeleteTarget(null); }}
      />
    </div>
  );
}

function PlanCard({
  plan,
  planStat,
  today,
  menuOpen,
  onToggleMenu,
  onEdit,
  onStatusChange,
  onDelete,
}: {
  plan: Plan;
  planStat: import("../types").PlanStat | undefined;
  today: string;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onEdit: () => void;
  onStatusChange: (next: PlanStatus) => void;
  onDelete: () => void;
}) {
  const domain = getDomain(plan.domain);
  const slot = getTimeSlot(resolvePlanTimeSlot(plan));
  const progress = Math.round(Math.min(100, Math.max(0, planStat?.progressPercent ?? 0)));
  const completion = Math.round((planStat?.completionRate ?? 0) * 100);
  const ended = plan.status === "active" && endDateFor(plan.startDate, plan.weeks) < today;
  const activeToday = Boolean(planStat?.isActiveToday) && !ended;
  const allTodayDone = activeToday && (planStat?.todayTotal ?? 0) > 0 && (planStat?.todayDone ?? 0) >= (planStat?.todayTotal ?? 0);

  return (
    <article className={`plan-card plan-card--${plan.status}`} data-accent={domain.accent}>
      <div className="plan-card__banner">
        <span className="plan-card__watermark" aria-hidden="true">
          <DomainIcon domain={plan.domain} size={168} strokeWidth={1.1} />
        </span>
        <div className="plan-card__tags">
          <span className="plan-card__domain">
            <span className="plan-card__domain-icon">
              <DomainIcon domain={plan.domain} size={15} />
            </span>
            {domain.label}计划
          </span>
          <span className="plan-card__slot">
            <TimeSlotIcon slot={slot.id} size={12} /> {slot.shortLabel}
          </span>
          <span className={`plan-status plan-status--${plan.status} ${ended ? "plan-status--ended" : ""}`}>
            <span className="plan-status__dot" />
            {plan.status === "active" ? (ended ? "本周期已收官" : "进行中") : plan.status === "paused" ? "已暂停" : "已归档"}
          </span>
        </div>
        <div className="plan-card__menu-wrap" data-plan-menu-root={plan.id}>
          <button
            type="button"
            className="icon-btn plan-card__menu-btn"
            aria-label={`「${plan.title}」的更多操作`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={onToggleMenu}
          >
            <MoreHorizontal size={20} />
          </button>
          {menuOpen ? (
            <div className="plan-menu" role="menu" aria-label={`「${plan.title}」操作`}>
              <button type="button" role="menuitem" className="plan-menu__item" onClick={onEdit}>
                <Pencil size={15} aria-hidden="true" /> 编辑计划
              </button>
              {plan.status === "active" && (
                <button type="button" role="menuitem" className="plan-menu__item" onClick={() => onStatusChange("paused")}>
                  <Pause size={15} aria-hidden="true" /> 暂停计划
                </button>
              )}
              {plan.status === "paused" && (
                <button type="button" role="menuitem" className="plan-menu__item" onClick={() => onStatusChange("active")}>
                  <Play size={15} aria-hidden="true" /> 恢复进行
                </button>
              )}
              {plan.status === "archived" && (
                <button type="button" role="menuitem" className="plan-menu__item" onClick={() => onStatusChange("active")}>
                  <Play size={15} aria-hidden="true" /> 恢复为进行中
                </button>
              )}
              {plan.status !== "archived" && (
                <button type="button" role="menuitem" className="plan-menu__item" onClick={() => onStatusChange("archived")}>
                  <Layers size={15} aria-hidden="true" /> 归档计划
                </button>
              )}
              <span className="plan-menu__divider" role="separator" />
              <button type="button" role="menuitem" className="plan-menu__item plan-menu__item--danger" onClick={onDelete}>
                <Trash2 size={15} aria-hidden="true" /> 删除计划
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="plan-card__body">
        <h3>
          <Link to={`/app/plans/${plan.id}`}>{plan.title}</Link>
        </h3>
        <p className="plan-card__why">{plan.why || "一步一步，把日子过成想要的样子。"}</p>

        <div className="plan-card__meta">
          <span>
            <CalendarRange size={14} aria-hidden="true" /> {scheduleDescription(plan.daysOfWeek)} · {plan.weeks} 周
          </span>
          <span>
            <ListChecks size={14} aria-hidden="true" /> {plan.tasks.length} 项任务
          </span>
          <span className="plan-card__meta-xp">
            <Zap size={13} fill="currentColor" aria-hidden="true" /> +{totalTaskXp(plan.tasks)} XP / 天
          </span>
        </div>

        <div className="plan-card__week" aria-label={`练习日：${scheduleDescription(plan.daysOfWeek)}`}>
          {orderedWeekdays([0, 1, 2, 3, 4, 5, 6]).map((day) => (
            <span key={day} className={plan.daysOfWeek.includes(day) ? "is-on" : ""} aria-hidden="true">
              {shortWeekday(day)}
            </span>
          ))}
        </div>

        <div className="plan-card__progress">
          <div className="plan-card__progress-head">
            <span>旅程进度</span>
            <strong className="num">{progress}%</strong>
          </div>
          <div className="plan-card__bar" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="plan-card__summary">
          {plan.status === "active" ? (
            ended ? (
              <span className="plan-card__today plan-card__today--rest">
                <Check size={13} strokeWidth={2.8} aria-hidden="true" /> 周期已完成，可回看或延长
              </span>
            ) : activeToday ? (
              <span className={`plan-card__today ${allTodayDone ? "is-done" : ""}`}>
                {allTodayDone ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : <span className="plan-card__today-dot" aria-hidden="true" />}
                {allTodayDone ? "今日已全部完成" : `今日 ${planStat?.todayDone ?? 0} / ${planStat?.todayTotal ?? 0} 已完成`}
              </span>
            ) : (
              <span className="plan-card__today plan-card__today--rest">今天是休息日</span>
            )
          ) : plan.status === "paused" ? (
            <span className="plan-card__today plan-card__today--rest">
              <Pause size={13} aria-hidden="true" /> 暂停中，恢复后继续打卡
            </span>
          ) : (
            <span className="plan-card__today plan-card__today--rest">
              <Layers size={13} aria-hidden="true" /> 已归档，不再出现在今日清单
            </span>
          )}
          <span className="plan-card__completion">
            完成率 <strong className="num">{completion}%</strong>
          </span>
        </div>
      </div>

      <div className="plan-card__foot">
        <Link to={`/app/plans/${plan.id}`} className="plan-card__open">
          查看计划 <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <div className="plan-card__foot-side">
          <span>始于 {formatMonthDay(plan.startDate)}</span>
          <button type="button" className="icon-btn icon-btn--sm" aria-label={`编辑「${plan.title}」`} onClick={onEdit}>
            <Pencil size={15} />
          </button>
        </div>
      </div>
    </article>
  );
}
