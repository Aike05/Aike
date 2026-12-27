import { useState, type CSSProperties, type FormEvent } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  LoaderCircle,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { PageHeader } from "../components/AppShell";
import { AuraEmblem } from "../components/AuraEmblem";
import { AuraIcon } from "../components/Icons";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { api, ApiError } from "../lib/api";
import {
  ARCHETYPES,
  formatNumber,
  getArchetype,
  getDomain,
} from "../lib/catalog";

export default function ProfilePage() {
  const { state, applyState, logout } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState(state?.user.name ?? "");
  const [motto, setMotto] = useState(state?.user.motto ?? "");
  const [archetypeId, setArchetypeId] = useState<string | null>(state?.user.archetypeId ?? null);
  const [errors, setErrors] = useState<{ name?: string; motto?: string }>({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  if (!state) return null;
  const { user, stats } = state;
  const savedArchetype = getArchetype(user.archetypeId);
  const savedDomain = savedArchetype ? getDomain(savedArchetype.domainId) : null;
  const draftArchetype = getArchetype(archetypeId);
  const dirty =
    name.trim() !== user.name || motto.trim() !== user.motto || archetypeId !== user.archetypeId;
  const joined = new Date(user.createdAt);
  const joinedLabel = Number.isNaN(joined.getTime())
    ? "最近"
    : `${joined.getFullYear()} 年 ${joined.getMonth() + 1} 月`;

  function clearError(field: "name" | "motto") {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (serverError) setServerError("");
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !dirty) return;
    const next: { name?: string; motto?: string } = {};
    const trimmedName = name.trim();
    if (!trimmedName) next.name = "昵称不能是空的";
    else if (trimmedName.length > 20) next.name = "昵称最多 20 个字";
    if (motto.trim().length > 60) next.motto = "个性签名最多 60 个字";
    setErrors(next);
    setServerError("");
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      const previousArchetypeId = user.archetypeId;
      const response = await api.updateMe({
        name: trimmedName,
        motto: motto.trim(),
        archetypeId,
      });
      applyState(response.state);
      setName(trimmedName);
      setMotto(motto.trim());
      if (archetypeId !== previousArchetypeId && draftArchetype) {
        toast(`角色已就位：${draftArchetype.name}。新的章节，从现在开始。`, "default");
      } else {
        toast("个人资料已经更新。", "default");
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
        if (error.fields) setErrors((prev) => ({ ...prev, ...error.fields }));
      } else {
        setServerError("保存时出了点小状况，请再试一次。");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      // A hard navigation clears every in-memory trace of the private area
      // and avoids racing the router's auth redirects after the session ends.
      window.location.assign("/");
    }
  }

  const accent = savedDomain?.accent ?? "moss";
  const initial = user.name.trim().charAt(0) || "光";

  return (
    <div className="page profile-page">
      <PageHeader
        eyebrow="PROFILE & SETTINGS"
        title="个人资料"
        subtitle="管理你的角色、昵称与个性签名。这里是只属于你的成长空间。"
      />

      <div className="profile-layout">
        <aside className="profile-side">
          <section className="dash-card profile-card" data-accent={accent}>
            <div className="profile-card__cover">
              <span className="profile-card__cover-ring profile-card__cover-ring--a" aria-hidden="true" />
              <span className="profile-card__cover-ring profile-card__cover-ring--b" aria-hidden="true" />
              {savedArchetype ? (
                <AuraEmblem archetypeId={savedArchetype.id} level={stats.levelInfo.level} size={124} variant="dark" showLevel={false} className="aura--pulse" />
              ) : (
                <span className="profile-card__cover-placeholder" aria-hidden="true">
                  <Sparkles size={32} />
                </span>
              )}
            </div>
            <div className="profile-card__body">
              <span className="profile-card__avatar">{initial}</span>
              <h2>{user.name}</h2>
              <p className="profile-card__email">
                <Mail size={13} aria-hidden="true" /> {user.email}
              </p>
              {user.motto ? (
                <p className="profile-card__motto">“{user.motto}”</p>
              ) : (
                <p className="profile-card__motto profile-card__motto--empty">还没有个性签名，写一句给自己的话吧。</p>
              )}
              <div className="profile-card__chips">
                {savedArchetype ? (
                  <span className="pill pill--accent">
                    <AuraIcon glyph={savedArchetype.glyph} size={13} /> {savedArchetype.name} · Lv.{stats.levelInfo.level}
                  </span>
                ) : (
                  <span className="pill pill--soft">尚未选择角色</span>
                )}
                <span className="pill pill--soft">{stats.levelInfo.title}</span>
              </div>
              <div className="profile-card__stats">
                <div>
                  <strong className="num">{stats.levelInfo.level}</strong>
                  <span>当前等级</span>
                </div>
                <div>
                  <strong className="num">{formatNumber(stats.xp)}</strong>
                  <span>累计 XP</span>
                </div>
                <div>
                  <strong className="num">{stats.totalCheckins}</strong>
                  <span>累计打卡</span>
                </div>
              </div>
              <span className="profile-card__joined">
                <CalendarDays size={13} aria-hidden="true" /> {joinedLabel}加入 Aike
              </span>
            </div>
          </section>

          <section className="dash-card profile-privacy">
            <div className="profile-privacy__head">
              <span className="profile-privacy__icon">
                <ShieldCheck size={19} />
              </span>
              <h2>数据与隐私</h2>
            </div>
            <ul>
              <li>
                <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                <span>密码使用 scrypt 加盐哈希保存，不会以明文存储。</span>
              </li>
              <li>
                <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                <span>你的计划与打卡记录只和当前账号关联。</span>
              </li>
              <li>
                <Check size={14} strokeWidth={2.8} aria-hidden="true" />
                <span>删除一个计划时，它对应的打卡记录也会一并清除。</span>
              </li>
            </ul>
            <button type="button" className="btn btn--danger-soft btn--sm btn--block profile-logout" onClick={handleLogout} disabled={loggingOut}>
              {loggingOut ? <LoaderCircle size={15} className="btn__spinner" aria-hidden="true" /> : <LogOut size={15} aria-hidden="true" />}
              {loggingOut ? "正在退出…" : "退出登录"}
            </button>
          </section>
        </aside>

        <form className="dash-card profile-form" onSubmit={handleSave} noValidate>
          <section className="profile-section" aria-labelledby="profile-basic-title">
            <div className="profile-section__head">
              <span className="eyebrow">BASIC INFO · 基本资料</span>
              <h2 id="profile-basic-title">让 Aike，更懂你一点。</h2>
              <p>昵称会出现在首页问候和成长档案里，个性签名会留在你的个人卡片上。</p>
            </div>

            <div className="field">
              <div className="field__head">
                <label className="field__label" htmlFor="profile-name">昵称</label>
                <span className="field__hint">{name.trim().length} / 20</span>
              </div>
              <div className="input-wrap">
                <span className="input-wrap__icon">
                  <UserRound size={18} />
                </span>
                <input
                  id="profile-name"
                  type="text"
                  className={`input ${errors.name ? "input--error" : ""}`}
                  value={name}
                  maxLength={20}
                  placeholder="怎么称呼你？"
                  onChange={(event) => {
                    setName(event.target.value);
                    clearError("name");
                  }}
                  autoComplete="nickname"
                  aria-invalid={Boolean(errors.name)}
                />
              </div>
              {errors.name ? <span className="field__error"><TriangleAlert size={13} /> {errors.name}</span> : null}
            </div>

            <div className="field">
              <div className="field__head">
                <label className="field__label" htmlFor="profile-motto">个性签名</label>
                <span className="field__hint">{motto.trim().length} / 60 · 可选</span>
              </div>
              <textarea
                id="profile-motto"
                className={`input ${errors.motto ? "input--error" : ""}`}
                rows={2}
                maxLength={60}
                placeholder="写一句提醒自己为什么出发的话。"
                value={motto}
                onChange={(event) => {
                  setMotto(event.target.value);
                  clearError("motto");
                }}
                aria-invalid={Boolean(errors.motto)}
              />
              {errors.motto ? <span className="field__error"><TriangleAlert size={13} /> {errors.motto}</span> : null}
            </div>

            <div className="profile-readonly">
              <span className="profile-readonly__icon">
                <Mail size={17} />
              </span>
              <div>
                <span>登录邮箱</span>
                <strong>{user.email}</strong>
              </div>
              <span className="profile-readonly__tag">用于登录</span>
            </div>
          </section>

          <section className="profile-section profile-section--roles" aria-labelledby="profile-role-title">
            <div className="profile-section__head">
              <span className="eyebrow">ARCHETYPE · 角色原型</span>
              <h2 id="profile-role-title">你想先成为谁？</h2>
              <p>
                角色会决定成长档案的主色、称号与推荐起点；无论选择哪一个，每天的打卡和 XP 都会保留。
                {draftArchetype ? ` 当前正在编辑：${draftArchetype.name}。` : " 选一个此刻最想靠近的自己吧。"}
              </p>
            </div>

            <div className="profile-roles" role="radiogroup" aria-label="选择角色原型">
              {ARCHETYPES.map((role) => {
                const selected = role.id === archetypeId;
                const domain = getDomain(role.domainId);
                return (
                  <button
                    key={role.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`profile-role ${selected ? "is-selected" : ""}`}
                    style={{ "--role-color": role.color } as CSSProperties}
                    onClick={() => {
                      setArchetypeId(role.id);
                      setServerError("");
                    }}
                  >
                    <span className="profile-role__icon">
                      <AuraIcon glyph={role.glyph} size={21} strokeWidth={1.7} />
                    </span>
                    <span className="profile-role__copy">
                      <span className="profile-role__name">
                        <strong>{role.name}</strong>
                        <small>{role.en}</small>
                      </span>
                      <span className="profile-role__tagline">{role.tagline}</span>
                    </span>
                    <span className="profile-role__domain">{domain.label}</span>
                    <span className="profile-role__radio" aria-hidden="true">
                      {selected ? <Check size={14} strokeWidth={3} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {serverError ? (
            <div className="profile-form__error" role="alert">
              <TriangleAlert size={15} /> {serverError}
            </div>
          ) : null}

          <div className="profile-form__foot">
            <span className={`profile-form__state ${dirty ? "is-dirty" : ""}`}>
              <span className="profile-form__state-dot" aria-hidden="true" />
              {dirty ? "有尚未保存的修改" : "所有修改都已保存"}
            </span>
            <button type="submit" className="btn btn--primary btn--lg" disabled={!dirty || saving}>
              {saving ? (
                <>
                  <LoaderCircle size={18} className="btn__spinner" aria-hidden="true" /> 正在保存…
                </>
              ) : (
                <>
                  保存修改 <ArrowRight size={17} aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
