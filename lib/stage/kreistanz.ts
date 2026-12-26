import { easeInOut, lerp2, type Vec2 } from "@/lib/dance/formations";
import type { SectionKind } from "@/lib/song-context/basis";

/**
 * Kreistanz (KONZEPT Stufe 19, „Lücken im Repertoire“): In Folk- und Volksmusiksongen fasst sich die Crew einmal im Song
 * an den Händen und tanzt acht Takte im Kreis – acht Schläge nach links, acht zur Mitte und zurück (die Hände gehen
 * hoch), dann dasselbe nach rechts. So steht am Ende jeder wieder dort, wo er angefangen hat.
 *
 * Der Weg (`seitweg`, `mitteweg`) und die Schritte des Clips `Eigen_Kreistanz` (scripts/eigene-taenze) kommen aus
 * derselben Rechnung, damit die Füße nicht rutschen. Eigener Zufall, nur an den Plan angehängt.
 */
export type Kreistanz = {
  /** erster Schritt: ab hier dreht sich der Kreis (einen Takt vorher gehen alle auf ihre Plätze) */
  startMs: number;
  endMs: number;
  /** wer mittanzt und an welchem Winkel (Rad, 0 = vorn beim Publikum) er anfängt, reihum */
  plaetze: ReadonlyArray<{ id: string; winkel: number }>;
  /** mit Mikrofon: so viel später (ms) als geplant kommt der gehörte Schlag (`hoereKreis`, zur Laufzeit angehängt) */
  ohr?: { versatz: number; lastMs: number };
};

export const KREIS_CLIP = "Eigen_Kreistanz";
const STIL = /folk|celtic|keltisch|irish|medieval|mittelalter|volksmusik|polka|klezmer|balkan/i;
/** Anteil der passenden Songs, je Song fest */
const KREIS_CHANCE = 0.75;
/** eine Runde: zur Seite, zur Mitte und zurück (Schläge) – der Clip ist genau so lang */
export const RUNDE = 16;
const HALB = RUNDE / 2;
const KREIS_BARS = 8;
/** Mitte des Kreises auf der Bühne */
const MITTE: Vec2 = [0, 0.1];
/** Abstand der Nachbarn (m), wenn der Kreis weit ist */
const ABSTAND = 1.12;
/** Weg je Schrittpaar zur Seite und weitester Weg zur Mitte (m) */
export const SCHRITT = 0.42;
const EINWAERTS = 0.2;

/** Weg zur Seite (m) nach b Schlägen: je zwei Schläge ein Schritt mit Nachstellen, dazwischen kommt der Körper fast zur Ruhe */
export function seitweg(b: number): number {
  const x = Math.max(0, Math.min(HALB, b)) / 2;
  return SCHRITT * (x - (0.85 * Math.sin(2 * Math.PI * x)) / (2 * Math.PI));
}

/** wie weit alle zur Mitte gerückt sind 0..1, b Schläge nach dem Beginn dieses Teils – so weit gehen auch die Hände hoch */
export const zurMitte = (b: number) => (b <= 0 || b >= HALB ? 0 : (1 - Math.cos((2 * Math.PI * b) / HALB)) / 2);
/** … in Metern */
export const mitteweg = (b: number) => EINWAERTS * zurMitte(b);

type PhraseLike = {
  section: SectionKind;
  energy: number;
  startMs: number;
  endMs: number;
  positions: Record<string, Vec2>;
};
type Window = { startMs: number; endMs: number } | null | undefined | false;

/**
 * Kreistanz im Song: am liebsten im ersten Instrumentalteil (niemand singt), sonst in einem Refrain vor dem letzten.
 * `roll` 0..1 ist der Zufall des Songs, `force` (Demo) übergeht Musikrichtung und Zufall. Null, wenn es nicht passt.
 */
export function planKreistanz(
  phrases: readonly PhraseLike[],
  barMs: number,
  {
    ids,
    genres,
    ruhig,
    roll,
    force,
    busy = [],
  }: {
    ids: readonly string[];
    genres: readonly string[];
    /** Ballade oder Durchatmen */
    ruhig?: boolean;
    roll: number;
    force?: boolean;
    busy?: readonly Window[];
  },
): Kreistanz | null {
  if (ids.length < 3 || (!force && (ruhig || roll >= KREIS_CHANCE || !genres.some((g) => STIL.test(g))))) return null;
  // aufeinanderfolgende Phrasen desselben Abschnitts zusammenfassen
  const teile: Array<{ section: SectionKind; energy: number; startMs: number; endMs: number; davor: PhraseLike }> = [];
  phrases.forEach((p, i) => {
    const letzter = teile.at(-1);
    if (letzter?.section === p.section) letzter.endMs = p.endMs;
    else teile.push({ ...p, davor: phrases[i - 1] ?? p });
  });
  const len = KREIS_BARS * barMs;
  const refrains = teile.filter((x) => x.section === "chorus");
  const passend = [...teile.filter((x) => x.section === "instrumental"), ...refrains.slice(1, -1), ...refrains.slice(0, 1)];
  for (const x of passend) {
    // der letzte Refrain hat sein Finale
    if (x.energy < 1 || x.startMs < 4 * barMs || (x.section === "chorus" && x === refrains.at(-1))) continue;
    const w = { startMs: x.startMs, endMs: x.startMs + len };
    if (x.endMs < w.endMs - 1) continue;
    // mit dem Takt davor (Aufstellen) und danach (Auflösen)
    if (busy.some((b) => b && b.startMs < w.endMs + barMs && b.endMs > w.startMs - barMs)) continue;
    return { ...w, plaetze: aufstellen(ids, x.davor.positions) };
  }
  return null;
}

/** Der Lead steht hinten im Kreis und schaut nach vorn; die anderen reihum, wer rechts steht, bleibt rechts */
function aufstellen(ids: readonly string[], positions: Record<string, Vec2>): Kreistanz["plaetze"] {
  const [lead, ...andere] = ids;
  const x = (id: string) => positions[id]?.[0] ?? 0;
  const reihum = [lead!, ...andere.sort((a, b) => x(b) - x(a))];
  return reihum.map((id, k) => ({ id, winkel: Math.PI - (2 * Math.PI * k) / reihum.length }));
}

type MitKreis = { kreistanz?: Kreistanz; barMs: number; beatMs: number };

type KreisState = {
  /** wie weit alle auf ihrem Platz im Kreis stehen 0..1 (einen Takt hinein, einen hinaus) */
  platz: number;
  /** wie weit die Schritte des Kreistanzes laufen 0..1 (einen Schlag) – und die Hände gefasst sind */
  tanz: number;
  /** Zeit im Clip (s) und ob er seitenverkehrt läuft (nach rechts) */
  zeit: number;
  nachRechts: boolean;
  /** Hände 0 (unten) … 1 (über dem Kopf) */
  hoch: number;
  /** Drehung des Kreises (Rad) und sein Radius (m) */
  winkel: number;
  radius: number;
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** höchstens so schnell (Anteil der Zeit) rücken die laufenden Schritte zum gehörten Schlag – sonst ruckte der ganze Kreis */
const NACHZIEHEN = 0.08;

/**
 * Mit Mikrofon zuhören (je Bild, Songzeit t): die Schritte rücken auf das gehörte Schlag-Raster (`anchorMs`, nur bei
 * eingerastetem Tempo – ein unsicheres Raster wandert, und der Kreis liefe hinterher), immer zum
 * nächsten Schlag, also höchstens um einen halben. Vor dem Kreis gilt es sofort, im Kreis wird langsam nachgezogen; ist
 * dort kein Schlag zu hören, bleibt es beim letzten.
 */
export function hoereKreis(
  c: { kreistanz?: Kreistanz; barMs: number; beatMs: number; bpm: number },
  t: number,
  anchorMs: number | null,
): void {
  const k = c.kreistanz;
  if (!k) return;
  const laeuft = !!k.ohr && Math.abs(t - k.ohr.lastMs) < 1000 && kreisAt(c, t) !== null;
  if (anchorMs === null) {
    if (laeuft) k.ohr!.lastMs = t;
    else k.ohr = undefined;
    return;
  }
  // Schläge des Songs: getanzt wird bei schnellen Songs nur auf jeden zweiten
  const schlag = Math.min(c.beatMs, 60_000 / c.bpm);
  const jetzt = laeuft ? k.ohr!.versatz : 0;
  const daneben = anchorMs - (k.startMs + jetzt);
  const fehlt = daneben - Math.round(daneben / schlag) * schlag;
  const weit = laeuft ? NACHZIEHEN * Math.max(0, t - k.ohr!.lastMs) : Infinity;
  k.ohr = { versatz: jetzt + Math.max(-weit, Math.min(weit, fehlt)), lastMs: t };
}

/** Kreistanz zur Songzeit t; null außerhalb */
export function kreisAt(c: MitKreis, songMs: number): KreisState | null {
  const k = c.kreistanz;
  const t = songMs - (k?.ohr?.versatz ?? 0);
  if (!k || t <= k.startMs - c.barMs || t >= k.endMs + c.barMs) return null;
  const n = k.plaetze.length;
  const weit = ABSTAND / 2 / Math.sin(Math.PI / n);
  const b = Math.max(0, Math.min(2 * RUNDE, (t - k.startMs) / c.beatMs));
  const runde = b < RUNDE ? 0 : 1;
  const r = b - runde * RUNDE;
  // nach links (im Uhrzeigersinn von oben), in der zweiten Runde denselben Weg zurück
  const weg = runde === 0 ? seitweg(r) : seitweg(HALB) - seitweg(r);
  const rand = (ms: number) => clamp01(Math.min((t - k.startMs) / ms + 1, (k.endMs - t) / ms + 1));
  return {
    platz: easeInOut(rand(c.barMs)),
    tanz: easeInOut(rand(c.beatMs)),
    zeit: r / 2,
    nachRechts: runde === 1,
    hoch: zurMitte(r - HALB),
    winkel: -weg / weit,
    radius: weit - mitteweg(r - HALB),
  };
}

const kurz = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Plätze (Bühnenraum) im Kreis – ersetzt alle anderen Aufstellungen, solange er läuft */
export function kreisPlaetze(c: MitKreis, t: number, base: Record<string, Vec2>): Record<string, Vec2> {
  const s = kreisAt(c, t);
  if (!s) return base;
  const out = { ...base };
  for (const { id, winkel } of c.kreistanz!.plaetze) {
    const a = winkel + s.winkel;
    if (base[id]) out[id] = lerp2(base[id], [MITTE[0] + s.radius * Math.sin(a), MITTE[1] + s.radius * Math.cos(a)], s.platz);
  }
  return out;
}

/** Blickrichtung (rotation.y) zur Mitte des Kreises; `sonst` ist die Drehung ohne ihn */
export function kreisBlick(c: MitKreis, id: string, t: number, sonst: number): number {
  const s = kreisAt(c, t);
  const platz = s && c.kreistanz!.plaetze.find((p) => p.id === id);
  return platz ? sonst + kurz(platz.winkel + s.winkel + Math.PI - sonst) * s.platz : sonst;
}

/** Nachbarn im Kreis je Figur: links und rechts, von ihr aus */
export function kreisNachbarn({ plaetze }: Kreistanz): Record<string, readonly [string, string]> {
  const n = plaetze.length;
  return Object.fromEntries(plaetze.map((p, i) => [p.id, [plaetze[(i + 1) % n]!.id, plaetze[(i + n - 1) % n]!.id]]));
}

/** Kamera: erst von oben auf den Kreis, dann (zur zweiten Runde) von vorn; dazwischen und danach wie geplant */
export function kreisShotAt(c: MitKreis, t: number): "vogel" | "totale" | "halbnah" | null {
  const k = c.kreistanz;
  if (!k || t < k.startMs - c.barMs || t >= k.endMs) return null;
  const bars = (t - k.startMs) / c.barMs;
  return bars < 0 ? "totale" : bars < 3 ? "vogel" : bars < 6 ? "halbnah" : "vogel";
}

/** Fürs Debug-Panel: läuft er, und wie weit liegt der gehörte Schlag neben dem Plan */
export function kreisText(c: MitKreis, t: number): string {
  if (!kreisAt(c, t)) return "";
  const v = c.kreistanz!.ohr?.versatz;
  return v === undefined ? "nach Plan" : `gehörter Schlag ${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))} ms`;
}

/** Demo und Sichtprüfung: ?kreistanz=1 */
export function forcedKreistanz(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("kreistanz") === "1";
}
