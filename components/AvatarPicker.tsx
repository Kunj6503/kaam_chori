"use client";
// Settings profile card: tap your picture to add or change it; "Remove photo" goes back to your initial.
// The photo is cropped to a square and shrunk on the phone first, so the upload is small and quick.

import { useRef, useState } from "react";
import Avatar, { refreshAvatars, useAvatarVersions } from "./Avatar";

// Centre-crop to a square, max 512 px, as JPEG
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const out = Math.min(512, side);
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    canvas
      .getContext("2d")!
      .drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.9)
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function AvatarPicker({ id, name, color }: { id: number; name: string; color: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const hasPhoto = !!useAvatarVersions()[id];

  async function upload(file: File) {
    setMessage("");
    setBusy(true);
    try {
      let body: Blob = file;
      try {
        body = await shrink(file);
      } catch {
        // the phone couldn't read it here; let the server try the original
      }
      const res = await fetch("/api/me/avatar", { method: "POST", headers: { "Content-Type": body.type || "application/octet-stream" }, body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setMessage(data.error ?? "Couldn't save the photo. Try again.");
      else refreshAvatars();
    } catch {
      setMessage("No connection. Check your internet and try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = ""; // picking the same photo again still works
    }
  }

  async function remove() {
    setMessage("");
    setBusy(true);
    const res = await fetch("/api/me/avatar", { method: "DELETE" });
    setBusy(false);
    if (!res.ok) return setMessage("Couldn't remove the photo. Try again.");
    refreshAvatars();
  }

  return (
    <>
      <button
        type="button"
        className="avatar-edit"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label={hasPhoto ? "Change profile photo" : "Add profile photo"}
      >
        <Avatar id={id} name={name} className="profile-avatar" style={{ background: color, opacity: busy ? 0.5 : 1 }} morph="my-avatar" />
        <span className="avatar-badge" aria-hidden="true">📷</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
        }}
      />
      <div className="avatar-actions">
        <button type="button" className="link" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Saving…" : hasPhoto ? "Change photo" : "Add photo"}
        </button>
        {hasPhoto && !busy && (
          <button type="button" className="link danger" onClick={remove}>
            Remove photo
          </button>
        )}
      </div>
      {message && <p className="section-foot" role="alert" style={{ textAlign: "center" }}>{message}</p>}
    </>
  );
}
