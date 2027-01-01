"use client";

import { planuhr } from "@/lib/dance/planuhr";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import type { SongStatic } from "@/lib/song-context/schema";
import { useSongContext } from "@/lib/song-context/store";
import type { Choreography, SingAlong } from "@/lib/dance/typen";
import { tonOf, type Ton } from "@/lib/show/ton";
import { mitsingRuf, planZwischenrufe, zwischenrufAt } from "@/lib/show/zwischenrufe";
import { beiZeilen, rueckeNachRechts, schildZeilen } from "@/lib/stage/schild";
import { Sprechblase } from "../hud/Sprechblase";

/** 2D-Ebenen über der 3D-Bühne: Bildnachweis, Strobo, Blinder-Schein, Blackout mit Countdown, Mitsing-Hinweis */

export /** Ersatz ohne 3D (kein WebGL, Grafikfehler): ruhiger Farbverlauf aus der Cover-Palette. */
function Backdrop({ song }: { song: SongStatic | null }) {
  const p = song?.album.palette;
  return (
    <div
      className="absolute inset-0"
      data-testid="stage-fallback"
      style={{
        background: p ? `radial-gradient(ellipse at 50% 35%, ${p.dominant}55 0%, ${p.dark} 65%), ${p.dark}` : "#05030a",
      }}
    />
  );
}

type OverlayRefs = {
  strobe: RefObject<HTMLDivElement | null>;
  glare: RefObject<HTMLDivElement | null>;
  blackout: RefObject<HTMLDivElement | null>;
  countdown: RefObject<HTMLDivElement | null>;
  /** Leuchtanzug: Neon-Strichfiguren über dem Schleier (NeonSuits) */
  neon?: RefObject<HTMLCanvasElement | null>;
};

/** Ebenen, die der Director pro Bild direkt setzt (Deckkraft, Countdown-Ziffer) – ohne React-Rerender */
export function StageOverlays({
  refs: { strobe, glare, blackout, countdown, neon },
  accent,
  photoCredit,
  choreo,
  song,
}: {
  refs: OverlayRefs;
  accent: string;
  /** Bildnachweis des Wandfotos (nur auf Bühnen mit LED-Wand) */
  photoCredit: string | null;
  choreo: Choreography;
  song: SongStatic;
}) {
  const ton = useMemo(() => tonOf(song), [song]);
  return (
    <>
      {/* Bildnachweis fürs Foto auf der LED-Wand (Wikipedia/Commons verlangt Urheber und Lizenz) */}
      {photoCredit && (
        <p
          className="pointer-events-none absolute bottom-[6vmin] right-[3vmin] max-w-[45vw] truncate rounded bg-black/55 px-1.5 py-px text-right text-[clamp(8px,1.2vmin,11px)] text-white/70"
          data-testid="wall-photo-credit"
        >
          LED-Wand · {photoCredit}
        </p>
      )}
      {/* Stroboskop (nur bei Drops, abschaltbar) */}
      <div ref={strobe} className="pointer-events-none absolute inset-0 bg-white opacity-0" aria-hidden />
      {/* Blinder strahlen beim Einsatz warm in die Kamera */}
      <div
        ref={glare}
        className="pointer-events-none absolute inset-0 opacity-0 mix-blend-screen"
        style={{
          background:
            "radial-gradient(ellipse 70% 45% at 50% 0%, rgba(255,190,110,0.85), rgba(255,150,70,0.25) 55%, rgba(0,0,0,0) 80%)",
        }}
        aria-hidden
      />
      {/* Blackout vor einem großen Einsatz: Raum dunkel, Lichtkegel in der Mitte, Countdown 4-3-2-1 */}
      <div
        ref={blackout}
        data-ebene="blackout"
        className="pointer-events-none absolute inset-0 opacity-0"
        style={{ background: "radial-gradient(ellipse 38% 55% at 50% 52%, rgba(0,0,0,0.25), rgba(0,0,0,0.92) 75%)" }}
        aria-hidden
      />
      {neon && <canvas ref={neon} data-ebene="neon" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />}
      <div
        ref={countdown}
        data-testid="countdown"
        className="pointer-events-none absolute inset-x-0 top-[12%] text-center font-black leading-none opacity-0"
        style={{
          fontSize: "min(28vh, 22vw)",
          color: accent,
          textShadow: `0 0 0.18em ${accent}`,
        }}
        aria-hidden
      />
      <SingAlongBadge window={choreo.singAlong} accent={accent} text={mitsingRuf(ton)} />
      <ZwischenrufBlase choreo={choreo} ton={ton} wer={song.artists[0]?.name} />
    </>
  );
}

/** Platz für Energie, Lyrics-Art und Abschnitt oben rechts (Anteil der Bildbreite) */
const RAND_RECHTS = 0.13;

/**
 * Mitsing-Moment: kurze Einblendung über der Bühne, solange die Menge allein singt. Sie steht zwischen Interpret und LED-Wand:
 * ab `HUD_TOP_NDC` abwärts hängen die Leuchtschrift mit dem Songtext und die Rufe der Menge (lib/stage/wand-rufe.ts).
 */
function SingAlongBadge({ window, accent, text }: { window: SingAlong | null | undefined; accent: string; text: string }) {
  const on = useSongContext((s) => !!window && s.positionMs > window.startMs && s.positionMs < window.endMs);
  const pille = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!on) return;
    const ruecke = () => {
      const el = pille.current;
      const streifen = el?.parentElement;
      if (!el || !streifen) return;
      const bild = streifen.offsetWidth;
      const platz = { oben: streifen.offsetTop, breite: el.offsetWidth, bild, rand: bild * RAND_RECHTS };
      el.style.translate = `${rueckeNachRechts(platz, schildZeilen())}px`;
    };
    ruecke();
    return beiZeilen(ruecke);
  }, [on]);
  if (!window) return null;
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-[11.5%] z-20 flex justify-center transition-opacity duration-(--dauer-lang)"
      style={{ opacity: on ? 1 : 0 }}
      data-testid="singalong"
      data-visible={on}
      aria-hidden={!on}
    >
      <span
        ref={pille}
        className="rounded-full bg-black/55 px-[3vmin] py-[1vmin] text-[clamp(16px,3.4vmin,40px)] font-black uppercase tracking-wide"
        style={{ color: accent, textShadow: `0 0 0.4em ${accent}` }}
      >
        {text}
      </span>
    </div>
  );
}

/** Zwischenruf des Sängers (lib/show/zwischenrufe.ts), an der Stelle der Ansage. Beim Ausblenden bleibt der Text stehen. */
function ZwischenrufBlase({ choreo, ton, wer }: { choreo: Choreography; ton: Ton | null; wer: string | undefined }) {
  const rufe = useMemo(() => planZwischenrufe(choreo, ton), [choreo, ton]);
  const an = useSongContext((s) => !!zwischenrufAt(rufe, s.positionMs - planuhr.weg));
  const text = useSongContext((s) => rufe.findLast((r) => s.positionMs - planuhr.weg >= r.startMs)?.text);
  if (!text || !wer) return null;
  return (
    <Sprechblase wer={`${ton === "techno" ? "🎧" : "🎤"} ${wer}`} sichtbar={an} laut data-testid="zwischenruf">
      {text}
    </Sprechblase>
  );
}
