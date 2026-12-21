import type { EveningPhase } from "@/lib/show/evening";
import type { SectionKind } from "@/lib/song-context/schema";
import { rolePosition, type BandKind } from "./band";
import type { LightFrame } from "./lights";

/**
 * Duell im Instrumentalteil (Rock-Band): statt eines Solos spielen sich Gitarrist und Bassist im Wechsel je
 * DUELL_TURN_BARS Takte die Bälle zu. Wer dran ist, tritt vor (wie im Solo: Kamera und Verfolger auf ihn), der andere
 * dreht sich zu ihm; das Licht wechselt mit die Seite, die Menge dreht die Köpfe mit. Zum Schluss gehen beide in die
 * Mitte vor das Schlagzeug und spielen einander zugewandt zusammen – mit einem Blitz der Strahler.
 *
 * Nur ab dem zweiten Song des Abends (der Opener und damit alle Demos bleiben unverändert), nur im ersten
 * Instrumentalteil mit Band-Solo und wenn kein anderer Moment dort liegt. Eigener Zufall, nur an den Plan angehängt.
 */
export type DuellRole = "gitarre" | "bass";
export type Duell = {
  startMs: number;
  /** Ende des Wechsels = Beginn des gemeinsamen Schlusses */
  togetherMs: number;
  endMs: number;
  /** Länge eines Zugs (ms) */
  turnMs: number;
  /** wer anfängt */
  first: DuellRole;
  /**
   * Mit Mikrofon gehörte Wechsel (`hearDuell`, zur Laufzeit an den Plan des Songs angehängt): ab dem ersten gilt nicht
   * mehr das Raster der Züge, sondern wer zu hören ist
   */
  heard?: HeardTurn[];
  /** Zustand des Zuhörens (`hearDuell`) */
  ear?: DuellEar;
};

/** gehörter Wechsel: ab `atMs` spielt `role`, vorher war `from` dran */
export type HeardTurn = { atMs: number; role: DuellRole; from: DuellRole };

const PHASES: readonly EveningPhase[] = ["steigerung", "hoehepunkt", "durchatmen", "zugabe"];
/** Anteil der passenden Songs (Rock-Band mit Instrumental-Solo) in diesen Phasen, je Song fest */
export const DUELL_CHANCE = 0.5;
/** so lange ist jeder dran (Takte) */
export const DUELL_TURN_BARS = 2;
/** so lange spielen beide zum Schluss zusammen (mindestens, Takte) */
export const DUELL_TOGETHER_BARS = 2;
/** so viele Züge braucht es mindestens (je einer reicht nicht für ein Duell) */
export const DUELL_MIN_TURNS = 2;
/** in so vielen Schlägen gehen beide zum gemeinsamen Schluss in die Mitte */
export const DUELL_WALK_BEATS = 2;
/** so weit (rad) dreht sich der Wartende zum Spielenden */
export const DUELL_WATCH_TURN = 0.45;
/** Treffpunkt zum Schluss (x, z in m; vor dem Schlagzeug, an der Podestkante), halber Abstand, Drehung zueinander */
export const DUELL_AT: readonly [number, number] = [0.35, -1.62];
export const DUELL_GAP = 0.55;
export const DUELL_FACE = 0.85;
/** so weit drehen sich die Leute im Publikum höchstens zum Spielenden (rad; ganzer Körper, Köpfe sind von hinten rund) */
export const DUELL_CROWD_LOOK = 0.45;
/** … und verstärkt den echten Winkel so weit, damit man es auch hinten sieht */
export const DUELL_CROWD_GAIN = 1.8;
/** so hell bleiben die Strahler auf der Seite, die gerade nicht dran ist (Anteil) */
export const DUELL_DARK_SIDE = 0.2;

type PhraseLike = { section: SectionKind; startMs: number; endMs: number; solo?: string };
type Window = { startMs: number; endMs: number } | null | undefined | false;

/**
 * Duell im Song: der erste Lauf aufeinanderfolgender Phrasen mit Band-Solo. `roll` 0..1 ist der Zufall des Songs
 * (eigener Strom); `force` (Demo) übergeht Phase und Zufall. Null, wenn es nicht passt (keine Rock-Band, kein Solo, zu
 * kurz, ein anderer Moment liegt dort).
 */
export function planDuell(
  phrases: readonly PhraseLike[],
  barMs: number,
  {
    band,
    phase,
    roll,
    force,
    busy = [],
  }: { band: BandKind | null; phase?: EveningPhase; roll: number; force?: boolean; busy?: readonly Window[] },
): Duell | null {
  if (band !== "rock") return null;
  if (!force && (!phase || !PHASES.includes(phase) || roll >= DUELL_CHANCE)) return null;
  const i = phrases.findIndex((p) => p.solo);
  if (i < 0) return null;
  let endMs = phrases[i]!.endMs;
  for (let j = i + 1; j < phrases.length && phrases[j]!.solo; j++) endMs = phrases[j]!.endMs;
  const startMs = phrases[i]!.startMs;
  const turnMs = DUELL_TURN_BARS * barMs;
  const turns = Math.floor((endMs - startMs - DUELL_TOGETHER_BARS * barMs + 1e-6) / turnMs);
  if (turns < DUELL_MIN_TURNS) return null;
  const out = { startMs, togetherMs: startMs + turns * turnMs, endMs };
  if (busy.some((b) => b && b.startMs < out.endMs && b.endMs > out.startMs)) return null;
  return { ...out, turnMs, first: "gitarre" };
}

export type DuellState = {
  /** wer gerade dran ist (null im gemeinsamen Schluss) */
  turn: DuellRole | null;
  /** wie weit er vorgetreten ist 0..1 (einen Schlag hinein, einen hinaus) */
  w: number;
  /** gemeinsamer Schluss 0..1 (0 am eigenen Platz, 1 einander zugewandt in der Mitte) */
  together: number;
};

const ease = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Zug nach dem Raster (ohne Mikrofon): wer dran ist und wie weit vorgetreten */
function plannedTurn(d: Duell, beatMs: number, t: number): { turn: DuellRole; w: number } {
  const k = Math.floor((t - d.startMs) / d.turnMs);
  const local = t - d.startMs - k * d.turnMs;
  return { turn: k % 2 === 0 ? d.first : other(d.first), w: clamp01(Math.min(local / beatMs, (d.turnMs - local) / beatMs)) };
}

/** letzter gehörter Wechsel bis t (Index), -1 ohne */
function heardIndex(d: Duell, t: number): number {
  const h = d.heard;
  if (!h) return -1;
  let i = -1;
  for (let j = 0; j < h.length && h[j]!.atMs <= t; j++) i = j;
  return i;
}

/**
 * Zug mit gehörten Wechseln: im ersten halben Schlag tritt der bisherige zurück (von dort, wo er gerade stand), im
 * zweiten tritt der neue vor; vor dem gemeinsamen Schluss tritt er wieder zurück.
 */
function turnAt(d: Duell, beatMs: number, t: number, i = heardIndex(d, t)): { turn: DuellRole; w: number } {
  if (i < 0) return plannedTurn(d, beatMs, t);
  const h = d.heard![i]!;
  const half = beatMs / 2;
  const local = t - h.atMs;
  const out = (d.togetherMs - t) / beatMs;
  if (local < half) {
    const before = turnAt(d, beatMs, h.atMs - 1e-3, i - 1);
    const w = before.turn === h.from ? before.w : 0;
    return { turn: h.from, w: clamp01(Math.min(w * (1 - local / half), out)) };
  }
  return { turn: h.role, w: clamp01(Math.min((local - half) / half, out)) };
}

/** Duell zur Songzeit t; null außerhalb */
export function duellAt(c: { duell?: Duell | null; beatMs: number }, t: number): DuellState | null {
  const d = c.duell;
  if (!d || t < d.startMs || t >= d.endMs) return null;
  if (t < d.togetherMs) return { ...turnAt(d, c.beatMs, t), together: 0 };
  const walk = DUELL_WALK_BEATS * c.beatMs;
  return { turn: null, w: 0, together: Math.min(ease((t - d.togetherMs) / walk), ease((d.endMs - t) / walk)) };
}

export const other = (r: DuellRole): DuellRole => (r === "gitarre" ? "bass" : "gitarre");

/** Platz und Drehung im gemeinsamen Schluss: Gitarrist links, Bassist rechts, einander zugewandt (`turn` wie rotation.y) */
export function duellSpot(role: DuellRole): { x: number; z: number; turn: number } {
  const side = role === "gitarre" ? -1 : 1;
  return { x: DUELL_AT[0] + side * DUELL_GAP, z: DUELL_AT[1], turn: -side * DUELL_FACE };
}

/** Der Wartende dreht sich zum Spielenden (rotation.y; 0, wenn er selbst dran ist oder kein Duell läuft) */
export function duellWatchTurn(s: DuellState | null, role: DuellRole): number {
  if (!s?.turn || s.turn === role) return 0;
  // Gitarrist steht links und schaut nach rechts (+), Bassist umgekehrt
  return (role === "gitarre" ? 1 : -1) * DUELL_WATCH_TURN * s.w;
}

/** Seit wann beide in der Mitte zusammenspielen (ms; für den Blitz der Strahler), sonst null */
export function duellTogetherSinceMs(c: { duell?: Duell | null }, t: number): number | null {
  const d = c.duell;
  return d && t >= d.togetherMs && t < d.endMs ? t - d.togetherMs : null;
}

/**
 * Licht: die Strahler auf der Seite dessen, der dran ist, bleiben voll, die anderen werden dunkel (Köpfe von links
 * nach rechts; Gitarre steht links, Bass rechts). Im gemeinsamen Schluss leuchten alle.
 */
export function duellLights(lf: LightFrame, s: DuellState | null): LightFrame {
  if (!s?.turn || s.w <= 0) return lf;
  const side = s.turn === "gitarre" ? -1 : 1;
  const n = lf.heads.length;
  return {
    ...lf,
    heads: lf.heads.map((h, i) => {
      const x = n > 1 ? (i - (n - 1) / 2) / ((n - 1) / 2) : 0;
      // Mitte halb, die eigene Seite voll, die andere dunkel
      const away = Math.max(0, Math.min(1, 0.5 - side * x));
      const k = 1 - (1 - DUELL_DARK_SIDE) * away * s.w;
      return { ...h, intensity: h.intensity * k };
    }),
  };
}

/** Demo und Sichtprüfung: ?duell=1 */
export function forcedDuell(search: string | undefined = typeof location === "undefined" ? undefined : location.search): boolean {
  return !!search && new URLSearchParams(search).get("duell") === "1";
}

export type DuellLook = {
  /** wohin die Menge vorher schaute und wohin sie jetzt schaut (Bühne x, z) */
  from: readonly [number, number];
  to: readonly [number, number];
  /** Schläge seit dem Wechsel (jeder dreht den Kopf mit eigener Verzögerung) */
  beats: number;
  /** wie stark 0..1 (zum Anfang hinein, zum Ende hinaus) */
  look: number;
};

/**
 * Die Menge dreht die Köpfe mit: zum Platz dessen, der dran ist, im gemeinsamen Schluss zur Mitte. Null außerhalb
 * des Duells.
 */
export function duellLookAt(c: { duell?: Duell | null; beatMs: number }, t: number): DuellLook | null {
  const d = c.duell;
  if (!d || t < d.startMs || t >= d.endMs) return null;
  const at = (role: DuellRole) => rolePosition("rock", role) ?? [0, 0];
  const look = Math.min(ease((t - d.startMs) / c.beatMs), ease((d.endMs - t) / (2 * c.beatMs)));
  if (t >= d.togetherMs) {
    const turns = Math.round((d.togetherMs - d.startMs) / d.turnMs);
    const i = heardIndex(d, d.togetherMs);
    const last = i >= 0 ? d.heard![i]!.role : turns % 2 === 1 ? d.first : other(d.first);
    return { from: at(last), to: DUELL_AT, beats: (t - d.togetherMs) / c.beatMs, look };
  }
  const i = heardIndex(d, t);
  if (i >= 0) {
    const h = d.heard![i]!;
    return { from: at(h.from), to: at(h.role), beats: (t - h.atMs) / c.beatMs, look };
  }
  const k = Math.floor((t - d.startMs) / d.turnMs);
  const now = k % 2 === 0 ? d.first : other(d.first);
  return { from: k === 0 ? at(now) : at(other(now)), to: at(now), beats: (t - d.startMs - k * d.turnMs) / c.beatMs, look };
}

/** Zuhören im Duell (Mikrofon): laufender Mittelwert der Klangfarbe, Kandidat für den nächsten Wechsel */
export type DuellEar = { mean: number | null; sinceMs: number; lastMs: number | null; cand: DuellRole | null; candMs: number };

/** so weit (dB) muss die Klangfarbe vom Mittel des Duells abweichen, damit ein Instrument als vorn gilt */
export const KLANG_SCHWELLE_DB = 2;
/** so lange (ms) muss die Abweichung anhalten, bevor gewechselt wird */
export const KLANG_BESTAETIGT_MS = 250;
/** so lange (Takte) bleibt einer mindestens dran */
export const KLANG_HALTEN_BARS = 1;
/** erst nach so vielen Takten Zuhören entscheiden (der Mittelwert braucht beide Instrumente) */
export const KLANG_ANLAUF_BARS = 0.5;
/** Mittelwert über so viele Züge (beide Instrumente) */
const KLANG_MITTEL_TURNS = 2;
/** höchstens so viele gehörte Wechsel je Duell */
const KLANG_MAX = 64;

/**
 * Mit Mikrofon den Wechsel an der gehörten Klangfarbe ausrichten: `klang` (dB, Mitten und Höhen gegen Tiefen,
 * lib/audio/mic.ts) gegen ihr laufendes Mittel im Duell – deutlich heller heißt Gitarre, deutlich dunkler Bass.
 * Hält das an (`KLANG_BESTAETIGT_MS`) und war der andere mindestens einen Takt dran, kommt ein Wechsel in `d.heard`.
 * Je Bild aufrufen (Songzeit t); Zurückspulen vergisst Gehörtes ab dort.
 */
export function hearDuell(d: Duell, t: number, klang: number, c: { beatMs: number; barMs: number }): void {
  const ear = (d.ear ??= { mean: null, sinceMs: t, lastMs: null, cand: null, candMs: t });
  if (ear.lastMs !== null && t < ear.lastMs - 500) {
    if (d.heard) d.heard = d.heard.filter((h) => h.atMs < t);
    Object.assign(ear, { mean: null, sinceMs: t, cand: null, candMs: t });
  }
  const dt = ear.lastMs === null ? 0 : Math.max(0, Math.min(100, t - ear.lastMs));
  ear.lastMs = t;
  if (t < d.startMs || t >= d.togetherMs || !Number.isFinite(klang)) return;
  if (ear.mean === null) {
    ear.mean = klang;
    ear.sinceMs = t;
    return;
  }
  ear.mean += (klang - ear.mean) * (1 - Math.exp(-dt / (KLANG_MITTEL_TURNS * d.turnMs)));
  if (t - ear.sinceMs < KLANG_ANLAUF_BARS * c.barMs) return;
  const dev = klang - ear.mean;
  const cand: DuellRole | null = dev > KLANG_SCHWELLE_DB ? "gitarre" : dev < -KLANG_SCHWELLE_DB ? "bass" : null;
  const now = turnAt(d, c.beatMs, t).turn;
  if (!cand || cand === now) {
    ear.cand = null;
    return;
  }
  if (ear.cand !== cand) {
    ear.cand = cand;
    ear.candMs = t;
    return;
  }
  const last = d.heard?.at(-1)?.atMs ?? d.startMs;
  if (t - ear.candMs < KLANG_BESTAETIGT_MS || t - last < KLANG_HALTEN_BARS * c.barMs) return;
  // vor dem gemeinsamen Schluss lohnt kein Wechsel mehr (der Neue träte nur einen halben Schlag vor)
  if (d.togetherMs - t < c.beatMs) return;
  if ((d.heard?.length ?? 0) >= KLANG_MAX) return;
  (d.heard ??= []).push({ atMs: t, role: cand, from: now });
  ear.cand = null;
}
