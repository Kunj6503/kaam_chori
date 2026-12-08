"use client";
// Reminders row: registers the service worker and subscribes / unsubscribes this phone.

import { useEffect, useState } from "react";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

// This phone's reminders address, or "" if reminders aren't on here (or the browser can't do push)
export async function pushEndpoint(): Promise<string> {
  try {
    if (!("serviceWorker" in navigator)) return "";
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    return subscription?.endpoint ?? "";
  } catch {
    return "";
  }
}

// Log out: stop this phone's reminders in the browser too, so the next person starts with them off
export async function unsubscribeThisPhone() {
  try {
    const registration = await navigator.serviceWorker?.getRegistration("/");
    await (await registration?.pushManager.getSubscription())?.unsubscribe();
  } catch {
    // nothing to do
  }
}

type State = "loading" | "unsupported" | "install-first" | "off" | "on" | "blocked";

// Where to turn notifications back on, per device
function unblockHint(isIOS: boolean, installed: boolean): string {
  if (isIOS) return "Allow in Settings › Notifications › Kaam Chori.";
  if (installed) return "Blocked. Allow in your phone's Settings › Apps › Kaam Chori › Notifications.";
  return "Blocked. In Chrome, tap the icon left of the address › Permissions › Notifications › Allow.";
}

export default function ReminderToggle() {
  const [state, setState] = useState<State>("loading");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState({ isIOS: false, installed: false });

  useEffect(() => {
    async function check() {
      const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const installed =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      setDevice({ isIOS, installed });

      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setState(isIOS && !installed ? "install-first" : "unsupported");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const existing = await registration.pushManager.getSubscription();
      if (Notification.permission === "denied") setState("blocked");
      else setState(existing ? "on" : "off");
      // Make sure the server still has this phone for the person signed in now
      // (a password change or reset elsewhere removes it)
      if (existing) {
        fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscription: existing }),
        }).catch(() => {});
      }
    }
    check().catch(() => setState("unsupported"));
  }, []);

  async function turnOn() {
    setMessage("");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setState("blocked");
      return;
    }
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
    });
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscription }),
    });
    if (!res.ok) {
      setMessage((await res.json()).error);
      return;
    }
    setState("on");
  }

  async function turnOff() {
    setMessage("");
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      });
      await subscription.unsubscribe();
    }
    setState("off");
  }

  async function toggle() {
    setBusy(true);
    try {
      if (state === "on") await turnOff();
      else await turnOn();
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setMessage("Sending…");
    const res = await fetch("/api/push/test", { method: "POST" });
    const data = await res.json();
    setMessage(res.ok ? "Sent. Check your notifications." : data.error);
  }

  if (state === "loading") return null;

  const hint =
    state === "install-first"
      ? "Tap Share, then Add to Home Screen, and open the app from there."
      : state === "unsupported"
        ? "This browser can't show reminders."
        : state === "blocked"
          ? unblockHint(device.isIOS, device.installed)
          : state === "on"
            ? null
            : "Get a nudge when it's your week.";

  return (
    <div className="row">
      <span className="row-icon">🔔</span>
      <div className="row-main">
        <div className="row-title">Reminders</div>
        {hint && <div className="row-sub">{hint}</div>}
        {state === "on" && (
          <div className="row-sub">
            On for this phone.{" "}
            <button className="link" onClick={sendTest}>
              Send a test
            </button>
          </div>
        )}
        {message && <div className="row-sub">{message}</div>}
      </div>
      {(state === "on" || state === "off") && (
        <button
          className={`switch ${state === "on" ? "on" : ""}`}
          role="switch"
          aria-checked={state === "on"}
          aria-label="Reminders"
          disabled={busy}
          onClick={toggle}
        />
      )}
    </div>
  );
}
