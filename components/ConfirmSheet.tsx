"use client";
// iOS-style confirmation sheet for actions with consequences.
import { useEffect } from "react";

export type ConfirmRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
};

export default function ConfirmSheet({ request, onClose }: { request: ConfirmRequest | null; onClose: () => void }) {
  // Escape works like Cancel (keyboard users)
  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [request, onClose]);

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
