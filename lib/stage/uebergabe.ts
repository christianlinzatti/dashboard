import type { Choreography, Mitruf, Szene } from "@/lib/dance/typen";
import type { Abgang, Uebergabe } from "@/lib/show/auswahl";
import { taktVon } from "@/lib/dance/zeit";
import { introEndOf } from "@/lib/show/anschluss";
import { withPause } from "@/lib/stage/licht-momente";
import type { LightFrame } from "@/lib/stage/typen";

/**
 * Übergabe zwischen zwei Songs auf der Bühne (KONZEPT Stufe 24): keine Verbeugung, der Abend läuft durch. Ob es eine
 * gibt, entscheidet lib/show/dj-set.ts.
 *
 * - **mix** (Techno): der DJ mischt, Licht und Tanz laufen weiter.
 * - **cut** (Deutschrap): der DJ scratcht den Song aus und zieht die Platte zurück, auf dem letzten Schlag ist das Licht weg. Der nächste beginnt fast dunkel am Pult; zum
 *   Einsatz knallt es.
 * - **anzaehler** (Deutschrock): die Band bleibt an den Instrumenten, die Menge klatscht durch. Im letzten Takt schlägt der Schlagzeuger die
 *   Stöcke über dem Kopf aneinander, vor dem Einsatz des nächsten zählt er noch einmal, und die LED-Wand zählt mit.
 *
 * Wechselt die Richtung, hört der alte Song anders auf als der neue anfängt:
 *
 * - **aufdrehen → drop** (Rap in den Techno): die Schläge im Licht kommen immer dichter, auf der Wand wachsen die Balken, die Menge pfeift; auf
 *   dem letzten Schlag ist alles aus. Der Techno-Song beginnt dunkel, die Menge stampft schon, zum Einsatz fällt der Drop.
 * - **wirbel → drop** (Rock in den Techno): dasselbe, nur wirbelt statt des DJs der Schlagzeuger.
 * - **bremse** (aus dem Techno heraus): der DJ bremst die Platte. Teller, Tanz und Licht werden langsamer, bis alles steht.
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
/** Aufdrehen: zwischen zwei Schlägen, zu Beginn und am Ende; vor dem Drop im neuen Song */
const DREH_LICHT = [0.7, 0.25] as const;
const DROP_LICHT = 0.15;
/** schneller blitzte es mehr als dreimal je Sekunde: dann nur jeder zweite Schlag */
const BLITZ_ABSTAND_MS = 334;
/** über so viele Takte bleibt die Platte stehen */
const BREMSE_BARS = 2;
/** Schleier, wenn das Licht ganz aus ist */
const SCHLEIER = 0.7;
/** so hoch hält der Schlagzeuger die Stöcke zwischen zwei Klicks (1 = gekreuzt) */
const STOECKE_OBEN = 0.72;

const schaukeltHoch = (raus: Abgang | undefined) => raus === "aufdrehen" || raus === "wirbel";

type Plan = Pick<Choreography, "uebergabe" | "durationMs" | "barMs" | "beatMs">;

/** Einsatz des neuen Songs: Ende des Intros, bei langen Intros vier, zwei oder ein Takt. Singt er gleich los, ist es der Anfang (0). */
export function einsatzFuer(c: Pick<Choreography, "phrases" | "barMs">): number {
  const intro = introEndOf(c);
  if (intro < c.barMs - 1) return 0;
  if (intro <= WARTEN_MAX_MS) return intro;
  // ist die Eins bekannt, beginnt der erste Teil bis zu einem Takt vor dem Song: von dort zählen
  return ([4, 2].find((n) => n * c.barMs <= WARTEN_MAX_MS) ?? 1) * c.barMs + (c.phrases[0]?.startMs ?? 0);
}

/** Szenen der Übergabe: `laut` gefilmt, die Crew macht die Mitte frei. Über das Ende hinaus: sonst ginge sie im letzten Takt zurück. */
export function szenenDer(c: Choreography, rein: Uebergabe | undefined, raus: Abgang | undefined): Szene[] {
  const { barMs, durationMs: ende } = c;
  const out: Szene[] = [];
  const pult = (startMs: number, endMs: number, wer?: "schlagzeug") =>
    out.push({ art: "pult", startMs, endMs, laut: true, ...(wer && { wer }) });
  if (rein === "mix") pult(0, PULT_BARS * barMs);
  if (rein && rein !== "mix") {
    const einsatz = einsatzFuer(c);
    if (einsatz > 0 && rein !== "anzaehler") pult(0, einsatz);
    if (einsatz > 0 && rein === "anzaehler") pult(Math.max(0, einsatz - STOECKE_BARS * barMs), einsatz, "schlagzeug");
    out.push({ art: "licht", startMs: einsatz, endMs: einsatz + KNALL_BARS * barMs, laut: true });
  }
  if (raus && ende > 3 * PULT_BARS * barMs) {
    if (raus === "anzaehler") pult(ende - STOECKE_BARS * barMs, ende + barMs, "schlagzeug");
    else pult(ende - PULT_BARS * barMs, ende + barMs, raus === "wirbel" ? "schlagzeug" : undefined);
  }
  return out;
}

/** Die Menge schwillt beim Aufdrehen an und bricht auf dem letzten Schlag ab; Wand und Leuchtröhren füllen sich mit (lib/stage/wand-rufe.ts) */
export function spannungDer(c: Plan, raus: Abgang | undefined): Extract<Mitruf, { art: "spannung" }> | null {
  if (!schaukeltHoch(raus) || c.durationMs <= 3 * PULT_BARS * c.barMs) return null;
  return { art: "spannung", startMs: c.durationMs - PULT_BARS * c.barMs, endMs: c.durationMs - c.beatMs };
}

/**
 * Dazu Geräusche vom Pult (lib/live/pult-ton.ts): bis zum letzten Schlag ansteigendes Rauschen, Trommelwirbel oder die Platte, die stehen
 * bleibt; in den nächsten Rocksong die Stockschläge; beim Cut der Scratch und der lange Zug, jeweils so lange, wie die Hand sich bewegt.
 */
export type PultTon = { startMs: number; endMs: number } & (
  { art: "anstieg" | "wirbel" | "bremse" } | { art: "stoecke" } | { art: "scratch" | "zug" }
);

export function pultToene(c: Plan): PultTon[] {
  const raus = c.uebergabe?.raus;
  const out = cutZeiten(c).flatMap(({ abMs, zugMs, ausMs }): PultTon[] => [
    { art: "scratch", startMs: abMs, endMs: zugMs },
    { art: "zug", startMs: zugMs, endMs: ausMs },
  ]);
  if (raus === "bremse") out.push({ art: raus, startMs: c.durationMs - BREMSE_BARS * c.barMs, endMs: c.durationMs });
  if (raus === "anzaehler") out.push({ art: "stoecke", startMs: c.durationMs - c.barMs, endMs: c.durationMs });
  const s = spannungDer(c, raus);
  if (s) out.push({ art: raus === "wirbel" ? "wirbel" : "anstieg", startMs: s.startMs, endMs: s.endMs });
  return out;
}

/** Trommelwirbel: alle so viele Sechzehntel schlägt jede Hand (4, dann 2), null: spielt normal */
export function wirbelAt(c: Plan, t: number): number | null {
  const bis = c.durationMs - t;
  if (c.uebergabe?.raus !== "wirbel" || bis > PULT_BARS * c.barMs || bis <= 0) return null;
  return bis > (PULT_BARS / 2) * c.barMs ? 4 : 2;
}

/** Zeit, in der Platte und Tanz laufen: beim Bremsen werden sie langsamer, am Ende stehen sie */
export function bremsZeit(c: Plan, t: number): number {
  const len = BREMSE_BARS * c.barMs;
  const start = c.durationMs - len;
  if (c.uebergabe?.raus !== "bremse" || t <= start) return t;
  const u = Math.min(1, (t - start) / len);
  return start + len * (u - (u * u) / 2);
}

/** Aufdrehen: Licht zum Schlag voll, dazwischen immer dunkler – erst ein Schlag je Takt, dann jeder zweite, dann jeder */
function drehLicht(c: Plan, t: number): number {
  const s = (t - (c.durationMs - PULT_BARS * c.barMs)) / c.beatMs;
  const takt = c.barMs / c.beatMs;
  const jeden = Math.max(s < takt ? takt : s < 2 * takt ? 2 : 1, c.beatMs < BLITZ_ABSTAND_MS ? 2 : 1);
  const [von, bis] = DREH_LICHT;
  const unten = von + (bis - von) * (s / (PULT_BARS * takt));
  return unten + (1 - unten) * Math.exp(-3 * (s % jeden));
}

/** Leuchtröhren der Fabrikhalle (`roehrenAt` in lib/stage/wand-rufe.ts): vor dem Drop füllen sie sich, mit der gebremsten Platte laufen sie leer */
export function roehrenWechsel(c: Plan, t: number): { hoehe: number; hell: number } | null {
  const { rein, raus } = c.uebergabe ?? {};
  if (rein?.art === "drop" && t < rein.einsatzMs)
    return { hoehe: t / rein.einsatzMs, hell: Math.max(0, Math.min(1, (rein.einsatzMs - t) / c.beatMs - 1)) };
  const rest = (c.durationMs - t) / (BREMSE_BARS * c.barMs);
  return raus === "bremse" && rest < 1 ? { hoehe: Math.max(0, rest), hell: Math.max(0, rest) } : null;
}

/** Einzählen: laufende Zahl (1, 2, 3, 4) und wie lange (Schläge) sie schon steht; null davor und danach */
export function einzaehlenAt(c: Plan, t: number): { zahl: number; seit: number } | null {
  const rein = c.uebergabe?.rein;
  if (rein?.art !== "anzaehler" || t >= rein.einsatzMs) return null;
  const s = (t - (rein.einsatzMs - c.barMs)) / c.beatMs;
  return s < 0 ? null : { zahl: Math.min(taktVon(c), Math.floor(s) + 1), seit: s % 1 };
}

/** so lange vor dem Ende muss der letzte Stockschlag noch kommen, sonst schnitte ihn der neue Song ab (ms) */
const STOCK_REST_MS = 150;

/** Stockschläge im letzten Takt des alten Songs: die letzten Schläge des (gehörten) Rasters vor `endeMs` */
export function stockSchlaege(endeMs: number, anzahl: number, schlagMs: number, ankerMs: number): number[] {
  const letzter = ankerMs + Math.floor((endeMs - STOCK_REST_MS - ankerMs) / schlagMs) * schlagMs;
  return Array.from({ length: anzahl }, (_, i) => letzter - (anzahl - 1 - i) * schlagMs);
}

/** Zum Schlag (Abstand in Schlägen) aneinander, dazwischen etwas auseinander */
const klick = (abstand: number) => STOECKE_OBEN + (1 - STOECKE_OBEN) * Math.max(0, 1 - 3 * abstand);

/**
 * Stöcke des Schlagzeugers über dem Kopf (0..1): einen Schlag vorher hoch, auf jede Zahl schlagen sie aneinander, zum Einsatz wieder herunter.
 * Im letzten Takt eines Songs, der ins Einzählen übergeht, genauso – dort im gehörten Raster (`anchorMs`), denn es ist auch zu hören.
 */
export function stoeckeAt(c: Plan, t: number, anchorMs: number | null = null): number {
  const { rein, raus } = c.uebergabe ?? {};
  if (raus === "anzaehler" && t > c.durationMs - 3 * c.barMs) {
    const klicks = stockSchlaege(c.durationMs, taktVon(c), c.beatMs, anchorMs ?? 0);
    const vor = (klicks[0]! - t) / c.beatMs;
    return vor > 0 ? STOECKE_OBEN * Math.max(0, 1 - vor) : klick(Math.min(...klicks.map((k) => Math.abs(k - t))) / c.beatMs);
  }
  if (rein?.art !== "anzaehler") return 0;
  const zahl = einzaehlenAt(c, t);
  if (zahl) return klick(Math.min(zahl.seit, 1 - zahl.seit));
  const bis = (rein.einsatzMs - c.barMs - t) / c.beatMs;
  if (bis > 0) return STOECKE_OBEN * Math.max(0, 1 - bis);
  return STOECKE_OBEN * Math.max(0, 1 - (3 * (t - rein.einsatzMs)) / c.beatMs);
}

/** Zum letzten Schlag heben Gitarre und Bass die Hälse (0..1, über zwei Schläge) */
export const haelseAt = (c: Plan, t: number) =>
  c.uebergabe?.raus === "anzaehler" ? Math.max(0, Math.min(1, 1 - (c.durationMs - c.beatMs - t) / (2 * c.beatMs))) : 0;

/**
 * Der DJ scratcht vor dem Einsatz des neuen Songs einen Takt lang, am Ende des alten zwei. Der letzte Schlag davon ist ein langer Zug
 * (`zugMs`), dann ist es dunkel (`ausMs`).
 */
function cutZeiten(c: Plan): { abMs: number; zugMs: number; ausMs: number }[] {
  const { rein, raus } = c.uebergabe ?? {};
  const bis = (endeMs: number, takte: number) => ({
    abMs: endeMs - takte * c.barMs,
    zugMs: endeMs - 2 * c.beatMs,
    ausMs: endeMs - c.beatMs,
  });
  return [
    ...(rein?.art === "cut" && rein.einsatzMs > 0 ? [bis(rein.einsatzMs, 1)] : []),
    ...(raus === "cut" ? [bis(c.durationMs, 2)] : []),
  ];
}

/** Hand auf der Platte (1 vorn … −1 hinten): zweimal je Schlag vor und zurück */
export const scratchHand = (beats: number) => Math.sin(beats * Math.PI * 4);
/** … und beim langen Zug (u 0..1) einmal ganz zurück */
export const zugHand = (u: number) => Math.cos(Math.PI * u);
/** so schnell (Anteil des Zugs) geht sie dafür nach vorn */
const AUSHOLEN = 0.15;

/** Hand des DJs beim Cut (`beats`: Schläge im Raster); im Dunkeln kommt sie zur Ruhe. null: kein Cut */
export function cutHand(c: Plan, t: number, beats: number): number | null {
  const z = cutZeiten(c).find((x) => t >= x.abMs && t < x.ausMs + c.beatMs);
  if (!z) return null;
  if (t >= z.ausMs) return (t - z.ausMs) / c.beatMs - 1;
  if (t < z.zugMs) return scratchHand(beats);
  const u = (t - z.zugMs) / (z.ausMs - z.zugMs);
  const k = Math.min(1, u / AUSHOLEN);
  return (1 - k) * scratchHand(beats) + k * zugHand(u);
}

/** Wie hell die Bühne ist (0..1); null: wie sonst */
function uebergabeHell(c: Plan, t: number): number | null {
  const { rein, raus } = c.uebergabe ?? {};
  if (rein && t < rein.einsatzMs) {
    // Cut: auf dem Schlag vor dem Einsatz ganz aus
    if (rein.art === "cut") return t >= rein.einsatzMs - c.beatMs ? 0 : CUT_LICHT;
    // Drop: dunkel, jeder Schlag glimmt etwas heller auf; der letzte davor bleibt aus
    if (rein.art === "drop") {
      const bis = (rein.einsatzMs - t) / c.beatMs;
      return bis <= 1 ? 0 : DROP_LICHT + 0.3 * (t / rein.einsatzMs) * Math.exp(-3 * (1 - (bis % 1 || 1)));
    }
    // Einzählen: mit jeder Zahl etwas heller
    const z = einzaehlenAt(c, t);
    return ZAEHL_LICHT + (z ? 0.1 * z.zahl + 0.15 * Math.exp(-4 * z.seit) : 0);
  }
  if ((raus === "cut" || schaukeltHoch(raus)) && t >= c.durationMs - c.beatMs) return 0;
  if (schaukeltHoch(raus) && t >= c.durationMs - PULT_BARS * c.barMs) return drehLicht(c, t);
  if (raus === "bremse" && t >= c.durationMs - BREMSE_BARS * c.barMs)
    return Math.max(0.05, (c.durationMs - t) / (BREMSE_BARS * c.barMs));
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

/** `klatschen`: wie weit (0..1) die Menge in ihrer Haltung bis zum Einsatz ist */
type Menge = { klatschen: number; jubel: number; haende?: boolean; stampft?: boolean; steht?: boolean };

/**
 * Die Menge: beim Einzählen klatscht sie durch, beim Cut und beim Aufdrehen gehen die Hände hoch (`haende`), vor dem Drop stampft sie, mit
 * der gebremsten Platte bleibt sie stehen; nach dem Einsatz springt sie zwei Takte lang (`jubel`)
 */
export function uebergabeMenge(c: Plan, t: number): Menge | null {
  const { rein, raus } = c.uebergabe ?? {};
  if (rein?.art === "drop" && t < rein.einsatzMs) return { klatschen: 1, jubel: 0, stampft: true };
  if (rein && t < rein.einsatzMs) return { klatschen: rein.art === "cut" ? 0.6 : 1, jubel: 0, haende: rein.art === "cut" };
  if (rein && t < rein.einsatzMs + KNALL_BARS * c.barMs)
    return { klatschen: 0, jubel: Math.min(1, KNALL_BARS - (t - rein.einsatzMs) / c.barMs) };
  if (!raus || raus === "mix" || t < c.durationMs - PULT_BARS * c.barMs) return null;
  if (raus === "bremse")
    return { klatschen: Math.max(0, 1 - (c.durationMs - t) / (BREMSE_BARS * c.barMs)), jubel: 0, steht: true };
  return {
    klatschen: Math.min(1, 1 - (c.durationMs - t) / (PULT_BARS * c.barMs) + 0.25),
    jubel: 0,
    haende: raus !== "anzaehler",
  };
}
