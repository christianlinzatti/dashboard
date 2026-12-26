import type { SongStatic } from "@/lib/song-context/schema";
import { blockIndexAt, blocksOf } from "@/lib/stage/show-arc";
import { easeInOut } from "./formations";
import type { MouthSegment } from "./lipsync";
import type { Choreography } from "@/lib/dance/typen";

/**
 * Blicke und kleine Reaktionen zwischen den Figuren (KONZEPT Stufe 20), zustandslos aus Songzeit und Plan:
 *
 * - **Einsatz**: vor einem Gesangseinsatz nach einer Pause holt der Sänger Luft und führt das Mikrofon an den Mund (es
 *   bleibt dort, solange er singt); die anderen nicken ihm einen Schlag vorher zu.
 * - **Fill**: am Ende eines Abschnitts schauen die Musiker zum Schlagzeuger, er gibt mit einem Nicken die „Eins“.
 * - **Solo**: Crew und Mitmusiker wenden sich dem Solisten zu – zu Beginn ganz, danach immer wieder kurz.
 */

/** So lange muss es davor still gewesen sein, damit ein Einsatz zählt (ms) */
const EINSATZ_PAUSE_MS = 1500;
/** So lange vor dem ersten Ton beginnt das Luftholen (ms) */
export const ATEM_MS = 650;
const MIKRO_LOSLASSEN_MS = 600;

/** Gesangseinsätze nach einer Pause (ms) aus der Mundbewegung einer Figur (nach Beginn sortiert) */
export function einsaetzeOf(track: readonly MouthSegment[] | undefined): number[] {
  const out: number[] = [];
  let end = -Infinity;
  for (const s of track ?? []) {
    if (s.startMs - end >= EINSATZ_PAUSE_MS) out.push(s.startMs);
    end = Math.max(end, s.endMs);
  }
  return out;
}

export type Einsatz = { id: string; atMs: number };

/** Einsätze aller Sänger des Songs (Lead und Künstler mit eigener Figur) */
export function gesangsEinsaetze(
  tracks: ReadonlyMap<string, readonly MouthSegment[]>,
  cast: SongStatic["cast"],
  lead: string | undefined,
): Einsatz[] {
  const ids = [...new Set([...(lead ? [lead] : []), ...cast.filter((c) => c.artistId).map((c) => c.avatarId)])];
  return ids.flatMap((id) => einsaetzeOf(tracks.get(id)).map((atMs) => ({ id, atMs }))).sort((a, b) => a.atMs - b.atMs);
}

const ease = (x: number) => easeInOut(Math.min(1, Math.max(0, x)));

/** Luftholen dieser Figur vor ihrem Einsatz, 0..1 */
export function atemAt(einsaetze: readonly Einsatz[], id: string, t: number): number {
  let atem = 0;
  for (const e of einsaetze) {
    const d = t - e.atMs;
    if (e.id !== id || d < -ATEM_MS || d > 250) continue;
    atem = Math.max(atem, d < 0 ? ease((d + ATEM_MS) / (ATEM_MS * 0.75)) : 1 - ease(d / 250));
  }
  return atem;
}

/** Gesang einer Figur in Fenstern (ms): Silben mit weniger als `EINSATZ_PAUSE_MS` Abstand gehören zusammen */
export function gesangsFenster(track: readonly MouthSegment[] | undefined): [number, number][] {
  const out: [number, number][] = [];
  for (const s of track ?? []) {
    const last = out.at(-1);
    if (last && s.startMs - last[1] < EINSATZ_PAUSE_MS) last[1] = Math.max(last[1], s.endMs);
    else out.push([s.startMs, s.endMs]);
  }
  return out;
}

/** Nach der letzten Silbe bleibt das Mikrofon noch so lange am Mund (ms) */
const MIKRO_NACH_MS = 250;

/** Solange die Figur singt, ist das Mikrofon am Mund (0..1): rechtzeitig hinauf, nach der Zeile wieder herunter */
export function mikroAt(fenster: readonly (readonly [number, number])[], t: number): number {
  let w = 0;
  for (const [von, bis] of fenster) {
    if (t < von - ATEM_MS) break;
    if (t > bis + MIKRO_NACH_MS + MIKRO_LOSLASSEN_MS) continue;
    w = Math.max(
      w,
      Math.min(ease((t - von + ATEM_MS) / (ATEM_MS * 0.75)), 1 - ease((t - bis - MIKRO_NACH_MS) / MIKRO_LOSLASSEN_MS)),
    );
  }
  return w;
}

/** Nicken (0..1) zum Einsatz eines anderen Sängers: im Schlag davor, nicht wenn die Figur selbst gleichzeitig einsetzt */
export function einsatzNickAt(einsaetze: readonly Einsatz[], id: string, t: number, beatMs: number): number {
  let nick = 0;
  for (const e of einsaetze) {
    const u = (t - (e.atMs - beatMs)) / beatMs;
    if (u <= 0 || u >= 1 || e.id === id) continue;
    if (einsaetze.some((x) => x.id === id && Math.abs(x.atMs - e.atMs) < 2 * beatMs)) continue;
    nick = Math.max(nick, Math.sin(Math.PI * u));
  }
  return nick;
}

/** Blick zum Schlagzeuger: so viele Schläge vor dem neuen Abschnitt beginnt er, so viele danach endet er */
const FILL_VOR = 3;
const FILL_NACH = 1;

/**
 * Fill zum Abschnittswechsel: `blick` 0..1 zum Schlagzeuger, `nick` 0..1 sein Nicken auf die „Eins“. Nur wo er auch
 * einen Fill spielt (mindestens zwei Takte, Energie ab 1); null sonst.
 */
export function fillBlickAt(c: Choreography, t: number): { blick: number; nick: number } | null {
  const blocks = blocksOf(c);
  const i = blockIndexAt(blocks, t);
  // Wechsel, der gerade ansteht oder eben war
  const k = t - (blocks[i]?.startMs ?? 0) < FILL_NACH * c.beatMs ? i : i + 1;
  const next = blocks[k];
  const vorher = c.phrases.findLast((p) => next && p.endMs <= next.startMs + 1);
  if (k < 1 || !next || !vorher || vorher.energy < 1 || vorher.endMs - vorher.startMs < 2 * c.barMs) return null;
  const b = (t - next.startMs) / c.beatMs;
  if (b <= -FILL_VOR || b >= FILL_NACH) return null;
  const nick = Math.abs(b) < 0.5 ? Math.cos(Math.PI * b) : 0;
  return { blick: Math.min(ease(b + FILL_VOR), ease(FILL_NACH - b)), nick };
}

/** Zuwenden zum Solisten: zu Beginn so viele Schläge, danach alle `SOLO_WIEDER` Schläge kurz */
const SOLO_ANFANG = 7;
const SOLO_WIEDER = 32;
const SOLO_KURZ = 5;

/** Wie weit sich eine Figur dem Solisten zuwendet (0..1); `seed` 0..1 versetzt die Figuren gegeneinander */
export function soloBlickAt(c: Choreography, t: number, seed: number): number {
  const fenster = (x: number, len: number) => Math.min(ease(x), ease(len - x));
  // mit Mikrofon gehörtes Solo: ab da, wo es zu hören war (das Ende ist nicht vorher bekannt)
  const live = c.gehoert?.solo;
  if (live) {
    const b = (t - live.seitMs) / c.beatMs - seed;
    return live.w * (b < SOLO_WIEDER ? fenster(b, SOLO_ANFANG) : fenster(b % SOLO_WIEDER, SOLO_KURZ));
  }
  const p = c.phrases.find((x) => t >= x.startMs && t < x.endMs);
  if (!p?.solo) return 0;
  // mehrere Phrasen desselben Solisten sind ein Solo
  let start = p;
  for (let i = c.phrases.indexOf(p) - 1; i >= 0 && c.phrases[i]!.solo === p.solo; i--) start = c.phrases[i]!;
  const b = (t - start.startMs) / c.beatMs - seed;
  const bis = (p.endMs - t) / c.beatMs;
  const w = b < SOLO_WIEDER ? fenster(b, SOLO_ANFANG) : fenster(b % SOLO_WIEDER, SOLO_KURZ);
  return Math.min(w, ease(bis));
}

/** So weit drehen Kopf und Oberkörper höchstens (Rad) – der Rest der Figur tanzt bzw. spielt weiter */
export const BLICK_KOPF = 0.85;
export const BLICK_RUMPF = 0.4;

/**
 * Drehung von Kopf und Oberkörper (Rad, wie `rotation.y`) aus dem Winkel zwischen Blickrichtung und Ziel: erst der Kopf,
 * reicht der nicht, dreht der Oberkörper mit. Ziele genau hinter der Figur nimmt sie immer über dieselbe Schulter.
 */
export function blickDrehung(facing: number, from: readonly [number, number], to: readonly [number, number]) {
  const raw = Math.atan2(to[0] - from[0], to[1] - from[1]) - facing;
  const w = Math.atan2(Math.sin(raw), Math.cos(raw));
  const kopf = Math.max(-BLICK_KOPF, Math.min(BLICK_KOPF, w));
  const rest = w - kopf;
  return { kopf, rumpf: Math.max(-BLICK_RUMPF, Math.min(BLICK_RUMPF, rest)) };
}
