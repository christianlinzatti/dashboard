import { EXIT_BARS } from "@/lib/dance/zeit";
import type { Choreography, Eroeffnung, Halbzeit, Signature } from "@/lib/dance/typen";
import { danachAus, standAus, type ProgrammSicht } from "@/lib/playlists/programm";
import { halbzeitPlatz } from "@/lib/playlists/schema";
import { cleanTitle } from "@/lib/lyrics/text";
import type { LaserWriting, LightFrame } from "@/lib/stage/typen";
import { artFuer, FARBE, inFarbe, laserVon, momentVon, tafelVon } from "./eroeffnung";
import type { Tafel } from "./tafel";
import type { Theme } from "./themes";

/**
 * Halbzeit eines Konzerts (KONZEPT Stufe 24), zwischen Eröffnung und Finale: Am Ende des mittleren Songs, vor dem Abgang,
 *
 * 1. baut sich „HALBZEIT“ auf – Laser, Graffiti oder glühender Stahl, je nach Bühne –, die Menge klatscht sich hoch,
 * 2. knallt es: alles, was die Bühne an Effekten hat, die Menge springt,
 * 3. zeigt die LED-Wand, wie viele Songs gespielt sind und welche drei als Nächstes kommen.
 *
 * Ohne LED-Wand (Fabrikhalle) schreiben auch den Stand die Laser, und die Leuchtröhren sind der Fortschrittsbalken; den nächsten Song nennt
 * dann die Karte „Gleich“ (components/hud/UpNextCard.tsx).
 *
 * Bühnen ohne eigene Schrift und Songs, in denen vorher noch ein anderer großer Moment läuft, zeigen nur die Tafel.
 */

/** so lang ungefähr (ms), auf ganze Takte gerundet */
const AUFBAU_MS = 3500;
const NAME_MS = 3000;
const TAFEL_MS = 7500;
/** Mischt der DJ in den nächsten Song, gehören ihm die letzten Takte (lib/show/dj-set.ts) */
const PULT_BARS = 4;
/** so viele kommende Songs nennt die Tafel */
const HALBZEIT_SONGS = 3;
/** in so vielen Schritten füllt sich der Balken */
const SCHRITTE = 12;
const BLENDE_MS = 300;

/** „12|24“, wenn dieser Song der mittlere eines Konzerts ist */
export function halbzeitKey(s: ProgrammSicht, trackKey: string | undefined): string {
  const stand = standAus(s);
  if (s.programm?.art !== "konzert" || !trackKey || s.trackKey !== trackKey || !stand?.nr || !stand.von) return "";
  return stand.nr === halbzeitPlatz(stand.von) ? `${stand.nr}|${stand.von}` : "";
}

/** `busy`: andere große Momente der Bühne – laufen sie in die Halbzeit hinein, bleibt nur die Tafel oder gar nichts */
export function planHalbzeit(
  c: Pick<Choreography, "durationMs" | "barMs" | "nahtlos">,
  theme: Pick<Theme, "id" | "lasers" | "wall">,
  key: string,
  busy: readonly { startMs: number; endMs: number }[],
): Halbzeit | null {
  const [nr, von] = key.split("|").map(Number);
  if (!nr || !von || !c.durationMs) return null;
  const takte = (ms: number) => Math.max(1, Math.round(ms / c.barMs)) * c.barMs;
  const endMs = c.durationMs - (c.nahtlos ? PULT_BARS : EXIT_BARS) * c.barMs;
  const listeMs = endMs - takte(TAFEL_MS);
  const fertigMs = listeMs - takte(NAME_MS);
  const startMs = fertigMs - takte(AUFBAU_MS);
  const frei = (ab: number) => ab > 0 && !busy.some((b) => b.startMs < endMs && b.endMs > ab);
  const basis = { nr, von, zeilen: ["HALBZEIT", `${nr} VON ${von}`] as const, listeMs, endMs, wand: theme.wall === "led" };
  const art = artFuer(theme);
  if (art && frei(startMs)) return { ...basis, art, startMs, fertigMs };
  return basis.wand && frei(listeMs) ? { ...basis, art: null, startMs: listeMs, fertigMs: listeMs } : null;
}

type MitHalbzeit = Pick<Choreography, "staging" | "barMs" | "beatMs">;

const laufend = (c: Pick<Choreography, "staging">, t: number) => {
  const h = c.staging?.halbzeit;
  return h && t >= h.startMs && t < h.endMs ? h : null;
};
export const halbzeitLaeuft = (c: Pick<Choreography, "staging">, t: number) => !!laufend(c, t);

/** Halbzeit bis zur Tafel als Schriftzug wie zur Eröffnung */
const schriftzug = (h: Halbzeit): Eroeffnung | null => h.art && { ...h, art: h.art, endMs: h.listeMs };

/** Der große Moment der Bühne (Fenster-Equalizer, Abstich) mit dem Höhepunkt auf dem Knall */
export function halbzeitSignature(c: Pick<Choreography, "barMs">, h: Halbzeit | null): Signature[] {
  const e = h && schriftzug(h);
  return e ? momentVon(e, e.endMs + c.barMs) : [];
}

export const halbzeitLaserAt = (c: MitHalbzeit, t: number): LaserWriting | null => {
  const h = laufend(c, t);
  const e = h && schriftzug(h);
  if (e?.art !== "laser") return null;
  if (t < h!.listeMs) return laserVon(e, t, c.beatMs);
  if (h!.wand) return null;
  return {
    text: "stand",
    draw: Math.min(1, (t - h!.listeMs) / c.barMs),
    level: Math.min(1, (h!.endMs - t) / (2 * c.beatMs)),
  };
};

/** Was die LED-Wand zur Halbzeit zeigt: erst den Schriftzug (wo ihn nicht die Laser schreiben), dann Stand und nächste Songs */
export function halbzeitTafelAt(c: MitHalbzeit, s: ProgrammSicht, t: number): Tafel | null {
  const h = laufend(c, t);
  if (!h) return null;
  if (t < h.listeMs) {
    const e = schriftzug(h);
    return e && tafelVon(e, t);
  }
  if (!h.wand) return null;
  const seit = t - h.listeMs;
  const u = Math.min(1, seit / c.barMs);
  // nach dem Balken kommt auf jedem Schlag ein Song dazu
  const da = Math.max(0, Math.min(HALBZEIT_SONGS, Math.floor((seit - c.barMs) / c.beatMs + 1e-6) + 1));
  return {
    kind: "halbzeit",
    text: h.zeilen[1],
    halbzeit: {
      anteil: (Math.floor(u * SCHRITTE + 1e-6) / SCHRITTE) * (h.nr / h.von),
      danach: danachAus(s, HALBZEIT_SONGS)
        .slice(0, da)
        .map((x) => ({ titel: cleanTitle(x.title), kuenstler: x.artist.split(",")[0]! })),
    },
    amount: Math.max(0, Math.min(1, seit / BLENDE_MS, (h.endMs - t) / BLENDE_MS)),
    pulse: 0,
  };
}

/** Leuchtröhre `i` von `n` ohne LED-Wand: von links nach rechts so viele hell, wie Songs gespielt sind; null: wie sonst */
export function roehreHalbzeit(c: MitHalbzeit, t: number, i: number, n: number): number | null {
  const h = laufend(c, t);
  if (!h || h.wand || t < h.listeMs) return null;
  const voll = Math.min(1, (t - h.listeMs) / c.barMs) * Math.round((h.nr / h.von) * n);
  return Math.max(0.08, Math.min(1, voll - i));
}

/** Lampen (auch die im Raum) in der Farbe der Bühne, am Ende einen Takt lang zurück zum Song */
export function halbzeitLicht(lf: LightFrame, c: MitHalbzeit, t: number): LightFrame {
  const h = laufend(c, t);
  if (!h?.art) return lf;
  return inFarbe(lf, FARBE[h.art], Math.max(0, Math.min(1, (t - h.startMs) / c.barMs, (h.endMs - t) / c.barMs)));
}

/** Die Menge klatscht zum Aufbau immer mehr mit (`klatschen` 0..1) und springt nach dem Knall zwei Takte lang (`jubel` 0..1) */
export function halbzeitMenge(c: MitHalbzeit, t: number): { klatschen: number; jubel: number } | null {
  const h = laufend(c, t);
  if (!h?.art) return null;
  if (t < h.fertigMs) return { klatschen: (t - h.startMs) / (h.fertigMs - h.startMs), jubel: 0 };
  return { klatschen: 0, jubel: Math.max(0, Math.min(1, 2 - (t - h.fertigMs) / c.barMs)) };
}
