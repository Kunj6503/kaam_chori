"use client";
// "Install app" row: on Chrome / Edge / Android a real Install button; on iPhone (Safari or Chrome)
// the steps for Share › Add to Home Screen, since iPhone browsers can't install from a button.
// Chrome fires `beforeinstallprompt` when the page loads; INSTALL_SCRIPT in the layout catches it early
// and keeps it on window, so this row can use it later when Settings is opened.

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type WindowWithPrompt = Window & { __installPrompt?: InstallEvent | null };

// Runs in <head> before React loads, so the event is never missed
export const INSTALL_SCRIPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__installPrompt=e;window.dispatchEvent(new Event("installable"))});window.addEventListener("appinstalled",function(){window.__installPrompt=null;window.dispatchEvent(new Event("installable"))});`;

export default function InstallRow() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [iphone, setIphone] = useState<null | "chrome" | "safari">(null);

  useEffect(() => {
    const w = window as WindowWithPrompt;
    const update = () => {
      setPrompt(w.__installPrompt ?? null);
      // iPhone/iPad, not yet opened from the Home Screen icon: show the Add to Home Screen steps
      const ua = navigator.userAgent;
      const installed = (navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIphone(/iPhone|iPad|iPod/.test(ua) && !installed ? (/CriOS/.test(ua) ? "chrome" : "safari") : null);
    };
    update();
    window.addEventListener("installable", update);
    return () => window.removeEventListener("installable", update);
  }, []);

  if (iphone) {
    const where = iphone === "chrome" ? "the Share icon (□↑) at the right of the address bar" : "Share (□↑) at the bottom";
    return (
      <div className="row">
        <span className="row-icon">📲</span>
        <div className="row-main">
          <div className="row-title">Open with one tap</div>
          <div className="row-sub">
            Tap {where}, then <b>Add to Home Screen</b>. Open Kaam Chori from that icon and log in once there.
          </div>
        </div>
      </div>
    );
  }

  if (!prompt) return null; // already installed, or this browser can't install apps

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    (window as WindowWithPrompt).__installPrompt = null; // each prompt can only be used once
    setPrompt(null);
  }

  return (
    <button className="row tappable" onClick={install}>
      <span className="row-icon">📲</span>
      <div className="row-main">
        <div className="row-title">Install app</div>
        <div className="row-sub">Adds Kaam Chori to your home screen, opens full screen.</div>
      </div>
      <span className="chevron">›</span>
    </button>
  );
}
