"use client";

import PageTransition, { FORWARD, BACK } from "@/components/PageTransition";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, peek, prefetch } from "@/lib/client";
import { prettyDate } from "@/lib/dates";
import { colorFor } from "@/components/Calendar";
import AvatarPicker from "@/components/AvatarPicker";
import ReminderToggle, { pushEndpoint, unsubscribeThisPhone } from "@/components/ReminderToggle";
import InstallRow from "@/components/InstallRow";
import AppearanceRow from "@/components/AppearanceRow";
import ChangePassword from "@/components/ChangePassword";
import SetupAccount from "@/components/SetupAccount";
import InviteHousemates from "@/components/InviteHousemates";
import ConfirmSheet, { type ConfirmRequest } from "@/components/ConfirmSheet";
import { resetTour } from "@/components/Tour";

type Profile = {
  member: { id: number; name: string; is_admin: boolean };
  account: { email: string | null; has_password: boolean };
  stats: { cleaned: number; on_time: number; late: number; missed: number; streak: number };
};

type CurrentData = {
  current: { member_id: number; week_start: string; status: string };
  upcoming: { member_id: number; week_start: string }[];
};

// My next turn: this week's if it's mine and not done, otherwise my next one in the schedule
function myNextTurn(memberId: number, cur: CurrentData | undefined): string | null {
  if (!cur) return null;
  if (cur.current.member_id === memberId && cur.current.status === "pending") return cur.current.week_start;
  return cur.upcoming.find((w) => w.member_id === memberId)?.week_start ?? null;
}

export default function SettingsPage() {
  const router = useRouter();
  // Start from the last answers (prefetched on home), so the page slides in already filled
  const [profile, setProfile] = useState<Profile | null>(() => peek<Profile>("/api/me/profile") ?? null);
  const [nextTurn, setNextTurn] = useState<string | null>(() => {
    const p = peek<Profile>("/api/me/profile");
    return p ? myNextTurn(p.member.id, peek<CurrentData>("/api/turns/current")) : null;
  });
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);

  const [reload, setReload] = useState(0); // bump to load the profile again

  useEffect(() => {
    async function load() {
      const res = await api<Profile>("/api/me/profile");
      if (!res.ok) {
        if (res.status === 401) router.replace("/login");
        else setError(res.error);
        return;
      }
      setProfile(res.data);
      if (res.data.member.is_admin) prefetch(["/api/admin/members", "/api/admin/house"]);
      const cur = await api<CurrentData>("/api/turns/current");
      if (cur.ok) setNextTurn(myNextTurn(res.data.member.id, cur.data));
    }
    load();
  }, [router, reload]);

  async function logOut() {
    // This phone's reminders go too, so the next person here doesn't get yours
    await api("/api/logout", { body: { endpoint: await pushEndpoint() } });
    await unsubscribeThisPhone();
    // A full page load, not an in-app switch, so the next person on this phone starts fresh
    // (no half-typed forms or names left in memory)
    window.location.replace("/login");
  }

  const p = profile;
  const onTimeRate = p && p.stats.cleaned > 0 ? Math.round((p.stats.on_time / p.stats.cleaned) * 100) : null;

  return (
    <PageTransition>
    <main className="page">
      <Link className="back" transitionTypes={BACK} href="/">‹ Cleaning</Link>
      <header className="topbar">
        <h1 className="large-title">Settings</h1>
      </header>

      {error && <p className="notice error" role="alert">{error}</p>}
      {!p && !error && <div className="skeleton hero-skel" aria-busy="true" />}

      {p && (
        <section className="profile-card">
          <AvatarPicker id={p.member.id} name={p.member.name} color={colorFor(p.member.id)} />
          <div className="profile-name">{p.member.name}</div>
          <div className="profile-role">
            {p.member.is_admin ? "Admin" : "Housemate"}
            {nextTurn && <> · Next turn {prettyDate(nextTurn)}</>}
          </div>
          <div className="stats">
            <div className="stat">
              <b>{p.stats.cleaned}</b>
              <span>Weeks cleaned</span>
            </div>
            <div className="stat">
              <b>{onTimeRate === null ? "–" : `${onTimeRate}%`}</b>
              <span>On time</span>
            </div>
            <div className="stat">
              <b>{p.stats.streak > 0 ? `🔥 ${p.stats.streak}` : "0"}</b>
              <span>Your streak</span>
            </div>
          </div>
          {p.stats.missed > 0 && <p className="section-foot" style={{ textAlign: "center" }}>{p.stats.missed} missed so far. Every week is a fresh start.</p>}
        </section>
      )}

      <section className="section">
        <h3 className="section-title">Account</h3>
        <div className="group">
          {p && !p.account.has_password && <SetupAccount email={p.account.email} onDone={() => setReload((n) => n + 1)} />}
          {p?.account.has_password && (
            <>
              <div className="row">
                <span className="row-icon">✉️</span>
                <div className="row-main">
                  <div className="row-title">Email</div>
                  <div className="row-sub">{p.account.email}</div>
                </div>
              </div>
              <ChangePassword />
            </>
          )}
        </div>
      </section>

      <section className="section">
        <h3 className="section-title">App</h3>
        <div className="group">
          <InstallRow />
          <ReminderToggle />
          <AppearanceRow />
          {p && (
            <button
              className="row tappable"
              onClick={() => {
                resetTour(p.member.id);
                router.push("/", { transitionTypes: BACK });
              }}
            >
              <span className="row-icon">✨</span>
              <span className="row-main row-title">Show the intro again</span>
              <span className="chevron">›</span>
            </button>
          )}
        </div>
      </section>

      {p?.member.is_admin && (
        <section className="section">
          <h3 className="section-title">Invite housemates</h3>
          <div className="group">
            <InviteHousemates />
          </div>
          <p className="section-foot">They get an email with a one-time link (7 days) to choose their own password. Only you see this.</p>
        </section>
      )}

      {p?.member.is_admin && (
        <section className="section">
          <h3 className="section-title">House</h3>
          <div className="group">
            <Link transitionTypes={FORWARD} href="/admin" className="row tappable">
              <span className="row-icon">🏠</span>
              <div className="row-main">
                <div className="row-title">House settings</div>
                <div className="row-sub">Address, add or remove housemates, rotation order</div>
              </div>
              <span className="chevron">›</span>
            </Link>
          </div>
        </section>
      )}

      <section className="section">
        <div className="group">
          <button
            className="row tappable destructive"
            onClick={() =>
              setConfirming({
                title: "Log out?",
                message: "You'll need your email and password to sign in again on this phone.",
                confirmLabel: "Log out",
                destructive: true,
                onConfirm: logOut,
              })
            }
          >
            <span className="row-main row-title">Log out</span>
          </button>
        </div>
      </section>

      <ConfirmSheet request={confirming} onClose={() => setConfirming(null)} />
    </main>
    </PageTransition>
  );
}
