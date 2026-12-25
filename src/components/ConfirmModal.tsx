import { AlertTriangle } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'جی ہاں، حذف کریں',
  cancelLabel = 'منسوخ کریں',
  danger = true,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
      <div className="modal-card">
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            margin: '0 auto 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: danger ? 'var(--deficit-bg)' : 'var(--gold-50)',
            color: danger ? 'var(--deficit)' : 'var(--gold-600)',
          }}
        >
          <AlertTriangle size={28} />
        </div>
        <h3 id="confirm-modal-title" className="modal-title">
          {title}
        </h3>
        <p className="modal-text">{message}</p>
        <div className="modal-actions">
          <button
            id="confirm-modal-yes-btn"
            type="button"
            className={danger ? 'btn btn-danger' : 'btn btn-primary'}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
          <button
            id="confirm-modal-cancel-btn"
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
