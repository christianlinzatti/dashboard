"use client";

import { useEffect, useRef } from "react";
import type { Rolle } from "@/lib/lyrics/rollen";
import type { LyricLine } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";

/** Gemeinsame Bausteine der Lyrics-Darstellungen. */

export const BIG = "lyric-glow text-[clamp(30px,7.5vmin,96px)] font-extrabold leading-[1.1] tracking-tight";

/** `farben`: eine je Sänger (zwei bei gemeinsam gesungenen Zeilen), `rollen`: je Wort Hauptstimme, Crew oder Menge */
export type ModeProps = { line: LyricLine; wordIdx: number; farben: string[]; rollen?: Rolle[] };

/** Schrift je Rolle: die Crew klein und kursiv, die Menge in Gold mit etwas Abstand */
export const ROLLEN_KLASSE: Record<Rolle, string | undefined> = {
  lead: undefined,
  crew: "text-[0.6em] font-semibold italic",
  menge: "lyric-menge",
};

export function Context({ text, dim }: { text?: string; dim?: boolean }) {
  return (
    <p className={`min-h-[1.3em] text-[clamp(16px,3.6vmin,40px)] font-semibold ${dim ? "text-white/35" : "text-white/55"}`}>
      {text ?? ""}
    </p>
  );
}

/** Füllstand des aktuellen Worts pro Frame direkt ins CSS schreiben (ohne React-Rerender). */
export function useFill(wordIdx: number) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const apply = (p: number) => ref.current?.style.setProperty("--p", String(p));
    apply(songContext.getState().derived.wordProgress);
    return songContext.subscribe((s) => s.derived.wordProgress, apply);
  }, [wordIdx]);
  return ref;
}
