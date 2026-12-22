import type { Choreography } from "@/lib/dance/plan";
import { rng } from "@/lib/dance/rng";
import { showTime } from "./vorspann";

/**
 * Leitmotiv je Song (KONZEPT Stufe 20): eine Form, die durch den Song wandert – im Intro taucht sie klein als Umriss
 * auf der LED-Wand auf, im Refrain entfaltet sie sich (pulst im Takt, Echos laufen nach außen), im Finale (letzter
 * Refrain und Outro) kommt sie verwandelt zurück: gefüllt, größer, langsam drehend. Die Form folgt aus dem Startwert
 * des Songs (eigener Zufallsstrom, der Planer bleibt unberührt).
 */
export const leitmotivFormen = ["kreis", "raute", "dreieck", "stern", "bluete"] as const;
export type LeitmotivForm = (typeof leitmotivFormen)[number];
/** 0 Keim (Intro), 1 Entfaltung (Refrain), 2 Verwandlung (Finale) */
export type LeitmotivStufe = 0 | 1 | 2;
export type Leitmotiv = { form: LeitmotivForm; stufe: LeitmotivStufe; amount: number };

/** Ein- und Ausblenden je Abschnitt (Takte) */
export const LEITMOTIV_FADE_BARS = 1;

/** Form des Songs; `?leitmotiv=stern` gibt sie zum Ansehen vor (Wand, Licht und Geste zugleich) */
export function leitmotivForm(trackKey: string): LeitmotivForm {
  return forcedLeitmotiv() ?? rng(`${trackKey}:leitmotiv`).pick(leitmotivFormen);
}

type Strecke = { startMs: number; endMs: number; stufe: LeitmotivStufe };

/**
 * Wo das Motiv im Song steht: Intro (Keim), Refrains (Entfaltung), der letzte Refrain und das Outro danach
 * (Verwandlung). Ein Refrain aus mehreren Phrasen zählt als einer; hat der Song nur einen, entfaltet er das Motiv und
 * erst das Outro verwandelt es. Songs ohne Refrain (Instrumentals): die Instrumentalteile tragen es.
 */
export function leitmotivStrecken(c: Pick<Choreography, "phrases">): Strecke[] {
  const ps = c.phrases;
  const hasChorus = ps.some((p) => p.section === "chorus");
  const refrain = (i: number) => ps[i]?.section === (hasChorus ? "chorus" : "instrumental");
  // Nummer des Refrain-Blocks je Phrase (zusammenhängende Refrain-Phrasen = ein Block)
  const block: number[] = [];
  let blocks = 0;
  ps.forEach((_, i) => {
    if (refrain(i) && !refrain(i - 1)) blocks++;
    block.push(refrain(i) ? blocks : 0);
  });
  const lastRefrain = ps.findLastIndex((_, i) => refrain(i));
  const firstRefrain = ps.findIndex((_, i) => refrain(i));
  const out: Strecke[] = [];
  ps.forEach((p, i) => {
    let stufe: LeitmotivStufe | null = null;
    if (p.section === "intro" && (firstRefrain < 0 || i < firstRefrain)) stufe = 0;
    else if (block[i]) stufe = block[i] === blocks && blocks > 1 ? 2 : 1;
    else if (p.section === "outro" && i > lastRefrain) stufe = 2;
    if (stufe === null) return;
    const prev = out.at(-1);
    // aneinanderstoßende Phrasen derselben Stufe: eine Strecke (kein Aus- und Einblenden dazwischen)
    if (prev && prev.stufe === stufe && Math.abs(prev.endMs - p.startMs) < 1) prev.endMs = p.endMs;
    else out.push({ startMs: p.startMs, endMs: p.endMs, stufe });
  });
  return out;
}

/** Leitmotiv zur Songzeit (null: nicht zu sehen) – im Vorspann wartet es auf den Einsatz */
export function leitmotivAt(c: Choreography, t: number): Leitmotiv | null {
  if (showTime(c, t) < 0) return null;
  const s = leitmotivStrecken(c).find((x) => t >= x.startMs && t < x.endMs);
  if (!s) return null;
  const fade = LEITMOTIV_FADE_BARS * c.barMs;
  // das Finale bleibt bis zum Schluss stehen (das Licht blendet im Abgang ohnehin aus)
  const out = s.stufe === 2 ? 1 : Math.min(1, (s.endMs - t) / fade);
  const start = Math.max(s.startMs, c.vorspann?.einsatzMs ?? 0);
  const amount = Math.max(0, Math.min(1, (t - start) / fade, out));
  return amount > 0 ? { form: leitmotivForm(c.trackKey), stufe: s.stufe, amount } : null;
}

let forced: { form: LeitmotivForm | undefined } | undefined;
/** Demos: Form vorgeben (?leitmotiv=stern) – einmal je Seite gelesen */
export function forcedLeitmotiv(): LeitmotivForm | undefined {
  if (typeof window === "undefined") return undefined;
  if (!forced) {
    const v = new URLSearchParams(window.location.search).get("leitmotiv");
    forced = { form: leitmotivFormen.find((f) => f === v) };
  }
  return forced.form;
}

/** Index der Form (für Shader: 0 Kreis, 1 Raute, 2 Dreieck, 3 Stern, 4 Blüte) */
export function leitmotivIndex(form: LeitmotivForm): number {
  return leitmotivFormen.indexOf(form);
}

/**
 * Umriss der Form in Polarkoordinaten: Abstand vom Mittelpunkt (Außenradius 1) zum Winkel `phi` (0 rechts, π/2 oben).
 * Spitzen zeigen nach oben. Dieselben Formeln stehen im Gobo-Shader (components/stage/Lights.tsx).
 */
export function leitmotivRadius(form: LeitmotivForm, phi: number): number {
  const a = phi - Math.PI / 2;
  const wrap = (x: number, p: number) => ((x % p) + p) % p;
  switch (form) {
    case "kreis":
      return 1;
    case "raute":
      return 1 / (Math.abs(Math.cos(phi)) + Math.abs(Math.sin(phi)));
    case "dreieck": {
      const n = (2 * Math.PI) / 3;
      return Math.cos(Math.PI / 3) / Math.cos(wrap(a, n) - n / 2);
    }
    case "stern": {
      const n = (2 * Math.PI) / 5;
      return 0.45 + 0.55 * (Math.abs(wrap(a, n) - n / 2) / (n / 2));
    }
    case "bluete":
      return 0.65 + 0.35 * Math.cos(5 * a);
  }
}

/** Die Crew zeichnet die Form mit den Händen nach: so viele Schläge, im dritten Takt jeder Entfaltung und Verwandlung */
export const LEITMOTIV_GESTE_BEATS = 4;

export type LeitmotivGeste = { form: LeitmotivForm; stufe: LeitmotivStufe; u: number; amount: number };

/**
 * Einsätze der Handgeste: der dritte Takt jeder Strecke ab der Entfaltung – die ersten beiden gehören dem Einsatz und
 * dem Jubel der Crew (lib/dance/reactions.ts, bis zu acht Schläge)
 */
export function leitmotivGesten(c: Choreography): { atMs: number; stufe: LeitmotivStufe }[] {
  const len = LEITMOTIV_GESTE_BEATS * c.beatMs;
  return leitmotivStrecken(c)
    .filter((s) => s.stufe > 0)
    .map((s) => ({ atMs: s.startMs + 2 * c.barMs, stufe: s.stufe, endMs: s.endMs }))
    .filter((s) => s.atMs + len <= s.endMs && showTime(c, s.atMs) >= 0)
    .map(({ atMs, stufe }) => ({ atMs, stufe }));
}

/** Laufende Handgeste (null: keine): `u` Fortschritt 0..1, `amount` Hüllkurve */
export function leitmotivGesteAt(
  c: Choreography,
  gesten: { atMs: number; stufe: LeitmotivStufe }[],
  t: number,
): LeitmotivGeste | null {
  const len = LEITMOTIV_GESTE_BEATS * c.beatMs;
  const g = gesten.find((x) => t >= x.atMs && t < x.atMs + len);
  if (!g) return null;
  const u = (t - g.atMs) / len;
  // die Verwandlung hält am Ende die Hände offen (kein Ausblenden in den letzten Schlag hinein)
  const amount = u < 0.1 ? u / 0.1 : u > 0.85 ? (1 - u) / 0.15 : 1;
  return { form: leitmotivForm(c.trackKey), stufe: g.stufe, u, amount };
}

/**
 * Wo die Hand bei der Geste ist (Einheitsform, x ≥ 0 = Seite der Hand, y nach oben): beide Hände beginnen oben an der
 * Spitze und fahren je eine Hälfte des Umrisses nach, bis sie sich unten treffen.
 */
export function leitmotivHandPunkt(form: LeitmotivForm, u: number): [number, number] {
  // erst zur Spitze, dann den Umriss entlang (0,1 … 0,85), dann unten halten
  const s = Math.min(1, Math.max(0, (u - 0.1) / 0.75));
  const phi = Math.PI / 2 - s * Math.PI;
  const r = leitmotivRadius(form, phi);
  return [Math.abs(r * Math.cos(phi)), r * Math.sin(phi)];
}
