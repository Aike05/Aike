import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Clock,
  Flame,
  LoaderCircle,
  Sparkles,
  TriangleAlert,
  X,
  Zap,
} from "lucide-react";
import { Modal } from "./Modal";
import { AuraEmblem } from "./AuraEmblem";
import { DomainIcon } from "./Icons";
import { useAuth } from "../context/AuthContext";
import { useCheckin } from "../hooks/useCheckin";
import { getArchetype, getDomain } from "../lib/catalog";
import type { DomainId } from "../types";

interface QueueItem {
  planId: string;
  planTitle: string;
  domain: DomainId;
  taskId: string;
  title: string;
  minutes: number;
  xp: number;
}

interface FocusRitualProps {
  open: boolean;
  onClose: () => void;
  planId?: string;
}

export function FocusRitual({ open, onClose, planId }: FocusRitualProps) {
  const { state } = useAuth();
  const stateRef = useRef(state);
  stateRef.current = state;
  const { toggle } = useCheckin();

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"task" | "done">("task");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [earned, setEarned] = useState(0);
  const [burst, setBurst] = useState<{ key: number; xp: number } | null>(null);
  const [leveledUp, setLeveledUp] = useState(false);
  const [levelAfter, setLevelAfter] = useState<number | null>(null);
  const ctaRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  busyRef.current = busy;

  useEffect(() => {
    if (!open) return;
    const currentState = stateRef.current;
    if (!currentState) return;
    const groups = currentState.stats.agenda.filter((group) => !planId || group.planId === planId);
    const items: QueueItem[] = [];
    for (const group of groups) {
      for (const task of group.tasks) {
        if (task.done) continue;
        items.push({
          planId: group.planId,
          planTitle: group.planTitle,
          domain: group.domain,
          taskId: task.taskId,
          title: task.title,
          minutes: task.minutes,
          xp: task.xp,
        });
      }
    }
    setQueue(items);
    setIndex(0);
    setPhase(items.length > 0 ? "task" : "done");
    setBusy(false);
    setError("");
    setEarned(0);
    setBurst(null);
    setLeveledUp(false);
    setLevelAfter(null);
    // We intentionally initialize only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, planId]);

  useEffect(() => {
    if (!burst) return undefined;
    const timer = window.setTimeout(() => setBurst(null), 1100);
    return () => window.clearTimeout(timer);
  }, [burst]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      if (phase === "task") ctaRef.current?.focus({ preventScroll: true });
      else doneRef.current?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, phase, index, busy]);

  function requestClose() {
    if (busyRef.current) return;
    onClose();
  }

  const current = queue[index] ?? null;

  async function handleComplete() {
    if (!current || busy) return;
    setBusy(true);
    setError("");
    const event = await toggle(current.planId, current.taskId, { silent: true, suppressLevelUp: true });
    if (!event) {
      setError("这次打卡没有成功，请检查网络后再试一次。");
      setBusy(false);
      return;
    }
    if (event.action === "checked") {
      setEarned((value) => value + event.xpDelta);
      setBurst({ key: Date.now(), xp: event.xpDelta });
      if (event.leveledUp) {
        setLeveledUp(true);
        setLevelAfter(event.levelAfter);
      }
    }
    if (index + 1 >= queue.length) {
      setPhase("done");
    } else {
      setIndex((value) => value + 1);
    }
    setBusy(false);
  }

  if (!state) return null;
  const archetype = getArchetype(state.user.archetypeId);
  const levelInfo = state.stats.levelInfo;
  const currentAccent = current ? getDomain(current.domain).accent : "moss";
  const completedCount = phase === "done" ? queue.length : index;

  return (
    <Modal open={open} onClose={requestClose} className="ritual-modal" labelledBy="ritual-title">
      <div className="ritual-flow on-dark">
        <header className="ritual-flow__head">
          <button
            type="button"
            className="ritual-flow__close"
            aria-label="关闭今日仪式"
            onClick={requestClose}
            disabled={busy}
          >
            <X size={20} />
          </button>
          <div
            className="ritual-flow__progress"
            role="progressbar"
            aria-label="今日仪式进度"
            aria-valuemin={0}
            aria-valuemax={queue.length}
            aria-valuenow={completedCount}
          >
            <div className="ritual-flow__bars" aria-hidden="true">
              {queue.length > 0 ? (
                queue.map((_, i) => (
                  <span
                    key={i}
                    className={i < completedCount || phase === "done" ? "is-done" : i === index ? "is-current" : ""}
                  />
                ))
              ) : (
                <span className="is-done" />
              )}
            </div>
            <span className="ritual-flow__count num">
              {phase === "done" ? `${completedCount} / ${queue.length}` : `${index + 1} / ${queue.length}`}
            </span>
          </div>
          <span className="ritual-flow__streak" aria-label={`当前连续打卡 ${state.stats.currentStreak} 天`}>
            <Flame size={15} fill="currentColor" aria-hidden="true" />
            <span className="num">{state.stats.currentStreak}</span>
          </span>
        </header>

        {burst ? (
          <span key={burst.key} className="ritual-flow__burst" aria-hidden="true">
            +{burst.xp} XP
          </span>
        ) : null}

        {phase === "task" && current ? (
          <div className="ritual-flow__body" key={index}>
            <div className="ritual-flow__top">
              <span className="pill pill--outline-light ritual-flow__plan" data-accent={currentAccent}>
                <DomainIcon domain={current.domain} size={14} />
                {current.planTitle}
              </span>
              <span className="ritual-flow__step-label">
                第 {index + 1} 项 · 共 {queue.length} 项
              </span>
            </div>

            <div className="ritual-flow__stage" data-accent={currentAccent}>
              <div className="ritual-flow__orb">
                <span className="ritual-flow__orb-halo" aria-hidden="true" />
                <DomainIcon domain={current.domain} size={64} strokeWidth={1.25} />
              </div>
              <span className="ritual-flow__kicker">此刻，只专注这一件事</span>
              <h2 id="ritual-title">{current.title}</h2>
              <div className="ritual-flow__meta">
                <span>
                  <Clock size={15} aria-hidden="true" /> {current.minutes} 分钟
                </span>
                <span className="ritual-flow__meta-xp">
                  <Zap size={15} fill="currentColor" aria-hidden="true" /> +{current.xp} XP
                </span>
              </div>
              <p className="ritual-flow__hint">
                给自己这 {current.minutes} 分钟，把手机放远一点。完成后，回来点亮它。
              </p>
            </div>

            {error ? (
              <div className="ritual-flow__error" role="alert">
                <TriangleAlert size={15} /> {error}
              </div>
            ) : null}

            <div className="ritual-flow__actions">
              <button
                ref={ctaRef}
                type="button"
                className="btn btn--lime btn--lg ritual-flow__cta"
                onClick={handleComplete}
                disabled={busy}
              >
                {busy ? (
                  <>
                    <LoaderCircle size={19} className="btn__spinner" aria-hidden="true" /> 正在记录…
                  </>
                ) : index + 1 >= queue.length ? (
                  <>
                    完成，点亮今天 <Sparkles size={18} aria-hidden="true" />
                  </>
                ) : (
                  <>
                    完成，下一项 <ArrowRight size={18} aria-hidden="true" />
                  </>
                )}
              </button>
              <button type="button" className="ritual-flow__later" onClick={requestClose} disabled={busy}>
                先休息一下，稍后继续
              </button>
            </div>
          </div>
        ) : (
          <div className="ritual-flow__done" role="status" aria-live="polite">
            <div className="ritual-flow__done-art">
              <span className="ritual-flow__done-rays" aria-hidden="true" />
              {archetype ? (
                <AuraEmblem archetypeId={archetype.id} level={levelInfo.level} size={196} variant="dark" showLevel={false} className="aura--pulse" />
              ) : (
                <div className="ritual-flow__done-fallback">
                  <Sparkles size={54} />
                </div>
              )}
            </div>
            <span className="eyebrow eyebrow--light">
              {queue.length > 0 ? "TODAY COMPLETE · 今日仪式" : "ALL CLEAR · 今日仪式"}
            </span>
            <h2 id="ritual-title">{queue.length > 0 ? "今日仪式，圆满。" : "今天已经全部完成。"}</h2>
            <p>
              {queue.length > 0
                ? `完成了 ${queue.length} 件小事，又向想成为的自己靠近了一点。`
                : "今天没有待完成的仪式，停下来享受这份余裕也很好。"}
            </p>

            <div className="ritual-flow__earned">
              <span className="num">+{earned}</span>
              <small>XP</small>
            </div>

            {leveledUp && levelAfter ? (
              <div className="ritual-flow__levelup">
                <Sparkles size={15} aria-hidden="true" /> 升级了！现在是 Lv.{levelAfter} · {levelInfo.title}
              </div>
            ) : (
              <div className="ritual-flow__xp">
                <div className="ritual-flow__xp-head">
                  <span>
                    Lv.{levelInfo.level} · {levelInfo.title}
                  </span>
                  <span className="num">距离下一级还差 {levelInfo.xpToNext} XP</span>
                </div>
                <div className="ritual-flow__xp-bar" aria-hidden="true">
                  <span style={{ width: `${Math.round(levelInfo.progress * 100)}%` }} />
                </div>
              </div>
            )}

            <div className="ritual-flow__summary">
              <span>
                <Flame size={15} fill="currentColor" aria-hidden="true" /> 连续 {state.stats.currentStreak} 天
              </span>
              <span>
                <Check size={15} strokeWidth={2.8} aria-hidden="true" /> 今日已收集 {state.stats.todayXp} XP
              </span>
            </div>

            <button ref={doneRef} type="button" className="btn btn--lime btn--lg ritual-flow__cta" onClick={requestClose}>
              收下今日成长 <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
