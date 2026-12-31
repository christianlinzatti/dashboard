import type { Choreography, Eroeffnung, Signature } from "@/lib/dance/typen";
import type { ThemeId } from "@/lib/show/auswahl";
import { standAus, type ProgrammSicht } from "@/lib/playlists/programm";
import { RICHTUNG_NAME } from "@/lib/playlists/richtung";
import type { LaserWriting, LightFrame } from "@/lib/stage/typen";
import { FRAME_DRAW_BEATS, FRAME_FLASH_MS, leadFanAt, leadSweepAt } from "./laser-name";
import { mixHex } from "./time-of-day";

/**
 * Eröffnung eines Abends in einer Musikrichtung (KONZEPT Stufe 24): Beim ersten Song des Konzerts steht „Techno-Abend“ groß auf der
 * Rückwand. Sie entsteht im dunklen Takt vor dem Einsatz (lib/stage/vorspann.ts), mit dem Einsatz geht es los – jede Bühne auf ihre Art:
 *
 * - **Fabrikhalle** (und andere Bühnen mit Lasern): die Laser schreiben den Namen, dazu füllen sich die Leuchtröhren; zum Einsatz blitzt
 *   der Rahmen auf, und die Strahlen fächern über die Menge
 * - **Hinterhof:** der Name wird Buchstabe für Buchstabe auf die LED-Wand gesprüht, ringsum gehen die Fenster aus; zum Einsatz werden sie
 *   zum Equalizer
 * - **Zeche:** der Name glüht auf wie Stahl; zum Einsatz kippen die Gießpfannen
 *
 * Danach kommt wie immer der Songtitel. Ohne Vorspann (der Gesang beginnt sofort) entsteht der Name im ersten Takt des Songs.
 */

/** so viele Takte steht der Name, nachdem er fertig ist */
const STEHT_BARS = 2;
const BLENDE_MS = 200;
const PULS_MS = 180;

/** Musikrichtungen des Abends, zu dem dieser Song gehört, als Schlüssel; leer: keiner oder zu viele Richtungen für die Wand */
export function abendKey(s: ProgrammSicht, trackKey: string | undefined): string {
  const namen = (s.programm?.richtungen ?? []).map((r) => RICHTUNG_NAME[r]);
  return trackKey && s.trackKey === trackKey && s.platz >= 0 && namen.length <= 2 ? namen.join("|") : "";
}

/** … wenn er sein erster ist */
export const eroeffnungsKey = (s: ProgrammSicht, trackKey: string | undefined): string =>
  standAus(s)?.erster ? abendKey(s, trackKey) : "";

/** Schlüssel → zwei Zeilen für die Wand */
export function namensZeilen(key: string): Eroeffnung["zeilen"] | null {
  const [a, b] = key.toLocaleUpperCase("de-DE").split("|");
  return a ? [a, b ? `& ${b}` : "ABEND"] : null;
}

export function artFuer(theme: { id: ThemeId; lasers: boolean }): Eroeffnung["art"] | null {
  if (theme.id === "hinterhof") return "graffiti";
  if (theme.id === "zeche") return "stahl";
  return theme.lasers ? "laser" : null;
}

export function planEroeffnung(
  c: Pick<Choreography, "vorspann" | "barMs">,
  theme: { id: ThemeId; lasers: boolean },
  key: string,
): Eroeffnung | null {
  const art = artFuer(theme);
  const zeilen = namensZeilen(key);
  if (!zeilen || !art) return null;
  const startMs = c.vorspann?.dunkelMs ?? 0;
  const fertigMs = c.vorspann?.einsatzMs ?? startMs + c.barMs;
  return { art, zeilen, startMs, fertigMs, endMs: fertigMs + STEHT_BARS * c.barMs };
}

/** „TECHNO-ABEND“, „DEUTSCHRAP & HIP-HOP“ */
export const eroeffnungsText = ({ zeilen: [a, b] }: Eroeffnung) => (b.startsWith("&") ? `${a} ${b}` : `${a}-${b}`);

/** Der große Moment der Bühne zum Einsatz – nur mit Vorspann, sonst fehlt der dunkle Takt zum Anlaufen */
export function eroeffnungsSignature(c: Pick<Choreography, "vorspann" | "barMs">, e: Eroeffnung | null): Signature[] {
  return e && c.vorspann ? momentVon(e, e.endMs + c.barMs) : [];
}

/** Hinterhof und Zeche: ihr großer Moment (Fenster-Equalizer, Abstich) mit dem Höhepunkt zum fertigen Schriftzug */
export function momentVon({ art, startMs, fertigMs: peakMs, endMs: schluss }: Eroeffnung, endMs: number): Signature[] {
  if (art === "laser") return [];
  // die Kamera bleibt vorn: der Name soll zu lesen sein
  const shot = { preset: "aufblick", startMs: schluss, endMs: schluss } as const;
  return [{ kind: art === "stahl" ? "abstich" : "fensterlicht", startMs, peakMs, endMs, shot }];
}

type MitEroeffnung = Pick<Choreography, "staging" | "vorspann" | "barMs" | "beatMs">;

const laufend = (c: MitEroeffnung, t: number) => {
  const e = c.staging?.eroeffnung;
  return e && t >= e.startMs && t < e.endMs ? e : null;
};
const anteil = (e: Eroeffnung, t: number) => Math.max(0, Math.min(1, (t - e.startMs) / (e.fertigMs - e.startMs)));

/** ab hier steht der Songtitel auf der Wand: nach der Eröffnung, sonst zum Einsatz */
export const titelAbMs = (c: Pick<Choreography, "staging" | "vorspann" | "uebergabe">) =>
  c.staging?.eroeffnung?.endMs ?? c.vorspann?.einsatzMs ?? c.uebergabe?.rein?.einsatzMs ?? 0;

/** Stufen, in denen der Stahl heiß wird: die Tafel zeichnet sich bei jeder neu */
const GLUT_STUFEN = 12;

/** Der Name auf der LED-Wand; `kopf`: kleine Zeile darüber, `heiss`: Anteil der Glut (Stahl) */
export function tafelVon(e: Eroeffnung, t: number, { kopf, heiss = 1 }: { kopf?: string; heiss?: number } = {}) {
  if (e.art === "laser") return null;
  // fertig ist der Name kurz vor dem Einsatz
  const u = Math.min(1, anteil(e, t) * 1.12) * heiss;
  const stufen = e.art === "graffiti" ? e.zeilen.join("").length : GLUT_STUFEN;
  return {
    kind: "abend" as const,
    text: e.zeilen.join(" "),
    abend: { art: e.art, zeilen: e.zeilen, stand: Math.floor(u * stufen + 1e-6) / stufen, ...(kopf && { kopf }) },
    amount: Math.max(0, Math.min(1, (t - e.startMs) / BLENDE_MS)),
    pulse: t < e.fertigMs ? 0 : Math.exp(-(t - e.fertigMs) / PULS_MS),
  };
}

export function eroeffnungsTafelAt(c: MitEroeffnung, t: number) {
  const e = laufend(c, t);
  const tafel = e && tafelVon(e, t);
  return tafel && { ...tafel, amount: Math.min(tafel.amount, (e.endMs - t) / c.beatMs) };
}

export function eroeffnungsLaserAt(c: MitEroeffnung, t: number): LaserWriting | null {
  const e = laufend(c, t);
  return e?.art === "laser" ? laserVon(e, t, c.beatMs) : null;
}

/** Laser schreiben den Namen, rahmen ihn und fächern, wenn er fertig ist */
export function laserVon(e: Eroeffnung, t: number, beatMs: number): LaserWriting {
  const rahmenAb = e.fertigMs - FRAME_DRAW_BEATS * beatMs;
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  return {
    text: "abend",
    draw: clamp((t - e.startMs) / (rahmenAb - e.startMs)),
    level: clamp((e.endMs - t) / (2 * beatMs)),
    frame: clamp((t - rahmenAb) / (e.fertigMs - rahmenAb)),
    flash: t < e.fertigMs ? 0 : Math.exp(-(t - e.fertigMs) / FRAME_FLASH_MS),
    fan: leadFanAt(e.fertigMs, t),
    sweep: leadSweepAt(e.fertigMs, e.endMs, t),
  };
}

/** Der dunkle Takt als Aufbau (Leuchtröhren der Fabrikhalle); null außerhalb */
export function eroeffnungsAufbau(c: Pick<Choreography, "staging">, t: number): { startMs: number; endMs: number } | null {
  const e = c.staging?.eroeffnung;
  return e?.art === "laser" && t >= e.startMs && t < e.fertigMs ? { startMs: e.startMs, endMs: e.fertigMs } : null;
}

export const FARBE: Record<Eroeffnung["art"], string> = { laser: "#bfe4ff", graffiti: "#ffb02e", stahl: "#ff6a1f" };
/** so weit gehen die Lampen in die Farbe des Abends */
const STAERKE = 0.75;
/** Lampen und Raumlicht zum Anteil `u` in der Farbe des Abends */
export const inFarbe = (lf: LightFrame, farbe: string, u: number): LightFrame => ({
  ...lf,
  heads: lf.heads.map((h) => ({ ...h, color: mixHex(h.color, farbe, u * STAERKE) })),
  signal: {
    ...lf.signal,
    base: mixHex(lf.signal.base, farbe, u * STAERKE),
    accent: mixHex(lf.signal.accent, farbe, u * STAERKE),
  },
});

/** im dunklen Takt bleibt so viel vom Schleier über dem Bild: der Name leuchtet, die Bühne nicht */
const SCHLEIER = 0.35;

/** Licht der Eröffnung, nach dem des Vorspanns: Lampen (auch die im Raum) in der Farbe des Abends, im letzten Takt zurück zum Song */
export function eroeffnungsLicht(lf: LightFrame, c: MitEroeffnung, t: number): LightFrame {
  const e = laufend(c, t);
  if (!e) return lf;
  const farbe = FARBE[e.art];
  if (c.vorspann && t < e.fertigMs)
    return {
      ...lf,
      blackout: lf.blackout * SCHLEIER,
      signal: { ...lf.signal, base: farbe, accent: farbe, brightness: Math.max(lf.signal.brightness, 0.3 * anteil(e, t)) },
    };
  return inFarbe(lf, farbe, Math.min(1, (e.endMs - t) / c.barMs));
}
