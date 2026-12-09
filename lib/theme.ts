// Dark mode by default. "auto" = by time of day: light from 5 am to 8 pm, dark at night,
// with a different hero colour for morning, afternoon and evening.
// Someone can pick Auto or Light on their phone (saved in this browser only).
export type ThemePref = "auto" | "light" | "dark";
export type TimeOfDay = "morning" | "afternoon" | "evening" | "night";

export function timeOfDay(hour: number): TimeOfDay {
  if (hour < 5 || hour >= 20) return "night";
  if (hour < 11) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

// Runs before the page paints (inlined in app/layout.tsx), so there's no flash of the wrong theme.
// Keep it in sync with timeOfDay() above.
export const THEME_SCRIPT = `(function(){
  var pref = "dark";
  try { pref = localStorage.getItem("theme") || "dark"; } catch (e) {}
  var h = new Date().getHours();
  var t = (h < 5 || h >= 20) ? "night" : h < 11 ? "morning" : h < 17 ? "afternoon" : "evening";
  var theme = pref === "auto" ? (t === "night" ? "dark" : "light") : pref;
  var root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-time", t);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name", "theme-color"); document.head.appendChild(meta); }
  meta.setAttribute("content", theme === "dark" ? "#0d0d0f" : "#fbf7f1");
})();`;

export function applyTheme() {
  new Function(THEME_SCRIPT)();
}

export function getPref(): ThemePref {
  try {
    const value = localStorage.getItem("theme");
    return value === "light" || value === "auto" ? value : "dark";
  } catch {
    return "dark";
  }
}

export function setPref(pref: ThemePref) {
  try {
    if (pref === "dark") localStorage.removeItem("theme"); // dark is the default
    else localStorage.setItem("theme", pref);
  } catch {
    // storage blocked: the choice just won't be remembered
  }
  applyTheme();
}
