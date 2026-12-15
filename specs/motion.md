# Feature Spec: Smooth Navigation, Transition Lifecycle & Startup Routing

## 1. Context & Goal
- **Problem:** 
  1. App startup briefly renders an unintended or intermediate screen before redirecting to the target initial route.
  2. Screen transitions drop frames (lag) and feel janky.
  3. Two screens overlap simultaneously in the viewport during route changes.
- **Goal:** Achieve single-screen exclusivity during transitions, eliminate startup route flashes, and ensure smooth (target 60fps+) navigation transitions.
- **Out of Scope:** Redesigning screen UI layouts, adding new application features, or modifying backend API payloads.

## 2. User Flows & Acceptance Criteria

### Flow 1: Cold App Startup (Eliminating Random Page Flash)
- [x] **Authenticated / Initialized User:** When the app opens, a splash/loading state remains visible until auth/storage state resolves, then transitions directly to the intended home screen with zero intermediate route flashes.
- [x] **Unauthenticated / First-Time User:** When the app opens without valid session/onboarding state, it routes directly to the login/onboarding screen without briefly mounting the home screen first.

### Flow 2: Screen-to-Screen Navigation (Eliminating Dual Screens & Lag)
- [x] **Forward Navigation:** When a user triggers navigation from Screen A to Screen B, Screen A exits cleanly (or stays neatly stacked underneath) without overlapping interactive elements or ghosting over Screen B.
- [x] **Backward Navigation:** When navigating back from Screen B to Screen A, the transition completes smoothly without duplicate mounts or visible frame drops.
- [ ] **Rapid Taps (Debounce / Lock):** When a user taps a navigation trigger twice rapidly, the router ignores duplicate pushes and does not mount two instances of Screen B.

## 3. Technical Contracts & Root-Cause Fixes

### A. Startup Gate (`AppRoot` / `AuthGate` / `RouterInitializer`)
- **Rule:** Do not mount the primary navigator/router outlet until async hydration (auth token, persisted state, feature flags) reaches a settled `READY` state.
- **State Machine:** `INITIALIZING` (render Splash/Loader) -> `READY` (determine initial route once) -> `MOUNTED`.
- **Anti-Pattern to Remove:** Rendering `<HomeScreen />` by default and running a `useEffect` / `onMount` redirect to `<LoginScreen />`.

### B. Transition Lifecycle & Compositing
- **Single Active Exit/Enter:** Configure the router/transition container so exiting screens are either unmounted cleanly before entrance or isolated in separate non-overlapping stacking layers (`position: absolute` / native stack cards with opaque backgrounds).
- **GPU-Accelerated Properties Only:** Restrict transition animations strictly to `transform` (`translateX`, `translateY`, `scale`) and `opacity`. Remove transitions on `width`, `height`, `top`, `left`, or heavy box-shadows.
- **Defer Heavy Work Until Transition Completes:** Heavy data fetching, large list rendering, or complex state updates on the incoming screen must wait until the transition animation finishes (e.g., `InteractionManager.runAfterInteractions`, `onTransitionEnd`, or `requestAnimationFrame`).

### C. Target Files to Audit & Modify
- `[Entry / Root Router File]` — Add initialization gate before rendering routes; lock initial route resolution.
- `[Navigation / Transition Wrapper]` — Fix exit/enter modes (e.g., `mode="wait"` for web AnimatePresence, opaque card backgrounds for mobile stacks, or single-instance route guards).
- `[Heavy Destination Screens]` — Wrap expensive mount effects or data fetches so they do not block the main thread mid-transition.

## 3b. How this fits Kaam Chori (checked against the code, Dec 2026)
This is a Next.js 16 web app using React `<ViewTransition>`, not React Native. So: `InteractionManager`, `AnimatePresence mode="wait"` and native stack cards don't apply. During a View Transition the old page is a still snapshot you can't tap, so overlap means visual crossfade timing only (Task 2). Next's `<Link>` doesn't mount a page twice (Task 3: verify, don't build). Task 4 means: pages fetch after mounting, so content can arrive mid-slide.

### Launch splash (added after phone testing)
- [x] Logged in: the logo and "Kaam Chori" on the app background (no "Cleaning" placeholder heading) until the schedule is ready, then a fade into home; plays once per app open.

### Fixed after phone test (2026-12-11)
- [x] iPhone showed Home and Settings drawn on top of each other mid-slide. Cause: the root snapshot had `animation: none`, so Safari kept the old and new copies blended on screen. Now the old root copy is hidden (`display: none`), so the worst case is a clean instant swap.

### Known limit
Browser back (Android back gesture, Safari swipe-back) doesn't animate: React skips view transitions for history navigation on purpose. In-app "‹ Back" links do animate.

## 4. Implementation Tasks
- [x] **Task 1 (Startup Gate):** *Done: `proxy.ts` checks the login cookie's signature before any page renders and redirects to `/login`; `/api/me` deletes outdated cookies so they're caught next time. Logged-in users see the home skeleton (the splash) until data arrives.* Centralize async initialization (auth/storage check) at the app root. Block router mounting behind a splash screen until the exact initial route is determined.
- [x] **Task 2 (Fix Dual-Screen Overlap):** Audit the router/transition container. Ensure outgoing screens either complete their exit before incoming screens enter, or have opaque backgrounds and proper `z-index` isolation. *Done: the old page fades out in 120 ms before the new one starts (`globals.css` section 1), the root no longer crossfades, and only `transform`/`opacity` animate. Card "rise" now only plays on launch (`.page.rise`), not during slides. Directions fixed: "Show the intro again" slides back, the set-password → forgot link slides forward.*
- [x] **Task 3 (Navigation Lock / Debounce):** *Checked, nothing to build: Next's `<Link>` never mounts a page twice; a second tap just starts the same navigation again.* Prevent duplicate route pushes when navigation triggers are tapped rapidly.
- [x] **Task 4 (Decouple Heavy Mount Work):** *Done (adapted): `lib/client.ts` remembers every GET answer (`peek`); pages start from it and refresh in the background. Home prefetches Settings, Updates and Board data; Settings prefetches House settings for the admin. So pages slide in already filled.* Move heavy computations, heavy chart/list mounts, and non-critical API calls on destination screens to run *after* the transition animation settles.
- [ ] **Task 5 (Verify & Profile):** Test cold starts (logged in and logged out), rapid back/forth navigation, and verify no overlapping DOM nodes/views or frame drops occur.