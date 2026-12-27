import { Link } from "react-router-dom";

const MARK_DARK = "/brand/aike-mark.png";
const MARK_LIGHT = "/brand/aike-mark-light.png";
const WORDMARK_DARK = "/brand/aike-wordmark.png";
const WORDMARK_LIGHT = "/brand/aike-wordmark-light.png";

/**
 * Aike's special geometric A — extracted from the supplied brand artwork.
 * The supplied artwork is the source of truth; the light variant is a
 * lime-tile / ink-A recolor for dark stages.
 */
export function LogoMark({
  size = 36,
  inverted = false,
  className = "",
}: {
  size?: number;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <img
      className={`logo-mark ${className}`.trim()}
      src={inverted ? MARK_LIGHT : MARK_DARK}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
    />
  );
}

/** The italic serif "Aike" wordmark, transparent-background artwork only. */
export function LogoWordmark({
  inverted = false,
  className = "",
}: {
  inverted?: boolean;
  className?: string;
}) {
  return (
    <img
      className={`brand-wordmark ${className}`.trim()}
      src={inverted ? WORDMARK_LIGHT : WORDMARK_DARK}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
    />
  );
}

export function Logo({
  tone = "dark",
  onClick,
}: {
  tone?: "dark" | "light";
  onClick?: () => void;
}) {
  const light = tone === "light";
  return (
    <Link to="/" className={`brand brand--${tone}`} aria-label="Aike 首页" onClick={onClick}>
      <LogoMark inverted={light} />
      <LogoWordmark inverted={light} />
    </Link>
  );
}
