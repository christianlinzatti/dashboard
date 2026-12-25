import type { CameraPreset, Phrase } from "./plan";
import type { Handschrift } from "@/lib/stage/handschrift";

/**
 * Schnitt der Kamera (KONZEPT Stufe 20): wie lange eine Einstellung steht, folgt der Energie der Phrase – ruhige Teile
 * stehen lange, laute werden schnell und hart geschnitten. Dazu die Winkel aus dem Publikum, die sich in lange Phrasen
 * mischen. Der Planer hängt sie nur an (eigene Zufallsfolge), Tänze und übrige Einstellungen bleiben gleich.
 */

/** Schnitt-Raster bei mittlerer Energie: so viele Takte zwischen zwei Einstellungen einer Phrase */
export const CUT_BARS = 4;
/** … im wilden Refrain und Instrumentalteil alle zwei Takte, auf der Eins */
export const CUT_BARS_FAST = 2;
/** … in ruhigen Strophen, wenn die Phrase lang genug für zwei lange Einstellungen ist */
export const CUT_BARS_SLOW = 8;
/** Handschrift „wild“ schneidet auf dem Höhepunkt jeden Takt – außer eine Einstellung stünde kürzer als das (ms) */
export const MIN_SHOT_MS = 1800;

/** Takte je Einstellung einer Phrase (∞: kein Schnitt) */
export function cutBarsFor(
  p: Pick<Phrase, "section" | "energy" | "startMs" | "endMs" | "solo">,
  c: { barMs: number; handschrift?: Handschrift },
): number {
  if (p.energy === 0) return Infinity;
  // Band-Solo: vier Takte am Musiker, darin schneidet die Regie selbst auf Becken und Snare (drumCymbalAt)
  if (p.solo) return CUT_BARS;
  if (p.energy === 1) return p.endMs - p.startMs >= 1.5 * CUT_BARS_SLOW * c.barMs - 1 ? CUT_BARS_SLOW : CUT_BARS;
  if (p.energy === 2) return c.handschrift === "wild" ? CUT_BARS_FAST : CUT_BARS;
  if (p.section !== "chorus" && p.section !== "instrumental") return CUT_BARS;
  return c.handschrift === "wild" && c.barMs >= MIN_SHOT_MS ? 1 : c.handschrift === "ruhig" ? CUT_BARS : CUT_BARS_FAST;
}

/**
 * Einstellung im Schnitt-Raster: `cut` wechselt sich mit der Hauptkamera ab, jeder zweite Schnitt geht auf die dritte
 * Einstellung (`third`), falls es eine gibt.
 */
export function cutShotAt(p: Phrase, t: number, c: { barMs: number; handschrift?: Handschrift }): CameraPreset {
  if (p.wechsel) return wechselAt(p, t)?.shot ?? p.camera;
  if (!p.cut) return p.camera;
  const k = Math.floor((t - p.startMs) / (cutBarsFor(p, c) * c.barMs));
  if (k % 2 === 0) return p.camera;
  return k % 4 === 3 && p.third ? p.third : p.cut;
}

/** Winkel aus der Menge: Handy über den Köpfen, vom Rand der Halle */
export const CROWD_SHOTS = ["handy", "rand"] as const satisfies readonly CameraPreset[];

/** Wie oft die zweite Einstellung selbst aus der Menge kommt (sonst nur die dritte) – je Handschrift, ohne: 0,3 */
export const CROWD_CUT_CHANCE: Record<Handschrift, number> = { ruhig: 0.2, dokumentarisch: 0.6, wild: 0.3 };

/**
 * Winkel aus dem Publikum für Phrasen mit Schnitten: die dritte Einstellung immer, die zweite manchmal. „Ruhig“ nur vom
 * Rand der Halle (steht still, das Handy wackelt). Phrasen ohne Energie (Balladen) stehen ganz ohne Schnitt.
 */
export function crowdShots(p: Phrase, r: { next(): number }, h?: Handschrift): Phrase {
  // immer gleich viel Zufall verbrauchen: eine Phrase verschiebt die Winkel der nächsten nicht
  const which = r.next();
  const swap = r.next();
  if (!p.cut) return p;
  if (p.energy === 0) return { ...p, cut: undefined };
  const a: CameraPreset = h === "ruhig" || which < 0.5 ? "rand" : "handy";
  const b: CameraPreset = h === "ruhig" ? p.cut : a === "rand" ? "handy" : "rand";
  return swap < (h ? CROWD_CUT_CHANCE[h] : 0.3) ? { ...p, cut: a, third: b } : { ...p, third: a };
}

/**
 * Länger als das steht kein Bild (ms), „ruhig“ hält länger. Gemessen (KONZEPT 12.7): In Ausklängen und ruhigen Strophen
 * blieb die Kamera bis zu 80 s auf derselben Totale – im Konzertfilm fährt sie dort weiter, nur eben langsam.
 */
export const HALT_MAX_MS = 20_000;
const HALT_MAX_RUHIG_MS = 36_000;
/** diese Einstellungen stehen; Kran, Zoom und Kreisfahrt bewegen sich von selbst */
const STEHT: ReadonlySet<CameraPreset> = new Set([
  "totale",
  "halbnah",
  "nah",
  "seite",
  "untersicht",
  "vogel",
  "ueberkopf",
  "rand",
]);
/** Reihenfolge der ruhigen Einstellungen: abwechselnd nah und weit; im Ausklang rückt auch die Menge ins Bild */
const RUHIG_STROPHE = ["seite", "nah", "totale", "halbnah"] as const satisfies readonly CameraPreset[];
const RUHIG_AUSKLANG = ["seite", "ueberkopf", "halbnah", "totale"] as const satisfies readonly CameraPreset[];

const wechselAt = (p: Phrase, t: number) => p.wechsel?.findLast((w) => w.atMs <= t);
/** Einstellung am Ende der Phrase (davon fährt die nächste weiter) */
export const letzteEinstellung = (p: Phrase): CameraPreset => p.wechsel?.at(-1)?.shot ?? p.camera;

/**
 * Welche ruhige Fahrt läuft gerade: von welcher Einstellung, seit wann und wie lange? null: keine in dieser Phrase.
 * Am Beginn der Phrase kommt sie aus der vorigen.
 */
export function ruhigeFahrtAt(p: Phrase, prev: Phrase | undefined, t: number, barMs: number) {
  const w = wechselAt(p, t);
  if (!w) return null;
  const davor = p.wechsel![p.wechsel!.indexOf(w) - 1]?.shot ?? (w.atMs > p.startMs || !prev ? p.camera : letzteEinstellung(prev));
  return { von: davor, atMs: w.atMs, dauerMs: Math.min(3 * barMs, 6000) };
}

/**
 * Gegen das stehende Bild: Bleibt die Kamera über eine oder mehrere Phrasen länger als `HALT_MAX_MS` in derselben
 * stehenden Einstellung, wechselt sie mit einer langsamen Fahrt – an den Phrasengrenzen, in langen Phrasen auch auf der
 * Eins dazwischen. Ohne Zufall und als letzter Schritt des Planers: alles andere bleibt, wie es geplant ist.
 */
export function ohneStillstand(phrases: Phrase[], barMs: number, h?: Handschrift): Phrase[] {
  const max = h === "ruhig" ? HALT_MAX_RUHIG_MS : HALT_MAX_MS;
  const steht = (p: Phrase) => !p.cut && !p.solo && !p.turn && p.moment !== "solo" && STEHT.has(p.camera);
  const out = [...phrases];
  for (let i = 0; i < phrases.length;) {
    let j = i + 1;
    if (steht(phrases[i]!)) while (j < phrases.length && steht(phrases[j]!) && phrases[j]!.camera === phrases[i]!.camera) j++;
    // stand die Einstellung schon davor (Drehbühne: die Phrase selbst bleibt, wie sie ist), zählt das mit
    const davor = out[i - 1];
    const beginn =
      davor && !davor.cut && letzteEinstellung(davor) === phrases[i]!.camera
        ? (davor.wechsel?.at(-1)?.atMs ?? davor.startMs)
        : phrases[i]!.startMs;
    if (steht(phrases[i]!) && phrases[j - 1]!.endMs - beginn > max) {
      let shot = phrases[i]!.camera;
      let seit = beginn;
      let nr = 0;
      const next = (p: Phrase) => {
        const folge: readonly CameraPreset[] = p.section === "outro" ? RUHIG_AUSKLANG : RUHIG_STROPHE;
        while (folge[nr % folge.length] === shot) nr++;
        return (shot = folge[nr++ % folge.length]!);
      };
      for (let k = i; k < j; k++) {
        const p = phrases[k]!;
        const wechsel: NonNullable<Phrase["wechsel"]> = [];
        const neu = (atMs: number) => {
          wechsel.push({ atMs, shot: next(p) });
          seit = atMs;
        };
        // reicht die Zeit nicht mehr für die ganze Phrase: an ihrem Beginn wechseln, sonst steht das Bild weiter
        if (seit < p.startMs) {
          if (p.endMs - seit > max) neu(p.startMs);
          else wechsel.push({ atMs: p.startMs, shot });
        }
        // längere Phrasen in gleiche Teile, auf der Eins
        const teile = Math.ceil((p.endMs - seit) / max);
        const takte = Math.max(1, Math.round((p.endMs - seit) / teile / barMs));
        const ab = seit;
        for (let n = 1; n < teile; n++) neu(ab + n * takte * barMs);
        if (wechsel.length) out[k] = { ...p, wechsel };
      }
    }
    i = j;
  }
  return out;
}
