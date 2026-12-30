import { SLOWMO_BARS } from "./climax";
import { blockIndexAt, blocksOf, finaleBlock, type Block } from "./show-arc";
import type { ThemeId } from "@/lib/show/auswahl";
import type { SignatureKind, SignatureState } from "@/lib/stage/typen";
import type { Choreography, SignatureShot, Signature } from "@/lib/dance/typen";

/**
 * Signature-Momente: Jede Bühne hat eine wiedererkennbare Szene, die sie nur hier zeigt – und nur ein- bis zweimal im
 * Song, damit man sie wahrnimmt (nicht dauerhaft im Bild):
 *
 * - Stadion – Lichtwelle: ein Lichtimpuls wandert durch die Ränge, die Tribünen antworten mit Handylichtern
 * - Lagerhalle – Traverse: die Traverse senkt sich und fährt im Aufbau hoch, Lichtkegel schneiden durch den Nebel,
 *   beim Einsatz (Drop) zündet die LED-Wand auf dem Beton
 * - Strand – Brise: im Finale werden Reflexionen auf dem Meer und Wind stärker
 * - Kathedrale – Buntglas: farbiges Fensterlicht wandert über Boden und Wände (Bridge bzw. zweite Strophe);
 *   Lichtstrahlen: im letzten Refrain öffnen sich Strahlen aus der Rosette
 * - Weltraum – Portal: beim Drop öffnet sich hinter der Bühne ein Portal, die Schwerkraft setzt kurz aus
 * - Hinterhof – Fensterlicht: vor dem Einsatz gehen in den Plattenbauten die Lichter aus, dann werden die Fenster zum
 *   Equalizer der ganzen Nachbarschaft
 * - Zeche – Abstich: alles heizt sich auf, beim Einsatz kippen die Gießpfannen und das Eisen fließt
 *
 * Jeder Moment kennt seine Kamera-Einstellung (`shot`), die ihn zeigt statt mit ihm zu konkurrieren.
 * Ein Signature-Moment fällt nie mit einem anderen großen Moment zusammen (seltene Momente, Akustik, Drohnen – `busy`)
 * und auch nicht mit einem zweiten Signature-Moment: die Lichtwelle weicht in einen früheren Refrain aus, die anderen
 * entfallen in diesem Song. Reine Funktion von Choreografie und Bühne.
 */

/** Zeitfenster eines anderen großen Moments */
export type BusyWindow = { startMs: number; endMs: number };

const overlaps = (a: BusyWindow, b: BusyWindow) => a.startMs < b.endMs && a.endMs > b.startMs;

/** Welche Momente eine Bühne hat */
export const SIGNATURES: Partial<Record<ThemeId, readonly SignatureKind[]>> = {
  stadion: ["lichtwelle"],
  lagerhalle: ["traverse"],
  strand: ["brise"],
  kathedrale: ["buntglas", "lichtstrahlen"],
  weltraum: ["portal"],
  hinterhof: ["fensterlicht"],
  zeche: ["abstich"],
};

/** Länge der Lichtwelle im Stadion (Takte) */
export const WAVE_BARS = 4;
/** so viele Takte senkt sich die Traverse vor dem Hochfahren */
const TRUSS_DOWN_BARS = 1;
/** Traverse: so viele Takte vor der Zündung beginnt der Moment */
const TRUSS_LEAD_BARS = 4;
/** die LED-Wand glüht nach der Zündung so lange nach */
const WALL_GLOW_BARS = 8;
/** Buntglas wandert höchstens so lange */
const GLASS_BARS = 8;
/** Lichtstrahlen öffnen sich für so viele Takte */
const RAYS_BARS = 4;
/** Portal: offen für zwei Takte */
export const PORTAL_BARS = 2;
/** Fensterlicht und Abstich: so viele Takte vor dem Einsatz geht es los … */
const WINDOW_LEAD_BARS = 2;
/** … und so lange spielt die Kulisse danach mit */
const WINDOW_BARS = 8;

/** Zündpunkt eines Moments: bekannter Drop (Song-Gedächtnis) zuerst, sonst das Finale, sonst ein Countdown-Einsatz */
function ignition(c: Choreography): number | null {
  const drop = c.knownDrops?.find((ms) => ms >= 4 * c.barMs && ms < c.durationMs - 4 * c.barMs);
  if (drop !== undefined) return drop;
  return (c.climaxes ?? []).find((k) => k.finale)?.atMs ?? (c.climaxes ?? []).find((k) => k.countdown)?.atMs ?? null;
}

/** Ende des Refrains, in dem `atMs` liegt */
const blockEndAt = (c: Choreography, atMs: number) => {
  const blocks = blocksOf(c);
  return blocks[blockIndexAt(blocks, atMs)]?.endMs ?? atMs;
};

/** Ende der Show (Winken und Verbeugung gehören nicht mehr dazu) */
const showEnd = (c: Choreography) => c.durationMs - 2 * c.barMs;

function lichtwelle(c: Choreography, busy: readonly BusyWindow[]): Signature | null {
  const bar = c.barMs;
  // im letzten Refrain nach dem Kameraflug – nach dem Mitsing-Moment, wenn danach noch Platz ist; sonst früher
  const finale = finaleBlock(c);
  const choruses = blocksOf(c).filter((b) => b.section === "chorus" && b !== finale);
  const tries: Block[] = [...(finale ? [finale] : []), ...choruses.reverse()];
  for (const b of tries) {
    const end = Math.min(b.endMs, showEnd(c));
    const flight = b === finale ? b.startMs + SLOWMO_BARS * bar : b.startMs + bar;
    const afterSing = c.singAlong && c.singAlong.startMs >= b.startMs && c.singAlong.endMs <= b.endMs ? c.singAlong.endMs : 0;
    let start = Math.max(flight, afterSing);
    if (end - start < WAVE_BARS * bar) start = flight;
    // überschneidet sich dann mit dem Mitsingen: der Mitsing-Moment geht vor
    if (afterSing && start < afterSing) continue;
    if (end - start < WAVE_BARS * bar) continue;
    const endMs = start + WAVE_BARS * bar;
    // ein anderer großer Moment in diesem Refrain: die Welle sucht sich einen früheren
    if (busy.some((w) => overlaps(w, { startMs: start, endMs }))) continue;
    return { kind: "lichtwelle", startMs: start, peakMs: start, endMs, shot: { preset: "tribuene", startMs: start, endMs } };
  }
  return null;
}

function traverse(c: Choreography): Signature | null {
  const at = ignition(c);
  if (at === null) return null;
  const startMs = at - TRUSS_LEAD_BARS * c.barMs;
  if (startMs < 2 * c.barMs) return null;
  const endMs = Math.min(at + WALL_GLOW_BARS * c.barMs, Math.max(blockEndAt(c, at), at + 2 * c.barMs), showEnd(c));
  // vor einem Countdown-Einsatz ist der letzte Takt Blackout: dann ist die Traverse schon vorher oben
  const countdown = (c.climaxes ?? []).some((k) => k.countdown && Math.abs(k.atMs - at) < c.beatMs);
  const topMs = countdown ? at - c.barMs : at;
  // Kamera: von unten auf die hochfahrende Traverse (nach dem Absenken), bis zur Zündung
  return {
    kind: "traverse",
    startMs,
    peakMs: at,
    topMs,
    endMs,
    shot: { preset: "aufblick", startMs: startMs + TRUSS_DOWN_BARS * c.barMs, endMs: at },
  };
}

function brise(c: Choreography): Signature | null {
  const b = finaleBlock(c);
  if (!b) return null;
  const endMs = Math.min(b.endMs, showEnd(c));
  if (endMs - b.startMs < 4 * c.barMs) return null;
  // Panorama übers Meer nach dem Kameraflug – kurz, die Brise selbst weht den ganzen Refrain
  const shotStart = b.startMs + SLOWMO_BARS * c.barMs;
  const sing = c.singAlong && c.singAlong.startMs < shotStart + 2 * c.barMs ? c.singAlong.endMs : shotStart;
  const from = Math.max(shotStart, sing);
  const shotEnd = Math.min(from + 2 * c.barMs, endMs);
  return {
    kind: "brise",
    startMs: b.startMs,
    peakMs: b.startMs,
    endMs,
    shot: { preset: "panorama", startMs: from, endMs: shotEnd > from ? shotEnd : from },
  };
}

function buntglas(c: Choreography): Signature | null {
  const blocks = blocksOf(c);
  // ruhige Stelle: die Bridge, sonst die zweite Strophe
  const b = blocks.find((x) => x.section === "bridge") ?? blocks.filter((x) => x.section === "verse")[1];
  if (!b || b.endMs - b.startMs < 4 * c.barMs) return null;
  const endMs = Math.min(b.endMs, b.startMs + GLASS_BARS * c.barMs, showEnd(c));
  return {
    kind: "buntglas",
    startMs: b.startMs,
    peakMs: b.startMs,
    endMs,
    shot: { preset: "vogel", startMs: b.startMs + c.barMs, endMs: Math.min(b.startMs + 5 * c.barMs, endMs) },
  };
}

function lichtstrahlen(c: Choreography): Signature | null {
  const b = finaleBlock(c);
  if (!b || b.section !== "chorus") return null;
  const endMs = Math.min(b.startMs + RAYS_BARS * c.barMs, b.endMs, showEnd(c));
  if (endMs - b.startMs < 2 * c.barMs) return null;
  // Kameraflug im Finale zuerst, danach von unten in die Strahlen
  const shotStart = b.startMs + SLOWMO_BARS * c.barMs;
  return {
    kind: "lichtstrahlen",
    startMs: b.startMs,
    peakMs: b.startMs,
    endMs,
    shot: { preset: "aufblick", startMs: shotStart, endMs: Math.max(shotStart, endMs) },
  };
}

function portal(c: Choreography): Signature | null {
  const at = ignition(c);
  if (at === null) return null;
  const endMs = Math.min(at + PORTAL_BARS * c.barMs, showEnd(c));
  if (endMs - at < c.barMs) return null;
  const startMs = at - c.beatMs;
  return { kind: "portal", startMs, peakMs: at, endMs, shot: { preset: "aufblick", startMs: at, endMs } };
}

/** Große Kulisse zum Einsatz: Fensterlicht (Hinterhof) und Abstich (Zeche) laufen gleich ab */
const kulisse =
  (kind: "fensterlicht" | "abstich") =>
  (c: Choreography): Signature | null => {
    const at = ignition(c);
    if (at === null) return null;
    const startMs = at - WINDOW_LEAD_BARS * c.barMs;
    if (startMs < 2 * c.barMs) return null;
    const endMs = Math.min(at + WINDOW_BARS * c.barMs, Math.max(blockEndAt(c, at), at + 2 * c.barMs), showEnd(c));
    // Kameraflug im Finale und Mitsingen zuerst, danach von unten an der Kulisse hoch
    const flug = at + SLOWMO_BARS * c.barMs;
    const sing = c.singAlong && c.singAlong.startMs < flug + 2 * c.barMs ? c.singAlong.endMs : flug;
    const from = Math.min(Math.max(flug, sing), endMs);
    return {
      kind,
      startMs,
      peakMs: at,
      endMs,
      shot: { preset: "aufblick", startMs: from, endMs: Math.min(from + 2 * c.barMs, endMs) },
    };
  };

const PLANNERS: Record<SignatureKind, (c: Choreography, busy: readonly BusyWindow[]) => Signature | null> = {
  lichtwelle,
  traverse,
  brise,
  buntglas,
  lichtstrahlen,
  portal,
  fensterlicht: kulisse("fensterlicht"),
  abstich: kulisse("abstich"),
};

/**
 * Signature-Momente eines Songs auf einer Bühne (zeitlich sortiert, ohne leere Kamerafenster). `busy`: Zeitfenster
 * anderer großer Momente – kein Signature-Moment überschneidet sich damit oder mit einem anderen Signature-Moment
 * (der früher geplante der Bühne bleibt).
 */
export function planSignatures(c: Choreography, themeId: ThemeId, busy: readonly BusyWindow[] = []): Signature[] {
  const kept: Signature[] = [];
  for (const k of SIGNATURES[themeId] ?? []) {
    const s = PLANNERS[k](c, [...busy, ...kept]);
    if (!s || [...busy, ...kept].some((w) => overlaps(w, s))) continue;
    kept.push(s.shot.endMs > s.shot.startMs ? s : { ...s, shot: { ...s.shot, endMs: s.shot.startMs } });
  }
  return kept.sort((a, b) => a.startMs - b.startMs);
}

/** Aktiver Moment zur Songzeit t (oder null) */
export function signatureAt(list: readonly Signature[] | undefined, t: number, barMs: number): SignatureState | null {
  for (const s of list ?? []) {
    if (t < s.startMs || t >= s.endMs) continue;
    const fade = Math.min(barMs, (s.endMs - s.startMs) / 3);
    // vor der Zündung baut sich der Moment auf (Hüllkurve folgt dem Aufbau), danach klingt er am Ende über einen Takt ab
    const level = Math.max(0, Math.min(1, (t - s.startMs) / fade, (s.endMs - t) / fade));
    const rise = s.peakMs > s.startMs ? Math.min(1, (t - s.startMs) / (s.peakMs - s.startMs)) : 1;
    return { kind: s.kind, level, u: (t - s.startMs) / (s.endMs - s.startMs), rise, sincePeakMs: t - s.peakMs };
  }
  return null;
}

/** Kamera-Einstellung eines Moments zur Songzeit t (oder null) */
export function signatureShotAt(list: readonly Signature[] | undefined, t: number): SignatureShot | null {
  for (const s of list ?? []) if (t >= s.shot.startMs && t < s.shot.endMs) return s.shot.preset;
  return null;
}

/**
 * Lagerhalle: Höhe der Traverse (m, 0 = oben, negativ = abgesenkt). Erst einen Takt lang absenken, dann bis oben
 * hochfahren – zuletzt schneller –, oben kurz nachfedern.
 */
export const TRUSS_DROP = 0.95;
export function trussOffsetAt(list: readonly Signature[] | undefined, t: number, barMs: number): number {
  const s = list?.find((x) => x.kind === "traverse" && t >= x.startMs && t < x.endMs);
  if (!s) return 0;
  const top = s.topMs ?? s.peakMs;
  const into = t - s.startMs;
  if (into < barMs) return -TRUSS_DROP * smooth(into / barMs);
  if (t < top) return -TRUSS_DROP * (1 - Math.pow((into - barMs) / Math.max(top - s.startMs - barMs, 1), 2.2));
  return t - top < barMs ? 0.08 * Math.sin(((t - top) / barMs) * Math.PI) : 0;
}

/** Lagerhalle: LED-Wand nach der Zündung – 0 aus, 1 voll; wischt in einem Schlag von der Mitte auf, glüht dann nach */
export function wallIgnitionAt(s: SignatureState | null, beatMs: number): { wipe: number; level: number } {
  if (!s || s.kind !== "traverse" || s.sincePeakMs < 0) return { wipe: 0, level: 0 };
  const wipe = Math.min(1, s.sincePeakMs / beatMs);
  const glow = Math.max(0.45, 1 - s.sincePeakMs / (8 * beatMs));
  return { wipe, level: glow * Math.min(1, s.level * 1.5) };
}

/** Hinterhof: Anteil der dunklen Fenster (0..1) und wie stark die Fenster als Equalizer mitspielen (0..1) */
export function fensterAt(s: SignatureState | null, beatMs: number): { dunkel: number; equalizer: number } {
  if (s?.kind !== "fensterlicht") return { dunkel: 0, equalizer: 0 };
  if (s.sincePeakMs < 0) return { dunkel: smooth(s.rise * 1.15), equalizer: 0 };
  return { dunkel: s.level < 1 ? 1 - s.level : 0, equalizer: smooth(s.sincePeakMs / (beatMs / 2)) * s.level };
}

/**
 * Zeche: wie heiß alles glüht (0..1, steigt vor dem Einsatz), wie weit die Pfannen gekippt sind (0..1) und wie stark das
 * Eisen fließt (0..1, erst wenn die Pfanne kippt).
 */
export function eisenAt(s: SignatureState | null, beatMs: number): { glut: number; kipp: number; guss: number } {
  if (s?.kind !== "abstich") return { glut: 0, kipp: 0, guss: 0 };
  // auf den Einsatz genau fließt es: die Pfannen kippen schon im letzten Schlag davor
  const kipp = smooth(1 + s.sincePeakMs / beatMs) * s.level;
  const guss = s.sincePeakMs < 0 ? 0 : smooth(s.sincePeakMs / (beatMs / 2)) * s.level;
  return { glut: s.sincePeakMs < 0 ? smooth(s.rise) : s.level, kipp, guss };
}

/** Weltraum: Schweben beim Portal – Höhe je Tänzer (m), leicht versetzt, weich hinauf und zurück */
export const FLOAT_HEIGHT = 0.55;
export function floatAt(s: SignatureState | null, rank: number): number {
  if (!s || s.kind !== "portal" || s.sincePeakMs < 0) return 0;
  const u = Math.min(Math.max(s.u * 1.08 - rank * 0.04, 0), 1);
  return FLOAT_HEIGHT * Math.pow(Math.sin(Math.PI * u), 1.5) * (1 + 0.15 * Math.sin(rank * 2.1));
}

const smooth = (u: number) => {
  const x = Math.min(Math.max(u, 0), 1);
  return x * x * (3 - 2 * x);
};
