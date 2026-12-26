import type { Choreography } from "@/lib/dance/typen";
import { bandSaluteWindow } from "@/lib/dance/gestures";
import { finalChokeAt, FINAL_CRASH_SWING_BEATS, nodSpan, FINAL_CRASH_RING_BEATS } from "@/lib/stage/musiker/schlussakkord";
import { finaleBlock, blocksOf } from "@/lib/stage/show-arc";

/**
 * Gitarrist und Bassist miteinander: Rücken an Rücken, gemeinsames Mikrofon, Hälse-Stoß, Gleichschlag mit Sprung und Landung.
 */

/**
 * Gitarrist und Bassist Rücken an Rücken: Treffpunkt auf der Bühne (x, z in m; vor dem Schlagzeug, an der Podestkante),
 * halber Abstand ihrer Mitten (m), so weit (rad) drehen sie sich vom Publikum weg zur Seite, so weit (rad) lehnen sie
 * sich zurück an den anderen, so viele Schläge brauchen sie für den Weg
 */
const BACK_TO_BACK_AT: readonly [number, number] = [0.35, -1.55];

const BACK_TO_BACK_GAP = 0.3;

const BACK_TO_BACK_TURN = 1.15;

export const BACK_TO_BACK_LEAN = 0.12;

export const BACK_TO_BACK_WALK_BEATS = 2;

/**
 * Zum letzten Ton gehen Gitarrist und Bassist aufeinander zu und stellen sich Rücken an Rücken (0..1: 0 am eigenen Platz,
 * 1 am Treffpunkt). Bleibt die Band am Platz: nach dem Abschiedsgruß bis zum Songende – dort klingt die Gitarre im
 * Vibrato aus und der Bassist dreht den Regler zu (`guitarVibratoAt`, `bassVolumeAt`); geht sie in die Reihe (`joins`):
 * vor dem Gruß, rechtzeitig zurück am Platz. Nur aus der Songzeit.
 */
export function backToBackAt(c: Choreography, t: number, joins: boolean): number {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return 0;
  const walk = BACK_TO_BACK_WALK_BEATS * c.beatMs;
  const to = joins ? win[0] : c.durationMs;
  const from = joins ? to - 3 * walk : win[1];
  if (t <= from || t >= to) return 0;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  return Math.min(ease((t - from) / walk), joins ? ease((to - t) / walk) : 1);
}

/** Schlussbecken: so weit (m) treten Gitarrist (nach links) und Bassist (nach rechts, am Schlagzeuger vorbei) zur Seite */
export const BACK_TO_BACK_ASIDE: Readonly<Record<"gitarre" | "bass", number>> = { gitarre: -0.3, bass: 0.55 };

/**
 * Zum Schlussbecken (`finalChokeAt`) treten Gitarrist und Bassist einen halben Schritt auseinander, damit man den
 * Schlagzeuger dahinter sieht (0..1): beim Ausholen zur Seite, bis das Becken abgestoppt ist und sie dem Schlagzeuger
 * zurückgenickt haben (`nodBackAt`), dann wieder Rücken an Rücken. Sonst 0.
 */
export function backToBackAsideAt(c: Choreography, t: number, joins: boolean): number {
  const fin = finalChokeAt(c, t, joins);
  if (!fin) return 0;
  const b = c.beatMs;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const out = fin.hitAt - FINAL_CRASH_SWING_BEATS * b;
  // zurück erst, wenn sie dem Schlagzeuger zurückgenickt haben (`nodBackAt`)
  const back = nodSpan(c, joins)?.done ?? fin.hitAt + FINAL_CRASH_RING_BEATS * b;
  return Math.min(ease((t - out) / (0.4 * b)), 1 - ease((t - back) / (0.5 * b)));
}

/**
 * Platz und Drehung am Treffpunkt: der Gitarrist (links) steht links davon und schaut nach links, der Bassist rechts
 * und schaut nach rechts – die Rücken zueinander, beide noch halb zum Publikum. `turn` wie `rotation.y` (0 = Publikum).
 */
export function backToBackSpot(role: "gitarre" | "bass"): { x: number; z: number; turn: number } {
  const side = role === "gitarre" ? -1 : 1;
  return { x: BACK_TO_BACK_AT[0] + side * BACK_TO_BACK_GAP, z: BACK_TO_BACK_AT[1], turn: side * BACK_TO_BACK_TURN };
}

/**
 * Gemeinsames Mikrofon von Gitarrist und Bassist: Ständer (x, z in m; vorn auf dem Podest, vor dem Schlagzeug), so
 * hoch der Korb (m über dem Podest), so weit (m) stehen beide links und rechts davon, so weit (rad) drehen sie sich zu
 * ihm hin, so weit (rad) beugen sie sich hinein, so viele Schläge brauchen sie für den Weg
 */
export const SHARED_MIC_AT: readonly [number, number] = [0.35, -1.42];

export const SHARED_MIC_HEIGHT = 1.5;

const SHARED_MIC_GAP = 0.42;

const SHARED_MIC_TURN = 0.75;

export const SHARED_MIC_LEAN = 0.14;

const SHARED_MIC_WALK_BEATS = 2;

/**
 * Im Refrain treten Gitarrist und Bassist zusammen ans gemeinsame Mikrofon und singen mit (0..1: 0 am eigenen Platz,
 * 1 am Mikrofon): ab dem Beginn jedes Refrains, zurück zum Ende – nicht im Finale (dort kommen sie an die Podestkante,
 * `bandForwardAt`) und nicht in einem Refrain mit Solo. Zu kurze Refrains (unter zwei Takten am Mikrofon) lassen sie aus.
 */
export function sharedMicAt(c: Choreography, t: number): number {
  const fin = finaleBlock(c);
  const walk = SHARED_MIC_WALK_BEATS * c.beatMs;
  for (const b of blocksOf(c)) {
    if (t < b.startMs || t >= b.endMs) continue;
    if (b.section !== "chorus" || b.solo || (fin && fin.startMs === b.startMs)) return 0;
    if (b.endMs - b.startMs - 2 * walk < 2 * c.barMs) return 0;
    const ease = (x: number) => {
      const k = Math.max(0, Math.min(1, x));
      return k * k * (3 - 2 * k);
    };
    return Math.min(ease((t - b.startMs) / walk), ease((b.endMs - t) / walk));
  }
  return 0;
}

/** Hälse aneinander am Mikrofon: so weit heben beide den Hals (Anteil des Hochreckens), so lange (Schläge) */
export const NECK_BUMP = 0.45;

export const NECK_BUMP_BEATS = 1;

/**
 * Am gemeinsamen Mikrofon (`sharedMicAt`) stoßen Gitarrist und Bassist im Höhepunkt des Refrains kurz die Hälse ihrer
 * Instrumente aneinander – sie stehen einander zugewandt, beide heben den Hals (0..1, hin und zurück). Höhepunkt: der
 * erste geplante Höhepunkt (`climaxes`) in der Zeit am Mikrofon, sonst der Taktanfang in der Mitte des Refrains. Sonst 0.
 */
export function neckBumpAt(c: Choreography, t: number): number {
  if (sharedMicAt(c, t) < 0.999) return 0;
  const at = neckBumpStart(c, t);
  if (at === null) return 0;
  const u = (t - at) / (NECK_BUMP_BEATS * c.beatMs);
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/** Beginn des Hälse-Stoßes im Refrain um t (ms; `neckBumpAt`), null außerhalb eines Blocks */
function neckBumpStart(c: Choreography, t: number): number | null {
  const b = blocksOf(c).find((x) => t >= x.startMs && t < x.endMs);
  if (!b) return null;
  const walk = SHARED_MIC_WALK_BEATS * c.beatMs;
  const len = NECK_BUMP_BEATS * c.beatMs;
  const from = b.startMs + walk;
  const to = b.endMs - walk - len;
  const peak = c.climaxes?.find((k) => k.atMs >= from && k.atMs <= to)?.atMs;
  const mid = from + Math.round((b.endMs - b.startMs) / 2 / c.barMs) * c.barMs - walk;
  return peak ?? Math.min(Math.max(mid, from), to);
}

/** Nach dem Hälse-Stoß grinsen sich Gitarrist und Bassist an: so weit (rad) dreht sich der Kopf zum anderen, so weit
 * (rad) legt er ihn schief, so viele Schläge ab dem Ende des Stoßes */
export const NECK_GRIN_TURN = 0.45;

export const NECK_GRIN_TILT = 0.15;

export const NECK_GRIN_BEATS = 1.5;

/**
 * Gleich nach dem Hälse-Stoß (`neckBumpAt`) schauen sich Gitarrist und Bassist grinsend an: 0..1 (hin und zurück); nur,
 * solange sie am gemeinsamen Mikrofon stehen, sonst 0. Der Gitarrist dreht den Kopf weiter zum Bassisten (+, wie
 * `rotation.y`, der steht bei +x), der Bassist zu ihm zurück (−; `sharedMicSpot`).
 */
export function neckGrinAt(c: Choreography, t: number): number {
  if (sharedMicAt(c, t) < 0.999) return 0;
  const at = neckBumpStart(c, t);
  if (at === null || neckBumpAt(c, at + (NECK_BUMP_BEATS * c.beatMs) / 2) < 0.999) return 0;
  const u = (t - at - NECK_BUMP_BEATS * c.beatMs) / (NECK_GRIN_BEATS * c.beatMs);
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/** Nach dem Grinsen spielen Gitarrist und Bassist einen Takt im Gleichschlag: so viele Takte, so weit (m) holt die
 * Anschlaghand dann aus (sonst 0,05) und hebt sich dabei so weit nach vorn, in diesem Anteil blenden sie ein und aus */
export const SYNC_STRUM_BARS = 1;

export const SYNC_STRUM_SWING = 0.12;

export const SYNC_STRUM_LIFT = 0.05;

const SYNC_STRUM_EDGE = 0.15;

/** Beginn des Gleichschlags zum Hälse-Stoß vor `t` (nur am gemeinsamen Mikrofon und nach echter Berührung); sonst null */
function syncStrumFrom(c: Choreography, t: number): number | null {
  if (sharedMicAt(c, t) < 0.999) return null;
  const at = neckBumpStart(c, t);
  if (at === null || neckBumpAt(c, at + (NECK_BUMP_BEATS * c.beatMs) / 2) < 0.999) return null;
  return at + (NECK_BUMP_BEATS + NECK_GRIN_BEATS) * c.beatMs;
}

/** Zum letzten Abschlag des Gleichschlags springen beide hoch: Luftzeit (Schläge) und Höhe (m) */
const SYNC_JUMP_BEATS = 0.6;

export const SYNC_JUMP_HEIGHT = 0.22;

/**
 * Sprung zum letzten Abschlag (`syncStrumAt`): Absprung auf dem letzten Schlag des Takts, Landung nach SYNC_JUMP_BEATS –
 * Höhe in m (Parabel), für beide gleich; sonst 0.
 */
export function syncJumpAt(c: Choreography, t: number): number {
  const from = syncStrumFrom(c, t);
  if (from === null) return 0;
  const u = (t - (from + SYNC_STRUM_BARS * c.barMs - c.beatMs)) / (SYNC_JUMP_BEATS * c.beatMs);
  return u > 0 && u < 1 ? 4 * SYNC_JUMP_HEIGHT * u * (1 - u) : 0;
}

/** Landung nach dem Sprung: beide stampfen auf (so tief in die Knie, m), das Podest bebt (Ausschlag m, Frequenz Hz) */
export const SYNC_STOMP_MS = 400;

export const SYNC_STOMP_DIP = 0.06;

export const SYNC_QUAKE = 0.02;

const SYNC_QUAKE_HZ = 14;

/** Aufstampfen nach dem Sprung (`syncJumpAt`): 0..1, bei der Landung voll, klingt über SYNC_STOMP_MS ab; sonst 0 */
export function syncStompAt(c: Choreography, t: number): number {
  const since = syncLandSince(c, t);
  return since === null ? 0 : (1 - since / SYNC_STOMP_MS) ** 2;
}

/** … das Podest bebt dabei kurz: Versatz nach oben/unten (m), zittert mit SYNC_QUAKE_HZ und klingt ab; sonst 0 */
export function syncQuakeAt(c: Choreography, t: number): number {
  const since = syncLandSince(c, t);
  if (since === null) return 0;
  return SYNC_QUAKE * (1 - since / SYNC_STOMP_MS) ** 2 * Math.sin((2 * Math.PI * SYNC_QUAKE_HZ * since) / 1000);
}

/** … die Becken des Schlagzeugs hüpfen dabei mit: so hoch (m), wie oft (Hüpfer in SYNC_STOMP_MS), Kippen dabei (rad) */
export const CYMBAL_HOP = 0.025;

const CYMBAL_HOPS = 3;

export const CYMBAL_HOP_TILT = 0.08;

/**
 * Becken beim Aufstampfen (`syncStompAt`): Höhe über der Ruhelage (m, nie darunter – sie springen vom Ständer ab und
 * fallen zurück), jedes Becken (`i`) etwas versetzt, klingt ab; sonst 0.
 */
export function cymbalHopAt(c: Choreography, t: number, i: number): number {
  const since = syncLandSince(c, t - 25 * i);
  if (since === null) return 0;
  const u = since / SYNC_STOMP_MS;
  return CYMBAL_HOP * (1 - u) ** 2 * Math.abs(Math.sin(Math.PI * CYMBAL_HOPS * u));
}

/** ms seit der Landung nach dem Sprung, solange sie weniger als `window` ms zurückliegt; sonst null */
export function syncLandSince(c: Choreography, t: number, window = SYNC_STOMP_MS): number | null {
  // die Landung kann schon hinter dem gemeinsamen Mikrofon liegen: den Gleichschlag rückwärts in kleinen Schritten suchen
  for (let back = 0; back <= window + c.beatMs; back += 200) {
    const from = syncStrumFrom(c, t - back);
    if (from === null) continue;
    const since = t - (from + SYNC_STRUM_BARS * c.barMs - c.beatMs + SYNC_JUMP_BEATS * c.beatMs);
    return since >= 0 && since < window ? since : null;
  }
  return null;
}

/**
 * Nach dem Grinsen (`neckGrinAt`) schlagen Gitarrist und Bassist einen Takt lang im Gleichschlag an: beide dieselbe
 * große Abschlagbewegung auf jeden Schlag – 0..1 (wie stark die gemeinsame Bewegung die normale ersetzt); nur am
 * gemeinsamen Mikrofon, sonst 0.
 */
export function syncStrumAt(c: Choreography, t: number): number {
  const from = syncStrumFrom(c, t);
  if (from === null) return 0;
  const u = (t - from) / (SYNC_STRUM_BARS * c.barMs);
  if (u <= 0 || u >= 1) return 0;
  const k = Math.min(u, 1 - u) / SYNC_STRUM_EDGE;
  return k >= 1 ? 1 : k * k * (3 - 2 * k);
}

/**
 * Gleichschlag (`syncStrumAt`): Lage der Anschlaghand zur Schlagphase – `x` quer über die Saiten (−1..1, oben vor dem
 * Schlag, auf dem Schlag unten durch), `lift` 0..1 (vor dem Abschlag nach vorn ausgeholt). Für beide gleich.
 */
export function syncStrokeAt(beats: number): { x: number; lift: number } {
  const ph = beats - Math.floor(beats);
  // schnell durch die Saiten (erstes Fünftel), dann langsam zurück nach oben
  const x = ph < 0.2 ? Math.cos((Math.PI * ph) / 0.2) : -Math.cos((Math.PI * (ph - 0.2)) / 0.8);
  return { x, lift: ph < 0.2 ? 0 : Math.sin((Math.PI * (ph - 0.2)) / 0.8) };
}

/** … und wippen dabei beide im selben Takt in den Knien (m, am tiefsten, wenn der Abschlag unten durch ist) */
export const SYNC_KNEE_DIP = 0.035;

/** Kniewippen zum Gleichschlag: 0..1 zur Schlagphase, am tiefsten am Ende des Abschlags (`syncStrokeAt`), für beide gleich */
export function syncKneeAt(beats: number): number {
  const ph = beats - Math.floor(beats);
  return 0.5 + 0.5 * Math.cos(2 * Math.PI * (ph - 0.2));
}

/** Jubel des Publikums zum Hälse-Stoß: so viele Schläge ab der Berührung, in diesem Anteil davon ganz oben */
export const NECK_CHEER_BEATS = 2;

const NECK_CHEER_RISE = 0.15;

/**
 * Berühren sich die Hälse (Mitte von `neckBumpAt`), jubelt das Publikum kurz auf: 0..1, rasch oben, dann über
 * NECK_CHEER_BEATS abklingend; sonst 0.
 */
export function neckCheerAt(c: Choreography, t: number): number {
  const at = neckBumpStart(c, t);
  if (at === null) return 0;
  const touch = at + (NECK_BUMP_BEATS * c.beatMs) / 2;
  if (neckBumpAt(c, touch) < 0.999) return 0;
  const u = (t - touch) / (NECK_CHEER_BEATS * c.beatMs);
  if (u <= 0 || u >= 1) return 0;
  return Math.min(1, u / NECK_CHEER_RISE) * (1 - Math.max(0, (u - NECK_CHEER_RISE) / (1 - NECK_CHEER_RISE))) ** 2;
}

/** Lichtblitz zum Hälse-Stoß: so viel heller leuchtet die Kante des Bandpodests auf, so deckend der Lichthof über dem
 * Mikrofon (kurz, spitzer als der Stoß selbst: Potenz NECK_FLASH_SHARP) */
export const NECK_FLASH_EDGE = 2.5;

export const NECK_FLASH_HALO = 0.55;

const NECK_FLASH_SHARP = 3;

/**
 * Zum Hälse-Stoß (`neckBumpAt`) blitzt das Licht über dem Bandpodest kurz auf: 0..1, am hellsten, wenn die Hälse sich
 * berühren; sonst 0.
 */
export function neckFlashAt(c: Choreography, t: number): number {
  return neckBumpAt(c, t) ** NECK_FLASH_SHARP;
}

/** Platz und Drehung am gemeinsamen Mikrofon: der Gitarrist links davon, der Bassist rechts, beide ihm zugewandt */
export function sharedMicSpot(role: "gitarre" | "bass"): { x: number; z: number; turn: number } {
  const side = role === "gitarre" ? -1 : 1;
  return { x: SHARED_MIC_AT[0] + side * SHARED_MIC_GAP, z: SHARED_MIC_AT[1] - 0.12, turn: -side * SHARED_MIC_TURN };
}
