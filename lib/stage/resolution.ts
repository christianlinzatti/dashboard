import { createStore } from "zustand/vanilla";
import type { Quality } from "./quality";

/**
 * Anpassbare Auflösung: Reicht die Bildrate nicht, rendert die Bühne zuerst mit weniger Pixeln (bis 60 % der vollen
 * Auflösung) – das kostet kaum Bild, entlastet die Grafik aber stark, gerade auf Notebooks mit hochauflösendem
 * Bildschirm, wo die Pixelmenge bremst und nicht die Szene. Erst wenn das nicht reicht, geht die automatische
 * Qualität eine Stufe herunter.
 */

/** so weit wird die Auflösung höchstens gesenkt (Anteil der vollen) */
export const MIN_RESOLUTION = 0.6;
/** Schritt je Messung (2,5 s) */
export const RESOLUTION_STEP = 0.2;
/** unterhalb davon (und automatischer Qualität) eine Qualitätsstufe herunter */
const QUALITY_DOWN_BELOW = 0.45;
/** nach dem Herunterschalten: Auflösung wieder ein Stück anheben (die niedrigere Stufe ist günstiger) */
export const AFTER_QUALITY_DOWN = 0.8;

/** volle Pixeldichte: die des Geräts, höchstens die der Stufe */
export function maxDpr(preset: readonly [number, number], deviceRatio: number): number {
  return Math.max(preset[0], Math.min(preset[1], deviceRatio || 1));
}

/** feste Pixeldichte aus der Adresse (`?dpr=0.5`: halbe Auflösung zum Ansehen); dann regelt die Bildrate sie nicht mehr */
export function dprParam(v: string | undefined): number | undefined {
  const n = Number(v);
  return n >= 0.25 && n <= 3 ? n : undefined;
}

/** Pixeldichte für den Regelfaktor 0..1 (1 = volle Auflösung), auf 0,05 gerundet */
export function stageDpr(preset: readonly [number, number], deviceRatio: number, factor: number): number {
  const max = maxDpr(preset, deviceRatio);
  const f = Math.min(1, Math.max(0, factor));
  const dpr = max * (MIN_RESOLUTION + (1 - MIN_RESOLUTION) * f);
  return Math.round(dpr * 20) / 20;
}

/** Anteil der vollen Auflösung (für Debug-Anzeige), in Prozent */
export const resolutionPercent = (factor: number) =>
  Math.round((MIN_RESOLUTION + (1 - MIN_RESOLUTION) * Math.min(1, Math.max(0, factor))) * 100);

type PerfStep = { factor: number; quality: "runter" | "hinauf" | null };

/**
 * Was bei zu niedriger Bildrate passiert: Der Monitor hat den Faktor schon gesenkt. Ist er unten angekommen und die
 * Qualität automatisch, eine Stufe herunter – danach die Auflösung wieder anheben.
 */
export function onDecline(factor: number, auto: boolean, quality: Quality): PerfStep {
  if (auto && factor < QUALITY_DOWN_BELOW && quality !== "niedrig") return { factor: AFTER_QUALITY_DOWN, quality: "runter" };
  return { factor, quality: null };
}

/**
 * Bildrate reicht gut: erst volle Auflösung, dann (automatisch) eine Stufe hinauf – aber nie über `ceiling`: eine Stufe,
 * die schon einmal zu langsam war, bleibt für diese Sitzung gesperrt (sonst pendelt es: jeder Wechsel baut Lichter,
 * Laser und Puffer neu und übersetzt Shader).
 */
export function onIncline(
  factor: number,
  auto: boolean,
  quality: Quality,
  wasFull: boolean,
  ceiling: Quality = "hoch",
): PerfStep {
  if (auto && wasFull && rank(quality) < rank(ceiling)) return { factor, quality: "hinauf" };
  return { factor, quality: null };
}

const rank = (q: Quality) => (q === "niedrig" ? 0 : q === "mittel" ? 1 : 2);

/**
 * Grenzen der Bildrate für den Monitor: darunter wird gesenkt, darüber angehoben. Auf 60-Hz-Bildschirmen misst man nie
 * mehr als 60 fps – die Standardgrenze (60) würde praktisch nie erreicht, „hoch“ also nie gewählt. Deshalb knapp
 * darunter.
 */
export function fpsBounds(refreshrate: number): [number, number] {
  if (refreshrate > 100) return [60, 100];
  return [40, Math.max(50, Math.min(57, refreshrate - 3))];
}

/**
 * Wie sehr die Bühne sparen muss (aus dem Regelfaktor): 0 = gar nicht, 1 = Auflösung schon gesenkt (Spiegelung
 * kleiner, Live-Bildschirme seltener), 2 = am Anschlag (Lichtkegel einseitig und ohne Rauschen, kein Staub, halber
 * Rauch). Ohne Anpassung (Tests, stehende Szene) immer 0 – das Bild bleibt reproduzierbar.
 */
export type Load = 0 | 1 | 2;
const LEAN_BELOW = 0.45;
export function loadLevel(factor: number, adapt: boolean): Load {
  if (!adapt) return 0;
  if (factor < LEAN_BELOW) return 2;
  return factor < 0.9 ? 1 : 0;
}

/**
 * Stand der Anpassung – über Songwechsel hinweg (die Szene wird je Song neu aufgebaut; ohne das lernte ein schwacher
 * Rechner bei jedem Song von vorn und ruckelte bis dahin).
 */
export const adaptive = createStore<{
  quality: Quality;
  factor: number;
  ceiling: Quality;
  /** zuletzt durch Anheben erreichte Stufe (nur sie wird gesperrt, wenn sie sich als zu langsam erweist) */
  climbed: Quality | null;
  /** beschlossener, noch nicht vollzogener Qualitätswechsel (wartet auf die nächste Abschnittsgrenze) */
  pending: PendingQuality | null;
}>()(() => ({ quality: "mittel", factor: 1, ceiling: "hoch", climbed: null, pending: null }));

/**
 * Schonfrist nach dem Laden und jedem Songwechsel: solange wird die Bildrate nicht bewertet. Neue Figuren, Texturen und
 * Shader bremsen kurz – zählte das, senkte die Anpassung die Auflösung (jede Änderung baut die Puffer neu: noch ein
 * Hänger) und sperrte womöglich eine Stufe, die eigentlich flüssig läuft.
 */
export const GRACE_MS = 8000;

/**
 * Neue Obergrenze nach dem Herunterschalten: gesperrt wird nur eine Stufe, die die Automatik selbst angehoben hatte und
 * die sich dann als zu langsam erwies (gegen Pendeln). Ein zäher Start sperrt nichts.
 */
export function ceilingAfterDecline(from: Quality, climbed: Quality | null, ceiling: Quality): Quality {
  if (from !== climbed) return ceiling;
  return from === "hoch" ? "mittel" : from === "mittel" ? "niedrig" : "niedrig";
}

/**
 * Qualitätswechsel nur an Abschnittsgrenzen: ein Wechsel baut Lichter, Laser und Puffer neu und übersetzt Shader – ein
 * sichtbarer Hänger und ein Sprung im Bild. Mitten in einer Phrase fällt das auf, an der Grenze zum nächsten Abschnitt
 * (dort wechseln ohnehin Licht und Kamera) kaum. Die Automatik beschließt den Wechsel, vollzogen wird er erst an der
 * nächsten Grenze, beim Songwechsel – oder nach einer Höchstwartezeit: herunter schnell (es ruckelt ja), hinauf
 * geduldig.
 */
export type PendingQuality = {
  quality: Quality;
  dir: "runter" | "hinauf";
  /** Stand von Obergrenze und Anstieg, der mit dem Wechsel gilt */
  ceiling: Quality;
  climbed: Quality | null;
  /** Phrase (Index) und Song beim Beschluss, Zeitpunkt (ms, performance.now) */
  phrase: number;
  track: string;
  at: number;
};

export const DEFER_MAX_MS = { runter: 6000, hinauf: 30_000 } as const;

/** Ist der beschlossene Wechsel jetzt dran? */
export function pendingDue(p: PendingQuality, phraseNow: number, trackNow: string, now: number): boolean {
  return trackNow !== p.track || phraseNow !== p.phrase || now - p.at >= DEFER_MAX_MS[p.dir];
}

/** Neuen Beschluss eintragen – ein schon wartender gleicher Wechsel behält seinen Zeitpunkt (die Frist läuft weiter) */
export function schedule(prev: PendingQuality | null, next: PendingQuality): PendingQuality {
  return prev && prev.quality === next.quality && prev.track === next.track ? prev : next;
}
