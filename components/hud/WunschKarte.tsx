"use client";

import { useEffect, useMemo, useState } from "react";
import { forcedWunsch, karteBei, laufenderWunsch, WUNSCH_KARTE_MS, WUNSCH_LAEUFT_MS, wunschStore } from "@/lib/live/wuensche";
import { useSongContext } from "@/lib/song-context/store";

/**
 * Songwunsch auf dem Bildschirm (lib/live/wuensche.ts): „Anna wünscht sich …“, sobald der Song an der Warteschlange
 * hängt (mehrere nacheinander), und „Wunsch von Anna“, wenn er dann läuft. Links unter der Ansage des Sängers – rechts
 * liegen Abstimmung, Foto und der nächste Song, unten die Lyrics.
 */
export function WunschKarte() {
  const liste = wunschStore((s) => s.liste);
  const forced = useMemo(() => forcedWunsch(), []);
  const trackKey = useSongContext((s) => s.song?.trackKey);
  const songTitel = useSongContext((s) => s.song?.track.title);
  const amAnfang = useSongContext((s) => s.positionMs >= WUNSCH_LAEUFT_MS[0] && s.positionMs < WUNSCH_LAEUFT_MS[1]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const ende = Math.max(0, ...liste.map((e) => (e.karteAt ?? 0) + WUNSCH_KARTE_MS));
    if (ende <= Date.now()) return;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() > ende) clearInterval(id);
    };
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [liste]);

  const neu = karteBei(liste, now);
  const laufend = amAnfang ? laufenderWunsch(liste, trackKey) : undefined;
  const karte = forced
    ? { ...forced, title: forced.laeuft ? (songTitel ?? "") : "Sternfall", artist: "Mira Sol", key: "demo" }
    : neu
      ? { laeuft: false, name: neu.name, title: neu.title, artist: neu.artist, key: `neu-${neu.at}` }
      : laufend
        ? { laeuft: true, name: laufend.name, title: laufend.title, artist: laufend.artist, key: `laeuft-${laufend.at}` }
        : null;
  if (!karte) return null;
  return (
    <div
      key={karte.key}
      className="info-in pointer-events-none absolute left-[3vmin] top-[31vmin] max-w-[min(38vw,460px)] rounded-2xl bg-black/65 px-[2vmin] py-[1.2vmin] shadow-2xl backdrop-blur-md"
      data-testid="wunsch-karte"
      data-stand={karte.laeuft ? "laeuft" : "neu"}
      aria-live="polite"
    >
      <div className="truncate text-[clamp(11px,1.8vmin,18px)] font-semibold" style={{ color: "var(--c-accent, #ff4fd8)" }}>
        🎵{" "}
        {karte.laeuft
          ? karte.name
            ? `Wunsch von ${karte.name}`
            : "Wunsch aus dem Publikum"
          : `${karte.name ?? "Ein Gast"} wünscht sich`}
      </div>
      <div className="truncate text-[clamp(14px,2.6vmin,28px)] font-extrabold leading-tight">{karte.title}</div>
      <div className="truncate text-[clamp(11px,1.7vmin,18px)] text-white/70">{karte.artist}</div>
    </div>
  );
}
