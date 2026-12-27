import { useEffect, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  CalendarRange,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronRight,
  Flame,
  LayoutGrid,
  Orbit,
  Sparkles,
  UserRound,
  Zap,
} from "lucide-react";
import { Logo, LogoMark, LogoWordmark } from "./Logo";
import { AuraEmblem } from "./AuraEmblem";
import { LevelUpOverlay } from "./LevelUpOverlay";
import { useAuth } from "../context/AuthContext";
import { formatNumber, getArchetype, getDomain } from "../lib/catalog";
import { formatDateWithWeekday } from "../lib/date";

interface NavItem {
  to: string;
  label: string;
  icon: typeof Sparkles;
  end?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  { to: "/app", label: "今日", icon: Sparkles, end: true },
  { to: "/app/timetable", label: "课表", icon: CalendarRange },
  { to: "/app/plans", label: "计划", icon: LayoutGrid },
  { to: "/app/growth", label: "成长", icon: Orbit },
  { to: "/app/rhythm", label: "节奏", icon: ChartNoAxesColumn },
];

const DOCK_NAV: NavItem[] = [
  ...PRIMARY_NAV,
  { to: "/app/me", label: "我的", icon: UserRound },
];

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div className="page-head__copy">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </header>
  );
}

function Sidebar({ pendingToday }: { pendingToday: number }) {
  const { state } = useAuth();
  if (!state) return null;
  const { stats, user } = state;
  const archetype = getArchetype(user.archetypeId);
  const archetypeDomain = archetype ? getDomain(archetype.domainId) : null;
  const todayPercent = Math.round(stats.todayProgress * 100);
  const hasAgenda = stats.todayTotal > 0;
  const allDone = hasAgenda && stats.todayDone >= stats.todayTotal;

  return (
    <aside className="sidebar" aria-label="应用导航">
      <div className="sidebar__brand">
        <Logo />
      </div>

      <div className="sidebar__section-label">我的空间</div>
      <nav className="sidebar__nav" aria-label="主要导航">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `side-link ${isActive ? "is-active" : ""}`}
            >
              <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
              <span>{item.label}</span>
              {item.to === "/app" && pendingToday > 0 ? (
                <span className="side-link__count" aria-label={`还有 ${pendingToday} 项待完成`}>
                  {pendingToday}
                </span>
              ) : null}
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar__section-label">回望与调整</div>
      <nav className="sidebar__nav" aria-label="个人导航">
        <NavLink to="/app/me" className={({ isActive }) => `side-link ${isActive ? "is-active" : ""}`}>
          <UserRound size={19} strokeWidth={1.9} aria-hidden="true" />
          <span>个人资料</span>
        </NavLink>
      </nav>

      <div className="sidebar__spacer" />

      <Link to="/app" className="sidebar-focus" aria-label={`今日进度：已完成 ${stats.todayDone} / ${stats.todayTotal}`}>
        <div className="sidebar-focus__head">
          <span>今日进度</span>
          <strong className="num">{hasAgenda ? `${stats.todayDone} / ${stats.todayTotal}` : "—"}</strong>
        </div>
        <div className="sidebar-focus__bar" aria-hidden="true">
          <span style={{ width: `${todayPercent}%` }} />
        </div>
        <p>
          {allDone
            ? "今天的仪式已圆满。"
            : hasAgenda
              ? `还差 ${pendingToday} 小步，点亮今天。`
              : "今天是休息日，也很好。"}
        </p>
      </Link>

      {archetype && archetypeDomain ? (
        <Link
          to="/app/me"
          className="sidebar-role"
          data-accent={archetypeDomain.accent}
          aria-label={`当前角色：${archetype.name}，Lv.${stats.levelInfo.level} ${stats.levelInfo.title}`}
        >
          <AuraEmblem archetypeId={archetype.id} level={stats.levelInfo.level} size={54} showLevel={false} />
          <span className="sidebar-role__text">
            <strong>{archetype.name}</strong>
            <small>
              Lv.{stats.levelInfo.level} · {stats.levelInfo.title}
            </small>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      ) : (
        <Link to="/app/me" className="sidebar-role sidebar-role--empty">
          <span className="sidebar-role__placeholder">
            <UserRound size={20} />
          </span>
          <span className="sidebar-role__text">
            <strong>选择你的角色</strong>
            <small>去「我的」里设定</small>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      )}
    </aside>
  );
}

function Topbar() {
  const { state } = useAuth();
  if (!state) return null;
  const { stats, user, today } = state;
  const archetype = getArchetype(user.archetypeId);
  const accent = archetype ? getDomain(archetype.domainId).accent : "moss";

  return (
    <header className="app-topbar">
      <div className="app-topbar__inner">
        <div className="topbar-mobile-brand">
          <Link to="/app" aria-label="Aike 首页">
            <LogoMark size={30} />
            <LogoWordmark />
          </Link>
        </div>
        <div className="topbar-date">
          <CalendarDays size={15} aria-hidden="true" />
          <span>{formatDateWithWeekday(today)}</span>
        </div>
        <div className="topbar-actions">
          <Link to="/app/rhythm" className="topbar-pill topbar-pill--streak" aria-label={`已连续打卡 ${stats.currentStreak} 天`}>
            <Flame size={16} fill={stats.currentStreak > 0 ? "currentColor" : "none"} aria-hidden="true" />
            <span className="num">{stats.currentStreak}</span>
            <span className="topbar-pill__label">天连续</span>
          </Link>
          <Link to="/app/growth" className="topbar-pill topbar-pill--xp" aria-label={`累计 ${stats.xp} XP`}>
            <Zap size={15} fill="currentColor" aria-hidden="true" />
            <span className="num">{formatNumber(stats.xp)}</span>
            <span className="topbar-pill__label">XP</span>
          </Link>
          <Link to="/app/me" className="topbar-avatar" data-accent={accent} aria-label="打开个人资料">
            {user.name.trim().charAt(0) || "光"}
          </Link>
        </div>
      </div>
    </header>
  );
}

function MobileDock() {
  return (
    <nav className="mobile-dock" aria-label="移动端主导航">
      {DOCK_NAV.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `dock-item ${isActive ? "is-active" : ""}`}
          >
            <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

export function AppShell() {
  const { state } = useAuth();
  const location = useLocation();
  const pendingToday = state ? Math.max(0, state.stats.todayTotal - state.stats.todayDone) : 0;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.pathname]);

  if (!state) return null;

  return (
    <div className="app-shell">
      <a href="#app-content" className="skip-link">跳到主要内容</a>
      <Sidebar pendingToday={pendingToday} />
      <div className="app-main">
        <Topbar />
        <main className="app-content" id="app-content">
          <Outlet />
        </main>
      </div>
      <MobileDock />
      <LevelUpOverlay />
    </div>
  );
}
