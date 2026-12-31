"use client";

import { useMemo } from "react";
import { tourLine } from "@/lib/show/announce";
import { mottoFor } from "@/lib/show/motto";
import { useSongContext } from "@/lib/song-context/store";
import { useEroeffnung } from "../show/eroeffnung-anzeige";
import { useEroeffnungsMotto, useProgrammZeile } from "../show/programm-anzeige";

/** Sichtbar in den ersten Sekunden eines Songs (während die Crew auf die Bühne kommt) */
const SHOW_FROM_MS = 400;
const SHOW_UNTIL_MS = 7000;

/** Motto der Show: zum Songstart groß eingeblendet, blendet dann aus. */
export function MottoBanner() {
  const song = useSongContext((s) => s.song);
  const eroeffnung = useEroeffnung()?.laeuft;
  const visible = useSongContext((s) => s.positionMs >= SHOW_FROM_MS && s.positionMs < SHOW_UNTIL_MS) && !eroeffnung;
  const zumSong = useMemo(() => (song ? mottoFor(song) : ""), [song]);
  const motto = useEroeffnungsMotto() ?? zumSong;
  const tour = useMemo(() => (song ? tourLine(song) : ""), [song]);
  const programm = useProgrammZeile();
  if (!song || !motto) return null;
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-[17%] flex justify-center px-[6vmin] transition-opacity duration-(--dauer-lang)"
      style={{ opacity: visible ? 1 : 0 }}
      data-testid="motto"
      data-visible={visible}
      aria-live="polite"
    >
      <div className="max-w-[80%] text-center">
        {/* Tour-Banner: Künstler und Tour bzw. „Live in <Heimatort>“ */}
        <div className="text-b-klein font-semibold uppercase tracking-[0.4em] text-white/60" data-testid="tour-line">
          {tour}
        </div>
        <div
          className="mt-[0.6vmin] text-balance text-[clamp(18px,3.6vmin,44px)] font-black leading-tight"
          style={{ color: "var(--c-light, #fff)", textShadow: "0 0 0.5em var(--c-accent, #ff4fd8), 0 2px 12px rgb(0 0 0 / 0.7)" }}
        >
          {motto}
        </div>
        {/* Playlist, Album oder Konzert: „Sommer 2026 · Song 5 von 24“ */}
        {programm && (
          <div
            className="mt-[0.8vmin] truncate text-b-neben font-semibold text-white/75 [text-shadow:0_2px_10px_rgb(0_0_0/0.8)]"
            data-testid="programm-zeile"
          >
            {programm}
          </div>
        )}
      </div>
    </div>
  );
}
