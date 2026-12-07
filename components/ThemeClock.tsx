"use client";
// Keeps the theme in step with the clock while the app stays open (e.g. switches to dark at 8 pm).
import { useEffect } from "react";
import { applyTheme } from "@/lib/theme";

export default function ThemeClock() {
  useEffect(() => {
    const timer = setInterval(applyTheme, 5 * 60_000);
    const onVisible = () => document.visibilityState === "visible" && applyTheme();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
