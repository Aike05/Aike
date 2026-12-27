import { useEffect } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { RotateCcw } from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { Logo } from "./components/Logo";
import { BootScreen } from "./components/BootScreen";
import { AppShell } from "./components/AppShell";
import LandingPage from "./pages/LandingPage";
import AuthPage from "./pages/AuthPage";
import OnboardingPage from "./pages/OnboardingPage";
import DashboardPage from "./pages/DashboardPage";
import PlansPage from "./pages/PlansPage";
import PlanDetailPage from "./pages/PlanDetailPage";
import TimetablePage from "./pages/TimetablePage";
import GrowthPage from "./pages/GrowthPage";
import RhythmPage from "./pages/RhythmPage";
import ProfilePage from "./pages/ProfilePage";

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    let title = "Aike · 把想成为的自己，过成日常";
    if (pathname === "/login") title = "登录 · Aike";
    else if (pathname === "/register") title = "创建账号 · Aike";
    else if (pathname === "/welcome") title = "开启你的角色旅程 · Aike";
    else if (pathname === "/app") title = "今日 · Aike";
    else if (pathname === "/app/plans") title = "我的计划 · Aike";
    else if (pathname === "/app/timetable") title = "我的课表 · Aike";
    else if (pathname.startsWith("/app/plans/")) title = "计划详情 · Aike";
    else if (pathname === "/app/growth") title = "成长档案 · Aike";
    else if (pathname === "/app/rhythm") title = "节奏 · Aike";
    else if (pathname === "/app/me") title = "个人资料 · Aike";
    document.title = title;
    if (hash) {
      const id = decodeURIComponent(hash.slice(1));
      const timer = window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
    return undefined;
  }, [pathname, hash]);
  return null;
}

function ServiceUnavailable({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="service-screen">
      <Logo />
      <div className="service-screen__card">
        <span className="eyebrow">CONNECTION PAUSED</span>
        <h1>暂时没能连上 Aike。</h1>
        <p>{message}</p>
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          <RotateCcw size={16} aria-hidden="true" /> 再试一次
        </button>
      </div>
    </div>
  );
}

function HomeRoute() {
  const { state, status, bootError, refresh } = useAuth();
  if (status === "loading") return <BootScreen label="正在点亮 Aike…" />;
  if (status === "error") return <ServiceUnavailable message={bootError ?? "请检查网络连接后再试。"} onRetry={() => void refresh()} />;
  if (state) return <Navigate to={state.user.onboardingComplete ? "/app" : "/welcome"} replace />;
  return <LandingPage />;
}

function RequireAuth() {
  const { state, status, bootError, refresh } = useAuth();
  const location = useLocation();

  if (status === "loading") return <BootScreen label="正在打开你的成长空间…" />;
  if (status === "error") return <ServiceUnavailable message={bootError ?? "请检查网络连接后再试。"} onRetry={() => void refresh()} />;
  if (!state) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  if (!state.user.onboardingComplete) return <Navigate to="/welcome" replace />;
  return <Outlet />;
}

function NotFoundPage() {
  const { state } = useAuth();
  const target = state ? "/app" : "/";
  return (
    <div className="not-found-page">
      <Logo />
      <div className="not-found-page__body">
        <span className="not-found-page__code">404</span>
        <span className="eyebrow">THIS PAGE IS OUT OF STEP</span>
        <h1>这一页，还没写进你的故事。</h1>
        <p>也许是链接走错了方向。回到 Aike，继续今天的节奏吧。</p>
        <Link to={target} className="btn btn--primary btn--lg">
          {state ? "回到今日仪式" : "回到 Aike 首页"}
        </Link>
      </div>
    </div>
  );
}

function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/welcome" element={<OnboardingPage />} />
        <Route path="/app" element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="plans" element={<PlansPage />} />
            <Route path="timetable" element={<TimetablePage />} />
            <Route path="plans/:id" element={<PlanDetailPage />} />
            <Route path="growth" element={<GrowthPage />} />
            <Route path="rhythm" element={<RhythmPage />} />
            <Route path="me" element={<ProfilePage />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
