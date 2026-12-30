"use client";

import { useEffect, useState } from "react";
import type { WeekStats as Stats } from "@/lib/personal/week";
import { kontoWoche, listenbrainzKonto } from "@/lib/personal/listenbrainz-konto";
import { useSettings } from "@/lib/settings";
import { holen } from "@/lib/net/holen";

/**
 * „Deine Woche“ auf dem Startbildschirm: meistgehörte Künstler der letzten 7 Tage und ähnliche Künstler zum
 * Entdecken – eine kompakte Zeile, damit Rückblick bzw. „Zuletzt gehört“ weiter ohne Scrollen passen.
 */
export function WeekStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  /** aus deinem ListenBrainz-Konto: die echten letzten sieben Tage statt Spotifys letzter 50 Songs */
  const [eigene, setEigene] = useState<Stats["top"]>([]);
  const name = useSettings((s) => s.listenbrainz);
  useEffect(() => {
    let alive = true;
    void listenbrainzKonto(name).then((k) => alive && setEigene(k ? kontoWoche(k, Date.now()) : []));
    return () => {
      alive = false;
    };
  }, [name]);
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
  // ein frisch verbundenes Konto weiß noch weniger als Spotify
  const summe = (top: Stats["top"]) => top.reduce((n, a) => n + a.plays, 0);
  const ausKonto = eigene.length > 0 && summe(eigene) >= summe(stats?.top ?? []);
  const top = ausKonto ? eigene : (stats?.top ?? []);
  const aehnlich = (stats?.similar ?? []).filter((n) => !top.some((a) => a.name === n));
  if (!top.length && !stats?.discovered?.length) return null;
  return (
    <section className="w-[min(92vw,720px)] text-b-text" data-testid="week-stats">
      {top.length > 0 && (
        <p>
          <span className="font-semibold text-[#9de6ff]">Deine Woche:</span>{" "}
          {top.map((a, i) => (
            <span key={a.name}>
              {i > 0 && <span className="text-white/40"> · </span>}
              {a.name}
              {(ausKonto || stats?.source === "lastfm") && <span className="text-white/40"> {a.plays}×</span>}
            </span>
          ))}
        </p>
      )}
      {!!stats?.discovered?.length && (
        <p className="text-white/70" data-testid="week-discovered">
          <span className="font-semibold text-sky-300">Neu entdeckt:</span> {stats.discovered.join(", ")}
        </p>
      )}
      {!!aehnlich.length && !!stats?.top.length && (
        <p className="text-white/60">
          Ähnlich wie {stats.top[0]!.name}: {aehnlich.join(", ")}
        </p>
      )}
    </section>
  );
}
