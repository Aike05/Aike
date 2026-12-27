import { useEffect, useState, type CSSProperties } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { Modal } from "./Modal";
import { AuraEmblem } from "./AuraEmblem";
import { useAuth } from "../context/AuthContext";
import { formatNumber } from "../lib/catalog";

interface LevelUpInfo {
  level: number;
  title: string;
}

export function LevelUpOverlay() {
  const { state } = useAuth();
  const [info, setInfo] = useState<LevelUpInfo | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<LevelUpInfo>;
      if (custom.detail?.level) setInfo(custom.detail);
    };
    window.addEventListener("aike:levelup", handler);
    return () => window.removeEventListener("aike:levelup", handler);
  }, []);

  return (
    <Modal open={Boolean(info)} onClose={() => setInfo(null)} className="levelup-panel" labelledBy="levelup-title">
      {info && state ? (
        <div className="levelup">
          <div className="levelup__confetti" aria-hidden="true">
            {Array.from({ length: 16 }).map((_, index) => (
              <i
                key={index}
                style={
                  {
                    left: `${6 + ((index * 37 + 11) % 88)}%`,
                    background: ["#d6f36a", "#ff9d7d", "#94adff", "#f8df9b"][index % 4],
                    animationDelay: `${(index % 6) * 0.28}s`,
                    "--drift": `${(index % 2 === 0 ? 1 : -1) * (10 + (index % 4) * 7)}px`,
                    "--turn": `${180 + index * 55}deg`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <span className="levelup__eyebrow">
            <Sparkles size={14} /> LEVEL UP · 角色升级
          </span>
          <div className="levelup__emblem">
            <span className="levelup__rays" aria-hidden="true" />
            <AuraEmblem archetypeId={state.user.archetypeId} level={info.level} size={206} variant="dark" showLevel={false} className="aura--pulse" />
          </div>
          <h2 id="levelup-title">
            Lv.{info.level} <span>{info.title}</span>
          </h2>
          <p>每一次认真的完成，都在把你带到这里。<br />新的章节，已经为你翻开。</p>
          <div className="levelup__stats">
            <div>
              <strong className="num">{formatNumber(state.stats.xp)}</strong>
              <span>累计 XP</span>
            </div>
            <div>
              <strong className="num">{state.stats.currentStreak} 天</strong>
              <span>当前连续</span>
            </div>
          </div>
          <button type="button" className="btn btn--lime btn--lg levelup__btn" onClick={() => setInfo(null)} data-autofocus>
            继续向前 <ArrowRight size={17} />
          </button>
        </div>
      ) : null}
    </Modal>
  );
}
