import type { Choreography, Eroeffnung, Signature } from "@/lib/dance/typen";
import { EXIT_BARS } from "@/lib/dance/zeit";
import { standAus, type ProgrammSicht } from "@/lib/playlists/programm";
import type { LaserWriting, LightFrame } from "@/lib/stage/typen";
import type { ThemeId } from "@/lib/show/auswahl";
import { abendKey, artFuer, FARBE, inFarbe, namensZeilen, tafelVon } from "./eroeffnung";
import { laserLeadAt, leadFlashMs } from "./laser-name";

/**
 * Finale eines Abends in einer Musikrichtung (KONZEPT Stufe 24), Gegenstück zur Eröffnung (lib/stage/eroeffnung.ts): Am Ende des letzten
 * Songs steht der Name noch einmal auf der Rückwand, mit einem Dank, und jede Bühne macht auf ihre Art Schluss:
 *
 * - **Fabrikhalle** (und andere Bühnen mit Lasern): zum Abgang schreiben die Laser den Namen des Abends statt den des Leads, rahmen ihn,
 *   fächern und fallen im Publikum auf einen Punkt zusammen; dazu erlöschen die Leuchtröhren von außen nach innen
 * - **Hinterhof:** „Danke für den Deutschrap-Abend“ wird gesprüht, die Fenster tanzen ein letztes Mal und gehen zur Verbeugung nacheinander
 *   aus – Schlafenszeit
 * - **Zeche:** der Name glüht noch einmal auf, die Pfannen gießen ein letztes Mal; zur Verbeugung richten sie sich auf, und der Stahl erkaltet
 *
 * Die Kamera schneidet vor die Wand und fliegt zur Verbeugung zurück über die Menge (lib/dance/eroeffnungsflug.ts).
 */

/** Auf der LED-Wand beginnt es so viele Takte vor Schluss, einen Takt später ist der Name fertig */
const WAND_BARS = EXIT_BARS + 2;
/** ein anderer großer Moment der Bühne muss nach seinem Höhepunkt noch so viele Takte haben, sonst entfällt er */
const REST_BARS = 2;

/** Musikrichtungen des Abends als Schlüssel, wenn dieser Song sein letzter ist */
export const finaleKey = (s: ProgrammSicht, trackKey: string | undefined): string =>
  standAus(s)?.letzter ? abendKey(s, trackKey) : "";

export function planAbendfinale(
  c: Pick<Choreography, "durationMs" | "barMs" | "beatMs" | "nahtlos">,
  theme: { id: ThemeId; lasers: boolean },
  key: string,
): Eroeffnung | null {
  const art = artFuer(theme);
  const zeilen = namensZeilen(key);
  if (!zeilen || !art || !c.durationMs || c.nahtlos) return null;
  const endMs = c.durationMs;
  if (art === "laser") return { art, zeilen, startMs: endMs - EXIT_BARS * c.barMs, fertigMs: leadFlashMs(c), endMs };
  const startMs = endMs - WAND_BARS * c.barMs;
  return { art, zeilen, startMs, fertigMs: startMs + c.barMs, endMs };
}

/** Der große Moment der Bühne ein letztes Mal: zum fertigen Namen auf dem Höhepunkt, im letzten Takt klingt er aus */
export function finaleSignature(e: Eroeffnung | null): Signature[] {
  if (!e || e.art === "laser") return [];
  const { startMs, fertigMs: peakMs, endMs } = e;
  const shot = { preset: "aufblick", startMs: endMs, endMs } as const;
  return [{ kind: e.art === "stahl" ? "abstich" : "fensterlicht", startMs, peakMs, endMs, shot }];
}

/** Die übrigen Momente der Bühne enden, wo das Finale beginnt */
export function vorDemFinale(list: Signature[], e: Eroeffnung | null, barMs: number): Signature[] {
  if (!e || e.art === "laser") return list;
  return list.flatMap((s) => {
    if (s.endMs <= e.startMs) return [s];
    if (s.peakMs + REST_BARS * barMs > e.startMs) return [];
    const { startMs, endMs } = s.shot;
    return [
      { ...s, endMs: e.startMs, shot: { ...s.shot, startMs: Math.min(startMs, e.startMs), endMs: Math.min(endMs, e.startMs) } },
    ];
  });
}

type MitFinale = Pick<Choreography, "staging" | "barMs" | "beatMs" | "durationMs" | "nahtlos">;

/** nach dem letzten Ton bleibt es so stehen, bis etwas Neues beginnt */
const laufend = (c: Pick<Choreography, "staging">, t: number) => {
  const e = c.staging?.finale;
  return e && t >= e.startMs ? e : null;
};

/** im letzten Takt erkaltet der Stahl bis hierher */
const KALT = 0.25;

export function finaleTafelAt(c: MitFinale, t: number) {
  const e = laufend(c, t);
  if (!e || e.art === "laser") return null;
  const aus = e.art === "stahl" ? Math.max(0, Math.min(1, (t - (e.endMs - c.barMs)) / (0.75 * c.barMs))) : 0;
  return tafelVon(e, t, { kopf: e.zeilen[1].startsWith("&") ? "DANKE FÜR" : "DANKE FÜR DEN", heiss: 1 - (1 - KALT) * aus });
}

/** Steht der Name auf der LED-Wand? Dann zeichnen die Laser nichts anderes darüber. */
export const nameAufWand = (c: Pick<Choreography, "staging">, t: number) => {
  const e = laufend(c, t);
  return !!e && e.art !== "laser";
};

/** Laser zum Schluss: wie zum Namen des Leads. Steht der Name schon auf der LED-Wand, fächern sie nur noch und erlöschen im Publikum. */
export function finaleLaserAt(c: MitFinale, t: number): LaserWriting | null {
  const e = laufend(c, t);
  const lead = e && laserLeadAt(c, t);
  if (!lead) return null;
  if (e.art === "laser") return { ...lead, text: "abend" };
  return t < leadFlashMs(c) ? null : { ...lead, text: "abend", draw: 0, frame: 0, flash: 0 };
}

/** Leuchtröhre `i` von `n` im Finale: an (1) oder schon erloschen (0) – von außen nach innen, die letzten zwei Schläge vor Schluss */
export function roehreAn(c: Pick<Choreography, "staging" | "beatMs">, t: number, i: number, n: number): number {
  const e = laufend(c, t);
  if (e?.art !== "laser") return 1;
  const vonAussen = (Math.min(i, n - 1 - i) + 1) / Math.ceil(n / 2);
  return t < e.startMs + vonAussen * (e.endMs - 2 * c.beatMs - e.startMs) ? 1 : 0;
}

/** Lampen (auch die im Raum) gehen noch einmal in die Farbe des Abends */
export function finaleLicht(lf: LightFrame, c: MitFinale, t: number): LightFrame {
  const e = laufend(c, t);
  return e ? inFarbe(lf, FARBE[e.art], Math.min(1, (t - e.startMs) / c.barMs)) : lf;
}
