import { useEffect, useState, type CSSProperties } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CalendarRange,
  Check,
  Clock,
  Info,
  LogOut,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { Logo } from "../components/Logo";
import { BootScreen } from "../components/BootScreen";
import { AuraEmblem } from "../components/AuraEmblem";
import { AuraIcon, DomainIcon, TimeSlotIcon } from "../components/Icons";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import {
  ARCHETYPES,
  getArchetype,
  getDomain,
  getTimeSlot,
  templatesForArchetype,
  totalMinutes,
  totalTaskXp,
} from "../lib/catalog";
import { scheduleDescription, todayString } from "../lib/date";
import type { AppState } from "../types";

const STEP_LABELS = ["选择角色", "设定起点", "准备就绪"];

function compactSchedule(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return "每天";
  if (sorted.length === 5 && [1, 2, 3, 4, 5].every((day) => sorted.includes(day))) return "工作日";
  if (sorted.length === 6 && [1, 2, 3, 4, 5, 6].every((day) => sorted.includes(day))) return "周一至周六";
  if (sorted.length === 2 && sorted.includes(0) && sorted.includes(6)) return "周末";
  return scheduleDescription(days);
}

export default function OnboardingPage() {
  const { state, status, bootError, applyState, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const locState = location.state as { preferredRole?: string } | null;

  const initialRoleId = (() => {
    const fromQuery = getArchetype(searchParams.get("role"));
    if (fromQuery) return fromQuery.id;
    const preferred = getArchetype(locState?.preferredRole);
    if (preferred) return preferred.id;
    const existing = getArchetype(state?.user.archetypeId);
    return existing?.id ?? null;
  })();

  const [step, setStep] = useState(0);
  const [archetypeId, setArchetypeId] = useState<string | null>(initialRoleId);
  const [selectedTemplates, setSelectedTemplates] = useState<string[]>(() => {
    const first = initialRoleId ? templatesForArchetype(initialRoleId)[0] : null;
    return first ? [first.id] : [];
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [step]);

  if (status === "loading") return <BootScreen label="正在准备你的角色…" />;
  if (status === "error") return <BootScreen label={bootError ?? "连接失败，请刷新页面重试"} />;
  if (!state) return <Navigate to="/login" replace />;
  if (state.user.onboardingComplete && step !== 2) return <Navigate to="/app" replace />;

  const selectedRole = getArchetype(archetypeId);
  const recommended = archetypeId ? templatesForArchetype(archetypeId) : [];
  const selectedPlanDefs = recommended.filter((tpl) => selectedTemplates.includes(tpl.id));

  function handleSelectRole(roleId: string) {
    setArchetypeId(roleId);
    setError("");
    const first = templatesForArchetype(roleId)[0];
    setSelectedTemplates(first ? [first.id] : []);
  }

  function toggleTemplate(templateId: string) {
    setError("");
    setSelectedTemplates((current) =>
      current.includes(templateId) ? current.filter((id) => id !== templateId) : [...current, templateId],
    );
  }

  async function handleFinish() {
    if (!state || !selectedRole || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      let latestState: AppState | null = null;
      const existingSignatures = new Set(
        state.plans.map((plan) => `${plan.title}|${plan.domain}|${plan.why}`),
      );

      for (const tpl of selectedPlanDefs) {
        const signature = `${tpl.name}|${tpl.domainId}|${tpl.why}`;
        if (existingSignatures.has(signature)) continue;
        const response = await api.createPlan({
          title: tpl.name,
          domain: tpl.domainId,
          why: tpl.why,
          startDate: todayString(),
          weeks: tpl.weeks,
          daysOfWeek: tpl.daysOfWeek,
          timeSlot: tpl.timeSlot,
          tasks: tpl.tasks.map((task) => ({ title: task.title, minutes: task.minutes })),
        });
        latestState = response.state;
      }

      const profileResponse = await api.updateMe({
        archetypeId: selectedRole.id,
        onboardingComplete: true,
      });
      // profileResponse is built after the starter plans exist, so it is the
      // freshest complete state and carries onboardingComplete: true.
      void latestState;
      applyState(profileResponse.state);
      setStep(2);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "创建起点时出了点小状况，请再试一次");
      try {
        await refresh();
      } catch {
        // keep the error visible
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      await logout();
    } finally {
      window.location.assign("/");
    }
  }

  return (
    <div className="welcome" data-accent={selectedRole ? getDomain(selectedRole.domainId).accent : "moss"}>
      <div className="welcome__ambient" aria-hidden="true">
        <span className="welcome__glow welcome__glow--a" />
        <span className="welcome__glow welcome__glow--b" />
      </div>
      <header className="welcome__header">
        <Logo />
        <ol className="welcome-steps" aria-label="开启成长进度">
          {STEP_LABELS.map((label, index) => (
            <li
              key={label}
              className={`${index === step ? "is-current" : ""} ${index < step ? "is-done" : ""}`}
              aria-current={index === step ? "step" : undefined}
            >
              <span className="welcome-steps__dot">{index < step ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
              <span className="welcome-steps__label">{label}</span>
            </li>
          ))}
        </ol>
        <button type="button" className="welcome-logout" onClick={handleLogout}>
          <LogOut size={15} aria-hidden="true" /> <span>退出</span>
        </button>
      </header>

      <main className="welcome__main">
        {step === 0 && (
          <section className="welcome-step" aria-labelledby="welcome-role-title">
            <div className="welcome-heading">
              <span className="eyebrow">STEP 01 · CHOOSE YOUR ARCHETYPE</span>
              <h1 id="welcome-role-title">
                {state.user.name}，你想先成为谁？
              </h1>
              <p>不用急着定义一生。选一个此刻最想靠近的角色，它会陪你开始第一段旅程。</p>
            </div>

            <div className="welcome-roles" role="radiogroup" aria-label="选择角色原型">
              {ARCHETYPES.map((role) => {
                const selected = role.id === archetypeId;
                const domain = getDomain(role.domainId);
                return (
                  <button
                    key={role.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`welcome-role ${selected ? "is-selected" : ""}`}
                    style={{ "--role-color": role.color, "--accent": role.color } as CSSProperties}
                    onClick={() => handleSelectRole(role.id)}
                  >
                    <span className="welcome-role__top">
                      <span className="welcome-role__glyph">
                        <AuraIcon glyph={role.glyph} size={24} strokeWidth={1.65} />
                      </span>
                      <span className="welcome-role__radio" aria-hidden="true">
                        {selected ? <Check size={14} strokeWidth={3} /> : null}
                      </span>
                    </span>
                    <span className="welcome-role__en">{role.en}</span>
                    <strong className="welcome-role__name">{role.name}</strong>
                    <span className="welcome-role__tagline">{role.tagline}</span>
                    <span className="welcome-role__domain">
                      <DomainIcon domain={role.domainId} size={13} /> {domain.label}方向
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="welcome-note">
              <Info size={15} aria-hidden="true" />
              角色没有高下之分，之后在「我的」里随时可以更换。
            </p>
          </section>
        )}

        {step === 1 && selectedRole && (
          <section className="welcome-step" aria-labelledby="welcome-plan-title">
            <div className="welcome-heading">
              <span className="eyebrow">STEP 02 · PICK A STARTING RHYTHM</span>
              <h1 id="welcome-plan-title">给「{selectedRole.name}」，选一个起点。</h1>
              <p>
                这些是为{getDomain(selectedRole.domainId).label}方向准备的推荐计划。可以多选，也可以先不选——
                之后随时都能修改，或从空白开始自己制定。
              </p>
            </div>

            <div className="welcome-templates" role="group" aria-label="推荐起始计划">
              {recommended.map((tpl) => {
                const selected = selectedTemplates.includes(tpl.id);
                const accent = getDomain(tpl.domainId).accent;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    aria-pressed={selected}
                    className={`welcome-template ${selected ? "is-selected" : ""}`}
                    data-accent={accent}
                    onClick={() => toggleTemplate(tpl.id)}
                  >
                    <div className="welcome-template__top">
                      <span className="welcome-template__icon">
                        <DomainIcon domain={tpl.domainId} size={21} />
                      </span>
                      <span className="pill pill--accent">{getDomain(tpl.domainId).label}</span>
                      <span className="pill pill--soft welcome-template__slot">
                        <TimeSlotIcon slot={tpl.timeSlot} size={12} /> {getTimeSlot(tpl.timeSlot).shortLabel}
                      </span>
                      <span className="welcome-template__check" aria-hidden="true">
                        {selected ? <Check size={15} strokeWidth={3} /> : null}
                      </span>
                    </div>
                    <h3>{tpl.name}</h3>
                    <p className="welcome-template__blurb">{tpl.blurb}</p>
                    <div className="welcome-template__meta">
                      <span>
                        <CalendarRange size={14} /> {compactSchedule(tpl.daysOfWeek)} · {tpl.weeks} 周
                      </span>
                      <span>
                        <Clock size={14} /> 约 {totalMinutes(tpl.tasks)} 分钟 / 天
                      </span>
                      <span className="welcome-template__xp">
                        <Zap size={14} fill="currentColor" /> +{totalTaskXp(tpl.tasks)} XP / 天
                      </span>
                    </div>
                    <ul className="welcome-template__tasks">
                      {tpl.tasks.map((task) => (
                        <li key={task.title}>
                          <span className="welcome-template__bullet" aria-hidden="true" />
                          <span>{task.title}</span>
                          <small>{task.minutes} 分钟</small>
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>

            <div className="welcome-skip-row">
              <button
                type="button"
                className={`welcome-skip ${selectedTemplates.length === 0 ? "is-selected" : ""}`}
                onClick={() => {
                  setSelectedTemplates([]);
                  setError("");
                }}
              >
                <span className="welcome-skip__radio" aria-hidden="true">
                  {selectedTemplates.length === 0 ? <Check size={13} strokeWidth={3} /> : null}
                </span>
                先不选，我想进入后自己制定
              </button>
              <span className="welcome-skip-row__hint">
                已选 {selectedTemplates.length} 个起点
              </span>
            </div>

            {error && (
              <div className="welcome-error" role="alert">
                <TriangleAlert size={16} />
                <span>{error}</span>
              </div>
            )}
          </section>
        )}

        {step === 2 && selectedRole && (
          <section className="welcome-ready" aria-labelledby="welcome-ready-title">
            <div className="welcome-ready__stage">
              <div className="welcome-ready__rays" aria-hidden="true" />
              <AuraEmblem
                archetypeId={selectedRole.id}
                level={1}
                size={252}
                variant="light"
                className="aura--pulse"
              />
            </div>
            <span className="eyebrow">READY TO BEGIN · 你的角色已就位</span>
            <h1 id="welcome-ready-title">
              {state.user.name}，<br />
              欢迎成为「{selectedRole.name}」。
            </h1>
            <p className="welcome-ready__quote">「{selectedRole.quote}」</p>
            <p className="welcome-ready__desc">
              每一次打卡，都会变成角色的经验、五维的成长和连续的天数。
              不用急，从今天最小的一步开始就好。
            </p>
            <div className="welcome-ready__plans">
              {selectedPlanDefs.length > 0 ? (
                <>
                  <span className="welcome-ready__plans-label">你的起点</span>
                  {selectedPlanDefs.map((tpl) => (
                    <span key={tpl.id} className="welcome-ready__plan">
                      <DomainIcon domain={tpl.domainId} size={14} /> {tpl.name}
                    </span>
                  ))}
                </>
              ) : (
                <span className="welcome-ready__plan">
                  <Sparkles size={14} /> 从第一份亲手制定的计划开始
                </span>
              )}
            </div>
            <div className="welcome-ready__note">
              <ShieldCheck size={15} aria-hidden="true" /> 你的计划与记录只属于这个账号
            </div>
          </section>
        )}
      </main>

      <footer className="welcome__footer">
        {step === 0 && (
          <button
            type="button"
            className="btn btn--primary btn--lg welcome-next"
            disabled={!archetypeId}
            onClick={() => setStep(1)}
          >
            继续，安排起点
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        )}
        {step === 1 && (
          <>
            <button type="button" className="btn btn--ghost btn--lg welcome-back" onClick={() => setStep(0)} disabled={submitting}>
              <ArrowLeft size={17} aria-hidden="true" /> 上一步
            </button>
            <button type="button" className="btn btn--primary btn--lg welcome-next" onClick={handleFinish} disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  正在布置你的起点…
                </>
              ) : (
                <>
                  {selectedTemplates.length > 0 ? `就用这 ${selectedTemplates.length} 个起点，开始成长` : "先不选，直接开始"}
                  <ArrowRight size={18} aria-hidden="true" />
                </>
              )}
            </button>
          </>
        )}
        {step === 2 && (
          <button
            type="button"
            className="btn btn--primary btn--lg welcome-next"
            onClick={() => {
              navigate("/app", { replace: true });
            }}
          >
            进入我的 Aike
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        )}
      </footer>
    </div>
  );
}
