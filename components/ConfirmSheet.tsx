"use client";
// iOS-style confirmation sheet for actions with consequences.

export type ConfirmRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
};

export default function ConfirmSheet({ request, onClose }: { request: ConfirmRequest | null; onClose: () => void }) {
  if (!request) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div className="sheet" role="alertdialog" aria-modal="true" aria-labelledby="sheet-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-card">
          <p id="sheet-title" className="sheet-title">{request.title}</p>
          <p className="sheet-message">{request.message}</p>
          <button
            className={`sheet-action ${request.destructive ? "destructive" : ""}`}
            autoFocus
            onClick={() => {
              onClose();
              request.onConfirm();
            }}
          >
            {request.confirmLabel}
          </button>
        </div>
        <button className="sheet-cancel" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
