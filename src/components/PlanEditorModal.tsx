import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  LoaderCircle,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  TriangleAlert,
  X,
  Zap,
} from "lucide-react";
import { Modal } from "./Modal";
import { DomainIcon, TimeSlotIcon } from "./Icons";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { api, ApiError } from "../lib/api";
import {
  DOMAINS,
  TIME_SLOTS,
  formatMinutes,
  getDomain,
  getTimeSlot,
  resolvePlanTimeSlot,
  taskXp,
  totalMinutes,
  totalTaskXp,
} from "../lib/catalog";
import {
  addDays,
  formatMonthDay,
  isValidDateString,
  scheduleDescription,
  shortWeekday,
  todayString,
} from "../lib/date";
import type { DomainId, Plan, PlanInput, PlanTemplateDef, TimeSlotId } from "../types";

interface PlanEditorModalProps {
  open: boolean;
  onClose: () => void;
  plan?: Plan | null;
  template?: PlanTemplateDef | null;
  defaultDomain?: DomainId;
}

interface TaskDraft {
  key: string;
  title: string;
  minutes: number;
}

const STEP_META = [
  { short: "方向", label: "方向与名字" },
  { short: "节奏", label: "节奏安排" },
  { short: "任务", label: "每日任务" },
];

const WEEKDAY_OPTIONS = [1, 2, 3, 4, 5, 6, 0];
const WEEK_PRESETS = [2, 4, 6, 8, 12];
const DAY_PRESETS = [
  { label: "工作日", days: [1, 2, 3, 4, 5] },
  { label: "每天", days: [0, 1, 2, 3, 4, 5, 6] },
  { label: "一 / 三 / 五", days: [1, 3, 5] },
  { label: "周末", days: [0, 6] },
];

function endDateLabel(startDate: string, weeks: number): string {
  if (!isValidDateString(startDate)) return "";
  const end = addDays(startDate, Math.max(1, weeks) * 7 - 1);
  return `${formatMonthDay(startDate)} – ${formatMonthDay(end)}`;
}

export function PlanEditorModal({
  open,
  onClose,
  plan = null,
  template = null,
  defaultDomain,
}: PlanEditorModalProps) {
  const { state, applyState } = useAuth();
  const { toast } = useToast();
  const isEdit = Boolean(plan);
  const today = todayString();

  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState<DomainId>("fitness");
  const [why, setWhy] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [weeks, setWeeks] = useState(4);
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [timeSlot, setTimeSlot] = useState<TimeSlotId>("morning");
  const [tasks, setTasks] = useState<TaskDraft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [prefillLabel, setPrefillLabel] = useState<string | null>(null);
  const nextKey = useRef(1);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setErrors({});
    setServerError("");
    setSubmitting(false);
    nextKey.current = 1;

    if (plan) {
      setTitle(plan.title);
      setDomain(plan.domain);
      setWhy(plan.why);
      setStartDate(plan.startDate);
      setWeeks(plan.weeks);
      setDays([...plan.daysOfWeek]);
      setTimeSlot(resolvePlanTimeSlot(plan));
      setTasks(plan.tasks.map((task) => ({ key: task.id, title: task.title, minutes: task.minutes })));
      setPrefillLabel(null);
    } else if (template) {
      setTitle(template.name);
      setDomain(template.domainId);
      setWhy(template.why);
      setStartDate(today);
      setWeeks(template.weeks);
      setDays([...template.daysOfWeek]);
      setTimeSlot(template.timeSlot ?? getDomain(template.domainId).defaultTimeSlot);
      setTasks(template.tasks.map((task, index) => ({ key: `tpl-${index}`, title: task.title, minutes: task.minutes })));
      setPrefillLabel(`已载入模板 · ${template.name}`);
    } else {
      setTitle("");
      const initialDomain = defaultDomain ?? "fitness";
      setDomain(initialDomain);
      setWhy("");
      setStartDate(today);
      setWeeks(4);
      setDays([1, 2, 3, 4, 5]);
      setTimeSlot(getDomain(initialDomain).defaultTimeSlot);
      setTasks([{ key: "blank-0", title: "", minutes: 15 }]);
      setPrefillLabel(null);
    }
    // The form is re-initialized only when the dialog opens or the source changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan?.id, template?.id, defaultDomain]);

  useEffect(() => {
    if (!open) return undefined;
    const timer = window.setTimeout(() => {
      if (bodyRef.current) bodyRef.current.scrollTop = 0;
      const firstInput = bodyRef.current?.querySelector<HTMLElement>("[data-step-focus]");
      if (firstInput) firstInput.focus({ preventScroll: true });
    }, 70);
    return () => window.clearTimeout(timer);
  }, [open, step]);

  function requestClose() {
    if (submitting) return;
    onClose();
  }

  function clearError(key: string) {
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }));
    if (serverError) setServerError("");
  }

  function selectDomain(next: DomainId) {
    setDomain(next);
    setTimeSlot(getDomain(next).defaultTimeSlot);
    clearError("domain");
  }

  function toggleDay(day: number) {
    setErrors((prev) => ({ ...prev, days: "" }));
    setDays((current) =>
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day],
    );
  }

  function changeWeeks(next: number) {
    const safe = Number.isFinite(next) ? Math.min(52, Math.max(1, Math.round(next))) : 1;
    setWeeks(safe);
    clearError("weeks");
  }

  function updateTask(key: string, patch: Partial<Pick<TaskDraft, "title" | "minutes">>) {
    setTasks((current) => current.map((task) => (task.key === key ? { ...task, ...patch } : task)));
    setErrors((prev) => {
      const next = { ...prev };
      for (const errorKey of Object.keys(next)) {
        if (errorKey.startsWith("task-") || errorKey.startsWith("minutes-")) next[errorKey] = "";
      }
      return next;
    });
    setServerError("");
  }

  function addTask() {
    if (tasks.length >= 8) return;
    const key = `new-${nextKey.current}`;
    nextKey.current += 1;
    setTasks((current) => [...current, { key, title: "", minutes: 15 }]);
  }

  function removeTask(key: string) {
    if (tasks.length <= 1) return;
    setTasks((current) => current.filter((task) => task.key !== key));
    setErrors({});
  }

  function validateStep(target: number): boolean {
    const next: Record<string, string> = {};
    if (target === 0) {
      if (!title.trim()) next.title = "给这份计划起个名字吧";
      else if (title.trim().length > 30) next.title = "计划名称最多 30 个字";
      if (why.trim().length > 80) next.why = "这段话最多 80 个字";
    }
    if (target === 1) {
      if (days.length === 0) next.days = "至少选择一个练习日";
      if (!TIME_SLOTS.some((slot) => slot.id === timeSlot)) next.timeSlot = "请选择一个有效的时间段";
      if (!Number.isInteger(weeks) || weeks < 1 || weeks > 52) next.weeks = "周期需要在 1–52 周之间";
      if (!isValidDateString(startDate)) next.startDate = "请选择一个开始日期";
      else if (!isEdit && startDate < today) next.startDate = "开始日期不能早于今天";
    }
    if (target === 2) {
      if (tasks.length === 0) next.tasks = "至少添加一项每日任务";
      tasks.forEach((task, index) => {
        if (!task.title.trim()) next[`task-${index}`] = "给这项任务起个名字";
        else if (task.title.trim().length > 24) next[`task-${index}`] = "任务名称最多 24 个字";
        if (!Number.isFinite(task.minutes) || task.minutes < 1 || task.minutes > 180) {
          next[`minutes-${index}`] = "时长需要在 1–180 分钟之间";
        }
      });
    }
    setErrors(next);
    setServerError("");
    return Object.values(next).every((value) => !value);
  }

  function goNext() {
    if (!validateStep(step)) return;
    if (step < 2) setStep(step + 1);
    else void handleSubmit();
  }

  function goBack() {
    setErrors({});
    setServerError("");
    setStep((current) => Math.max(0, current - 1));
  }

  async function handleSubmit() {
    if (submitting) return;
    if (!validateStep(2)) return;
    const payload: PlanInput = {
      title: title.trim(),
      domain,
      why: why.trim(),
      startDate,
      weeks,
      daysOfWeek: [...days].sort((a, b) => a - b),
      timeSlot,
      tasks: tasks.map((task) => ({
        title: task.title.trim(),
        minutes: Math.min(180, Math.max(1, Math.round(task.minutes))),
      })),
    };
    setSubmitting(true);
    setServerError("");
    try {
      if (isEdit && plan) {
        const response = await api.updatePlan(plan.id, payload);
        applyState(response.state);
        toast("计划已经更新，新的节奏从现在开始。", "default");
      } else {
        if (state && state.plans.length >= 30) {
          setServerError("最多可以保留 30 个计划，先归档或删除一些旧计划吧。");
          setSubmitting(false);
          return;
        }
        const response = await api.createPlan(payload);
        applyState(response.state);
        toast("计划已创建，从今天开始积累吧。", "default");
      }
      setSubmitting(false);
      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
        if (error.fields) setErrors((prev) => ({ ...prev, ...error.fields }));
      } else {
        setServerError("保存计划时出了点小状况，请再试一次。");
      }
      setSubmitting(false);
    }
  }

  const domainDef = getDomain(domain);
  const daysXp = totalTaskXp(tasks);
  const dailyMinutes = totalMinutes(tasks);
  const previewValid = isValidDateString(startDate);
  const previewEnd = previewValid ? endDateLabel(startDate, weeks) : "";
  const stepTitle = step === 0
    ? "先给这份计划一个方向。"
    : step === 1
      ? "给坚持，留一个舒服的节奏。"
      : "把每一天，拆成做得到的小事。";
  const stepLead = step === 0
    ? "选一个最贴近的领域，再为它取一个让你想开始的章节名。"
    : step === 1
      ? "不用一开始就很猛。先把它放进一天里合适的位置，再选你愿意留出时间的日子。"
      : "像搭积木一样，把计划拆成可以勾选的小动作。每完成一项，都会变成角色经验。";

  const hasTaskError = Object.keys(errors).some((key) => key.startsWith("task-") || key.startsWith("minutes-"));
  const slotDef = getTimeSlot(timeSlot);

  return (
    <Modal open={open} onClose={requestClose} className="modal-panel--full-mobile modal-panel--surface plan-editor" labelledBy="plan-editor-title">
      <div className="plan-editor__head">
        <div className="plan-editor__heading">
          <span className="eyebrow">{isEdit ? "EDIT PLAN" : "PLAN BUILDER"} · {isEdit ? "调整你的节奏" : "把想法变成日常"}</span>
          <h2 id="plan-editor-title">{isEdit ? "编辑计划" : "制定一份新的成长计划"}</h2>
        </div>
        <button type="button" className="icon-btn icon-btn--bordered plan-editor__close" aria-label="关闭计划编辑器" onClick={requestClose} disabled={submitting}>
          <X size={19} />
        </button>
      </div>

      <ol className="plan-editor__steps" aria-label="计划编辑步骤">
        {STEP_META.map((item, index) => (
          <li key={item.label} className={`${index === step ? "is-current" : ""} ${index < step ? "is-done" : ""}`} aria-current={index === step ? "step" : undefined}>
            <span className="plan-editor__step-dot">{index < step ? <Check size={12} strokeWidth={3} /> : index + 1}</span>
            <span className="plan-editor__step-label">{item.label}</span>
          </li>
        ))}
      </ol>

      <div className="plan-editor__body" ref={bodyRef}>
        {prefillLabel && step === 0 ? (
          <div className="plan-editor__prefill">
            <Sparkles size={15} aria-hidden="true" /> {prefillLabel}，可以继续微调每个细节。
          </div>
        ) : null}

        <div className="plan-editor__intro">
          <span className="eyebrow">STEP {String(step + 1).padStart(2, "0")} · {STEP_META[step].label}</span>
          <h3>{stepTitle}</h3>
          <p>{stepLead}</p>
        </div>

        {step === 0 && (
          <div className="plan-form">
            <fieldset className="plan-fieldset">
              <legend className="plan-fieldset__legend">
                <span>选择领域</span>
                <small>它会决定计划积累哪一项属性</small>
              </legend>
              <div className="domain-picker" role="radiogroup" aria-label="计划领域">
                {DOMAINS.map((item) => {
                  const selected = item.id === domain;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`domain-option ${selected ? "is-selected" : ""}`}
                      data-accent={item.accent}
                      onClick={() => selectDomain(item.id)}
                    >
                      <span className="domain-option__icon">
                        <DomainIcon domain={item.id} size={20} />
                      </span>
                      <span className="domain-option__text">
                        <strong>{item.label}</strong>
                        <small>{item.tagline.split(" · ")[0]}</small>
                      </span>
                      <span className="domain-option__check" aria-hidden="true">
                        {selected ? <Check size={12} strokeWidth={3} /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="field">
              <div className="field__head">
                <label className="field__label" htmlFor="plan-title">计划名称</label>
                <span className={`field__hint ${title.length > 28 ? "is-near-limit" : ""}`}>{title.length} / 30</span>
              </div>
              <input
                id="plan-title"
                type="text"
                className={`input ${errors.title ? "input--error" : ""}`}
                placeholder="例如：晨间觉醒、深度专注 45 分钟"
                value={title}
                maxLength={30}
                onChange={(event) => {
                  setTitle(event.target.value);
                  clearError("title");
                }}
                data-step-focus
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "plan-title-error" : undefined}
              />
              {errors.title ? <span id="plan-title-error" className="field__error"><TriangleAlert size={13} /> {errors.title}</span> : null}
            </div>

            <div className="field">
              <div className="field__head">
                <label className="field__label" htmlFor="plan-why">为什么想开始？</label>
                <span className="field__hint">可选 · 写给未来的自己</span>
              </div>
              <textarea
                id="plan-why"
                className={`input ${errors.why ? "input--error" : ""}`}
                rows={3}
                maxLength={80}
                placeholder="比如：用一次主动的舒展，开启不慌不忙的一天。"
                value={why}
                onChange={(event) => {
                  setWhy(event.target.value);
                  clearError("why");
                }}
              />
              {errors.why ? <span className="field__error"><TriangleAlert size={13} /> {errors.why}</span> : null}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="plan-form">
            <fieldset className="plan-fieldset">
              <legend className="plan-fieldset__legend">
                <span>安排在一天中的哪个时段？</span>
                <small>{slotDef.label} · {slotDef.time}</small>
              </legend>
              <div className="slot-picker" role="radiogroup" aria-label="计划时段">
                {TIME_SLOTS.map((slot) => {
                  const selected = slot.id === timeSlot;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`${slot.label}，${slot.time}`}
                      className={`slot-option ${selected ? "is-selected" : ""}`}
                      onClick={() => {
                        setTimeSlot(slot.id);
                        clearError("timeSlot");
                      }}
                      data-step-focus={selected ? true : undefined}
                    >
                      <TimeSlotIcon slot={slot.id} size={18} />
                      <span className="slot-option__copy">
                        <strong>{slot.shortLabel}</strong>
                        <small className="num">{slot.time}</small>
                      </span>
                      <span className="slot-option__check" aria-hidden="true">
                        {selected ? <Check size={11} strokeWidth={3} /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
              {errors.timeSlot ? (
                <span className="field__error"><TriangleAlert size={13} /> {errors.timeSlot}</span>
              ) : (
                <p className="slot-picker__hint">{slotDef.hint}</p>
              )}
            </fieldset>

            <fieldset className="plan-fieldset">
              <legend className="plan-fieldset__legend">
                <span>练习日</span>
                <small>{days.length > 0 ? `每周 ${days.length} 天 · ${scheduleDescription(days)}` : "至少选择一天"}</small>
              </legend>
              <div className="day-picker" role="group" aria-label="每周练习日">
                {WEEKDAY_OPTIONS.map((day) => {
                  const selected = days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      className={`day-picker__day ${selected ? "is-selected" : ""}`}
                      aria-pressed={selected}
                      aria-label={`周${shortWeekday(day)}`}
                      onClick={() => toggleDay(day)}
                    >
                      {shortWeekday(day)}
                    </button>
                  );
                })}
              </div>
              {errors.days ? <span className="field__error"><TriangleAlert size={13} /> {errors.days}</span> : null}
              <div className="quick-pills" aria-label="练习日快捷选择">
                {DAY_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className={`quick-pill ${days.length === preset.days.length && preset.days.every((d) => days.includes(d)) ? "is-active" : ""}`}
                    onClick={() => {
                      setDays([...preset.days]);
                      clearError("days");
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="plan-form__row">
              <div className="field">
                <div className="field__head">
                  <label className="field__label" htmlFor="plan-weeks">持续周期</label>
                  <span className="field__hint">1–52 周</span>
                </div>
                <div className="weeks-control">
                  <button type="button" className="stepper-btn" aria-label="减少一周" onClick={() => changeWeeks(weeks - 1)}>
                    <Minus size={16} />
                  </button>
                  <div className="weeks-control__input">
                    <input
                      id="plan-weeks"
                      type="number"
                      min={1}
                      max={52}
                      inputMode="numeric"
                      value={weeks}
                      onChange={(event) => changeWeeks(Number(event.target.value))}
                      aria-invalid={Boolean(errors.weeks)}
                    />
                    <span>周</span>
                  </div>
                  <button type="button" className="stepper-btn" aria-label="增加一周" onClick={() => changeWeeks(weeks + 1)}>
                    <Plus size={16} />
                  </button>
                </div>
                {errors.weeks ? <span className="field__error"><TriangleAlert size={13} /> {errors.weeks}</span> : null}
              </div>

              <div className="field">
                <div className="field__head">
                  <label className="field__label" htmlFor="plan-start">开始日期</label>
                  <span className="field__hint">{isEdit ? "可调整" : "今天或之后"}</span>
                </div>
                <input
                  id="plan-start"
                  type="date"
                  className={`input plan-date-input ${errors.startDate ? "input--error" : ""}`}
                  value={startDate}
                  min={isEdit ? undefined : today}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    clearError("startDate");
                  }}
                  aria-invalid={Boolean(errors.startDate)}
                />
                {errors.startDate ? <span className="field__error"><TriangleAlert size={13} /> {errors.startDate}</span> : null}
              </div>
            </div>

            <div className="quick-pills quick-pills--weeks" aria-label="周期快捷选择">
              {WEEK_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`quick-pill ${weeks === preset ? "is-active" : ""}`}
                  onClick={() => changeWeeks(preset)}
                >
                  {preset} 周
                </button>
              ))}
              <button
                type="button"
                className={`quick-pill ${startDate === today ? "is-active" : ""}`}
                onClick={() => { setStartDate(today); clearError("startDate"); }}
              >
                从今天开始
              </button>
            </div>

            <div className="plan-preview-strip" data-accent={domainDef.accent}>
              <span className="plan-preview-strip__icon">
                <DomainIcon domain={domain} size={19} />
              </span>
              <div>
                <strong>{title.trim() || "未命名计划"}</strong>
                <span>
                  {days.length > 0 ? scheduleDescription(days) : "尚未选择练习日"} · {slotDef.shortLabel} · 共 {weeks} 周
                  {previewEnd ? ` · ${previewEnd}` : ""}
                </span>
              </div>
              <span className="pill pill--accent">{domainDef.label}</span>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="plan-form">
            <div className="plan-tip">
              <Zap size={16} aria-hidden="true" />
              <p>
                按预计投入时长计算 XP：10 分钟 <b>+10</b>，20 分钟 <b>+15</b>，40 分钟 <b>+20</b>，60 分钟及以上 <b>+25</b>。
              </p>
            </div>

            {prefillLabel || title.trim() ? (
              <div className="plan-preview-strip" data-accent={domainDef.accent}>
                <span className="plan-preview-strip__icon">
                  <DomainIcon domain={domain} size={19} />
                </span>
                <div>
                  <strong>{title.trim() || "未命名计划"}</strong>
                  <span>
                    {scheduleDescription(days)} · {slotDef.shortLabel} · 共 {weeks} 周 · {domainDef.label}方向
                  </span>
                </div>
                <span className="pill pill--accent">{domainDef.label}</span>
              </div>
            ) : null}

            <div className="task-editor">
              <div className="task-editor__head">
                <span className="field__label">每天要完成的小事</span>
                <span className="field__hint">{tasks.length} / 8 项</span>
              </div>
              <div className="task-editor__list">
                {tasks.map((task, index) => {
                  const titleError = errors[`task-${index}`];
                  const minutesError = errors[`minutes-${index}`];
                  const xp = taskXp(Number.isFinite(task.minutes) ? task.minutes : 0);
                  return (
                    <div key={task.key} className={`task-edit ${titleError || minutesError ? "has-error" : ""}`}>
                      <span className="task-edit__index num">{String(index + 1).padStart(2, "0")}</span>
                      <div className="task-edit__main">
                        <input
                          type="text"
                          className={`task-edit__title ${titleError ? "input--error" : ""}`}
                          placeholder={index === 0 ? "例如：无干扰深度学习" : "再加一件做得到的小事"}
                          value={task.title}
                          maxLength={24}
                          onChange={(event) => updateTask(task.key, { title: event.target.value })}
                          data-step-focus={index === 0 ? true : undefined}
                          aria-label={`任务 ${index + 1} 名称`}
                          aria-invalid={Boolean(titleError)}
                        />
                        {titleError ? <span className="task-edit__error">{titleError}</span> : null}
                      </div>
                      <div className="task-edit__side">
                        <label className="task-edit__minutes">
                          <Clock size={14} aria-hidden="true" />
                          <input
                            type="number"
                            min={1}
                            max={180}
                            inputMode="numeric"
                            value={Number.isFinite(task.minutes) ? task.minutes : ""}
                            onChange={(event) => updateTask(task.key, { minutes: Number(event.target.value) })}
                            aria-label={`任务 ${index + 1} 预计分钟数`}
                            aria-invalid={Boolean(minutesError)}
                          />
                          <span>分钟</span>
                        </label>
                        <span className="task-edit__xp num">
                          <Zap size={12} fill="currentColor" aria-hidden="true" /> +{xp} XP
                        </span>
                        <button
                          type="button"
                          className="icon-btn icon-btn--sm task-edit__remove"
                          aria-label={`移除任务 ${index + 1}`}
                          onClick={() => removeTask(task.key)}
                          disabled={tasks.length <= 1}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                      {minutesError ? <span className="task-edit__error task-edit__error--minutes">{minutesError}</span> : null}
                    </div>
                  );
                })}
              </div>
              <button type="button" className="task-editor__add" onClick={addTask} disabled={tasks.length >= 8}>
                <Plus size={16} aria-hidden="true" /> 再加一项
                {tasks.length >= 8 ? <small>已到达 8 项上限</small> : null}
              </button>
            </div>

            <div className="task-totals">
              <div>
                <span>每天预计投入</span>
                <strong>{formatMinutes(Math.round(dailyMinutes) || 0)}</strong>
              </div>
              <div>
                <span>每个练习日可得</span>
                <strong className="task-totals__xp"><Zap size={14} fill="currentColor" aria-hidden="true" /> +{daysXp} XP</strong>
              </div>
              <div>
                <span>每周最多可得</span>
                <strong>+{daysXp * Math.max(days.length, 1)} XP</strong>
              </div>
            </div>
          </div>
        )}

        {serverError || (hasTaskError && errors.tasks) ? (
          <div className="plan-editor__error" role="alert">
            <TriangleAlert size={15} />
            <span>{serverError || errors.tasks}</span>
          </div>
        ) : null}
      </div>

      <div className="plan-editor__foot">
        {step > 0 ? (
          <button type="button" className="btn btn--ghost plan-editor__back" onClick={goBack} disabled={submitting}>
            <ArrowLeft size={17} aria-hidden="true" /> 上一步
          </button>
        ) : (
          <span className="plan-editor__foot-hint">不用完美，先开始。</span>
        )}
        <button
          type="button"
          className="btn btn--primary btn--lg plan-editor__next"
          onClick={goNext}
          disabled={submitting}
        >
          {submitting ? (
            <>
              <LoaderCircle size={18} className="btn__spinner" aria-hidden="true" /> 正在保存…
            </>
          ) : step < 2 ? (
            <>
              下一步 <ArrowRight size={18} aria-hidden="true" />
            </>
          ) : (
            <>
              {isEdit ? "保存修改" : "创建计划"} <Check size={18} aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </Modal>
  );
}
