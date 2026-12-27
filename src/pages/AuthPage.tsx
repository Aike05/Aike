import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Mail,
  ShieldCheck,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { Logo } from "../components/Logo";
import { DemoButton } from "../components/DemoButton";
import { BootScreen } from "../components/BootScreen";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";
import { getArchetype } from "../lib/catalog";

interface AuthPageProps {
  mode: "login" | "register";
}

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegister(name: string, email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!name.trim()) errors.name = "先告诉我们怎么称呼你";
  else if (name.trim().length > 20) errors.name = "昵称最多 20 个字";
  if (!email.trim()) errors.email = "请输入邮箱地址";
  else if (!EMAIL_PATTERN.test(email.trim()) || email.trim().length > 254) errors.email = "邮箱格式好像不太对";
  if (!password) errors.password = "请设置一个密码";
  else if (password.length < 8) errors.password = "密码至少需要 8 位";
  else if (password.length > 72) errors.password = "密码最多 72 位";
  return errors;
}

function validateLogin(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!email.trim()) errors.email = "请输入邮箱地址";
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = "邮箱格式好像不太对";
  if (!password) errors.password = "请输入密码";
  return errors;
}

export default function AuthPage({ mode }: AuthPageProps) {
  const isLogin = mode === "login";
  const { state, status, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [generalError, setGeneralError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const preferredRole = getArchetype(searchParams.get("role"))?.id ?? null;

  useEffect(() => {
    setErrors({});
    setGeneralError("");
    setPassword("");
    setShowPassword(false);
  }, [mode]);

  useEffect(() => {
    if (status === "ready" && state) {
      // handled by the redirect below
    }
  }, [status, state]);

  if (status === "loading") return <BootScreen label="正在确认登录状态…" />;
  const onboardingTarget = preferredRole ? `/welcome?role=${preferredRole}` : "/welcome";
  if (state) {
    return <Navigate to={state.user.onboardingComplete ? "/app" : onboardingTarget} replace />;
  }

  const fromState = location.state as { from?: string } | null;
  const from = fromState?.from && fromState.from.startsWith("/app") ? fromState.from : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setGeneralError("");
    const nextErrors = isLogin ? validateLogin(email, password) : validateRegister(name, email, password);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.name) nameRef.current?.focus();
      else if (nextErrors.email) emailRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      if (isLogin) {
        const next = await login(email.trim(), password);
        navigate(next.user.onboardingComplete ? (from ?? "/app") : onboardingTarget, { replace: true });
      } else {
        const next = await register({ name: name.trim(), email: email.trim(), password });
        navigate(onboardingTarget, { replace: true });
        void next;
      }
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.fields && Object.keys(error.fields).length > 0) {
          setErrors(error.fields as FieldErrors);
        } else if (error.code === "INVALID_CREDENTIALS" || error.code === "EMAIL_TAKEN") {
          if (error.code === "EMAIL_TAKEN") setErrors({ email: error.message });
          else setGeneralError(error.message);
        } else {
          setGeneralError(error.message);
        }
      } else {
        setGeneralError("出了点小状况，请稍后再试一次");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function clearFieldError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (generalError) setGeneralError("");
  }

  return (
    <div className="auth-page">
      <aside className="auth-art on-dark" aria-hidden="true">
        <div className="auth-art__bg">
          <span className="auth-art__glow auth-art__glow--a" />
          <span className="auth-art__glow auth-art__glow--b" />
          <span className="auth-art__ring auth-art__ring--a" />
          <span className="auth-art__ring auth-art__ring--b" />
        </div>
        <div className="auth-art__top">
          <Logo tone="light" />
        </div>
        <div className="auth-art__copy">
          <span className="eyebrow eyebrow--light">YOUR OWN RHYTHM</span>
          <h2>
            把想成为的自己，
            <br />
            过成日常。
          </h2>
          <p>不必一下子变得很厉害。每天完成一点，角色就会向前一步。</p>
        </div>
        <div className="auth-art__preview">
          <div className="auth-preview__head">
            <span className="pill pill--lime">
              <span className="auth-preview__pulse" /> 今日仪式
            </span>
            <span className="auth-preview__streak">
              <Flame size={13} fill="currentColor" /> 连续 12 天
            </span>
          </div>
          <div className="auth-preview__row">
            <span className="auth-preview__icon">
              <BookOpen size={20} />
            </span>
            <div className="auth-preview__copy">
              <strong>无干扰深度学习</strong>
              <small>深度专注 45 分钟 · +20 XP</small>
            </div>
            <span className="auth-preview__check">
              <Check size={15} strokeWidth={3} />
            </span>
          </div>
          <div className="auth-preview__bar">
            <span />
          </div>
          <div className="auth-preview__foot">
            <span>今日 6 / 8 已完成</span>
            <span>+135 XP</span>
          </div>
        </div>
        <div className="auth-art__foot">
          <ShieldCheck size={15} />
          <span>你的成长记录，只属于你。</span>
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-main__top">
          <Link to="/" className="auth-back">
            <ArrowLeft size={16} aria-hidden="true" /> 返回首页
          </Link>
        </div>

        <div className="auth-card">
          <div className="auth-card__brand-mobile">
            <Logo />
          </div>
          <span className="eyebrow">{isLogin ? "WELCOME BACK" : "BEGIN YOUR CHAPTER"}</span>
          <h1>{isLogin ? "欢迎回来。" : "开启你的第一章。"}</h1>
          <p className="auth-card__lead">
            {isLogin ? "你的角色和今天的仪式，都在这里等你。" : "创建一个账号，把想成为的自己，放进每一天。"}
          </p>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {!isLogin && (
              <div className="field">
                <label className="field__label" htmlFor="auth-name">怎么称呼你</label>
                <div className="input-wrap">
                  <span className="input-wrap__icon"><UserRound size={18} /></span>
                  <input
                    ref={nameRef}
                    id="auth-name"
                    name="name"
                    type="text"
                    className={`input ${errors.name ? "input--error" : ""}`}
                    placeholder="你的昵称"
                    value={name}
                    onChange={(event) => { setName(event.target.value); clearFieldError("name"); }}
                    autoComplete="nickname"
                    maxLength={20}
                    autoFocus
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? "auth-name-error" : undefined}
                  />
                </div>
                {errors.name && <span id="auth-name-error" className="field__error"><TriangleAlert size={13} /> {errors.name}</span>}
              </div>
            )}

            <div className="field">
              <label className="field__label" htmlFor="auth-email">邮箱</label>
              <div className="input-wrap">
                <span className="input-wrap__icon"><Mail size={18} /></span>
                <input
                  ref={emailRef}
                  id="auth-email"
                  name="email"
                  type="email"
                  className={`input ${errors.email ? "input--error" : ""}`}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => { setEmail(event.target.value); clearFieldError("email"); }}
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  autoFocus={isLogin}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "auth-email-error" : undefined}
                />
              </div>
              {errors.email && <span id="auth-email-error" className="field__error"><TriangleAlert size={13} /> {errors.email}</span>}
            </div>

            <div className="field">
              <div className="field__head">
                <label className="field__label" htmlFor="auth-password">密码</label>
                {!isLogin && <span className="field__hint">至少 8 位字符</span>}
              </div>
              <div className="input-wrap">
                <span className="input-wrap__icon"><Lock size={18} /></span>
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  className={`input input--with-action ${errors.password ? "input--error" : ""}`}
                  placeholder={isLogin ? "输入密码" : "设置一个只属于你的密码"}
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); clearFieldError("password"); }}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  maxLength={72}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "auth-password-error" : undefined}
                />
                <button
                  type="button"
                  className="input-wrap__action"
                  aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <span id="auth-password-error" className="field__error"><TriangleAlert size={13} /> {errors.password}</span>}
            </div>

            {generalError && (
              <div className="auth-alert" role="alert">
                <TriangleAlert size={16} />
                <span>{generalError}</span>
              </div>
            )}

            <button type="submit" className="btn btn--primary btn--lg btn--block auth-submit" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  {isLogin ? "正在登录…" : "正在创建账号…"}
                </>
              ) : (
                <>
                  {isLogin ? "进入我的 Aike" : "创建账号，开启成长"}
                  <ArrowRight size={18} aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          {!isLogin && preferredRole && (
            <div className="auth-role-hint" data-accent={getArchetype(preferredRole)?.domainId === "fitness" ? "coral" : getArchetype(preferredRole)?.domainId === "study" ? "cobalt" : getArchetype(preferredRole)?.domainId === "discipline" ? "moss" : getArchetype(preferredRole)?.domainId === "creative" ? "iris" : "amber"}>
              <span>已为你选好起点</span>
              <strong>{getArchetype(preferredRole)?.name}</strong>
              <Link to="/register">更换</Link>
            </div>
          )}

          {isLogin && (
            <>
              <div className="auth-divider"><span>或者</span></div>
              <DemoButton
                className="btn btn--secondary btn--lg btn--block auth-demo"
                label="直接体验演示空间"
                loadingLabel="正在准备演示空间…"
                withIcon
              />
              <p className="auth-demo-note">演示空间会生成一个独立的临时角色，随便点、随便试。</p>
            </>
          )}

          <p className="auth-switch">
            {isLogin ? "还没有账号？" : "已经有账号了？"}
            <Link to={isLogin ? `/register${preferredRole ? `?role=${preferredRole}` : ""}` : "/login"}>
              {isLogin ? "免费创建一个" : "直接登录"}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </p>

          {!isLogin && (
            <p className="auth-terms">
              <ShieldCheck size={13} aria-hidden="true" /> 我们只会用这个邮箱保存你的成长记录，不会发营销邮件。
            </p>
          )}
        </div>

        <footer className="auth-main__foot">
          <span>© 2026 Aike</span>
          <span>把想成为的自己，过成日常。</span>
        </footer>
      </main>
    </div>
  );
}
