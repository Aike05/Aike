import { useCallback, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { api } from "../lib/api";
import { localLevelInfo } from "../lib/catalog";
import type { CheckinEvent } from "../types";

interface ToggleOptions {
  silent?: boolean;
  suppressLevelUp?: boolean;
}

export function useCheckin() {
  const { state, applyState } = useAuth();
  const { toast } = useToast();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const inFlight = useRef(false);

  const toggle = useCallback(
    async (planId: string, taskId: string, options: ToggleOptions = {}): Promise<CheckinEvent | null> => {
      if (!state || inFlight.current) return null;
      const key = `${planId}:${taskId}`;
      inFlight.current = true;
      setPendingKey(key);
      try {
        const response = await api.toggleCheckin(planId, taskId, state.today);
        applyState(response.state);
        const event = response.event;
        if (!options.silent) {
          if (event.action === "checked") {
            toast(`+${event.xpDelta} XP · 已记入你的成长档案`, "xp");
          } else {
            toast(`已撤销本次打卡（${event.xpDelta} XP）`, "default");
          }
        }
        if (event.leveledUp && !options.suppressLevelUp) {
          window.dispatchEvent(
            new CustomEvent("aike:levelup", {
              detail: { level: event.levelAfter, title: localLevelInfo(response.state.stats.xp).title },
            }),
          );
        }
        return event;
      } catch (error) {
        if (!options.silent) {
          toast(error instanceof Error ? error.message : "操作没有成功，请再试一次", "error");
        }
        return null;
      } finally {
        inFlight.current = false;
        setPendingKey(null);
      }
    },
    [state, applyState, toast],
  );

  return { toggle, pendingKey };
}
