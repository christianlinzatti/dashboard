import { EXIT_BARS } from "@/lib/dance/evaluate";
import type { Choreography } from "@/lib/dance/plan";
import type { State as UpNextState } from "@/lib/show/up-next";
import type { Palette } from "@/lib/song-context/schema";
import { ease } from "./head-motion";
import { leitmotivForm, leitmotivIndex } from "./leitmotiv";
import type { LightFrame } from "./lights";
import { mixHex } from "./time-of-day";

/**
 * Vorgriff auf den nächsten Song (KONZEPT Stufe 21): Im Outro wandert das Licht Lampe für Lampe in die Farben des
 * nächsten Covers, jede zweite Lampe wirft schon seine Form (Leitmotiv), und die Band schaut kurz auf die Setliste. Im
 * Applaus bleibt die Hälfte der Lampen im warmen Danke-Licht. Ohne Outro beginnt es erst mit dem Abgang – der letzte
 * Refrain gehört ganz dem laufenden Song.
 */
export type Vorgriff = { palette: Palette; form: number };

/** so früh vor dem Ende (Takte) beginnt es höchstens, so lange dauert die Wanderung */
export const VORGRIFF_MAX_BARS = 8;
export const VORGRIFF_WANDERN_BARS = 4;
/** so weit gehen die Farben in die des nächsten Songs */
const STAERKE = 0.9;
/** Anteil der Wanderung, um den die rechte Lampe später beginnt als die linke */
const VERSATZ = 0.6;

const forced = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("vorgriff") === "1";

/** Was vom nächsten Song schon zu sehen ist; null ohne nächsten Song oder Farben. Demos nur mit `?vorgriff=1` */
export function vorgriffOf(s: Pick<UpNextState, "forTrack" | "next">, trackKey: string, erzwungen = forced()): Vorgriff | null {
  if (trackKey.startsWith("demo-") && !erzwungen) return null;
  if (s.forTrack !== trackKey || !s.next?.palette || s.next.trackKey === trackKey) return null;
  return { palette: s.next.palette, form: leitmotivIndex(leitmotivForm(s.next.trackKey)) };
}

type Zeiten = Pick<Choreography, "phrases" | "durationMs" | "barMs" | "beatMs">;

export function vorgriffStart(c: Zeiten): number {
  const outro = c.phrases.find((p) => p.section === "outro")?.startMs ?? c.durationMs;
  return Math.max(c.durationMs - VORGRIFF_MAX_BARS * c.barMs, Math.min(outro, c.durationMs - EXIT_BARS * c.barMs));
}

/** Wie weit das Licht gewandert ist: 0..1 */
export function vorgriffAt(c: Zeiten, t: number): number {
  const from = vorgriffStart(c);
  // kurz vor Schluss fertig, auch wenn es erst mit dem Abgang beginnt
  const len = Math.min(VORGRIFF_WANDERN_BARS * c.barMs, (c.durationMs - from) * 0.75);
  return len > 0 ? Math.max(0, Math.min(1, (t - from) / len)) : 0;
}

export function withVorgriff(lf: LightFrame, v: Vorgriff | null, c: Zeiten, t: number): LightFrame {
  const u = v ? vorgriffAt(c, t) : 0;
  if (!v || u <= 0) return lf;
  const { accent, dominant } = v.palette;
  const danke = lf.scene === "applaus";
  const w = STAERKE * ease(u);
  const letzte = Math.max(1, lf.heads.length - 1);
  return {
    ...lf,
    heads: lf.heads.map((h, i) => {
      const neu = i % 2 === 1;
      if (danke && !neu) return h;
      const k = ease(Math.max(0, Math.min(1, (u - (VERSATZ * i) / letzte) / (1 - VERSATZ))));
      return {
        ...h,
        color: mixHex(h.color, neu ? accent : dominant, STAERKE * k),
        ...(neu && k >= 0.5
          ? { gobo: 4 as const, goboForm: v.form, goboSpin: (t / c.beatMs) * 0.06 * (i > letzte / 2 ? 1 : -1) }
          : {}),
      };
    }),
    wall: { ...lf.wall, colorA: mixHex(lf.wall.colorA, dominant, w), colorB: mixHex(lf.wall.colorB, accent, w) },
    // Lampen im Raum: im Applaus bleibt der Grundton warm
    signal: {
      ...lf.signal,
      base: danke ? lf.signal.base : mixHex(lf.signal.base, dominant, w),
      accent: mixHex(lf.signal.accent, accent, w),
    },
  };
}

/** Blick auf die Setliste vor den Füßen: so lange (Schläge); jeder schaut etwas versetzt (`seed` 0..1) */
const BLICK_BEATS = 4;

/** Wie weit ein Musiker gerade auf die Setliste schaut (0..1) – nur im Outro, nicht mehr im Abgang */
export function setlistBlickAt(c: Zeiten, t: number, seed: number): number {
  const b = (t - vorgriffStart(c)) / c.beatMs - 2 - 3 * seed;
  const ende = (c.durationMs - EXIT_BARS * c.barMs - t) / c.beatMs;
  if (b <= 0 || b >= BLICK_BEATS || ende <= 0) return 0;
  return Math.min(1, ease(Math.min(1, b)), ease(Math.min(1, BLICK_BEATS - b)), ease(Math.min(1, ende)));
}
