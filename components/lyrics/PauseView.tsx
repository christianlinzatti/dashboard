"use client";

import { useEffect, useMemo, useRef } from "react";
import { notizInPause, notizOhneLyrics, pauseAnteil, pauseNach, pausenNotizen, type Pause } from "@/lib/lyrics/pause";
import { useSettings } from "@/lib/settings";
import { forcedLiveWissen, liveWissenFor } from "@/lib/show/live-wissen";
import type { LyricLine, SongStatic } from "@/lib/song-context/schema";
import { songContext, useSongContext } from "@/lib/song-context/store";
import { leitmotivForm, leitmotivRadius } from "@/lib/stage/leitmotiv";

/** Umriss der Leitmotiv-Form als SVG-Pfad (Außenradius 44 um den Mittelpunkt 50/50) */
function motivPfad(trackKey: string): string {
  const form = leitmotivForm(trackKey);
  const n = 120;
  const pts = Array.from({ length: n }, (_, i) => {
    const phi = Math.PI / 2 + (2 * Math.PI * i) / n;
    const r = 44 * leitmotivRadius(form, phi);
    return `${(50 + r * Math.cos(phi)).toFixed(1)} ${(50 - r * Math.sin(phi)).toFixed(1)}`;
  });
  return `M${pts.join("L")}Z`;
}

/** Leitmotiv des Songs: füllt sich von unten bis zum nächsten Einsatz (ohne Pause: nur der Umriss) */
function Motiv({ trackKey, pause }: { trackKey: string; pause: Pause | null }) {
  const d = useMemo(() => motivPfad(trackKey), [trackKey]);
  const fill = useRef<SVGPathElement>(null);
  useEffect(() => {
    // pro Bild direkt ins DOM, ohne React-Rerender
    const apply = (positionMs: number) => {
      const p = pauseAnteil(pause, positionMs - songContext.getState().playback.offsetMs);
      if (fill.current) fill.current.style.clipPath = `inset(${(100 * (1 - p)).toFixed(1)}% 0 0 0)`;
    };
    apply(songContext.getState().positionMs);
    return songContext.subscribe((s) => s.positionMs, apply);
  }, [pause]);
  return (
    <svg
      viewBox="0 0 100 100"
      className="pause-motiv size-[clamp(30px,8vmin,96px)] overflow-visible"
      aria-label="Instrumental"
      role="img"
      data-testid="pause-motiv"
    >
      <path d={d} fill="none" stroke="var(--c-accent)" strokeWidth={5} strokeLinejoin="round" />
      <path
        ref={fill}
        d={d}
        fill="var(--c-accent)"
        style={{ transformBox: "view-box", clipPath: "inset(100% 0 0 0)" } as React.CSSProperties}
      />
    </svg>
  );
}

function Notiz({ text }: { text: string }) {
  return (
    <p
      key={text}
      className="info-in max-w-[82vw] text-[clamp(14px,2.7vmin,30px)] font-semibold leading-tight text-white/75"
      data-testid="pause-notiz"
    >
      {text}
    </p>
  );
}

function useNotizen(song: SongStatic): string[] {
  const ticker = useSettings((s) => s.ticker);
  return useMemo(() => pausenNotizen(song, forcedLiveWissen() ?? liveWissenFor(song), ticker), [song, ticker]);
}

/** Gesangspause: Notiz zum Song, Leitmotiv als Countdown, Vorschau auf die nächste Zeile */
export function PauseView({ song, lines, lineIdx }: { song: SongStatic; lines: LyricLine[]; lineIdx: number }) {
  const notizen = useNotizen(song);
  const pause = useMemo(() => pauseNach(lines, lineIdx), [lines, lineIdx]);
  // nur einmal je Sekunde neu rendern
  const second = useSongContext((s) => Math.floor((s.positionMs - s.playback.offsetMs) / 1000));
  const rest = useSongContext((s) => Math.max(1, Math.ceil(s.derived.secondsToNextLyric ?? 0)));
  const next = lines[lineIdx + 1];
  const notiz = notizInPause(notizen, pause, second * 1000);
  return (
    <>
      {notiz && <Notiz key={notiz} text={notiz} />}
      <Motiv trackKey={song.trackKey} pause={pause} />
      {next?.text && (
        <p
          className="max-w-[82vw] text-[clamp(15px,3vmin,34px)] font-semibold leading-tight text-white/45"
          data-testid="lyrics-next-preview"
        >
          <span>Gleich in {rest} s</span>
          <span className="mx-[0.7em] text-white/20">·</span>
          <span>{next.text}</span>
        </p>
      )}
    </>
  );
}

/** Song ohne Lyrics: Leitmotiv, dazu im Wechsel der Hinweis und Notizen zum Song */
export function OhneLyrics({ song }: { song: SongStatic }) {
  const notizen = useNotizen(song);
  const slot = useSongContext((s) => Math.floor(s.positionMs / 1000));
  const notiz = notizOhneLyrics(notizen, slot * 1000);
  return (
    <div className="flex flex-col items-center gap-[1.2vmin]">
      <Motiv trackKey={song.trackKey} pause={null} />
      {notiz ? <Notiz key={notiz} text={notiz} /> : "Instrumental – keine Lyrics gefunden"}
    </div>
  );
}
