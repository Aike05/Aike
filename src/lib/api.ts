import type {
  ApiErrorPayload,
  AppState,
  AuthResponse,
  CheckinEvent,
  Plan,
  PlanInput,
  PlanResponse,
  PublicUser,
  ToggleResponse,
} from "../types";
import { todayString } from "./date";

export class ApiError extends Error {
  code: string;
  status: number;
  fields?: Record<string, string>;

  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
  date?: string | null;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, date = todayString() } = options;
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  const url = `${path}${params.size ? `?${params.toString()}` : ""}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "网络开小差了，请检查连接后再试一次");
  }

  const raw = await response.text();
  let data: unknown = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const payload = data as Partial<ApiErrorPayload> | null;
    const err = payload?.error;
    throw new ApiError(
      response.status,
      err?.code ?? "REQUEST_FAILED",
      err?.message ?? "请求没有成功，请稍后再试",
      err?.fields,
    );
  }
  return data as T;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export const api = {
  getSession(): Promise<{ state: AppState | null }> {
    return request<{ state: AppState | null }>("/api/auth/session", { date: todayString() });
  },
  getState(): Promise<AppState> {
    return request<AppState>("/api/state", { date: todayString() });
  },
  register(input: RegisterInput): Promise<AuthResponse> {
    return request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: { ...input },
      date: todayString(),
    });
  },
  login(email: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: { email, password },
      date: todayString(),
    });
  },
  demo(): Promise<AuthResponse> {
    return request<AuthResponse>("/api/auth/demo", {
      method: "POST",
      body: {},
      date: todayString(),
    });
  },
  logout(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>("/api/auth/logout", {
      method: "POST",
      body: {},
      date: todayString(),
    });
  },
  updateMe(patch: Partial<Pick<PublicUser, "name" | "motto" | "archetypeId" | "onboardingComplete">>): Promise<{ state: AppState }> {
    return request<{ state: AppState }>("/api/me", {
      method: "PATCH",
      body: { ...patch },
      date: todayString(),
    });
  },
  createPlan(input: PlanInput): Promise<PlanResponse> {
    return request<PlanResponse>("/api/plans", {
      method: "POST",
      body: { ...input },
      date: todayString(),
    });
  },
  updatePlan(id: string, patch: Partial<PlanInput>): Promise<PlanResponse> {
    return request<PlanResponse>(`/api/plans/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { ...patch },
      date: todayString(),
    });
  },
  deletePlan(id: string): Promise<{ state: AppState }> {
    return request<{ state: AppState }>(`/api/plans/${encodeURIComponent(id)}`, {
      method: "DELETE",
      date: todayString(),
    });
  },
  toggleCheckin(planId: string, taskId: string, date = todayString()): Promise<ToggleResponse> {
    return request<ToggleResponse>("/api/checkins/toggle", {
      method: "POST",
      body: { planId, taskId, date },
      date,
    });
  },
};

export type { CheckinEvent, Plan };
