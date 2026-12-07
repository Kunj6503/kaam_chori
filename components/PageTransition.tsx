"use client";
// Page-to-page motion, like a native app: links marked "nav-forward" slide the new page in from
// the right; "‹ Back" links ("nav-back") slide it in from the left. Anything else (sign-in redirects,
// refreshes) just appears. Browsers without View Transitions, and phones with Reduce Motion on, skip it.
import { ViewTransition } from "react";

const DIRECTIONAL = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" };

export const FORWARD = ["nav-forward"];
export const BACK = ["nav-back"];

export default function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={DIRECTIONAL} exit={DIRECTIONAL} default="none">
      {children}
    </ViewTransition>
  );
}
