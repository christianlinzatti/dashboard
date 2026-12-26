import type { Choreography } from "@/lib/dance/typen";
import { syncLandSince, SYNC_STOMP_MS } from "@/lib/stage/musiker/zusammenspiel";
import { CRASH_SHIVER_HZ } from "@/lib/stage/musiker/schlussakkord";
import { nodShape } from "@/lib/stage/musiker/raster";

/**
 * Nach der Landung von Gitarre und Bass wackeln die Becken: der Schlagzeuger hält das Crash fest, schüttelt die Hand aus,
 * probiert es noch einmal und gibt dem Bassisten sein Okay.
 */

/** … danach hält der Schlagzeuger das Crash-Becken so viele Schläge mit der Hand fest */
export const CRASH_GRAB_BEATS = 1;

/** Hält der Schlagzeuger gerade das Crash-Becken fest (direkt nach dem Hüpfen der Becken, `cymbalHopAt`)? */
export function crashGrabAt(c: Choreography, t: number): boolean {
  const since = syncLandSince(c, t, SYNC_STOMP_MS + CRASH_GRAB_BEATS * c.beatMs);
  return since !== null && since >= SYNC_STOMP_MS;
}

/** … und schüttelt die Hand danach aus: so viele Schläge, so schnell (Hz), so weit hin und her (m), Lage neben dem Crash (m) */
export const HAND_SHAKE_BEATS = 1;

const HAND_SHAKE_HZ = 9;

export const HAND_SHAKE_AMP = 0.05;

export const HAND_SHAKE_OUT: readonly [number, number, number] = [0.12, -0.25, -0.2];

/** Ausschütteln nach dem Festhalten (`crashGrabAt`): Auslenkung −1..1 (schnell hin und her, klingt ab); sonst null */
export function crashShakeAt(c: Choreography, t: number): number | null {
  const from = SYNC_STOMP_MS + CRASH_GRAB_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + HAND_SHAKE_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (HAND_SHAKE_BEATS * c.beatMs);
  return (1 - u) * Math.sin((2 * Math.PI * HAND_SHAKE_HZ * (since - from)) / 1000);
}

/** … und verzieht dabei kurz das Gesicht: so weit kneift er die Augen höchstens zu, nach diesem Anteil des Ausschüttelns */
export const HAND_SHAKE_GRIMACE = 0.7;

const HAND_SHAKE_GRIMACE_RISE = 0.15;

/** Verzogenes Gesicht beim Ausschütteln (`crashShakeAt`): 0..1 – schnell da, klingt mit dem Schütteln ab */
export function crashGrimaceAt(c: Choreography, t: number): number {
  const from = SYNC_STOMP_MS + CRASH_GRAB_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + HAND_SHAKE_BEATS * c.beatMs);
  if (since === null || since < from) return 0;
  const u = (since - from) / (HAND_SHAKE_BEATS * c.beatMs);
  return Math.min(1, u / HAND_SHAKE_GRIMACE_RISE) * (1 - u);
}

/** … und pustet sich danach auf die Finger: so viele Schläge lang, so oft pustet er (die Hand zuckt jedes Mal zum Mund) */
export const HAND_BLOW_BEATS = 1.5;

const HAND_BLOW_PUFFS = 2;

/**
 * Hand vor dem Mund, von der linken Schulter aus (Figur, +z zum Publikum): x als Anteil der Schulter-x (Mitte = 0),
 * y und z in m darüber bzw. davor; bei jedem Pusten HAND_BLOW_PUFF m näher heran
 */
export const HAND_BLOW_MOUTH: readonly [number, number, number] = [0.1, 0.22, 0.16];

export const HAND_BLOW_PUFF = 0.04;

/**
 * Auf die Finger pusten nach dem Ausschütteln (`crashShakeAt`): `amount` 0..1 (Hand zum Mund, dort, zurück) und `puff`
 * 0..1 (HAND_BLOW_PUFFS-mal kurz näher zum Mund); sonst null.
 */
export function crashBlowAt(c: Choreography, t: number): { amount: number; puff: number } | null {
  const from = SYNC_STOMP_MS + (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + HAND_BLOW_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (HAND_BLOW_BEATS * c.beatMs);
  const amount = u < 0.25 ? Math.sin((Math.PI / 2) * (u / 0.25)) : u > 0.75 ? Math.sin((Math.PI / 2) * ((1 - u) / 0.25)) : 1;
  const w = (u - 0.25) / 0.5;
  return { amount, puff: w > 0 && w < 1 ? Math.abs(Math.sin(Math.PI * HAND_BLOW_PUFFS * w)) : 0 };
}

/** … und nimmt danach den Stock wieder richtig in die Hand: so viele Schläge, so weit kippt der Stock dabei hoch (lift) */
export const HAND_REGRIP_BEATS = 0.75;

export const HAND_REGRIP_LIFT = 0.6;

/** Nachgreifen nach dem Pusten (`crashBlowAt`): 0..1 (von der Ruhe am Becken zurück ins Spiel); sonst null */
export function crashRegripAt(c: Choreography, t: number): number | null {
  const from = SYNC_STOMP_MS + (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS + HAND_BLOW_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + HAND_REGRIP_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  return (since - from) / (HAND_REGRIP_BEATS * c.beatMs);
}

/** … und wirbelt ihn danach einmal zur Probe: so viele Schläge, so viele Umdrehungen, so lange hebt die Hand an */
export const PROBE_TWIRL_BEATS = 1;

export const PROBE_TWIRL_TURNS = 1;

const PROBE_TWIRL_RAMP = 0.25;

/**
 * Probewirbel nach dem Nachgreifen (`crashRegripAt`): der linke Stock dreht sich PROBE_TWIRL_TURNS-mal in der Hand
 * (wie `stickTwirlAt`): `angle` Drehung (rad), `amount` 0..1 wie weit die Hand gehoben ist; sonst null.
 */
export function crashTwirlAt(c: Choreography, t: number): { angle: number; amount: number } | null {
  const from = SYNC_STOMP_MS + (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS + HAND_BLOW_BEATS + HAND_REGRIP_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + PROBE_TWIRL_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (PROBE_TWIRL_BEATS * c.beatMs);
  const amount = Math.min(1, u / PROBE_TWIRL_RAMP, (1 - u) / PROBE_TWIRL_RAMP);
  return { angle: u * PROBE_TWIRL_TURNS * 2 * Math.PI, amount };
}

/** … und nickt sich danach selbst zufrieden zu: so viele Schläge, so oft, so weit legt er den Kopf dabei schief (rad) */
export const PROBE_NOD_BEATS = 1;

export const PROBE_NOD_TIMES = 2;

export const PROBE_NOD_TILT = 0.12;

/**
 * Zufriedenes Nicken nach dem Probewirbel (`crashTwirlAt`): `nod` 0..1 (PROBE_NOD_TIMES kleine Nicker, der zweite
 * etwas schwächer), `tilt` 0..1 (Kopf leicht schief, hin und zurück); sonst null.
 */
export function crashNodAt(c: Choreography, t: number): { nod: number; tilt: number } | null {
  const from =
    SYNC_STOMP_MS + (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS + HAND_BLOW_BEATS + HAND_REGRIP_BEATS + PROBE_TWIRL_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + PROBE_NOD_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (PROBE_NOD_BEATS * c.beatMs);
  const n = Math.min(PROBE_NOD_TIMES - 1, Math.floor(u * PROBE_NOD_TIMES));
  const nod = Math.sin(Math.PI * (u * PROBE_NOD_TIMES - n)) * (1 - 0.35 * n);
  return { nod, tilt: Math.sin(Math.PI * u) };
}

/**
 * … und schaut danach kurz zum Crash-Becken, ob es wieder ruhig hängt: so viele Schläge, so weit dreht er den Kopf zur
 * Seite des Beckens (rad, links = negativ wie `rotation.y`, Becken bei KIT.crash) und neigt ihn hinunter (rad), in
 * diesem Anteil hin und zurück (dazwischen hält er den Blick)
 */
export const CRASH_CHECK_BEATS = 1;

export const CRASH_CHECK_TURN = 0.7;

export const CRASH_CHECK_DIP = 0.25;

const CRASH_CHECK_EASE = 0.3;

/** Blick zum Crash-Becken nach dem zufriedenen Nicken (`crashNodAt`): 0..1 (hin, halten, zurück); sonst null */
export function crashCheckAt(c: Choreography, t: number): number | null {
  const from =
    SYNC_STOMP_MS +
    (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS + HAND_BLOW_BEATS + HAND_REGRIP_BEATS + PROBE_TWIRL_BEATS + PROBE_NOD_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + CRASH_CHECK_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (CRASH_CHECK_BEATS * c.beatMs);
  const k = Math.min(1, u / CRASH_CHECK_EASE, (1 - u) / CRASH_CHECK_EASE);
  return k * k * (3 - 2 * k);
}

/** … und tippt es danach noch einmal sacht mit dem linken Stock an: so viele Schläge (hin, Tipp in der Mitte, zurück),
 * so hoch (Anteil wie `lift`) holt der Stock dabei höchstens aus */
export const CRASH_TAP_BEATS = 1;

export const CRASH_TAP_LIFT = 0.35;

/** … das Becken zittert danach leise (wie `crashShiverAt`, Anteil von CRASH_SHIVER_ANGLE) und klingt so schnell ab (ms) */
export const CRASH_TAP_RING = 0.6;

const CRASH_TAP_DECAY_MS = 140;

function crashTapFrom(c: Choreography): number {
  return (
    SYNC_STOMP_MS +
    (CRASH_GRAB_BEATS +
      HAND_SHAKE_BEATS +
      HAND_BLOW_BEATS +
      HAND_REGRIP_BEATS +
      PROBE_TWIRL_BEATS +
      PROBE_NOD_BEATS +
      CRASH_CHECK_BEATS) *
      c.beatMs
  );
}

/** Antippen nach dem Blick zum Becken (`crashCheckAt`): 0..1 (Stock am Becken bei 0,5); sonst null */
export function crashTapAt(c: Choreography, t: number): number | null {
  const from = crashTapFrom(c);
  const since = syncLandSince(c, t, from + CRASH_TAP_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  return (since - from) / (CRASH_TAP_BEATS * c.beatMs);
}

/** … das angetippte Becken zittert leise nach: Auslenkung −1..1 (Anteil von CRASH_SHIVER_ANGLE), klingt ab; sonst 0 */
export function crashTapRingAt(c: Choreography, t: number): number {
  const touch = crashTapFrom(c) + 0.5 * CRASH_TAP_BEATS * c.beatMs;
  const since = syncLandSince(c, t, touch + 6 * CRASH_TAP_DECAY_MS);
  if (since === null || since < touch) return 0;
  const dt = since - touch;
  return CRASH_TAP_RING * Math.exp(-dt / CRASH_TAP_DECAY_MS) * Math.sin((2 * Math.PI * CRASH_SHIVER_HZ * dt) / 1000);
}

/** … und schaut danach kurz auf den Stock in der linken Hand, als prüfe er ihn: so viele Schläge, Kopf so weit zur
 * linken Hand gedreht und hinunter geneigt (rad), der Stock dabei so weit hochgekippt (Anteil wie `lift`) */
export const STICK_LOOK_BEATS = 1;

export const STICK_LOOK_TURN = 0.4;

export const STICK_LOOK_DIP = 0.4;

export const STICK_LOOK_LIFT = 0.8;

/** Blick auf den Stock nach dem Antippen (`crashTapAt`): 0..1 (hin, halten, zurück); sonst null */
export function stickLookAt(c: Choreography, t: number): number | null {
  const from = crashTapFrom(c) + CRASH_TAP_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + STICK_LOOK_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (STICK_LOOK_BEATS * c.beatMs);
  const k = Math.min(1, u / CRASH_CHECK_EASE, (1 - u) / CRASH_CHECK_EASE);
  return k * k * (3 - 2 * k);
}

/** … und nickt danach dem Bassisten zu (der steht am gemeinsamen Mikrofon direkt vor ihm): alles in Ordnung – so viele
 * Schläge; der Bassist nickt so viel (Anteil des Nickens) später zurück, mit einem Blick über die Schulter nach hinten */
export const OK_NOD_BEATS = 1;

export const OK_NOD_BACK_DELAY = 0.4;

function okNodFrom(c: Choreography): number {
  return crashTapFrom(c) + (CRASH_TAP_BEATS + STICK_LOOK_BEATS) * c.beatMs;
}

/**
 * Nicken nach dem Blick auf den Stock (`stickLookAt`): der Schlagzeuger nickt dem Bassisten geradeaus zu (`look` 0,
 * `nod` 0..1 wie `drummerNodAt`); sonst null.
 */
export function okNodAt(c: Choreography, t: number): { look: number; nod: number } | null {
  const from = okNodFrom(c);
  const since = syncLandSince(c, t, from + OK_NOD_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  return nodShape((since - from) / (OK_NOD_BEATS * c.beatMs), 0);
}

/**
 * … der Bassist nickt zurück: am gemeinsamen Mikrofon steht er dem Gitarristen zugewandt mit dem Rücken zum
 * Schlagzeug – Blick über die rechte Schulter nach hinten (`look` −1 wie `rotation.y`) und ein kleines Nicken; sonst null.
 */
export function okNodBackAt(c: Choreography, t: number): { look: number; nod: number } | null {
  const len = OK_NOD_BEATS * c.beatMs;
  const from = okNodFrom(c) + OK_NOD_BACK_DELAY * len;
  const since = syncLandSince(c, t, from + len);
  if (since === null || since < from) return null;
  return nodShape((since - from) / len, -1);
}

/** … und zwinkert ihm zu, während der Bassist zurücknickt (der Schlagzeuger schaut dabei zur Kamera – der Bassist nicht):
 * ab so vielen Schlägen nach Beginn seines Nickens, so lange, in diesem Anteil zu und wieder auf */
const OK_WINK_FROM = 0.8;

const OK_WINK_BEATS = 0.6;

const OK_WINK_EASE = 0.25;

/** Zwinkern des Schlagzeugers zum zurücknickenden Bassisten (`okNodBackAt`): 0..1 (ein Auge zu); sonst 0 */
export function okWinkAt(c: Choreography, t: number): number {
  const from = okNodFrom(c) + OK_WINK_FROM * c.beatMs;
  const since = syncLandSince(c, t, from + OK_WINK_BEATS * c.beatMs);
  if (since === null || since < from) return 0;
  const u = (since - from) / (OK_WINK_BEATS * c.beatMs);
  return Math.max(0, Math.min(1, u / OK_WINK_EASE, (1 - u) / OK_WINK_EASE));
}

/** … und der Bassist grinst dabei zurück: ab so vielen Schlägen nach Beginn des Nickens des Schlagzeugers (mitten im
 * Zwinkern), so lange (Schläge), Blick über die Schulter dabei mindestens (Anteil von NOD_BACK_TURN) */
const OK_GRIN_FROM = 1;

const OK_GRIN_BEATS = 0.8;

export const OK_GRIN_LOOK = 0.6;

/**
 * Zum Zwinkern (`okWinkAt`) grinst der Bassist dem Schlagzeuger zurück: Kopf schief gelegt wie nach dem Hälse-Stoß
 * (`neckGrinAt`) und noch über die Schulter, auch wenn er schon zu seinem Platz zurückgeht – 0..1 (hin und zurück); sonst 0.
 */
export function okGrinBackAt(c: Choreography, t: number): number {
  const from = okNodFrom(c) + OK_GRIN_FROM * c.beatMs;
  const len = OK_GRIN_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + len);
  if (since === null || since < from) return 0;
  return Math.sin((Math.PI * (since - from)) / len);
}

/** … und grüßt den Bassisten danach mit dem Stock: so viele Schläge; Hand an der Stirn (Figur-Raum ab der Schulter:
 * Anteil der Schulterbreite, m hoch, m vor), Spitze nach oben außen (m), und so weit (m) schnippt sie zum Ende nach vorn */
const STICK_SALUTE_BEATS = 1.2;

export const STICK_SALUTE_HAND: readonly [number, number, number] = [0.35, 0.3, 0.14];

export const STICK_SALUTE_TIP: readonly [number, number, number] = [0.18, 0.36, 0.04];

export const STICK_SALUTE_FLICK = 0.22;

/**
 * Nach dem Zwinkern (`okWinkAt`) tippt der Schlagzeuger mit dem linken Stock kurz an die Stirn, ein Gruß an den Bassisten:
 * `amount` 0..1 (Hand hin, halten, zurück), `flick` 0..1 (zum Ende schnippt der Stock nach vorn weg); sonst null.
 */
export function stickSaluteAt(c: Choreography, t: number): { amount: number; flick: number } | null {
  const from = okNodFrom(c) + (OK_WINK_FROM + OK_WINK_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + STICK_SALUTE_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (STICK_SALUTE_BEATS * c.beatMs);
  const k = Math.max(0, Math.min(1, u / 0.3, (1 - u) / 0.3));
  const w = (u - 0.5) / 0.35;
  return { amount: k * k * (3 - 2 * k), flick: w > 0 && w < 1 ? Math.sin(Math.PI * w) : 0 };
}

/** … und der Bassist antwortet auf den Gruß: so viele Schläge nach Beginn des Stock-Grußes (wenn der Stock nach vorn
 * schnippt) hebt er auf dem Rückweg kurz den Hals seines Basses (wie `neckLiftAt`), so lange (Schläge) */
const OK_NECK_FROM = 0.6;

const OK_NECK_BEATS = 1;

/** Gruß des Bassisten mit dem Hals des Basses als Antwort auf den Stock-Gruß (`stickSaluteAt`): 0..1 (hoch und wieder
 * runter); sonst 0 */
export function okNeckLiftAt(c: Choreography, t: number): number {
  const from = okNodFrom(c) + (OK_WINK_FROM + OK_WINK_BEATS + OK_NECK_FROM * STICK_SALUTE_BEATS) * c.beatMs;
  const len = OK_NECK_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + len);
  if (since === null || since < from) return 0;
  return Math.sin((Math.PI * (since - from)) / len);
}
