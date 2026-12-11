# Project guide: Kaam Chori (house cleaning app)

## What it does
A web app (installable on iPhone like a real app) that shows whose week it is to clean the house.
One cleaning duty rotates every week: **Trupti → Unnati → Kunj → Neel → Trupti …**
The person on duty cleans any time Fri–Sun (Monday at the latest) and taps **Done**.
Everyone gets push reminders, and the app keeps a history so nobody "forgets".

## The rules
| Situation | What happens |
|---|---|
| Done Fri, Sat, Sun or Mon | `done`, turn passes to the next person |
| Not done by Monday night | `missed`; that person does the **next 2 weeks**, then the order continues from them (everyone else shifts back 2 weeks) |
| Admin extends to **Tue, Wed or Thu** (picks the day), done after Monday | `late` in history, no penalty |
| Extended but still not done by that day | `missed` the next morning, same penalty as above |
| Admin taps **Remove extension** | Deadline goes back to Monday (undo). Only until Tuesday: later it would make the week missed on the spot, so pick another day instead |
| Not done Monday and **not** extended | Tuesday is "overdue": can't tap Done, but the admin can still extend. Marked `missed` on Wednesday morning |
| **Done tapped by mistake** | "Undo" bar at the top (the cleaner or admin, until the deadline). The week reopens, next week's turn is removed, any penalty week or swap payback it used is given back. Not possible once next week has been swapped |
| Someone misses a penalty week | They owe 2 more on top of what's left (penalties stack) |
| **Swap**: A asks B to take A's week, B accepts | B cleans A's week. A cleans the next week that belongs to B. The order continues as normal, so turns stay equal |
| Swapped-in person misses the week | The penalty goes to whoever missed (B), not A |

**Checklist before "Done":** tapping "I cleaned the house" opens the task list; every task must be ticked before Submit works (the server checks too). Tasks live in `lib/checklist.ts`:
mop the kitchen and hall · clean the microwave and its table · clean the bathroom · collect the garbage from the toilet (only on Unnati's and Trupti's weeks: `onlyFor` in that file) · take the garbage out to the big bin outside · put new garbage bags in the bins. On submit, everyone else gets "✅ X is done with cleaning".

**Calendar** (home screen): only the next turn to be done (this week's, or the next one once it's done) has its Fri, Sat, Sun shaded, in that person's colour. Every other week shows the person's initial on the Saturday (rose if missed). ✓ marks the day someone actually cleaned. Tap a day for details; ‹ › changes month. Shows about 20 weeks back and 16 ahead. Tapping a Monday says it's the last day to clean.

**Calendar views:** a **Month / Stack** switch sits on top of the calendar (each phone remembers the choice). **Stack** lists the turns in order, one row per week: picture, name (or "You"), dates (Fri – Mon, or to the extended day) and tags (*This week*, *Next* (only the very next turn), *In 3 weeks*, *Done ✓ Sat*, *Late*, *Missed*, *Penalty*, *Covering Neel*), grouped under month headings. The card shows the next 5; **⤢** (or "See all") opens the calendar **full screen**: bigger month days, or the whole stack (past weeks faded above, scrolled to this week), up to 16 weeks ahead. ✕ or Escape closes it.

**Forgot password?** On the sign-in screen, tap "Forgot password?", enter your email, and you get an email with a one-time link (1 hour) to choose a new password. Saving it signs you in. Someone who never accepted their invite gets a fresh invite instead. The answer is the same whether the email exists or not, so nobody can use it to find out who has an account. At most one email per person every 2 minutes, even if the button is tapped many times at once. The email is sent after the answer goes back (Next.js `after()`), so the answer takes the same time for every email.

**Updates + badge:** every notification (cleaning done, swaps, penalties, extensions, undo, board posts, reminders) is also saved to an in-app feed. The bell on the home screen shows how many are new; opening **Updates** clears it. On iPhone (added to the Home Screen) the app icon shows the same number. You don't get an update for something you did yourself, **except your own board posts**: the board never stores who wrote a post, so it can't skip the writer (that's what keeps it anonymous). Board updates show only the day, never the time. When the admin removes a post, its update disappears from everyone's feed too.

**Settings** (`/settings`, tap your initial top-right on the home screen): a profile card (your colour, name, role, next turn, weeks cleaned, on-time %, your streak), Account (Change password), App (Reminders, Appearance, Show the intro again), House (admin only: House settings) and Log out (asks first). The home screen only has the schedule itself.

**Name and voice:** the app is called **Kaam Chori** ("work-dodging"). The app speaks plain, friendly English everywhere (buttons, notifications, reminders, Settings, the intro), with **a few Gujarati touches, in Gujarati script, only where they add charm**: the home-screen greeting ("કેમ છો, Trupti? ☀️", "જમ્યા કે નહીં?", "શું ચાલે?", "સૂવાનું નથી?"), the sign-in tagline ("કામચોરી બંધ, સફાઈ ચાલુ."), the intro's first hello, and a handful of roast lines (`lib/roasts.ts`). Keep it that way: Gujarati as seasoning, not everywhere.

**Profile pictures:** in Settings, tap your picture (📷) or **Add photo** to pick one from your phone; **Change photo** / **Remove photo** below it. The phone crops it to a square and shrinks it before uploading; the server then redraws it as a 256×256 WebP with `sharp`, which drops hidden photo data (GPS location, camera) and rejects anything that isn't a real image. It's stored in the database (`members.avatar`), and only signed-in housemates can see it. It shows everywhere a person's initial used to be: home screen (your button top-right, Next up, last weekend), Settings and House settings. No photo = the coloured initial, as before.

**Motion:** pages slide like a native app (opening Settings, Updates, Board or House settings slides in from the right; "‹ Back" slides the other way), your avatar glides from the home screen into the big Settings picture, content rises in card by card on launch (home after the splash, sign-in), rows and buttons react to taps, panels open smoothly and light/dark fades. Built with React's `<ViewTransition>` (`components/PageTransition.tsx`, the "Motion" block at the end of `globals.css`). Phones with **Reduce Motion** on get no animation; browsers without View Transitions just switch pages normally.

**First-time intro:** the first time someone opens the app on a phone, a short tour explains it (welcome, one weekend each, tick the checklist, swaps and penalties, reminders/bell/board, plus an admin step for Kunj). Skip or Next/Back; "Show the intro again" in Settings replays it. Remembered per person per phone.

**Roast card** (top of the home screen): a cheeky one-liner that fits the moment (your weekend is coming, it's the last day, overdue, someone else is on duty, done). Same line all day; 🔄 shows another. Edit the lines in `lib/roasts.ts`.

**Every change can be reversed:**
| Action | Undo |
|---|---|
| Mark as cleaned | "Undo" bar at the top (cleaner or admin, until the deadline) |
| Extend deadline | "Remove extension", or pick another day (admin) |
| Swap request | "Cancel" while waiting |
| Accepted swap / admin swap now | "Undo swap" on the card (either person or admin, until the week is finished) |
| Missed week → penalty | "Forgive penalty" (admin): the penalty week goes to whoever is next, the missed week shows as Excused |
| Remove housemate | "Restore" under Moved out (keeps history, email and password) |
| Reorder | Move them back |
| Reminders on | Switch them off (removes this phone) |
| Mark post as sorted | "Reopen" |
| Admin removes a board post | No undo (asks to confirm first) |

Swap example: Trupti swaps with Unnati → Wk1 Unnati, Wk2 Trupti, Wk3 Kunj, Wk4 Neel, Wk5 Trupti …
Swapping with someone further away (Trupti ↔ Neel) → Wk1 Neel, Wk2 Unnati, Wk3 Kunj, Wk4 Trupti (Neel's turn), Wk5 Trupti (her own turn). Trupti cleans twice in a row there, which is expected: she's paying back the week Neel covered.

**Anonymous board** (`/board`): anyone logged in can post a **request** ("can we not leave dishes overnight?") or **cleaning feedback** on a finished week ("the sink wasn't cleaned properly"), reply, and mark posts as sorted. The writer is never saved: there's no author column in the database, so not even the admin can find out. Only the day is shown, not the exact time. Feedback sends a push to that week's cleaner; a request sends a push to everyone except the writer. The admin can remove rude posts (their updates go too).

Swap rules: only the person on duty (or the admin) can ask; the other person (or the admin) accepts; penalty weeks can't be swapped; possible until Monday. A request nobody accepted by Monday night expires: accepting it on Tuesday says "Too late to swap" and cancels it. Only one request per week is open at a time (a new one replaces the old one). The admin can also **swap now** without the other person accepting (for when someone asked in person).

**House settings (admin only, `/admin`):** change the **address** shown at the top of the home screen (only visible after sign-in, never on the public sign-in screen), and manage housemates: add someone (**name + email**: they get an invite email and join at the end of the rotation), see each person's email and status (**Invited** / **Not invited**; joined people have no chip), move people ↑↓ in the order, and remove someone who moved out. After every invite the admin also sees the link with **Share / copy link**, in case the email doesn't arrive or email isn't set up. Removing logs them out on every phone, stops their reminders, cancels their swap requests and skips them in the rotation; if it's their week right now, it becomes a normal week (never someone else's penalty): back to the person whose swapped week they were covering, or else to the next person in order. "Undo swap" isn't possible once the person who gave the week away has moved out. Their history is kept, and adding the same name again brings them back (with a fresh invite).

**Login (email + password, like a normal app):** the sign-in screen is centered and app-like on desktop and mobile, with the mascot logo and a clear disabled sign-in state until both fields are complete. Sign in with your email and password. Nobody can sign up on their own: the admin **invites** you by email, you tap the link, choose a password (8+ characters, not only spaces) and you're in. Wrong email and wrong password give the same message, "Wrong email or password". 5 wrong passwords in a row → that account is locked for 15 minutes. This also holds for guesses sent all at once, and for the "current password" box in Settings. Change your password in Settings; that signs out your other phones and stops their reminders. Password managers work: iPhone offers a strong password on the invite page and fills it in on the sign-in page.

**No flash on launch:** opening the app while logged out goes straight to the sign-in screen (the server redirects before any page shows, `proxy.ts`). Logged in, you see a splash (logo + "Kaam Chori") until the schedule is ready, then it fades into home. Pages slide one at a time (the old one is gone before the new one shows) and arrive already filled: `lib/client.ts` remembers the last answer of each page's data and home loads Settings, Updates and Board data ahead of time. Phone back gestures don't animate (React's choice), the in-app "‹ Back" links do. Motion work follows `specs/motion.md`.

**Who is admin:** the `is_admin` switch on a housemate in the database (only Kunj, set by `db:setup` / `db:reset`). Email and password only say *which* housemate is signing in; nothing in the app can make someone admin. Every admin action is checked **on the server** on every request (`requireAdmin` / `is_admin` from the database), so hiding buttons isn't the only protection: a non-admin calling an admin URL gets "Only the admin can do this".

**Setting up the admin's sign-in:** while signed in (from before email login), open **Settings → Account → Set email & password**. Shown to anyone signed in who has no password yet. **Emergency only** (not signed in anywhere, e.g. after `db:reset`): `npm run invite -- Kunj you@example.com` prints a one-time link; it needs `.env.local`, so only the person with the project can run it.

**Inviting housemates (admin only): Settings → Invite housemates.** Lists everyone who hasn't joined, with their email box and **Send invite / Resend**, plus **Share link** after sending. The link is just a random one-time code: it contains nothing about the admin, the email doesn't name the admin, and the server refuses to make an invite for the admin account, so an invite can never sign anyone in as admin. (The email is sent *from* the Gmail in `GMAIL_USER`, so use a house/app Gmail if you don't want your own address shown.)

**Stay logged in:** once you log in on a phone, you stay logged in. The login cookie lasts 400 days (the most browsers allow) and every time the app opens, `/api/me` renews it for another 400 days. Log out also turns off reminders on that phone. You're only logged out if you tap Log out, change or reset your password (other phones), the admin removes you, or `SESSION_SECRET` changes. On iPhone, Safari and the Home Screen app keep separate logins, so log in **inside the Home Screen app** once. On Android, Chrome and the installed app share the same login.

Example of a miss: Wk1 Trupti (missed), Wk2 Trupti, Wk3 Trupti, Wk4 Unnati, Wk5 Kunj, Wk6 Neel.

**Reminders** (push, Toronto time; on Vercel's free plan each job can run any time within its hour):
| When | Who | Message |
|---|---|---|
| Thu evening (~6–7 pm) | person on duty | "🧹 Kunj, your cleaning week starts tomorrow" |
| Fri morning (~9–10 am) | person on duty | "🧽 Kunj, your cleaning week starts today" (+ "penalty week" / penalty weeks still owed) |
| Fri morning | **everyone else** | "🎉 Neel, you're free this weekend. Your next turn is Fri, Dec 25, in 3 weeks." (+ penalty weeks owed) |
| Sat, Sun morning | person on duty, if not done | "Kunj, the house still needs cleaning" |
| Mon morning + evening | person on duty, if not done | "Kunj, last day to clean!" / "Kunj, deadline tonight" |
| Mon evening | **next week's cleaner**, only if this week is already done | "🧹 Neel, you're up next" |
| Tue morning | person on duty + Kunj, if not done | "Monday deadline missed" / "Extend or it's missed tomorrow" |
| Wed morning | everyone | "X missed, cleans the next 2 weeks" |
| Anyone taps Done | everyone else | "✅ X is done with cleaning" (body: what was cleaned, and "Next up: Y, from Fri, Dec 11") |
| Swap accepted | the 2 people: their own message with their **new dates**; everyone else: the general swap news | "🔁 Kunj, you're off this week. Your next turn: Fri, Jan 1" |

**Personal reminders rule:** each person gets **at most one** personal message per cron run (the "on duty" one wins). Who gets what is decided in `lib/personal.ts`, a plain function with tests (`tests/personal.test.ts`). "You're up next" waits until this week is done, because a miss would still change the dates.

## How to run it (Windows, in the project folder)
```bash
npm install            # after every change to package.json
npm run db:setup       # safe to re-run: creates any missing tables
npm run dev            # open http://localhost:3000
npm test               # run the automated tests for the rotation rules
npm run db:reset -- --yes   # wipe all test data: fresh start with the 4 housemates, Trupti this week, no accounts
npm run invite -- Kunj you@example.com   # print a one-time invite link (sets up / recovers an account)
npm run icons          # remake every icon size (after replacing assets/logo.jpg)
```
`.env.local` needs: `DATABASE_URL`, `SESSION_SECRET`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`, and for invite/reset emails `GMAIL_USER`, `GMAIL_APP_PASSWORD` (a Google **App password**: Google Account → Security → 2-Step Verification on → App passwords), plus `APP_URL` (the app's public address for links in emails; on Vercel it's filled in automatically if left out). See `.env.example`. `ADMIN_PIN` is no longer used and can be deleted.

**Test the reminder jobs locally** (dev only, `today=` pretends it's that day). In PowerShell, read `CRON_SECRET` from `.env.local` first:
```bash
curl -H "Authorization: Bearer <CRON_SECRET>" "http://localhost:3000/api/cron/morning?today=2026-12-07"
```

**iPhone install guide for housemates:** a picture guide (Safari → Share → Add to Home Screen → sign in → reminders) lives in `Claude outputs/install-guide/` and is published as a Claude artifact you can share.

## Deploy (Vercel)
1. Push the repo to GitHub, then import it at vercel.com (sign in with kunj652003@gmail.com). Framework: Next.js, no other settings to change.
2. In Vercel → Project → Settings → Environment Variables, add from `.env.local`: `DATABASE_URL`, `SESSION_SECRET`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`, and (for invite/reset emails) `GMAIL_USER`, `GMAIL_APP_PASSWORD`. Not needed: `ADMIN_PIN`, `HOUSE_CODE`, `DATABASE_URL_POOLED`. `APP_URL` can be left out: Vercel fills in the address itself.
   **If a deploy fails:** GitHub shows a red ✗ next to the commit; click it → Vercel → **Build Logs**. The first fix (Dec 2026): the build crashed with "DATABASE_URL is missing", because `lib/db.ts` checked for it as soon as the file loaded. It now connects on the first query, so the build works even without settings; the settings are still needed for the app to *run*.
3. Deploy. `vercel.json` registers the 2 daily jobs automatically (Settings → Cron Jobs shows them). The database is the same one you use locally, so `npm run db:setup` already prepared it.
3b. **First sign-in as admin:** add `APP_URL=https://<your-app>.vercel.app` to `.env.local`, run `npm run invite -- Kunj you@example.com`, and open the printed link on your phone (it's valid 7 days, once). Choose your password; you're signed in as admin. Then invite the others from **Settings → Invite housemates**.
4. On each iPhone: open the Vercel URL (or the invite link) in **Safari** → Share → **Add to Home Screen** → open it from the Home Screen → sign in with email + password → **Turn on reminders** → **Send a test**.
   **iPhone with Chrome** works too (iOS 16.4+): open the URL in Chrome → Share icon at the right of the address bar → **Add to Home Screen**. One tap on the icon opens the app full screen; log in once inside it. Settings shows these steps ("Open with one tap") on iPhone until the app is opened from the icon.
   On **Android / Chrome** (or Chrome/Edge on a computer): open the Vercel URL in Chrome → log in → Settings → **Install app** (or Chrome menu ⋮ → Install app / Add to Home screen) → **Turn on reminders** → **Send a test**. Android Chrome and the installed app share one login, so no second login is needed.

## File map
| File | What it does | Used by |
|---|---|---|
| `db/schema.sql` | Creates every table and column (safe to re-run) | `scripts/setup-db.mjs` |
| `scripts/reset-db.mjs` | Wipes all test data (profile photos too) and starts fresh (needs `--yes`) | You, via `npm run db:reset -- --yes` |
| `scripts/setup-db.mjs` | One-time setup: runs the schema, adds the 4 housemates and the first turn | You, via `npm run db:setup` |
| `lib/db.ts` | Creates the shared `sql` database helper from `DATABASE_URL`; `transaction([...])` runs several statements as one; `LOCK` numbers for advisory locks | Every API route |
| `lib/dates.ts` | Date helpers, all in Toronto time: today's date, add days, deadline, "Fri, Dec 4" format | `rotation.ts`, API routes, `page.tsx` |
| `lib/rotation.ts` | The rotation rules as plain functions: phase of a turn, who's next, preview of coming weeks | `api/turns/current/route.ts` |
| `app/api/turns/current/route.ts` | API route: this week's turn, last week's, and the next 3 weeks (also closes overdue weeks first) | `app/page.tsx` |
| `app/page.tsx` | Home screen: this week's card, Done / Extend buttons, reminders, coming up, history | Browser |
| `app/login/page.tsx` | Sign in with email + password, link to Forgot password | Browser |
| `app/forgot/page.tsx` | Forgot password: email me a reset link | Browser |
| `app/set-password/page.tsx` | Opened from an invite or reset email: choose a password, then signed in | Browser |
| `components/PasswordInput.tsx` | Password box with Show/Hide, set up for password managers | login, set-password, Settings |
| `lib/session.ts` | Signed login cookie: set, renew, clear, read who's logged in | All POST routes, `/api/me` |
| `lib/session-cookie.ts` | The cookie's name and signature check, with no database (so `proxy.ts` can use it) | `lib/session.ts`, `proxy.ts` |
| `proxy.ts` | Startup gate: runs before a page renders; no valid login cookie → straight to `/login`, so the home screen never flashes first. `/api/me` deletes an outdated cookie so this catches it next time | Next.js, every in-app page |
| `lib/turns.ts` | DB actions: `createNextTurn`, `closeOverdueTurns` (missed + penalty) | done route, current route, reminders |
| `lib/push.ts` | Sends push notifications with `web-push`; removes dead phone subscriptions | turns, reminders, done/extend/test routes |
| `lib/reminders.ts` | Loads the week + schedule and sends the daily reminders | cron routes |
| `lib/personal.ts` | Decides each person's personal message (on duty, free this weekend, up next, swap) | reminders, swaps |
| `lib/cron-auth.ts` | Checks the `CRON_SECRET`; `?today=` test override in dev | cron routes |
| `app/api/login`, `logout`, `me` | Log in / out / who am I | login page, home page |
| `app/api/turns/[id]/done/route.ts` | Mark a week done (`late` if Tuesday) and create next week | Done button |
| `app/api/turns/[id]/extend/route.ts` | Admin only: extend to Tue, Wed or Thu, or remove the extension | Extend button |
| `app/api/turns/history/route.ts` | Last 20 finished weeks (signed-in only) | home page |
| `app/api/push/subscribe`, `push/test` | Save this phone for reminders / send a test | `ReminderToggle` |
| `app/api/cron/morning`, `cron/evening` | Daily reminder jobs called by Vercel | Vercel (`vercel.json`) |
| `app/api/swaps/route.ts` | Ask someone to take this week (one open request per week) | swap box on home page |
| `app/api/swaps/[id]/respond/route.ts` | Accept/decline a swap; on accept: moves the week + creates a payback | swap request card |
| `app/api/swaps/[id]/cancel/route.ts` | Withdraw a swap request | home page |
| `app/board/page.tsx` | Anonymous board: post requests / feedback, reply, mark sorted, admin remove | Browser (linked from home) |
| `app/api/notes/route.ts` | GET posts + replies + recent weeks; POST a new anonymous post (never saves the author) | board page |
| `app/api/notes/[id]/route.ts` | DELETE a post (admin only) | board page |
| `app/api/notes/[id]/replies/route.ts` | POST an anonymous reply | board page |
| `app/api/notes/[id]/resolve/route.ts` | Mark a post sorted / reopen | board page |
| `lib/notes.ts` | Text check (1–1000 characters) | notes routes |
| `app/admin/page.tsx` | House settings: address, housemates, invites, order, remove/restore | Browser (linked from Settings for admin) |
| `app/api/admin/members/...` | Admin routes: list/add (+ invite), `[id]/invite`, `[id]/move`, `[id]/remove`, `[id]/restore` | admin page |
| `app/api/me/password/route.ts` | Change your own password | `ChangePassword` |
| `app/api/me/account/route.ts` | First-time "Set email & password" while signed in (only if no password yet) | `SetupAccount` |
| `components/SetupAccount.tsx` | "Set email & password" row in Settings | Settings |
| `components/InviteHousemates.tsx` | Admin's "Invite housemates" list in Settings | Settings (admin only) |
| `components/Avatar.tsx` | A housemate's round picture: photo if they have one, else their initial; `refreshAvatars()` after a change; `morph` = glide between pages | home, Settings, House settings |
| `components/AvatarPicker.tsx` | Settings: pick, crop/shrink and upload your photo, or remove it | Settings |
| `lib/avatar-image.ts` | Server side: turns any uploaded photo into a safe 256×256 WebP (no GPS/camera data) with `sharp` | `/api/me/avatar` |
| `app/api/me/avatar`, `avatar/[id]`, `avatars` | Upload/remove your photo; get someone's photo; who has one | Avatar components |
| `components/PageTransition.tsx` | Wraps every page: directional slide for links marked `FORWARD` / `BACK` | all pages |
| `components/ChangePassword.tsx` | "Change password" row | Settings |
| `lib/password.ts` | Password hashing (scrypt) and checking, email clean-up and check | login, password routes, admin |
| `lib/password-rules.ts` | Minimum password length, shared with the pages | pages + `lib/password.ts` |
| `lib/tokens.ts` | One-time invite/reset links (only a SHA-256 hash is stored) | password and invite routes |
| `lib/email.ts` | Sends invite/reset emails through Gmail (`nodemailer`); builds links from `APP_URL` | invites, forgot password |
| `lib/invites.ts` | Make an invite link and email it | admin routes |
| `app/api/password/forgot`, `password/link` | Forgot password; check / use an invite or reset link | forgot + set-password pages |
| `scripts/invite.mjs` | `npm run invite`: invite link from the command line (admin setup/recovery) | you |
| `scripts/make-icons.mjs` | Turns the logo picture `assets/logo.jpg` (mascot hiding behind a broom, orange background) into `icon-192/512.png`, `app/apple-icon.png`, `app/favicon.ico` (close-up of the face) and `public/brand-mark.png` (sign-in screen) | you (`npm run icons`) |
| `lib/admin.ts` | `requireAdmin()` helper | admin routes |
| `lib/ids.ts` | `parseId()`: an id from the address or a request must be a whole number, otherwise 404 / 400 instead of a server error | every `[id]` route, swaps |
| `lib/lockout.ts` | "5 wrong tries → 15 minutes": reserves each try in one statement before checking the password, so parallel guesses can't get past it | login, change password |
| `lib/swaps.ts` | `applySwap()`: move the week + create the payback; `SWAP_PHASES` (when a swap is still allowed) | swaps, swap respond, admin swap now |
| `app/api/turns/[id]/undo/route.ts` | Undo a "Done" tapped by mistake | home page |
| `app/api/turns/[id]/unswap/route.ts` | Undo an accepted swap | home page |
| `app/api/turns/[id]/forgive/route.ts` | Admin: cancel a penalty | home page |
| `app/api/admin/members/[id]/restore/route.ts` | Bring back a removed housemate | admin page |
| `app/api/push/unsubscribe/route.ts` | Turn reminders off on this phone | `ReminderToggle` |
| `components/Calendar.tsx` | Calendar with Month / Stack views and a full-screen mode (⤢): month grid (next turn shaded, initials, ✓) or a list of turns with dates and tags | home page |
| `lib/checklist.ts` | The cleaning tasks (edit here to change them) | current route, done route |
| `lib/house.ts` | Read/save the house address (`settings` table) | current route, admin house route |
| `app/api/admin/house/route.ts` | Admin: view/change the address | House settings page |
| `lib/push.ts` | Saves each message to the updates feed, then sends the push | everything that notifies |
| `lib/activity.ts` | Unread count for the badge | `/api/me` |
| `app/activity/page.tsx` | Updates feed; opening it clears the badge | bell on home |
| `app/api/activity/route.ts`, `activity/seen` | Feed + mark as seen | updates page |
| `lib/client.ts` | `api()`: fetch wrapper that always returns ok/data or a readable error; remembers GET answers (`peek`) and loads pages' data ahead (`prefetch`) | every page |
| `components/ConfirmSheet.tsx` | iOS-style confirmation sheet | home page |
| `app/api/health/route.ts` | Health check for monitoring | uptime monitors |
| `tests/*.test.ts` | Automated tests (`npm test`): rotation, personal reminders, passwords, avatars | you |
| `lib/theme.ts` | Dark by default; Auto (time of day) and Light options, the pre-paint script | layout, `AppearanceRow`, `ThemeClock` |
| `components/ThemeClock.tsx` | Re-checks the time every 5 minutes / when the app reopens | layout |
| `components/AppearanceRow.tsx` | Auto / Light / Dark (default) picker | home page |
| `app/settings/page.tsx` | Settings + profile | avatar on home |
| `app/api/me/profile/route.ts` | Your profile + cleaning stats | Settings |
| `components/Tour.tsx` | First-time intro steps | home page |
| `lib/roasts.ts` | Roast lines for the home screen | home page |
| `components/Celebration.tsx` | Full-screen mascot celebration after cleaning | home page |
| `scripts/make-mascot.mjs` | `npm run mascot`: cuts the four poses out of `assets/poses.jpg` into `public/mascot/` (happy, peek, sleep, panic) | you |
| `components/ReminderToggle.tsx` | "Turn on reminders" box (iPhone install hint, permission, subscribe) | home page |
| `components/InstallRow.tsx` | Settings row: "Open with one tap" steps on iPhone (Safari or Chrome), "Install app" button on Chrome/Edge/Android (`INSTALL_SCRIPT` in the layout catches Chrome's install offer early) | settings page, layout |
| `public/sw.js` | Service worker: shows push notifications, opens app on tap | the phone |
| `app/manifest.ts`, `app/apple-icon.png`, `public/icon-*.png` | Make it installable with an icon | the phone |
| `vercel.json` | Schedules: morning job 14:00 UTC, evening job 23:00 UTC | Vercel |
| `app/layout.tsx` | Wraps every page: title, mobile viewport | Next.js |
| `app/globals.css` | Styles | `layout.tsx` |
| `.env.local` | Your secret `DATABASE_URL` (never committed) | `lib/db.ts`, setup script |
| `.env.example` | Template showing which secrets are needed | You |
| `CLAUDE.md`, `AGENTS.md` | Rules for AI tools working on this project | Claude |

(Files you wrote yourself will be marked ✍️.)

## How data flows
```
browser opens /  →  page.tsx runs fetch("/api/turns/current")
                 →  app/api/turns/current/route.ts
                       → sql: latest 2 turns + members      →  Neon database
                       → getPhase(turn, today)               (lib/rotation.ts)
                       → previewSchedule(...) next 3 weeks   (lib/rotation.ts)
                 ←  Response.json({ today, current, previous, upcoming })
page.tsx: setCurrent(data.current), setPrevious(data.previous), setUpcoming(data.upcoming)  →  screen
```

## Phases of a turn (from `getPhase`)
| Phase | When (Toronto time) |
|---|---|
| `upcoming` | before the Friday |
| `open` | Fri, Sat, Sun |
| `last-day` | Monday |
| `extended` | Tuesday, only if admin extended |
| `overdue` | deadline passed, still pending (the daily job will mark it `missed`) |
| `done` / `late` / `missed` | finished |

**Weeks always start on a Friday.** The database itself refuses any other start day (the `turns_week_start_friday` rule in `db/schema.sql`), so even a bug or a hand edit can't create a Tuesday week.

## Database tables
**members**: `id`, `name`, `position` (rotation order), `is_admin` (only Kunj), `penalty_weeks_owed` (+2 when someone misses), `active` (false = moved out), `email` (lower-case, unique), `password_hash` (scrypt hash; empty = hasn't joined yet), `session_version` (+1 logs them out everywhere), `failed_logins`, `locked_until`. Old, unused: `pin_hash`, `pin_encrypted`, `pin_reset_requested_at`.

Profile pictures live on **members** too: `avatar` (the 256×256 WebP bytes, or empty) and `avatar_version` (+1 on every change, so phones fetch the new picture instead of a cached one).

**auth_tokens**: one-time links. `member_id`, `kind` (`invite` 7 days / `reset` 1 hour), `token_hash` (SHA-256 of the link's token, never the token itself), `expires_at`, `used_at`, `created_at`.

**turns**: one row per cleaning week. `member_id` (who actually cleans), `slot_member_id` (whose place in the rotation it is; differs only after a swap), `swapped`, `week_start` (the Friday), `kind` (`regular` or `penalty`), `status` (`pending` / `done` / `late` / `missed`), `swap_payback_id` (the payback a swap created, so it can be undone), `excused` (missed but forgiven), `checklist` (task ids ticked when done), `extended_until` (the day the admin extended to, or empty; the old `extended` true/false is kept in sync), `done_at` (when they tapped Done)

**swap_requests**: `turn_id`, `from_member_id`, `to_member_id`, `status` (`pending` / `accepted` / `declined` / `cancelled`)

**paybacks**: after an accepted swap: `member_id` will clean the next week whose slot is `slot_member_id`. `used_turn_id` is set once that week is created.

**push_subscriptions**: one row per phone with reminders on.

**settings**: `key`, `value` (currently just `address`).

**activity**: the updates feed: `member_id` (empty = everyone), `except_member_id` (who did it; never set for board posts), `title`, `body`, `anonymous`, `note_id` (the board post it's about; removing the post removes the update), `created_at`. `members.last_seen_activity_id` marks what each person has seen.

**notes**: anonymous posts: `kind` (`request` / `feedback`), `body`, `turn_id` (the week, for feedback), `resolved`, `created_at`. **No author column, on purpose.**

**note_replies**: `note_id`, `body`, `created_at`. No author column either.

## Contracts (API routes)
| URL | Method | Request body | Response | Errors |
|---|---|---|---|---|
| `/api/login` | POST | `{ email, password }` | `{ member }` + sets cookie | 400 missing, 401 wrong email or password, 429 locked |
| `/api/password/forgot` | POST | `{ email }` (no login needed) | `{ ok, message }` (same answer for any email) | 400 |
| `/api/password/link?token=` | GET | none | `{ kind, name, email }` | 410 expired/used |
| `/api/password/link` | POST | `{ token, password }` | `{ member }` + sets cookie | 400 weak password, 410 expired/used |
| `/api/me/password` | POST | `{ currentPassword, newPassword, endpoint? }` (`endpoint` = this phone's reminders, kept) | `{ ok: true }` | 401 not logged in / wrong current password, 400 weak new password, 429 too many wrong tries |
| `/api/me/account` | POST | `{ email, password }` | `{ ok: true }` | 401, 400, 409 email taken / already has a password |
| `/api/me/avatar` | POST | the image file as the body | `{ version }` | 401, 400 not an image, 413 too big (8 MB) |
| `/api/me/avatar` | DELETE | none | `{ ok: true }` | 401 |
| `/api/avatar/:id?v=` | GET | none | the picture (WebP), cached privately | 401, 404 no picture |
| `/api/avatars` | GET | none | `{ avatars: { [memberId]: version } }` | 401 |
| `/api/admin/house` | GET / POST | POST: `{ address }` | `{ address }` | 401, 403, 400 (3–120 characters) |
| `/api/admin/members` | GET | none | `{ members: [{ id, name, position, is_admin, active, email, joined, invited, penalty_weeks_owed }] }` | 401, 403 |
| `/api/admin/members` | POST | `{ name, email }` | `{ member, link, emailed }` | 401, 403, 400, 409 already in the house / email taken |
| `/api/admin/members/:id/invite` | POST | `{ email? }` | `{ link, emailed }` | 401, 403 not admin / target is the admin, 400, 404, 409 already joined / email taken |
| `/api/admin/members/:id/move` | POST | `{ direction: "up" or "down" }` | `{ ok: true }` | 401, 403, 400, 404 |
| `/api/admin/members/:id/remove` | POST | none | `{ member: { id, active: false }, takenBy }` | 401, 403, 400 can't remove yourself, 404 |
| `/api/turns/:id/undo` | POST | none | `{ turn: { id, status: "pending" } }` | 401, 403, 404, 409 not done / next week swapped, 400 after deadline |
| `/api/logout` | POST | `{ endpoint? }` (this phone's reminders, removed) | `{ ok: true }` | none |
| `/api/me` | GET | none (also renews the login cookie) | `{ member: { id, name, is_admin }, unread }` | 401 not logged in |
| `/api/me/profile` | GET | none | `{ member, stats: { cleaned, on_time, late, missed, streak } }` | 401 |
| `/api/activity` | GET | none | `{ items: [{ id, title, body, anonymous, created_at, created_day, unread }], unread }` | 401 |
| `/api/activity/seen` | POST | none | `{ ok: true }` | 401 |
| `/api/turns/:id/done` | POST | `{ checklist: [task ids] }` (all required) | `{ turn: { id, status }, next: { name, kind, week_start } }` | 401, 403 not your week, 404, 409 already finished, 400 not started / deadline passed |
| `/api/turns/:id/extend` | POST | `{ until: "YYYY-MM-DD" }` (Tue/Wed/Thu) or `{ until: null }` to remove | `{ turn: { id, extended_until } }` | 401, 403 not admin, 404, 409 finished / not extended, 400 bad day / too late |
| `/api/turns/history` | GET | none | `{ turns: [{ id, name, week_start, kind, status, extended, done_at }] }` (20 weeks) | 401 not logged in, 500 |
| `/api/push/subscribe` | POST | `{ subscription: { endpoint, keys: { p256dh, auth } } }` | `{ ok: true }` | 401, 400 invalid |
| `/api/push/test` | POST | none | `{ sent }` | 401, 404 no phone subscribed |
| `/api/cron/morning`, `/api/cron/evening` | GET | header `Authorization: Bearer CRON_SECRET` | `{ slot, today, missed, sent }` | 401 wrong secret, 500 |
| `/api/swaps` | POST | `{ turnId, toMemberId, now? }` (`now: true` = admin swaps immediately; reply `{ swapped: { to_name } }`) | `{ request: { id, to_name } }` | 401, 403 not your week, 404, 400 penalty week / too late / same person |
| `/api/swaps/:id/respond` | POST | `{ accept: true or false }` | `{ request: { id, status } }` | 401, 403 not asked, 404, 409 already answered / week changed / too late (after Monday) |
| `/api/swaps/:id/cancel` | POST | none | `{ request: { id, status: "cancelled" } }` | 401, 403, 404, 409 |
| `/api/notes` | GET | none | `{ notes: [{ id, kind, body, resolved, created_day, week_start, week_name, replies: [{ id, body, created_day }] }], weeks: [{ id, week_start, name }] }` | 401 |
| `/api/notes` | POST | `{ kind, body, turnId? }` (`turnId` required for feedback) | `{ note: { id } }` | 401, 400 bad kind / empty or too long / no week |
| `/api/notes/:id` | DELETE | none | `{ ok: true }` | 401, 403 not admin, 404 |
| `/api/notes/:id/replies` | POST | `{ body }` | `{ reply: { id } }` | 401, 400, 404 |
| `/api/notes/:id/resolve` | POST | `{ resolved: true or false }` | `{ note: { id, resolved } }` | 401, 404 |
| `/api/turns/:id/unswap` | POST | none | `{ turn: { id, name } }` | 401, 403, 404 no swap, 409 finished / payback already scheduled / that person moved out |
| `/api/turns/:id/forgive` | POST | none | `{ turn: { id, name } }` | 401, 403 not admin, 404, 409 not a pending penalty week / already forgiven |
| `/api/admin/members/:id/restore` | POST | none | `{ member: { id, name, joined } }` | 401, 403, 404 |
| `/api/push/unsubscribe` | POST | `{ endpoint }` | `{ ok: true }` | 401, 400 |
| `/api/turns/current` | GET | none | `{ today, current: { id, member_id, name, slot_name, week_start, deadline, kind, status, extended, extended_until, latest_extension, swapped, swap_from_id, swap_from_name, excused, done_at, phase }, previous: (same shape) or null, upcoming: [{ week_start, member_id, name, kind, swapped, slot_name }] (16 weeks), checklist: [{ id, label }], address, members: [{ id, name }], swapRequests: [...] }` | 401 not logged in, 404 if no turns yet, 500 |

Every `:id` in a URL must be a whole number; anything else (`abc`, `1.5`, `-1`) gets 404.

## Decisions
- **PWA instead of native iOS app:** native needs a Mac + Xcode and a $99/year Apple account to get it onto 4 phones. A PWA installs from Safari ("Add to Home Screen") and supports push on iOS 16.4+.
- **Next.js:** frontend and backend (API routes) in one project, easy to deploy on Vercel.
- **Neon Postgres + `@neondatabase/serverless`:** free hosted database that works well with Vercel.
- **Turns stored as rows (not calculated with math):** because of the penalty rule, the schedule can't be worked out with simple "week number ÷ 4" maths. Storing one row per week also gives us the history for free.
- **`penalty_weeks_owed` counter:** when someone misses, add 2. When creating next week's turn, if the current person still owes weeks, they get it again (and the counter goes down by 1); otherwise it passes to the next position.
- **Time zone `America/Toronto`:** the house is in Ontario. Dates are kept as `"YYYY-MM-DD"` strings in Toronto time, so "is it Monday?" is answered for Ontario, not for the server (Vercel servers run in UTC).
- **Rules in `lib/rotation.ts` with no database code:** they can be tested with fake data, and the API route just feeds them real rows.
- **"Current turn" = the newest row in `turns`:** when someone finishes, the next week's row is created right away (Part 3), so the newest row is always the one to show.
- **`await connection()` in API routes:** tells Next.js to run the route on every request. Without it, `next build` tries to run the route once and save the answer.
- **Login: email + password with admin invites, not open sign-up.** It's a private house app, so only people the admin invites can get in. Passwords are scrypt hashes (salted, never stored or viewable). Invite and reset links are random 32-byte tokens; only their SHA-256 hash is in the database, each works once and expires (invite 7 days, reset 1 hour). Login and Forgot password answer the same way whether an email exists or not, and unknown emails take the same time, so nobody can find out who has an account. Emails go through Gmail with an App password (free, fine for a few emails a week); links use `APP_URL`, never the request's address, so a fake request can't make the server email a link to another site. The cookie holds member id + `session_version`, signed with HMAC, so bumping the version (password change/reset, removal) logs that person out everywhere. Replaced the earlier PINs (which the admin could view).
- **Moved-out people are deactivated, not deleted:** their history and old turns still point at them.
- **Undo Done deletes the next week's turn:** it was created by Done, so undoing removes it and gives back what it used. Blocked once next week was swapped, because untangling that could break the equal-turns rule.
- **Two daily cron jobs, not hourly:** Vercel's free plan allows cron jobs only once a day and may run them any time within the hour. Morning = 14:00 UTC (9 am EST / 10 am EDT), evening = 23:00 UTC (6 pm EST / 7 pm EDT).
- **Missed weeks are closed on Wednesday, not Tuesday:** so Kunj can still extend on Tuesday. Also closed whenever someone opens the app, in case a cron run is skipped.
- **Swaps use "slot" + "payback" instead of editing future weeks:** future weeks don't exist as rows yet. Each turn keeps its rotation slot, so the order never drifts, and a payback row remembers who owes whom one week. The next time that person's slot comes up, the payback is used.
- **Anonymous by design, not by hiding:** instead of saving the author and hiding it in the app, we never save it, so it can't leak from the database either. The logged-in id is used only to skip the writer when sending the push. Exact times are hidden (day only) so timing doesn't give people away. Downside: posts can't be edited or deleted by their writer.
- **Double taps and taps at the same moment are safe:** each action first *claims* the row it changes (`UPDATE … WHERE status = 'pending' RETURNING id`); only the request that gets a row back carries on, the others get 409. Where a check and a write must happen together (rotation order, swap requests, reset links) they run in one `transaction()` behind an advisory lock (`pg_advisory_xact_lock`), so the second request waits for the first. Found by sending 10–40 requests at once in the full test (`TEST_REPORT.md`).
- **Push via `web-push` + VAPID keys:** the standard way to send Web Push; works on iPhone only when the app is opened from the Home Screen (iOS 16.4+).

## Design
"Sunny": warm and encouraging, iOS-style. Warm canvas `#fbf7f1`, white cards, ink `#2b2118`, orange accent `#d8692a`; on your own week the hero card is a sunrise gradient with "You're up! You've got this 💪", a days-left ring and a dark "Let's do it" button. Below it: a house streak card (finished weeks in a row without a miss), a thank-you card for last week's cleaner, and "Next up" tiles in each person's colour. After submitting, a full-screen "Nice work!" moment appears: the mascot jumps and sparkles burst (`components/Celebration.tsx`; still picture with Reduce Motion). **Dark mode by default** (Dec 2026): a phone with no saved choice opens in dark mode, and the installed app's splash screen is dark too (`app/manifest.ts`). Picking **Auto** in Appearance makes the **theme follow the time of day** (phone's clock): morning 5–11 sunrise peach card, afternoon 11–5 sunny yellow, evening 5–8 sunset coral→lavender, night 8 pm–5 am dark mode (neutral greys, orange highlights). The greeting changes too (Morning ☀️ / Hey 👋 / Evening 🌇 / Night 🌙). It switches by itself while the app is open. **Appearance** on the home screen: Auto / Light / Dark (default), saved on that phone only. People who already picked Light or Auto keep their choice. A tiny script in `app/layout.tsx` sets `data-theme` and `data-time` on `<html>` before the page shows, so there's no flash. Large titles and names use SF Pro Rounded (`ui-rounded`) on iPhone; body text uses the system font. Lists are grouped inset lists like iOS Settings. The home screen's hero card shows who's on duty with a day strip (Fri–Mon plus extension days). All colors are CSS variables at the top of `app/globals.css`. The page pads around the notch and home bar (`viewportFit: "cover"` + `env(safe-area-inset-*)`).

## Reliability (professional touches)
- **No blank screens:** a loading placeholder while data loads; if loading fails, a clear message with **Try again**; no internet → "No connection. Check your internet and try again." (`lib/client.ts` never throws). An error after a tap floats at the bottom of the screen (seen even when scrolled down) and clears by itself once loading works again. If a tap is refused because the week changed on another phone (409), the home screen reloads first.
- **Always current:** the home screen reloads when you come back to the app and every minute while it's open.
- **Feedback for every action:** a short toast ("Swap request sent", "Penalty forgiven", ...).
- **Confirm before consequences:** an iOS-style sheet before undo cleaning, undo swap, swap now, forgive penalty and remove extension (`components/ConfirmSheet.tsx`).
- **Server-side checks:** every rule (who can act, deadlines, checklist) is enforced by the API, not just hidden in the UI. Updates use `WHERE status = 'pending'` so two taps at once can't double-count (see Decisions).
- **Tests:** `npm test` runs `tests/rotation.test.ts` (order, moved-out people, penalties, swaps, phases, deadlines, Toronto time, checklist).
- **Accessibility:** text meets WCAG AA contrast (4.5:1) in light and dark mode: grey text is `--muted`, orange text is `--accent-text` (a darker shade of the brand orange, which stays on buttons). Escape closes the confirm sheet, the intro and the full-screen calendar; dialogs move focus inside when they open. Checked with axe.
- **Health check:** `GET /api/health` → `{ ok, database }` (503 if the database is down) for uptime monitors.

## Glossary
- **PWA**: a website that can be installed on the Home Screen and behave like an app (full screen, icon, notifications).
- **API route**: a file named `route.ts` inside `app/api/...`; it runs on the server and answers `fetch` requests.
- **`DATABASE_URL`**: the secret connection string for your Neon database.
- **Schema**: the SQL that defines the tables and their columns.
- **Seed**: putting the first starting data (the 4 housemates) into the database.
- **`"use client"`**: tells Next.js this page runs in the browser, so it can use `useState`/`useEffect`.
- **Time zone**: the local clock of a place. `America/Toronto` is the official name for Ontario's.
- **`Intl.DateTimeFormat`**: built-in JavaScript tool that formats a date for a given time zone.
- **`JOIN`**: SQL that combines rows from two tables, here each turn with its member's name.
- **`::text`**: Postgres "convert to text"; we send dates as `"2026-12-04"` strings, not Date objects.
- **Slot**: whose place in the rotation a week is (`slot_member_id`).
- **Payback**: an owed week created by a swap; used automatically when the right slot comes up.
- **Phase**: our word for where a turn is right now (`open`, `last-day`, ...).
- **Cookie**: small value the browser sends with every request; we keep the logged-in member id in it.
- **HMAC signature**: a code made from the value + `SESSION_SECRET`; if someone edits the cookie, the code won't match.
- **Service worker** (`public/sw.js`): a script the phone keeps running in the background to receive pushes.
- **Push subscription**: the phone's unique push address + encryption keys, stored in `push_subscriptions`.
- **VAPID keys**: a key pair that proves the pushes come from our server.
- **Cron job**: a URL Vercel calls on a schedule (`vercel.json`).
- **`CRON_SECRET`**: password Vercel sends to the cron URLs so strangers can't trigger reminders.
- **Transaction**: several SQL statements that succeed or fail together (`transaction()` in `lib/db.ts`).
- **Advisory lock** (`pg_advisory_xact_lock`): a numbered lock in Postgres; a second request asking for the same number waits until the first one's transaction ends.
- **`after()`** (from `next/server`): runs work after the answer has been sent, so the visitor doesn't wait for it (and can't time it).
- **409**: the HTTP code for "conflict": the thing you tapped changed in the meantime.
- **`ON CONFLICT DO NOTHING`**: "if this row already exists, skip it". This makes the setup script safe to run twice.

## Status / next steps
- [x] Part 1: project, database, 4 housemates saved
- [x] Part 2: rotation logic ("whose week is it?") and the home screen
- [x] Part 3: Done button, history, admin extension, login
- [x] Part 4: installable on iPhone
- [x] Part 5: push notifications and scheduled reminders
- [x] Swaps with paybacks (equal turns)
- [x] Anonymous board (requests, cleaning feedback, replies)
- [x] Admin-managed housemates (PINs at first, now email invites)
- [x] Admin picks extension day + remove extension, admin swap now, undo Done
- [x] Undo for every schedule change (swap, penalty, removal, reminders)
- [x] iOS-style redesign with dark mode
- [x] Calendar, cleaning checklist, done notification, welcome address, Forgot PIN
- [x] Stay logged in (cookie renewed on every app open)
- [x] Email + password login: admin invites, forgot/reset password by email, change password
- [x] Invites from the admin's Settings; admin sets own email & password in Settings; admin account can't be invited
- [x] Profile pictures (safe, small, signed-in only) and smooth native-style motion
- [x] Calendar: Month / Stack views, full-screen mode, 16 weeks ahead
- [x] New mascot logo (made with Gemini), turned into every icon size by `npm run icons`
- [x] Works in Google Chrome / Android: Install app row, device-specific notification help
- [x] Personal notifications for everyone (names, own next turn, penalty weeks, swap dates)
- [x] Address editable in House settings, updates feed + bell badge
- [x] Sunny design, loading/error states, toasts, confirm sheets, auto-refresh, tests, health check
- [x] Theme by time of day + Appearance override
- [x] Dark mode by default
- [x] Separate Settings page with profile, first-time intro
- [x] Roast card on the home screen
- [x] Full test (`TEST_REPORT.md`) and all 33 bugs fixed (parallel taps, lockout, swaps cut-off, moved-out people, reminders after log out, accessibility…). Needs `npm run db:setup` once on the real database (new `activity.note_id` column)
- [x] Database rule: a cleaning week can only start on a Friday (also needs `npm run db:setup` on the real database)
- [ ] Part 6: deploy to Vercel, test on all 4 phones
