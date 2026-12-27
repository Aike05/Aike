import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { LoaderCircle, Play } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

interface DemoButtonProps {
  className?: string;
  label?: string;
  loadingLabel?: string;
  withIcon?: boolean;
}

export function DemoButton({
  className = "btn btn--ghost",
  label = "先体验演示",
  loadingLabel = "正在准备演示空间…",
  withIcon = false,
}: DemoButtonProps) {
  const { startDemo } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    if (loading) return;
    setLoading(true);
    try {
      await startDemo();
      navigate("/app");
    } catch (error) {
      toast(error instanceof Error ? error.message : "演示空间暂时无法打开，请稍后再试", "error");
      setLoading(false);
    }
  }

  return (
    <button type="button" className={className} onClick={handleClick} disabled={loading}>
      {loading ? (
        <LoaderCircle size={17} className="btn__spinner" aria-hidden="true" />
      ) : withIcon ? (
        <Play size={15} fill="currentColor" aria-hidden="true" />
      ) : null}
      {loading ? loadingLabel : label}
    </button>
  );
}
