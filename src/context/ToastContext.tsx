import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, TriangleAlert, Zap } from "lucide-react";

type ToastTone = "default" | "xp" | "error";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone, duration?: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((message: string, tone: ToastTone = "default", duration = 2800) => {
    const id = nextId.current;
    nextId.current += 1;
    // Keep at most two toasts on screen: one status toast and one XP toast.
    // A newer toast of the same tone replaces the older one, so rapid actions
    // such as pause -> resume never show contradictory states together.
    setItems((prev) => [...prev.filter((item) => item.tone !== tone).slice(-1), { id, message, tone }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, duration);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="toast-stack" role="status" aria-live="polite" aria-atomic="false">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`toast toast--${item.tone}`}
              onClick={() => dismiss(item.id)}
              aria-label={`${item.message}（点击关闭）`}
            >
              <span className="toast__icon" aria-hidden="true">
                {item.tone === "error" ? <TriangleAlert size={17} /> : item.tone === "xp" ? <Zap size={17} fill="currentColor" /> : <CheckCircle2 size={17} />}
              </span>
              <span>{item.message}</span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
