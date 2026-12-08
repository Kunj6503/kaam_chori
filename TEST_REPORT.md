# Kaam Chori: test report

**Date:** Dec 8, 2026 · **Tested against:** a Neon **test branch**, never the real database · **Spec:** `PROJECT_GUIDE.md`

> **Fix status (Dec 8, 2026): all 33 bugs are fixed** on branch `fix/test-report-bugs`, one commit per bug ("Fix BUG-NN: …"). Each fix was re-tested against the test branch: parallel API calls for the race bugs, the browser for the screen bugs, and axe (0 issues on every page, light and dark) for BUG-29. `npm test`, lint and `next build` pass. The guide differences are fixed in `PROJECT_GUIDE.md`. **Before deploying:** run `npm run db:setup` once on the real database (new `activity.note_id` column, BUG-14). The rest of this report is kept as it was found.

**How it was tested.** The app ran from a copy of the project in a temp folder, on its own ports (3100 in dev mode, 3101 as a production build), with push sending and email switched off. All test accounts used `@example.com` addresses, so nothing reached your housemates. Four kinds of tests:
- About 400 API calls made by test scripts.
- Real browser walkthroughs, using Chromium at desktop size and Chromium and WebKit (Safari's engine) at iPhone 13 size, in light and dark.
- Accessibility scans with axe.
- `npm test`, `npm run lint` and `npm run build`.

Dates were changed in the test database to create Thursday, Monday, Tuesday, Wednesday, penalty and extension situations. The `?today=` override was used only on the cron routes.

Labels used below:
- **Reproduced:** I made it happen.
- **Suspected:** found only by reading the code.
- **Pass:** I ran it and it behaved as the guide says.

---

## 1. Summary

**Verdict: not ready to hand to the house yet, but close.** The everyday path works well:
- Sign in, see whose week it is, tick the checklist and submit, undo, swap, extend, miss, forgive, board, reminders and the calendar all behave as the guide describes.
- The rotation maths, including the guide's own swap and miss examples, came out exactly right.
- Admin pages refuse non-admins on the server.
- Tests, lint and build all pass.

The problems are in four areas: **double taps and two people acting at once** (no transactions), **unusual admin sequences** (removing someone mid-week), **privacy leaks** (data visible while logged out, a shared phone after logging out), and **a possible iPhone crash** after signing in.

**Top 5 things to fix**
1. **BUG-01:** Pressing Undo twice at once double-counts. One penalty week became 4.
2. **BUG-02:** Anyone, even logged out, can read the house address, everyone's names and the full schedule from `/api/turns/current`.
3. **BUG-03:** On a shared phone, after Log out the next person sees the previous person's half-typed Change password form, with a Show button.
4. **BUG-04:** The 5-try lockout can be beaten by sending guesses at the same time: 22 of 40 parallel guesses were checked.
5. **BUG-05:** The page crashed in WebKit, the engine Safari uses, right after signing in or creating an account (3 out of 3 times, dev and production). **Check this on a real iPhone first.**

---

## 2. Automated checks

| Check | Result |
|---|---|
| `npm test` | **Pass**: 31 of 31 tests in 4 files |
| `npm run lint` | **Pass**: no errors or warnings |
| `npm run build` | **Pass**: compiled, type-checked, 37 pages generated |
| `npm run db:setup` (re-run) | **Pass**: safe to run again, added nothing twice |
| `npm run db:reset` without `--yes` | **Pass**: refuses and explains |
| `npm run db:reset -- --yes` | **Pass** (but see BUG-30: profile photos survive) |
| `npm run invite -- Kunj …` | **Pass**: prints a one-time link |

---

## 3. Coverage

| Feature | Result | Notes |
|---|---|---|
| Login (email + password) | **Pass** | Same message for wrong email or wrong password. Email isn't case-sensitive. Sign in is disabled until both fields are filled |
| Lockout after 5 wrong tries | **Fail** | Works one at a time (15 minutes). Beaten by parallel guesses (BUG-04) |
| Stay logged in (400-day cookie) | **Pass** | Cookie is HttpOnly, SameSite=Lax, and Secure in production |
| Invites (admin) | **Pass** | Resend cancels the old link. The admin can't be invited. Already-joined people are refused. The link works once |
| Invite email delivery | Not tested | Email was switched off on purpose. The link is shown to the admin instead (that part **passes**) |
| Forgot password / reset | **Fail** | The flow works, the 1-hour expiry works, and reset signs out other phones. Response time reveals which emails have accounts (BUG-08). Parallel requests bypass the 2-minute limit (BUG-09) |
| Forgot password for someone who never joined | **Pass** | Sends a fresh invite instead |
| Change password | **Pass** | Signs out other phones and keeps this one signed in. No limit on guessing the current password (BUG-22) |
| Set email & password (first time) | **Pass** (API only) | Refused once a password exists |
| Done + checklist | **Pass** | Server checks every task. Unnati and Trupti get the toilet task, others don't. Two taps at once: one counted, one refused |
| Undo Done | **Fail** | Single undo works and is blocked after the deadline and after next week is swapped. Parallel undo double-counts (BUG-01), and an edge case leaves an extra payback (BUG-11) |
| Extend (Tue/Wed/Thu) | **Pass** | Rejects Monday, Friday and junk. Finishing after Monday shows `late` |
| Remove extension | **Fail** | Works on Tuesday. On Wednesday or Thursday it instantly marks the week missed, with no warning (BUG-12) |
| Missed week + stacked penalties | **Pass** | Marked missed on Wednesday. +2 weeks. Missing a penalty week adds 2 more. Opening the app 5 times at once didn't double-count |
| Forgive penalty | **Pass** | Week goes to the next person and the miss shows as Excused. Three parallel taps all said "OK" (BUG-24, Low) |
| Swaps (ask / accept / decline / cancel) | **Pass** | Both guide examples match exactly. Permissions are right. Penalty weeks can't be swapped |
| Swap accepted after the deadline | **Fail** | A request made on Monday can still be accepted on Tuesday or Wednesday (BUG-13) |
| Paybacks | **Pass** | A full cycle came out Neel, Unnati, Kunj, Trupti, Trupti, as the guide says |
| Admin swap now | **Pass** | Only the admin can use it. Asks first |
| Undo swap | **Fail** | Works normally. Can give the week to someone who moved out (BUG-07) |
| Anonymous board | **Fail** | Posting, replies, sorted/reopen and admin remove all work, and no author is stored. Feedback without a week freezes the page (BUG-10). Removed posts stay in Updates (BUG-14) |
| Updates feed + bell badge | **Pass** | Opening Updates clears the badge. Board items show the day only. Small issues: BUG-19, BUG-20 |
| App icon badge (iPhone) | Not tested | Needs a real iPhone with the app on the Home Screen |
| Reminders: cron jobs | **Pass** | Every day Thu to Wed, morning and evening, for a regular week, the admin's own week, an extended week, a penalty week, "up next", Christmas/New Year and both daylight saving weeks. Wrong secret gets 401. Production ignores `?today=` |
| Push delivery | Not tested | Push sending was switched off on purpose, and headless browsers block notifications |
| Calendar: month | **Pass** | Next turn shaded, initials on Saturday, the year boundary works. Two small issues (BUG-26, BUG-27) |
| Calendar: stack | **Pass** | Remembers the choice after reload. "See all" works. Two rows say "Next" (BUG-26) |
| Calendar: full screen | **Pass** | Opens, switches view, goes 16 weeks ahead, ✕ and Escape close it |
| Settings + profile stats | **Pass** | Weeks cleaned, on-time %, streak |
| Profile photo | **Pass** | Stored as 256×256 WebP with GPS and camera data removed. Text files, empty files, files over 9 MB, broken JPGs and 81-megapixel images are all refused with a clear message |
| House settings: address | **Pass** | 3 to 120 characters. HTML is shown as plain text, so it's safe |
| House settings: add | **Pass** | Two parallel adds of the same name gave server errors (BUG-18) |
| House settings: reorder | **Fail** | Works one tap at a time. Parallel moves gave two people the same position (BUG-17) |
| House settings: remove / restore | **Fail** | Logs them out, stops reminders, cancels their swaps, keeps history, and Restore keeps their password. Removing someone on a penalty week gives the penalty to someone else (BUG-06) |
| First-time intro | **Pass** | 5 steps for housemates, shown once per person, and "Show the intro again" works. The admin's 6th step was **not tested** in the browser |
| Themes (Auto / Light / Dark) | **Pass** | Saved per phone and survives reload. Automatic switching by time of day was **not tested** |
| Install flow | **Partly tested** | Manifest, icons and service worker files all load. The Install button and Add to Home Screen need a real phone |
| Logged-out access to pages | **Pass** | Every page sends you to sign in |
| Logged-out / non-admin access to APIs | **Fail** | All admin routes refuse non-admins. Two routes answer logged-out visitors (BUG-02) |
| No internet | **Fail** | Home shows "No connection" and Try again works. The board freezes (BUG-10). The error stays after reconnecting (BUG-25) |
| Toronto midnight / daylight saving | **Pass** | "Today" flips at Toronto midnight, including on both daylight saving nights. Deadlines over month, year and leap-day boundaries are correct |
| Accessibility | **Fail** | Contrast failures in light mode and two screen-reader structure errors (BUG-29) |

---

## 4. Bugs

Line numbers point at the most likely place to fix. Screenshots are in `test-screenshots/`.

### Critical / High

**BUG-01: Parallel Undo double-counts (High, reproduced)**
- Steps: Trupti is on a penalty week and owes 1 more. She taps Done. Then she and the admin tap Undo at the same moment (or a slow phone sends it twice).
- Expected: the week reopens and she owes 1.
- Actual: all 4 undo calls succeeded and she owed **4**. Without a penalty, two undos both succeeded and everyone got two "↩️ Cleaning not done after all" updates.
- Likely place: `app/api/turns/[id]/undo/route.ts:59` and `:65`. The check happens before the changes, and the final update has no `AND status IN ('done','late')`, so every call passes. These steps need to run as one database transaction, or the first step needs to claim the row.

**BUG-02: Logged-out visitors can read house data (High, reproduced)**
- Steps: with no login, open `/api/turns/current` or `/api/turns/history`.
- Expected: 401, as for every other data route. The guide says the address is "only visible after sign-in, never on the public sign-in screen".
- Actual: 200, with the address, every housemate's name and id, the schedule, swap requests and history. Opening it also runs the "close missed weeks" step.
- Likely place: `app/api/turns/current/route.ts:27` and `app/api/turns/history/route.ts:5` need `getSessionMember()`.

**BUG-03: Shared phone: the next person sees the previous person's typing (High, reproduced)**
- Steps: in one browser tab, Neel opens Settings → Change password and types into both boxes. He taps Log out → Log out. Unnati signs in on the same tab and opens Settings.
- Expected: a fresh Settings page.
- Actual: Unnati's Settings opened with **Neel's Change password form still open and filled in** (17 characters in each box, with a Show button). For a moment the home screen also greeted "Neel" before switching to "Unnati". Screenshot: `p4-05-next-user-settings.png`.
- Likely place: `app/settings/page.tsx:62`. `router.replace("/login")` keeps earlier pages alive in memory (Next.js 16 with `cacheComponents` keeps visited pages in the background). Logging out should do a full page load, for example `window.location.href = "/login"`, so nothing is kept.

**BUG-04: The lockout can be beaten with parallel guesses (High, reproduced)**
- Steps: send 40 wrong-password logins for one email at the same moment, with the correct password last.
- Expected: at most 5 checked, then locked.
- Actual: **22 passwords were checked** (401 "wrong") before the lock held (18 got 429). In my run the correct one arrived after the lock, but with fewer guesses it could get through.
- Likely place: `app/api/login/route.ts:45`. The counter goes back to 0 when the lock starts, and each request reads the old value. Count with one atomic update (`… SET failed_logins = failed_logins + 1 … RETURNING`) and lock when it reaches 5, without resetting until the lock ends.

**BUG-05: The page crashes in WebKit after signing in (High if it happens on iPhone, reproduced in the test engine)**
- Steps: in WebKit at iPhone 13 size, sign in (or create an account from an invite).
- Expected: the home screen.
- Actual: "Page crashed", 3 out of 3 times in both dev and production builds. Chromium was fine. Opening pages directly and moving between Home and Settings did **not** crash. With View Transitions switched off, it did not crash.
- Likely place: `components/PageTransition.tsx:14`, the page change animation on the redirect after login.
- Note: this is Playwright's WebKit on Windows, not real Safari. Test it on an iPhone before anything else (see section 7).

**BUG-06: Removing someone on a penalty week passes the penalty to an innocent person (High, reproduced)**
- Steps: Trupti is on a penalty week. The admin removes Trupti.
- Expected: the next person gets a normal week (or the admin is asked).
- Actual: Unnati gets the week **marked `penalty`**, so her history says she was punished.
- Likely place: `app/api/admin/members/[id]/remove/route.ts:40`. It should also set `kind = 'regular'`.

**BUG-07: "Undo swap" can give the week to someone who moved out (High, reproduced)**
- Steps: the admin swaps Trupti's week to Neel (swap now). The admin removes Trupti. Then someone taps "Undo swap (back to Trupti)".
- Expected: refused, or a clean outcome.
- Actual: the week belongs to **Trupti, who is inactive**. She can't sign in, reminders go nowhere and only the admin can mark it done.
- A related case, also reproduced: removing the person who is *covering* a swap gives the week to the original person, but the card still offers "Undo swap (back to Trupti)" on Trupti's own week.
- Likely place: `app/api/turns/[id]/unswap/route.ts:32` (check `active`). Also, removing a housemate should clear `swap_payback_id` on that week.

### Medium

**BUG-08: Forgot password timing reveals which emails have accounts (reproduced)**
- A known email took about 145 ms and an unknown one about 60 ms, every time over 6 tries.
- The guide says "unknown emails take the same time".
- Sign in has the same gap, but smaller (about 110 ms vs 88 ms).
- Likely place: `app/api/password/forgot/route.ts:17`. Send the answer first and create the link afterwards, or wait a fixed time.

**BUG-09: Parallel "Forgot password" requests bypass the 2-minute limit (reproduced)**
- 10 requests at once created 10 links, which would mean 10 emails.
- Likely place: `app/api/password/forgot/route.ts` with `lib/tokens.ts` `sentRecently`. It checks and inserts separately.

**BUG-10: The board freezes after any failed request (reproduced)**
- Steps:
  - (a) Choose Cleaning feedback, write text, don't pick a week, then tap Post.
  - (b) Or go offline and tap Post.
- Expected: a message like "Pick which cleaning week" or "No connection".
- Actual:
  - (a) The server answers 500 because `Number(undefined)` reaches SQL.
  - The page then shows nothing, and **every button on the board stays disabled** until reload.
  - Screenshots: `bug-feedback-stuck.png`, `bug-offline-board.png`.
- Likely place:
  - `app/api/notes/route.ts:63`: check `turnId` before querying.
  - `app/board/page.tsx:42`: `res.json()` throws on an empty response, so `busy` never resets. Use `api()` from `lib/client.ts`, like the home page does.
  - `app/admin/page.tsx` has the same pattern (suspected).

**BUG-11: Undo Done can leave an extra payback (reproduced)**
- Steps:
  1. Neel owes Unnati a week (payback).
  2. Trupti taps Done, which creates next week for Neel as the payback.
  3. The admin swaps that week to Kunj (swap now), which creates a second payback.
  4. Trupti taps Undo.
- Expected: undo blocked, because next week was swapped.
- Actual: undo was allowed. The week was deleted and Neel now owes **two** paybacks, one of them for a swap that no longer exists.
- Likely place: `app/api/turns/[id]/undo/route.ts:53`. The "swapped" check ignores a swap made on top of a payback week. Also check `swap_payback_id`.

**BUG-12: Removing an extension on Wednesday or Thursday marks the week missed without warning (reproduced)**
- Steps: the week is extended to Thursday. On Wednesday the admin taps Remove extension.
- Expected: a warning, since the confirm sheet says "The deadline goes back to Monday".
- Actual: the next time anyone opens the app, the week is **missed** and the person owes 2 penalty weeks.
- Likely place: `app/api/turns/[id]/extend/route.ts:27` and the message at `app/page.tsx:611`. Block it after Tuesday, or say "this marks the week missed".

**BUG-13: A swap request can be accepted after swaps close (reproduced)**
- Steps: Trupti asks Neel on Monday. Neel accepts on Tuesday.
- Expected: refused, because new requests are refused on Tuesday ("This week can't be swapped anymore").
- Actual: accepted. Neel is now on an **overdue** week he never agreed to on time. If accepted on Wednesday, Neel was immediately marked **missed** with penalty weeks.
- Likely place: `app/api/swaps/[id]/respond/route.ts:44`. Use the same phase check as `app/api/swaps/route.ts`.

**BUG-14: A removed board post stays in everyone's Updates (reproduced)**
- The admin removes a rude post, but its text ("💬 New anonymous request: …") is still in every housemate's Updates feed.
- Likely place: `app/api/notes/[id]/route.ts:11`. The feed row isn't linked to the post. Store the note id, or blank out matching feed rows.

**BUG-15: Reminders keep going to a phone after Log out or a password change (reproduced)**
- Unnati turned on reminders, then logged out: her subscription stayed. She changed her password: it still stayed.
- On a shared or sold phone, the old owner's reminders keep arriving.
- The guide only promises this for "Remove housemate".
- Likely place: `app/api/logout/route.ts` (delete this phone's subscription) and `app/api/me/password/route.ts`.

**BUG-16: The push subscribe route accepts any web address (reproduced)**
- `endpoint: "http://127.0.0.1:9/x"` and non-text values were saved with 200. The server will later send requests to whatever address is stored.
- Likely place: `app/api/push/subscribe/route.ts:16`. Accept only `https://` addresses, and only strings.

**BUG-17: Reordering at the same time gives two people the same position (reproduced)**
- Three ↑/↓ moves sent at once left Unnati and Neel **both at position 3**, so the rotation order is unclear.
- Likely place: `app/api/admin/members/[id]/move/route.ts:24`. Two separate updates with no transaction.

**BUG-18: Adding the same new name twice at once gives server errors (reproduced)**
- 3 parallel "add Twin" requests: one 200 and two 500s with no message.
- Likely place: `app/api/admin/members/route.ts:44`/`:57`. Catch the duplicate-name error and return 409. Two adds can also get the same position (suspected).

### Low

**BUG-19: Writers get their own anonymous update (reproduced; the guide may need updating)**
- Neel posted a request and his own bell showed "💬 New anonymous request".
- The guide says "You don't get an update for something you did yourself".
- Cause: `lib/push.ts:82` deliberately doesn't store who posted, which protects anonymity. Probably the guide should explain this exception.

**BUG-20: The badge number and the Updates page disagree (reproduced)**
- With 45 unseen updates, the home badge counted 45 ("9+") but Updates showed only 40.
- Likely place: `app/api/activity/route.ts:22` (LIMIT 40) vs `lib/activity.ts:7`.

**BUG-21: A broken id in the address gives a server error instead of 404 (reproduced)**
- `/api/turns/abc/done`, `…/undo`, `…/extend`, `/api/swaps/abc/respond`, `/api/notes/abc/replies`, `/api/admin/members/abc/remove`, `…/restore`, `/api/avatar/abc` and `/api/turns/99999999999/done` all gave 500. Only `move` gave a proper 404.
- Fix: check `Number.isSafeInteger(id)` in one helper.

**BUG-22: No limit on guessing the current password in Change password (reproduced)**
- 8 wrong tries in a row, all answered with no lock. This needs someone already signed in, so it's Low.

**BUG-23: A password of 8 spaces is accepted (reproduced)**
- `lib/password.ts:7`.

**BUG-24: Three parallel "Forgive" taps all report success (reproduced)**
- The final result was correct here. With more penalty weeks owed, repeated runs could hand the week further down the order (suspected).
- `app/api/turns/[id]/forgive/route.ts:30` has no `AND kind = 'penalty'`.

**BUG-25: Error messages appear off-screen and stay (reproduced)**
- When submitting the checklist offline, "No connection" appeared at the top of the page while the user was scrolled down by the checklist. It was out of view (`offline-submit.png`).
- It also stayed after going back online and refreshing.
- Likely place: `app/page.tsx:354`/`:215`.

**BUG-26: The stack view tags two weeks as "Next" (reproduced)**
- 3 days away and 10 days away both rounded to "Next" (`cal-stack.png`).
- `components/Calendar.tsx:176`.

**BUG-27: Tapping Monday says "no cleaning scheduled" (reproduced)**
- Monday is the last day to clean, but the calendar says nothing is scheduled.
- `components/Calendar.tsx:85`.

**BUG-28: "Nice work!" stays after Undo (reproduced)**
- After undoing, the celebration card still says "Everyone's been told. Unnati is up next." (`p3-02-undone.png`).
- `app/page.tsx:222`. Clear `celebrate` after Undo.

**BUG-29: Accessibility errors (reproduced with axe)**
- **Contrast:** light-mode contrast failures: 29 on Home (address line, grey sub-text), 15 on Settings, 6 on Sign in. Dark mode only fails on faded days from other months.
- **Screen-reader structure:**
  - The calendar is marked `role="grid"` without rows (`components/Calendar.tsx:99`).
  - The board's Request/Feedback switch is a `tablist` without tabs (`app/board/page.tsx:108`).
- **Keyboard:** Escape doesn't close the confirm sheet or the intro. Opening the full-screen calendar doesn't move focus into it.

**BUG-30: `db:reset` keeps profile photos (reproduced)**
- After reset, 1 photo was still stored. The script's comment says it wipes everything.
- `scripts/reset-db.mjs`: add `avatar = NULL`.

**BUG-31: Old "House Cleaning" / "Cleaning" names remain (reproduced)**
- Email sender and subject (`lib/email.ts:51`), Set password page logo text, "Open **Cleaning** from that icon" (`components/InstallRow.tsx:41`), and the notification help text "Settings › Notifications › Cleaning".
- The installed app is called Kaam Chori, so iPhone users won't find "Cleaning" in Settings.
- `app/manifest.ts:12` also uses the old green-grey `#eef1ef` instead of the Sunny canvas `#fbf7f1`.

**BUG-32: Two parallel swap requests both stay open (reproduced)**
- Two parallel requests for the same week both stayed pending, even though the guide says "only one open request per week". Accepting them both was handled safely (one 409).

**BUG-33: An old screen accepts taps without refreshing (reproduced)**
- Trupti had the checklist open while the admin marked her week done. Her Submit said "This week is already finished" but left the checklist and "You're up!" on screen until the next minute's refresh (`stale-submit.png`).
- Reload after a 409.

### Guide vs app differences (the guide looks wrong)
- "Undo under the card" in the rules table, but the app (and the reversals table) put it at the top. The app is fine.
- History: the guide says "Last 12 finished weeks", but the app shows 20. Upcoming: the contract says "8 weeks", the app sends 16.
- The done notification is "✅ X is done with cleaning", not "✅ X cleaned the house" as in the reminders table.
- The guide says `/api/turns/history` errors are only 500, but it should be 401 once BUG-02 is fixed.
- The file map has broken rows: lines 127–128 and 150 merge two rows, `vercel.json` appears with no description, and the board and swap rows are listed twice. The extend route row still says "deadline → Tuesday".

---

## 5. Usability, per persona

### First-time invited housemate (Neel, iPhone size)
Taps from invite link to home: open link → type password twice → Create my account → 5 intro steps (Next ×5) → home. **About 8 taps**, which is good.
- Good: the invite page greets by name and fills in the email. "The two passwords don't match" shows immediately. The intro is short and friendly.
- **The intro is easy to rush.** "Turn on reminders in Settings" is the most important step but has no button. Add a **Turn on reminders** button on that step.
- After the intro, nothing says what to do next if it isn't your week. A line like "Your next turn: Tue, Dec 29" near the top would help.
- On a phone not opened from the Home Screen, Settings says "Allow in Settings › Notifications › Cleaning". "Cleaning" is the wrong name (BUG-31). There's also no clear path from "Open with one tap" to reminders.
- **Could crash right after creating the account on iPhone** (BUG-05).

### In a hurry, marking the week done on a phone
Taps: Let's do it → 6 ticks → Submit = **8 taps**, with no confirmation sheet.
- On iPhone 13 the checklist's Submit button opens **below the fold** (at about 680 px on a 664 px screen), so every week you scroll first. Keep Submit pinned at the bottom, or add a **Tick all** shortcut.
- "Let's do it" doesn't say what it does. "I cleaned the house" (the guide's own words) is clearer.
- The checklist resets if you tap "Not yet", and the app doesn't remember half-ticked items. On the 50th use, 6 ticks every week becomes tedious, and people will tick blindly anyway.
- After Submit, the "Nice work!" card appears below the hero, and "Up next Unnati / 7 days to go" takes the main spot. Fine, but the celebration is easy to miss.
- Good: the big dark button, the days-left ring, and clear feedback.

### Someone who tapped the wrong thing
- Undo of Done: the bar at the top is clear and asks first. 2 taps. Good. But "Nice work!" stays (BUG-28).
- Swap request sent by mistake: "Cancel" is a 49×23 px text link (too small, below the 44 px target). No confirmation is needed, which is fine.
- Remove photo happens instantly, with no undo.
- Confirm sheets close when you tap outside them or tap Cancel, but not with the Escape key (desktop).
- Swap declined: the person who asked gets a push but no toast. Only the Updates bell shows it.

### Forgot password
Sign in → Forgot password? (email carried over, nice) → Email me a reset link → open email → type twice → Save and sign in. **5 taps plus email**. Good.
- The "sent" screen says "Open it on this phone." That's confusing on iPhone, where Safari and the Home Screen app keep separate logins. The link opens in Safari, so the person is signed in **in Safari, not in the app**. Explain: "After saving, open Kaam Chori from your Home Screen and sign in with the new password".
- After a wrong password, the box is cleared, which is good. The lock message suggests "reset your password", which is good.

### Admin managing the house (Kunj, desktop and phone)
- Extending on Tuesday: open "Extend the deadline" → pick a day → Extend to … = 3 taps, clear. Good.
- Forgive: inside "Deadline and penalty". Easy to find. The message "Unnati is up for the week of this turn" is awkward. Better: "Unnati cleans this week instead".
- **House settings and invites are split.** Add housemate is on House settings, but Send/Resend invite is on the Settings page. The footer even says "Send or resend invites from Settings › Invite housemates". Put both in one place.
- Remove uses the browser's own `confirm()` popup instead of the app's sheet. It looks out of place in the installed app.
- ↑/↓ buttons are 34 px and Remove/Restore are 20–23 px tall: small for thumbs. Many taps are needed to move someone far.
- After adding someone, the invite link is shown in full as text, which is long. "Share / copy link" gives no "Copied" feedback on desktop.
- No way to edit a housemate's name, or to change an email after they've joined.
- The admin can't see who owes penalty weeks except through the "Owes N" chip in House settings. Good that the chip exists.
- On desktop, the app is a narrow phone-width column in the middle of a wide screen. Fine, but lots of empty space.

### Accessibility and readability (all personas)
- Tap targets under 44 px: 🔄 (34), calendar ‹ › ⤢ (36), Month/Stack (33 tall), board "Mark as sorted"/"Reopen" (20 tall), "‹ Cleaning" back link (35 tall).
- Light-mode grey text is too faint in places (BUG-29). The address line in orange on cream also fails contrast.
- The Gujarati greeting wraps the 🍛 emoji onto its own line on iPhone 13 (see `p2-01-my-week.png`).

---

## 6. Improvements (not bugs)

| # | Idea | Benefit | Effort |
|---|---|---|---|
| 1 | Run each multi-step action (done, undo, swap, forgive, remove, move) in **one database transaction**, using Neon's `sql.transaction` | Fixes the whole family of double-tap bugs (01, 11, 17, 18, 24) in one go | M |
| 2 | One shared `requireMember()` + `parseId()` helper used by every route | Fixes BUG-02 and BUG-21, and new routes can't forget the check | S |
| 3 | Security headers in `next.config.ts` (`X-Frame-Options: DENY`, a basic CSP, `Referrer-Policy`) and hiding `X-Powered-By` | Stops the app being shown inside another site (clickjacking). There are currently none | S |
| 4 | Sticky Submit + **Tick all** in the checklist | Faster weekly use on phones | S |
| 5 | "Turn on reminders" button inside the intro and on the home screen until it's on | More people actually get reminders, the app's main job | S |
| 6 | Merge invites into House settings | One place for admin tasks | S |
| 7 | Use `ConfirmSheet` and `api()` everywhere (board, admin, avatar) | Consistent look, and no more frozen pages | S |
| 8 | Show "Your next turn: <date>" on the home screen for everyone | Answers the most common question with no taps | S |
| 9 | Delete this phone's push subscription on Log out | Privacy on shared or sold phones | S |
| 10 | A daily "nobody has opened the app / cron failed" check (for example, health check plus last cron run time) | You'd know if reminders silently stopped | M |
| 11 | Rate limit by IP on login and forgot password | Stronger than per-account locks, which can also be used to lock someone out on purpose | M |
| 12 | Admin "edit housemate" (name, email) | Fix typos without removing and re-adding | M |
| 13 | Automated tests for the API routes against a test database (the current tests only cover the plain functions) | Would have caught most of this report | L |
| 14 | Store the note id in the feed row | Removing a post also removes its update (BUG-14) | S |
| 15 | Remember half-ticked checklist items on the phone | Less annoying if interrupted mid-clean | S |

---

## 7. Test these by hand on a real phone

**iPhone (Safari, then the Home Screen app):**
- [ ] **Sign in and create an account from an invite: does the page crash or reload?** (BUG-05) Try with Reduce Motion on and off.
- [ ] Share → Add to Home Screen → open from the icon → sign in inside the app (separate login from Safari).
- [ ] Settings → Reminders → allow → **Send a test** arrives with the right icon and title.
- [ ] Lock the phone, trigger a cron run, and check the push arrives. Tap it: does the app open?
- [ ] App icon badge shows the unread number, and clears after opening Updates.
- [ ] Password manager: suggests a strong password on the invite page and fills it on sign in.
- [ ] Profile photo from Camera and from Photos (HEIC); portrait photos stay upright.
- [ ] Notch and home-bar spacing in the installed app, in light and dark.
- [ ] iPhone Settings › Notifications: what name does the app appear under? (BUG-31)
- [ ] Open a reset link from the email: where does it open, and are you signed in inside the Home Screen app afterwards?

**Android (Chrome):**
- [ ] Settings → **Install app** appears and installs. The installed app shares the login.
- [ ] Turn on reminders → Send a test → push arrives. Badge dot on the icon.
- [ ] Block notifications, then check the "Blocked…" help text matches what Chrome actually shows.

**Real email (once `GMAIL_USER` / `GMAIL_APP_PASSWORD` are set):**
- [ ] Invite and reset emails arrive (check spam), the link opens the right address (`APP_URL`), and the sender name looks right.

**Real cron on Vercel:**
- [ ] Both jobs appear under Settings → Cron Jobs and run once a day. Check the logs on a Thursday evening and a Wednesday morning.

---

## Test data and cleanup
- **Production database:** never touched. Testing only read row counts from it once, before you made the branch.
- **Test branch (`DATABASE_URL` in `.env.local`):** reset with `db:reset` at the end. It's in a fresh state: 4 housemates, Trupti on duty for the week of Dec 4, no emails or passwords, no updates, swaps, posts or reminder phones. **One profile photo is left** (Kunj's, copied from the real database when the branch was made) because reset doesn't clear photos (BUG-30).
- **`.env.local` still points at the test branch**, so the bug fixes can be tested safely. When you're done, switch back: rename `DATABASE_URL` → `DATABASE_URL_TEST` and `DATABASE_URL_ORIGINAL` → `DATABASE_URL`.
- **Your server on port 3000** was left running. Next.js reloads `.env.local`, so it is probably on the test branch now.
- **Screenshots:** 51 files in `test-screenshots/`. Home-screen shots use test dates, so a week may appear to start on a Tuesday.
- **Temp files:** the copied app, scripts and browsers are in the scratchpad folder outside the project. No app code was changed and no Git commands were run.
