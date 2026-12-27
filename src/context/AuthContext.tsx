import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, type RegisterInput } from "../lib/api";
import type { AppState } from "../types";

type AuthStatus = "loading" | "ready" | "error";

interface AuthContextValue {
  state: AppState | null;
  status: AuthStatus;
  bootError: string | null;
  refresh: () => Promise<void>;
  applyState: (next: AppState) => void;
  login: (email: string, password: string) => Promise<AppState>;
  register: (input: RegisterInput) => Promise<AppState>;
  startDemo: () => Promise<AppState>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [bootError, setBootError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStatus("loading");
    setBootError(null);
    try {
      const session = await api.getSession();
      setState(session.state);
      setStatus("ready");
    } catch (error) {
      const message = error instanceof Error ? error.message : "暂时无法连接服务，请稍后再试";
      setBootError(message);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const applyState = useCallback((next: AppState) => {
    setState(next);
    setStatus("ready");
    setBootError(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password);
    setState(res.state);
    setStatus("ready");
    setBootError(null);
    return res.state;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const res = await api.register(input);
    setState(res.state);
    setStatus("ready");
    setBootError(null);
    return res.state;
  }, []);

  const startDemo = useCallback(async () => {
    const res = await api.demo();
    setState(res.state);
    setStatus("ready");
    setBootError(null);
    return res.state;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setState(null);
      setStatus("ready");
      setBootError(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ state, status, bootError, refresh, applyState, login, register, startDemo, logout }),
    [state, status, bootError, refresh, applyState, login, register, startDemo, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
