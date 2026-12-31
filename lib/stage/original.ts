import type { Choreography } from "@/lib/dance/typen";
import type { Original } from "@/lib/info/original-schema";
import type { SongStatic } from "@/lib/song-context/schema";
import { titelAbMs } from "./eroeffnung";
import { ease, WARM_WHITE } from "./head-motion";
import { lichtAera, NEON } from "./licht-stil";
import type { LightFrame } from "@/lib/stage/typen";
import { TITEL_BARS, type Tafel } from "./tafel";
import { mixHex } from "./time-of-day";

/**
 * Coverversion (KONZEPT Stufe 21): Kurz nach dem Songtitel nennt die LED-Wand das Original. Solange sie steht, leuchten
 * die Lampen wie zu dessen Zeit (Glühlicht bis 1979, Neon bis 1992), und die Band verneigt sich kurz.
 */
type OriginalFenster = { vonMs: number; bisMs: number; original: Original };

/** Pause nach dem Titel und Standzeit der Tafel (Takte) */
const ABSTAND_BARS = 1;
export const ORIGINAL_BARS = 4;
/** danach gehört der Song sich selbst: kommt die Angabe später, bleibt die Tafel bis zum nächsten Abspielen weg */
const SPAETESTENS = 0.6;
const BLENDE_MS = 300;

/** `?original=Künstler|Jahr|Titel` – Demos covern niemanden */
const ausAdresse = (): Original | null => {
  // läuft in jedem Bild: die Adresse nur zerlegen, wenn der Schalter vorkommt
  if (typeof window === "undefined" || !window.location.search.includes("original=")) return null;
  const [kuenstler, jahr, titel] = (new URLSearchParams(window.location.search).get("original") ?? "").split("|");
  if (!kuenstler) return null;
  return { kuenstler: kuenstler.slice(0, 200), ...(Number(jahr) && { jahr: Number(jahr) }), ...(titel && { titel }) };
};

type Zeiten = Pick<Choreography, "vorspann" | "barMs" | "beatMs" | "durationMs" | "staging">;

/** Von wann bis wann die Tafel steht: nach dem Titel, sonst auf der nächsten Eins, sobald das Original bekannt ist */
export function originalFenster(c: Zeiten, song: Pick<SongStatic, "original">): OriginalFenster | null {
  const forced = ausAdresse();
  const o = forced ? { ...forced, abMs: 0 } : song.original;
  if (!o) return null;
  const start = titelAbMs(c);
  const takt = Math.max(TITEL_BARS + ABSTAND_BARS, Math.ceil((o.abMs - start) / c.barMs));
  const vonMs = start + takt * c.barMs;
  const bisMs = vonMs + ORIGINAL_BARS * c.barMs;
  return bisMs <= c.durationMs * SPAETESTENS ? { vonMs, bisMs, original: o } : null;
}

const gross = (s: string) => s.toLocaleUpperCase("de-DE");

export function originalTafelAt(c: Zeiten, song: Pick<SongStatic, "original">, t: number): Tafel | null {
  const f = originalFenster(c, song);
  if (!f || t < f.vonMs || t >= f.bisMs) return null;
  const { kuenstler, jahr, titel } = f.original;
  const fuss = [titel && `„${titel}“`, jahr].filter(Boolean).join(" · ");
  return {
    kind: "original",
    text: gross(kuenstler),
    sub: "IM ORIGINAL VON",
    ...(fuss && { fuss }),
    amount: Math.min(1, (t - f.vonMs) / BLENDE_MS, (f.bisMs - t) / c.beatMs),
    pulse: 0,
  };
}

/** Stärke des alten Lichts 0..1: ein Takt rein, ein Takt raus */
export function originalLichtAt(f: OriginalFenster, c: Pick<Zeiten, "barMs">, t: number): number {
  return ease(Math.max(0, Math.min(1, (t - f.vonMs) / c.barMs, (f.bisMs - t) / c.barMs)));
}

/** so weit gehen die Lampen in die Farben der Zeit */
const STAERKE = 0.75;

export function withOriginal(lf: LightFrame, f: OriginalFenster | null, c: Pick<Zeiten, "barMs">, t: number): LightFrame {
  const u = f ? STAERKE * originalLichtAt(f, c, t) : 0;
  const aera = u > 0 ? lichtAera(f?.original.jahr?.toString()) : undefined;
  if (!aera) return lf;
  const farben = aera === "neon" ? NEON : ([WARM_WHITE, WARM_WHITE] as const);
  return {
    ...lf,
    heads: lf.heads.map((h, i) => ({ ...h, color: mixHex(h.color, farben[i % 2]!, u) })),
    signal: {
      ...lf.signal,
      base: mixHex(lf.signal.base, farben[0], u),
      accent: mixHex(lf.signal.accent, farben[1], u),
    },
  };
}

/** Verneigung der Band vor dem Original: ab dem zweiten Takt der Tafel, so lange (Schläge); jeder leicht versetzt (`seed` 0..1) */
const VERNEIGUNG_BEATS = 4;

export function verneigungAt(vonMs: number, c: Pick<Zeiten, "barMs" | "beatMs">, t: number, seed: number): number {
  const b = (t - vonMs - c.barMs) / c.beatMs - 0.5 * seed;
  if (b <= 0 || b >= VERNEIGUNG_BEATS) return 0;
  return ease(Math.min(1, b, VERNEIGUNG_BEATS - b));
}
