"use client";
// A housemate's round picture: their profile photo if they added one, otherwise their initial
// on their colour. Who has a photo is loaded once per visit and shared by every Avatar on the page.

import { useEffect, useState, ViewTransition } from "react";

type Versions = Record<number, number>;
let cache: Promise<Versions> | null = null;
const listeners = new Set<(v: Versions) => void>();

function load(): Promise<Versions> {
  cache ??= fetch("/api/avatars", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { avatars: {} }))
    .then((d) => d.avatars ?? {})
    .catch(() => ({}));
  return cache;
}

// After someone changes their photo: reload the list and update every Avatar on screen
export function refreshAvatars() {
  cache = null;
  load().then((v) => listeners.forEach((fn) => fn(v)));
}

type Props = {
  id: number;
  name: string;
  className: string; // the existing circle style: avatar, me-avatar, tile-avatar, profile-avatar
  style?: React.CSSProperties;
  morph?: string; // same name on two pages = the picture glides from one spot to the other when you navigate
};

// Who has a photo right now ({ memberId: version }), kept up to date after changes
export function useAvatarVersions(): Versions {
  const [versions, setVersions] = useState<Versions>({});
  useEffect(() => {
    let alive = true;
    load().then((v) => alive && setVersions(v));
    listeners.add(setVersions);
    return () => {
      alive = false;
      listeners.delete(setVersions);
    };
  }, []);
  return versions;
}

export default function Avatar({ id, name, className, style, morph }: Props) {
  const version = useAvatarVersions()[id];
  const circle = (
    <span className={`${className}${version ? " has-photo" : ""}`} style={style}>
      {version ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/avatar/${id}?v=${version}`} alt="" />
      ) : (
        name.slice(0, 1)
      )}
    </span>
  );
  if (!morph) return circle;
  return (
    <ViewTransition name={morph} share="morph" default="none">
      {circle}
    </ViewTransition>
  );
}
