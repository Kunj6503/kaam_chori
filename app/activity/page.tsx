"use client";

import PageTransition, { BACK } from "@/components/PageTransition";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { prettyDate } from "@/lib/dates";
import { api, peek } from "@/lib/client";

type Item = {
  id: number;
  title: string;
  body: string;
  anonymous: boolean;
  created_at: string | null;
  created_day: string;
  unread: boolean;
};

function when(item: Item) {
  if (!item.created_at) return prettyDate(item.created_day); // board updates: day only
  const minutes = Math.round((Date.now() - new Date(item.created_at).getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return prettyDate(item.created_day);
}

export default function ActivityPage() {
  const router = useRouter();
  // Start from the last answer (prefetched on home), so the page slides in already filled
  const [items, setItems] = useState<Item[] | null>(() => peek<{ items: Item[] }>("/api/activity")?.items ?? null);

  useEffect(() => {
    async function load() {
      const res = await api<{ items: Item[] }>("/api/activity");
      if (res.status === 401) return router.replace("/login");
      if (!res.ok) return; // keep what's shown (or the loading state) on a network blip
      setItems(res.data.items);
      // Opening this page clears the badge
      await fetch("/api/activity/seen", { method: "POST" });
      if ("clearAppBadge" in navigator) (navigator as Navigator & { clearAppBadge: () => Promise<void> }).clearAppBadge().catch(() => {});
    }
    load();
  }, [router]);

  return (
    <PageTransition>
    <main className="page">
      <Link className="back" transitionTypes={BACK} href="/">‹ Cleaning</Link>
      <header className="topbar">
        <h1 className="large-title">Updates</h1>
      </header>

      {items && items.length === 0 && (
        <p className="section-foot">Nothing yet. Swaps, finished cleanings and other changes show up here.</p>
      )}

      {items && items.length > 0 && (
        <div className="group">
          {items.map((item) => (
            <div key={item.id} className={`row activity ${item.unread ? "unread" : ""}`}>
              <span className="unread-dot" aria-label={item.unread ? "New" : undefined} />
              <div className="row-main">
                <div className="row-title">{item.title}</div>
                {item.body && <div className="row-sub">{item.body}</div>}
              </div>
              <span className="row-value activity-time">{when(item)}</span>
            </div>
          ))}
        </div>
      )}
    </main>
    </PageTransition>
  );
}
