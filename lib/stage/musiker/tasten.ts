import type { Choreography } from "@/lib/dance/typen";
import { grid, pulse } from "@/lib/stage/musiker/raster";
import { countdownAt } from "@/lib/dance/pauses";
import { cutHand } from "@/lib/stage/uebergabe";
import { taktVon } from "@/lib/dance/zeit";
import { bandSaluteWindow } from "@/lib/dance/gestures";

/**
 * Keyboard und DJ-Pult: Plattenteller, Akkorde, Finale, Glitzer und der Deckel des Keyboards.
 */

/** Plattenteller: 33⅓ Umdrehungen pro Minute (Winkel in Rad) */
export const deckAngle = (t: number) => ((t / 1000) * (33.333 / 60) * 2 * Math.PI) % (2 * Math.PI);

/** DJ: im Refrain und bei hoher Energie wird gescratcht – Hand vor und zurück im Achteltakt (-1..1), sonst ruhig */
export function scratchAt(c: Choreography, t: number, anchorMs: number | null = null): number {
  const { phrase, beats } = grid(c, t, anchorMs);
  // Cut in den nächsten Song: doppelt so schnell, dann ein langer Zug
  const cut = cutHand(c, t, beats);
  if (cut !== null) return cut;
  if (!phrase || (phrase.section !== "chorus" && phrase.energy < 3)) return 0;
  return Math.sin(beats * Math.PI * 2);
}

/** Keyboard: Akkord je Takt (welche von vier Tastengruppen gedrückt sind) und Anschlag auf jedem Schlag */
export function keysAt(c: Choreography, t: number, anchorMs: number | null = null): { zones: boolean[]; press: number } {
  const { since, phrase, beats, beatInBar } = grid(c, t, anchorMs);
  const takt = taktVon(c);
  const bar = Math.floor(beats / takt);
  const root = ((bar % 4) + 4) % 4;
  // Walzer: der Basston auf der Eins, der Akkord auf Zwei und Drei
  const zones = [0, 1, 2, 3].map((z) =>
    takt === 3 ? (beatInBar === 0 ? z === root : z !== root) : z === root || z === (root + 2) % 4,
  );
  const press = phrase && phrase.energy > 0 ? pulse(since, 220) : pulse(since, 400) * 0.4;
  return { zones, press };
}

/**
 * DJ im Countdown eines bekannten Breaks: er hebt die Hand vom Plattenteller und zählt „3, 2, 1“ mit – auf jede Zahl
 * stößt sie höher in die Luft (`level` 0, ½, 1; `punch` 1 auf dem Schlag, klingt ab) und liegt auf der „Eins“ des
 * Einsatzes wieder auf der Platte. `amount` 0..1 = wie weit die Hand oben ist, `count` = die Zahl, die sie mit den
 * Fingern zeigt (`countFingers`).
 */
export function djCountAt(
  c: Pick<Choreography, "knownPauses" | "beatMs">,
  t: number,
): { amount: number; level: number; punch: number; count: 1 | 2 | 3 } | null {
  const count = countdownAt(c.knownPauses, t, c.beatMs);
  if (!count) return null;
  const left = count.count - count.phase; // Schläge bis zum Einsatz (3..0)
  const amount = Math.min(1, (3 - left) / 0.15, left / 0.2);
  return {
    amount: Math.max(0, amount),
    level: (3 - count.count) / 2,
    punch: Math.exp(-count.phase / 0.25),
    count: count.count,
  };
}

/** Glitzer des Keyboarders: so viele Flitter, so viele Schläge nach Beginn des Abschiedsgrußes geworfen */
export const GLITTER_COUNT = 48;

export const GLITTER_AFTER_BEATS = 1;

/** Bremsweg (s) der Luft: so schnell verliert ein Flitter seinen Schwung; danach sinkt er so schnell (m/s) */
const GLITTER_DRAG_S = 0.35;

const GLITTER_FALL = 0.45;

/**
 * Zum Schlussakkord wirft der Keyboarder eine Handvoll Glitzer in die Luft: einen Schlag nach Beginn des
 * Abschiedsgrußes (`bandSaluteWindow`; die Hand ist dann über dem Kopf, `glitterHandAt`). ms seit dem Wurf, bis zum
 * Songende; sonst null.
 */
export function glitterThrowAt(c: Choreography, t: number, joins: boolean): number | null {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return null;
  const since = t - win[0] - GLITTER_AFTER_BEATS * c.beatMs;
  return since < 0 ? null : since;
}

/**
 * Wurfhand des Keyboarders (0..1 = wie weit über dem Kopf): holt im ersten Schlag des Grußes aus, ist zum Wurf oben
 * und sinkt im nächsten Schlag zurück auf die Tasten
 */
export function glitterHandAt(c: Choreography, t: number, joins: boolean): number {
  const win = bandSaluteWindow(c, joins);
  if (!win) return 0;
  const at = win[0] + GLITTER_AFTER_BEATS * c.beatMs;
  const u = t < at ? (t - win[0]) / (at - win[0]) : 1 - (t - at) / c.beatMs;
  if (u <= 0) return 0;
  const k = Math.min(1, u);
  return k * k * (3 - 2 * k);
}

/** fester Zufall je Flitter (0..1) */
const glitterRand = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Ein Flitter `i` `sinceMs` nach dem Wurf, relativ zur Wurfhand (m, Welt): fliegt nach oben, zur Seite und etwas zum
 * Publikum auseinander, wird von der Luft gebremst und sinkt dann langsam (taumelnd) zu Boden. `sparkle` 0..1 =
 * wie hell er gerade glitzert (dreht sich: blitzt kurz auf).
 */
export function glitterFlake(i: number, sinceMs: number): { x: number; y: number; z: number; sparkle: number } {
  const s = Math.max(0, sinceMs) / 1000;
  const a = (glitterRand(i, 1) - 0.5) * 1.8; // seitlicher Winkel (rad) um die Senkrechte
  const speed = 1.6 + 1.0 * glitterRand(i, 2);
  const vx = Math.sin(a) * speed * 0.7;
  const vy = Math.cos(a) * speed;
  const vz = (0.2 + 0.6 * glitterRand(i, 3)) * speed * 0.5;
  const coast = GLITTER_DRAG_S * (1 - Math.exp(-s / GLITTER_DRAG_S));
  const fall = GLITTER_FALL * (0.7 + 0.6 * glitterRand(i, 4)) * Math.max(0, s - GLITTER_DRAG_S);
  const wobble = 0.08 * Math.sin(s * (3 + 3 * glitterRand(i, 5)) + 6.3 * glitterRand(i, 6));
  const spin = Math.sin(s * (9 + 8 * glitterRand(i, 7)) + 6.3 * glitterRand(i, 8));
  return { x: vx * coast + wobble, y: vy * coast - fall, z: vz * coast, sparkle: 0.35 + 0.65 * spin * spin };
}

/** DJ zum Schlussakkord: so viele Schläge des Abschiedsgrußes beide Arme oben, so weit (rad) dreht er den Regler zu */
export const DJ_ARMS_BEATS = 2;

export const DJ_KNOB_TURN = 2.4;

/** Lage des Reglers (m, vom DJ aus: rechts vor ihm auf dem Mischpult, über dem Podest) */
export const DJ_KNOB: readonly [number, number, number] = [0.08, 1.12, 0.56];

/**
 * DJ zum Schlussakkord (im Abschiedsgruß der Band, `bandSaluteWindow`): reißt beide Arme hoch (in einem halben Schlag,
 * `arms` 0..1), legt nach zwei Schlägen die rechte Hand an den Regler am Mischpult (`reach` 0..1) und dreht ihn bis
 * zum Ende des Grußes zu (`turn` 0..1, weich) – der letzte Ton klingt aus, die Front des Pults verlischt. Der Regler
 * bleibt bis zum Songende zu. Außerhalb: alles 0.
 */
export function djFinaleAt(c: Choreography, t: number, joins: boolean): { arms: number; reach: number; turn: number } {
  const none = { arms: 0, reach: 0, turn: 0 };
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t <= win[0] || t >= c.durationMs) return none;
  const [from, to] = win;
  const b = c.beatMs;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const down = from + DJ_ARMS_BEATS * b;
  const arms = t < down ? ease((t - from) / (0.5 * b)) : 1 - ease((t - down) / (0.5 * b));
  const reach = t < to ? ease((t - down) / (0.5 * b)) : 1 - ease((t - to) / (0.5 * b));
  const turn = ease((t - down - 0.5 * b) / (to - down - 0.5 * b));
  return { arms, reach, turn };
}

/**
 * DJ setzt zum Schluss die Kopfhörer ab (in den zwei Schlägen vor dem Abschiedsgruß, `bandSaluteWindow`): beide Hände
 * an die Ohrmuscheln (`hands` 0..1), heben sie vom Kopf und legen sie um den Hals (`lift` 0 = auf dem Kopf, 1 = um den
 * Hals), Hände zurück. Bis zum Songende bleiben sie um den Hals; sonst beides 0.
 */
export function djPhonesAt(c: Choreography, t: number, joins: boolean): { hands: number; lift: number } {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return { hands: 0, lift: 0 };
  const b = c.beatMs;
  const start = win[0] - 2 * b;
  if (t <= start) return { hands: 0, lift: 0 };
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const hands = t < win[0] - 0.5 * b ? ease((t - start) / (0.5 * b)) : 1 - ease((t - (win[0] - 0.5 * b)) / (0.5 * b));
  return { hands, lift: ease((t - start - 0.5 * b) / b) };
}

/**
 * Weg der Kopfhörer vom Kopf zum Hals, in Kopfradien (`lift` 0..1): erst ein Stück hoch (vom Kopf heben), dann hinunter
 * und etwas nach vorn; der Bügel kippt dabei nach hinten (`tilt` rad), damit er um den Nacken liegt
 */
export function phonesPath(lift: number): { up: number; forward: number; tilt: number } {
  const u = Math.max(0, Math.min(1, lift));
  return { up: 0.6 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 1.0 * u * u, forward: 0.5 * u, tilt: (Math.PI / 2) * u };
}

/** Deckel des Keyboards: so weit (rad) steht er offen nach hinten (aufrecht, leicht zurückgelehnt), so lang ist er (m) */
export const LID_OPEN = -1.75;

export const LID_LENGTH = 0.36;

/** Scharnier des Deckels (Keyboard-Raum, m; das Keyboard steht 0,45 m vor dem Musiker): knapp über den Tasten, hinten */
export const LID_HINGE_Y = 0.962;

export const LID_HINGE_Z = 0.175;

/** Keyboard vor dem Musiker (m) */
export const KEYBOARD_AHEAD = 0.45;

/** Vordere Kante des Deckels (Avatar-Raum des Keyboarders, ohne x): dort greift die Hand beim Zuklappen */
export function lidEdge(close: number): { y: number; z: number } {
  const a = -lidAngle(close);
  return {
    y: LID_HINGE_Y + LID_LENGTH * Math.sin(a),
    z: KEYBOARD_AHEAD + LID_HINGE_Z - LID_LENGTH * Math.cos(a),
  };
}

/**
 * Keyboarder zum Schluss (nach dem Glitzer im Abschiedsgruß, `bandSaluteWindow`): greift mit der rechten Hand an die
 * Kante des offenen Deckels (`pull` 0..1), klappt ihn im dritten Schlag über die Tasten (`close` 0 = offen, 1 = zu) und
 * legt dann beide Hände flach darauf (`rest` 0..1). Deckel und Hände bleiben so bis zum Songende; sonst alles 0.
 */
export function keyboardLidAt(c: Choreography, t: number, joins: boolean): { close: number; pull: number; rest: number } {
  const none = { close: 0, pull: 0, rest: 0 };
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return none;
  const b = c.beatMs;
  const from = win[0] + 2 * b;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const rest = ease((t - from - b) / (0.3 * b));
  const pull = Math.min(ease((t - from + 0.3 * b) / (0.3 * b)), 1 - rest);
  return { close: ease((t - from) / b), pull, rest };
}

/** Tippen auf den Deckel: so hoch (m) hebt der Finger ab, so lange (Schläge) blitzt die Leuchtkante nach */
export const LID_TAP_LIFT = 0.08;

export const LID_TAP_FLASH_BEATS = 0.4;

/**
 * Wann der Keyboarder auf den geschlossenen Deckel tippt (Songzeit): zum letzten Ton (einen halben Schlag vor Songende) –
 * geht die Band in die Reihe (`joins`), kurz bevor er losgeht (Ende des Abschiedsgrußes, `bandSaluteWindow`)
 */
export function keyboardTapMs(c: Choreography, joins: boolean): number | null {
  if (!c.durationMs) return null;
  const win = joins ? bandSaluteWindow(c, true) : null;
  return win ? win[1] - 0.25 * c.beatMs : c.durationMs - 0.5 * c.beatMs;
}

/**
 * Der Keyboarder tippt mit einem Finger der rechten Hand auf den geschlossenen Deckel (`keyboardTapMs`): `lift` 0..1
 * (hebt im halben Schlag davor ab und kommt genau zum Tipp auf), danach blitzt die Leuchtkante auf (`flash` 1 → 0).
 * Nur wenn der Deckel dann zu ist (`keyboardLidAt`); sonst beides 0.
 */
export function keyboardTapAt(c: Choreography, t: number, joins: boolean): { lift: number; flash: number } {
  const none = { lift: 0, flash: 0 };
  const at = keyboardTapMs(c, joins);
  if (at === null || !c.durationMs || t >= c.durationMs || keyboardLidAt(c, t, joins).close < 1) return none;
  const b = c.beatMs;
  if (t < at) {
    const u = (t - (at - 0.5 * b)) / (0.5 * b);
    return u <= 0 ? none : { lift: Math.sin(Math.PI * u), flash: 0 };
  }
  return { lift: 0, flash: Math.max(0, 1 - (t - at) / (LID_TAP_FLASH_BEATS * b)) };
}

/** Deckelwinkel (rad um die Scharnierachse hinten am Keyboard): offen `LID_OPEN`, zu 0 */
export const lidAngle = (close: number) => LID_OPEN * (1 - close);
