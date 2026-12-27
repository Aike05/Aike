import { LoaderCircle, TriangleAlert } from "lucide-react";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "确认",
  cancelLabel = "先不要",
  tone = "danger",
  loading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} className="confirm-panel" labelledBy="confirm-title" dismissible={!loading}>
      <div className="confirm-dialog">
        <span className={`confirm-dialog__icon ${tone === "danger" ? "confirm-dialog__icon--danger" : ""}`}>
          <TriangleAlert size={22} aria-hidden="true" />
        </span>
        <h2 id="confirm-title">{title}</h2>
        <p>{description}</p>
        <div className="confirm-dialog__actions">
          <button type="button" className="btn btn--soft" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${tone === "danger" ? "btn--danger" : "btn--primary"}`}
            onClick={onConfirm}
            disabled={loading}
            data-autofocus
          >
            {loading ? <LoaderCircle size={16} className="btn__spinner" aria-hidden="true" /> : null}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
