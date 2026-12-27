import { LogoMark } from "./Logo";

export function BootScreen({ label = "正在点亮你的空间…" }: { label?: string }) {
  return (
    <div className="boot-screen" role="status" aria-live="polite">
      <div className="boot-screen__mark">
        <LogoMark size={44} />
      </div>
      <span>{label}</span>
    </div>
  );
}
