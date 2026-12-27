import { useEffect, useState } from "react";
import { Check, Clock, LoaderCircle, Zap } from "lucide-react";
import type { CheckinEvent } from "../types";

interface TaskRowProps {
  title: string;
  minutes: number;
  xp: number;
  done: boolean;
  pending: boolean;
  onToggle: () => Promise<CheckinEvent | null>;
}

export function TaskRow({ title, minutes, xp, done, pending, onToggle }: TaskRowProps) {
  const [burst, setBurst] = useState<{ key: number; xp: number } | null>(null);

  useEffect(() => {
    if (!burst) return undefined;
    const timer = window.setTimeout(() => setBurst(null), 950);
    return () => window.clearTimeout(timer);
  }, [burst]);

  async function handleClick() {
    const event = await onToggle();
    if (event?.action === "checked") {
      setBurst({ key: Date.now(), xp: event.xpDelta });
    }
  }

  return (
    <div className={`task-row ${done ? "is-done" : ""} ${pending ? "is-pending" : ""}`}>
      <button
        type="button"
        className="task-check"
        onClick={handleClick}
        disabled={pending}
        aria-pressed={done}
        aria-label={done ? `撤销「${title}」的打卡` : `完成「${title}」，获得 ${xp} XP`}
      >
        <span className={`task-check__circle ${done ? "is-checked" : ""}`}>
          {pending ? (
            <LoaderCircle size={18} className="btn__spinner" aria-hidden="true" />
          ) : done ? (
            <Check size={17} strokeWidth={3} aria-hidden="true" />
          ) : null}
        </span>
        {burst ? (
          <span key={burst.key} className="xp-pop" aria-hidden="true">
            +{burst.xp}
          </span>
        ) : null}
      </button>
      <div className="task-row__body">
        <span className="task-row__title">{title}</span>
        <span className="task-row__meta">
          <span>
            <Clock size={12} aria-hidden="true" /> {minutes} 分钟
          </span>
          <span className="task-row__xp">
            <Zap size={11} fill="currentColor" aria-hidden="true" /> +{xp} XP
          </span>
        </span>
      </div>
    </div>
  );
}
