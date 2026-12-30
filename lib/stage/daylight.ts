/**
 * Tageszeit für die Freiluftbühnen (Festival, Strand, Stadion) und die Bühne nach Tageszeit: Himmel, Sonne und Licht
 * folgen der echten Uhrzeit. Mit bekanntem Heimatort (Einstellungen) werden Sonnenauf- und -untergang für genau diesen
 * Ort berechnet; ohne Ort gilt eine Monatstabelle für Mitteleuropa (um 48° N, Ortszeit inkl. Sommerzeit).
 */
export const dayPhases = ["tag", "abend", "daemmerung", "nacht"] as const;
export type DayPhase = (typeof dayPhases)[number];

/** [Sonnenaufgang, Sonnenuntergang] in Stunden (Dezimal), Januar bis Dezember */
const SUN: ReadonlyArray<readonly [number, number]> = [
  [7.75, 16.6],
  [7.2, 17.35],
  [6.35, 18.25],
  [6.4, 19.9],
  [5.55, 20.55],
  [5.0, 20.95],
  [5.25, 20.85],
  [5.95, 20.15],
  [6.65, 19.15],
  [7.35, 18.2],
  [7.15, 16.6],
  [7.7, 16.25],
];

type Place = { lat: number; lon: number };

const rad = Math.PI / 180;
/**
 * Sonnenauf- und -untergang (Stunden UTC) an einem Kalendertag (UTC) – Näherung aus dem „Almanac for Computers“, auf
 * wenige Minuten genau. `polar`: Sonne geht an diesem Tag nicht auf („nacht“) bzw. nicht unter („tag“).
 */
export function sunTimesUtc(
  day: { y: number; m: number; d: number },
  p: Place,
): { rise: number; set: number } | { polar: "nacht" | "tag" } {
  const n = Math.round((Date.UTC(day.y, day.m - 1, day.d) - Date.UTC(day.y, 0, 0)) / 86_400_000);
  const lngHour = p.lon / 15;
  const at = (rising: boolean): number | "nacht" | "tag" => {
    const t = n + ((rising ? 6 : 18) - lngHour) / 24;
    const M = 0.9856 * t - 3.289;
    const L = (((M + 1.916 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 282.634) % 360) + 360) % 360;
    let RA = (((Math.atan(0.91764 * Math.tan(L * rad)) / rad) % 360) + 360) % 360;
    RA = (RA + (Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90)) / 15;
    const sinDec = 0.39782 * Math.sin(L * rad);
    const cosDec = Math.cos(Math.asin(sinDec));
    const cosH = (Math.cos(90.833 * rad) - sinDec * Math.sin(p.lat * rad)) / (cosDec * Math.cos(p.lat * rad));
    if (cosH > 1) return "nacht";
    if (cosH < -1) return "tag";
    const H = (rising ? 360 - Math.acos(cosH) / rad : Math.acos(cosH) / rad) / 15;
    const T = H + RA - 0.06571 * t - 6.622;
    return (((T - lngHour) % 24) + 24) % 24;
  };
  const rise = at(true);
  const set = at(false);
  if (typeof rise === "string") return { polar: rise };
  if (typeof set === "string") return { polar: set };
  return { rise, set };
}

/** Phase aus Uhrzeit und Sonnenzeiten (alles in Stunden derselben Zeitskala) */
function phaseOf(h: number, rise: number, set: number): DayPhase {
  if (h < rise - 0.75 || h >= set + 1.25) return "nacht";
  if (h < rise + 0.75) return "daemmerung"; // Morgendämmerung
  if (h >= set + 0.25) return "daemmerung"; // blaue Stunde
  if (h >= set - 1) return "abend"; // goldene Stunde, Sonnenuntergang
  return "tag";
}

/** Tageszeit zum Zeitpunkt – mit Ort aus den Sonnenzeiten dort, sonst aus der Monatstabelle */
export function dayPhaseAt(date: Date, place?: Place | null): DayPhase {
  if (place) {
    const sun = sunTimesUtc({ y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() }, place);
    if ("polar" in sun) return sun.polar;
    // Untergang nach Mitternacht UTC (weit im Westen): auf dieselbe Zeitachse wie den Aufgang legen
    const set = sun.set < sun.rise ? sun.set + 24 : sun.set;
    // Uhrzeit auf den Tag um die Sonnenmitte beziehen (± 12 h)
    const mid = (sun.rise + set) / 2;
    let h = date.getUTCHours() + date.getUTCMinutes() / 60;
    if (h < mid - 12) h += 24;
    else if (h > mid + 12) h -= 24;
    return phaseOf(h, sun.rise, set);
  }
  const [rise, set] = SUN[date.getMonth()]!;
  return phaseOf(date.getHours() + date.getMinutes() / 60, rise, set);
}

// --- Heimatort (aus den Einstellungen; im Browser gemerkt, damit die Bühne ihn auch offline kennt) ---
const PLACE_KEY = "ss_heimatort";
let place: Place | null | undefined;

export function homePlace(): Place | null {
  if (place !== undefined) return place;
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(PLACE_KEY) ?? "null") as Place | null;
    place = raw && Number.isFinite(raw.lat) && Number.isFinite(raw.lon) ? { lat: raw.lat, lon: raw.lon } : null;
  } catch {
    place = null;
  }
  return place;
}

export function setHomePlace(p: Place | null) {
  place = p;
  try {
    if (p) globalThis.localStorage?.setItem(PLACE_KEY, JSON.stringify(p));
    else globalThis.localStorage?.removeItem(PLACE_KEY);
  } catch {
    /* privater Modus: nur im Speicher */
  }
}

/** Tageszeit hier und jetzt (Heimatort, falls bekannt) */
export const dayPhaseHere = (date = new Date()) => dayPhaseAt(date, homePlace());

export type SkyLook = { top: string; horizon: string; stars: number; sun: "hoch" | "tief" | "weg" | "mond" };

/** Himmel je Phase (Abend = die gestalteten Farben des Festivals) */
export const SKY_BY_PHASE: Record<DayPhase, SkyLook> = {
  tag: { top: "#2a64c8", horizon: "#b9dcf5", stars: 0, sun: "hoch" },
  abend: { top: "#0b1238", horizon: "#ff7a45", stars: 80, sun: "tief" },
  daemmerung: { top: "#10153f", horizon: "#b4507a", stars: 60, sun: "weg" },
  nacht: { top: "#020309", horizon: "#151b36", stars: 160, sun: "mond" },
};

/** Bühnen unter freiem Himmel, die der Tageszeit folgen */
export const OUTDOOR_SKIES = ["abend", "nacht", "strand", "stadt", "glut"] as const;
