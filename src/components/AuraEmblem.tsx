import type { CSSProperties } from "react";
import { getArchetype } from "../lib/catalog";
import { AuraIcon } from "./Icons";

interface AuraEmblemProps {
  archetypeId: string | null | undefined;
  level?: number;
  size?: number;
  variant?: "light" | "dark";
  showLevel?: boolean;
  className?: string;
}

export function AuraEmblem({
  archetypeId,
  level = 1,
  size = 148,
  variant = "light",
  showLevel = true,
  className = "",
}: AuraEmblemProps) {
  const archetype = getArchetype(archetypeId);
  if (!archetype) return null;
  const style = {
    "--aura-color": archetype.color,
    "--aura-size": `${size}px`,
  } as CSSProperties;

  return (
    <div
      className={`aura aura--${variant} ${className}`}
      style={style}
      role="img"
      aria-label={`${archetype.name}角色徽章，等级 ${level}`}
    >
      <span className="aura__halo" aria-hidden="true" />
      <svg className="aura__rings" viewBox="0 0 200 200" fill="none" aria-hidden="true">
        <circle cx="100" cy="100" r="94" stroke="currentColor" strokeOpacity=".22" strokeWidth="1" strokeDasharray="1 7" strokeLinecap="round" />
        <circle cx="100" cy="100" r="82" stroke="currentColor" strokeOpacity=".32" strokeWidth="1.2" />
        <path d="M 35 140 A 82 82 0 0 1 74 25" stroke="var(--aura-color)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M 166 60 A 82 82 0 0 1 128 176" stroke="#D6F36A" strokeOpacity=".8" strokeWidth="2" strokeLinecap="round" strokeDasharray="3 7" />
        <circle cx="100" cy="100" r="63" fill="currentColor" fillOpacity=".055" stroke="currentColor" strokeOpacity=".22" strokeWidth="1" />
        <circle cx="100" cy="18" r="3.6" fill="var(--aura-color)" />
        <circle cx="165" cy="140" r="2.4" fill="#D6F36A" fillOpacity=".9" />
        <path d="M 18 100 A 82 82 0 0 1 27 63" stroke="currentColor" strokeOpacity=".5" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
      <span className="aura__orbit aura__orbit--a" aria-hidden="true" />
      <span className="aura__orbit aura__orbit--b" aria-hidden="true" />
      <div className="aura__core">
        <AuraIcon glyph={archetype.glyph} strokeWidth={1.45} />
      </div>
      {showLevel && (
        <span className="aura__level">
          <span className="aura__level-dot" aria-hidden="true" />
          Lv.{level}
        </span>
      )}
    </div>
  );
}
