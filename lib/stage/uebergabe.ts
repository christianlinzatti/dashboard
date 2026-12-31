import type { Choreography, Szene } from "@/lib/dance/typen";
import type { Uebergabe } from "@/lib/show/auswahl";
import { taktVon } from "@/lib/dance/zeit";
import { introEndOf } from "@/lib/show/anschluss";
import { withPause } from "@/lib/stage/licht-momente";
import type { LightFrame } from "@/lib/stage/typen";

/**
 * Übergabe zwischen zwei Songs derselben Richtung auf der Bühne (KONZEPT Stufe 24): keine Verbeugung, der Abend läuft durch. Ob es eine
 * gibt, entscheidet lib/show/dj-set.ts.
 *
 * - **mix** (Techno): der DJ mischt, Licht und Tanz laufen weiter.
 * - **cut** (Deutschrap): der DJ scratcht den Song aus, auf dem letzten Schlag ist das Licht weg. Der nächste beginnt fast dunkel am Pult; zum
 *   Einsatz knallt es.
 * - **anzaehler** (Deutschrock): die Band bleibt an den Instrumenten, die Menge klatscht durch. Der Schlagzeuger zählt den nächsten Song mit
 *   den Stöcken über dem Kopf ein, die LED-Wand zählt mit.
 */

/** so viele Takte vor und nach dem Übergang am Pult */
const PULT_BARS = 4;
/** so viele Takte schaut die Kamera auf den Schlagzeuger */
const STOECKE_BARS = 2;
/** nach dem Einsatz die ganze Bühne: so viele Takte */
const KNALL_BARS = 2;
/** länger wartet niemand im Halbdunkel auf den Einsatz (ms) */
const WARTEN_MAX_MS = 8000;
/** Restlicht: Cut, Einzählen, Ende eines Deutschrock-Songs */
const CUT_LICHT = 0.22;
const ZAEHL_LICHT = 0.35;
const SCHLUSS_LICHT = 0.45;
/** Schleier, wenn das Licht ganz aus ist */
const SCHLEIER = 0.7;
/** so hoch hält der Schlagzeuger die Stöcke zwischen zwei Klicks (1 = gekreuzt) */
const STOECKE_OBEN = 0.72;

type Plan = Pick<Choreography, "uebergabe" | "durationMs" | "barMs" | "beatMs">;

/** Einsatz des neuen Songs: Ende des Intros, bei langen Intros vier, zwei oder ein Takt. Singt er gleich los, ist es der Anfang (0). */
export function einsatzFuer(c: Pick<Choreography, "phrases" | "barMs">): number {
  const intro = introEndOf(c);
  if (intro < c.barMs - 1) return 0;
  if (intro <= WARTEN_MAX_MS) return intro;
  return ([4, 2].find((n) => n * c.barMs <= WARTEN_MAX_MS) ?? 1) * c.barMs;
}

/** Szenen der Übergabe: `laut` gefilmt, die Crew macht die Mitte frei. Über das Ende hinaus: sonst ginge sie im letzten Takt zurück. */
export function szenenDer(c: Choreography, rein: Uebergabe | undefined, raus: Uebergabe | undefined): Szene[] {
  const { barMs, durationMs: ende } = c;
  const out: Szene[] = [];
  const pult = (startMs: number, endMs: number, wer?: "schlagzeug") =>
    out.push({ art: "pult", startMs, endMs, laut: true, ...(wer && { wer }) });
  if (rein === "mix") pult(0, PULT_BARS * barMs);
  if (rein && rein !== "mix") {
    const einsatz = einsatzFuer(c);
    if (einsatz > 0 && rein === "cut") pult(0, einsatz);
    if (einsatz > 0 && rein === "anzaehler") pult(Math.max(0, einsatz - STOECKE_BARS * barMs), einsatz, "schlagzeug");
    out.push({ art: "licht", startMs: einsatz, endMs: einsatz + KNALL_BARS * barMs, laut: true });
  }
  if (raus && ende > 3 * PULT_BARS * barMs) {
    if (raus === "anzaehler") pult(ende - STOECKE_BARS * barMs, ende + barMs, "schlagzeug");
    else pult(ende - PULT_BARS * barMs, ende + barMs);
  }
  return out;
}

/** Einzählen: laufende Zahl (1, 2, 3, 4) und wie lange (Schläge) sie schon steht; null davor und danach */
export function einzaehlenAt(c: Plan, t: number): { zahl: number; seit: number } | null {
  const rein = c.uebergabe?.rein;
  if (rein?.art !== "anzaehler" || t >= rein.einsatzMs) return null;
  const s = (t - (rein.einsatzMs - c.barMs)) / c.beatMs;
  return s < 0 ? null : { zahl: Math.min(taktVon(c), Math.floor(s) + 1), seit: s % 1 };
}

/** Stöcke des Schlagzeugers über dem Kopf (0..1): einen Schlag vorher hoch, auf jede Zahl schlagen sie aneinander, zum Einsatz wieder herunter */
export function stoeckeAt(c: Plan, t: number): number {
  const rein = c.uebergabe?.rein;
  if (rein?.art !== "anzaehler") return 0;
  const zahl = einzaehlenAt(c, t);
  if (zahl) return STOECKE_OBEN + (1 - STOECKE_OBEN) * Math.max(0, 1 - 3 * Math.min(zahl.seit, 1 - zahl.seit));
  const bis = (rein.einsatzMs - c.barMs - t) / c.beatMs;
  if (bis > 0) return STOECKE_OBEN * Math.max(0, 1 - bis);
  return STOECKE_OBEN * Math.max(0, 1 - (3 * (t - rein.einsatzMs)) / c.beatMs);
}

/** Zum letzten Schlag heben Gitarre und Bass die Hälse (0..1, über zwei Schläge) */
export const haelseAt = (c: Plan, t: number) =>
  c.uebergabe?.raus === "anzaehler" ? Math.max(0, Math.min(1, 1 - (c.durationMs - c.beatMs - t) / (2 * c.beatMs))) : 0;

/** Der DJ scratcht: zum Ende des alten und vor dem Einsatz des neuen Songs */
export function cutScratch(c: Plan, t: number): boolean {
  const { rein, raus } = c.uebergabe ?? {};
  if (raus === "cut" && t >= c.durationMs - 2 * c.barMs && t < c.durationMs) return true;
  return rein?.art === "cut" && t < rein.einsatzMs && t >= rein.einsatzMs - c.barMs;
}

/** Wie hell die Bühne ist (0..1); null: wie sonst */
function uebergabeHell(c: Plan, t: number): number | null {
  const { rein, raus } = c.uebergabe ?? {};
  if (rein && t < rein.einsatzMs) {
    // Cut: auf dem Schlag vor dem Einsatz ganz aus
    if (rein.art === "cut") return t >= rein.einsatzMs - c.beatMs ? 0 : CUT_LICHT;
    // Einzählen: mit jeder Zahl etwas heller
    const z = einzaehlenAt(c, t);
    return ZAEHL_LICHT + (z ? 0.1 * z.zahl + 0.15 * Math.exp(-4 * z.seit) : 0);
  }
  if (raus === "cut" && t >= c.durationMs - c.beatMs) return 0;
  if (raus === "anzaehler" && t >= c.durationMs - 2 * c.barMs) {
    const u = Math.min(1, (t - (c.durationMs - 2 * c.barMs)) / (2 * c.barMs));
    return 1 - (1 - SCHLUSS_LICHT) * u;
  }
  return null;
}

/** Licht der Übergabe; ist es ganz aus, liegt dazu ein Schleier über dem Bild */
export function uebergabeLights(lf: LightFrame, c: Plan, t: number): LightFrame {
  const hell = uebergabeHell(c, t);
  if (hell === null) return lf;
  return { ...withPause(lf, 1 - hell), ...(hell === 0 && { blackout: Math.max(lf.blackout, SCHLEIER) }) };
}

/** ms seit dem Einsatz des neuen Songs, einen Takt lang (Blitz der Strahler, dazu jubelt die Menge); sonst null */
export function knallSeitMs(c: Plan, t: number): number | null {
  const at = c.uebergabe?.rein?.einsatzMs;
  return at !== undefined && t >= at && t < at + c.barMs ? t - at : null;
}

/**
 * Die Menge: beim Einzählen klatscht sie durch (`klatschen` 0..1), beim Cut gehen die Hände hoch (`haende`); nach dem Einsatz springt sie zwei
 * Takte lang (`jubel`)
 */
export function uebergabeMenge(c: Plan, t: number): { klatschen: number; jubel: number; haende?: boolean } | null {
  const { rein, raus } = c.uebergabe ?? {};
  if (rein && t < rein.einsatzMs) return { klatschen: rein.art === "cut" ? 0.6 : 1, jubel: 0, haende: rein.art === "cut" };
  if (rein && t < rein.einsatzMs + KNALL_BARS * c.barMs)
    return { klatschen: 0, jubel: Math.min(1, KNALL_BARS - (t - rein.einsatzMs) / c.barMs) };
  if (!raus || raus === "mix" || t < c.durationMs - PULT_BARS * c.barMs) return null;
  return { klatschen: Math.min(1, 1 - (c.durationMs - t) / (PULT_BARS * c.barMs) + 0.25), jubel: 0, haende: raus === "cut" };
}
