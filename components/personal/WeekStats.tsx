"use client";

import { useEffect, useState } from "react";
import type { WeekStats as Stats } from "@/lib/personal/week";
import { holen } from "@/lib/net/holen";

/**
 * „Deine Woche“ auf dem Startbildschirm: meistgehörte Künstler der letzten 7 Tage und ähnliche Künstler zum
 * Entdecken – eine kompakte Zeile, damit Rückblick bzw. „Zuletzt gehört“ weiter ohne Scrollen passen.
 */
export function WeekStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    let alive = true;
    holen("/api/week")
      .then((r) => (r.ok ? (r.json() as Promise<Stats>) : null))
      .then((s) => alive && s && setStats(s))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!stats?.top.length && !stats?.discovered?.length) return null;
  return (
    <section className="w-[min(92vw,720px)] text-[clamp(12px,2vmin,20px)]" data-testid="week-stats">
      {stats.top.length > 0 && (
        <p>
          <span className="font-semibold text-[#9de6ff]">Deine Woche:</span>{" "}
          {stats.top.map((a, i) => (
            <span key={a.name}>
              {i > 0 && <span className="text-white/40"> · </span>}
              {a.name}
              {stats.source === "lastfm" && <span className="text-white/40"> {a.plays}×</span>}
            </span>
          ))}
        </p>
      )}
      {!!stats.discovered?.length && (
        <p className="text-white/70" data-testid="week-discovered">
          <span className="font-semibold text-sky-300">Neu entdeckt:</span> {stats.discovered.join(", ")}
        </p>
      )}
      {!!stats.similar.length && stats.top.length > 0 && (
        <p className="text-white/60">
          Ähnlich wie {stats.top[0]!.name}: {stats.similar.join(", ")}
        </p>
      )}
    </section>
  );
}
