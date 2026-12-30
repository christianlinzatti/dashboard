/**
 * Publikumsgeräusche aus dem Browser (WebAudio, ohne Audiodateien): Applaus am Songende (viele einzelne Klatscher
 * aus gefiltertem Rauschen, darunter ein Jubel-Rauschen und ein paar Pfiffe) und rhythmisches Zugabe-Klatschen.
 * Leise gemischt – Spotify bleibt die Hauptsache. Die Zeitpläne sind rein (testbar), das Abspielen dünn darüber.
 */

import type { CrowdStyle } from "@/lib/stage/band";
import type { NameCall, NameSyllable } from "@/lib/stage/name-calls";
import type { ThemeId } from "@/lib/show/auswahl";
import type { MicCheck } from "@/lib/stage/vorspann-show";
import { OPEN_AIR } from "@/lib/stage/weather";

/** Plätze der Klatscher im Stereobild (Anteil von CROWD_PAN): links, halb links, Mitte, halb rechts, rechts */
export const CLAP_SPOTS = [-1, -0.5, 0, 0.5, 1] as const;

/** Gesamtlautstärke (0..1) */
export const CROWD_VOLUME = 0.22;

export type Clap = { at: number; gain: number; freq: number };

/**
 * Applaus: Klatscher-Dichte schwillt an und klingt aus; deterministisch aus `seed`. `farewellAtS`: zum Abschied der
 * Band (s. `roarEnvelope`) klatschen noch einmal mehr und kräftiger, danach klingt es aus.
 */
export function applauseSchedule(durationS: number, seed = 1, farewellAtS?: number): Clap[] {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const out: Clap[] = [];
  for (let t = 0; t < durationS;) {
    const u = t / durationS;
    const flare = farewellAt(t, farewellAtS);
    const density = 18 + 60 * Math.sin(Math.PI * Math.min(1, u * 1.4)) * (1 - u * 0.6) + 45 * flare; // Klatscher pro Sekunde
    t += (0.5 + rnd()) / density;
    if (t >= durationS) break;
    const fade = Math.max(1 - Math.max(0, u - 0.7) / 0.3, 0.9 * flare);
    out.push({ at: t, gain: (0.35 + 0.65 * rnd()) * fade, freq: 1100 + rnd() * 1600 });
  }
  return out;
}

/** Aufflammen zum Abschied (0..1): in `FAREWELL_RISE_S` hoch, dann über gut eine Sekunde abklingend */
function farewellAt(t: number, farewellAtS?: number): number {
  if (farewellAtS === undefined || !(t > farewellAtS)) return 0;
  const since = t - farewellAtS;
  return since < FAREWELL_RISE_S ? since / FAREWELL_RISE_S : Math.exp(-(since - FAREWELL_RISE_S) / 1.2);
}

/** Klatsch-Tempo für ein Songtempo: verdoppelt oder halbiert in den Bereich, in dem eine Menge klatscht (90–150) */
export function clapBpm(bpm: number): number {
  if (!(bpm > 0)) return 120;
  let b = bpm;
  while (b < 90) b *= 2;
  while (b > 150) b /= 2;
  return b;
}

/**
 * Zugabe-Klatschen: alle im Takt des Songs (`bpm`, s. `clapBpm`), etwas unscharf, wird lauter. `offsetS`: erster
 * Klatscher (Sekunden bis zum nächsten Schlag des Songs).
 */
export function encoreSchedule(durationS: number, seed = 7, bpm = 120, offsetS = 0): Clap[] {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const out: Clap[] = [];
  const step = 60 / clapBpm(bpm);
  for (let beat = 0; offsetS + beat * step < durationS; beat++)
    for (let k = 0; k < 14; k++)
      out.push({
        at: offsetS + beat * step + rnd() * 0.04,
        gain: (0.3 + 0.5 * rnd()) * Math.min(1, 0.4 + beat / 12),
        freq: 1000 + rnd() * 1400,
      });
  return out;
}

/**
 * Bis wann (ms, `performance.now()`) die eigene Menge noch zu hören ist: so lange hört das Mikrofon nicht auf Applaus
 * im Raum (lib/live/raum-jubel.ts) – es hielte sie sonst für die Leute im Raum.
 */
let quietAt = 0;
export const crowdQuietAt = () => quietAt;
export function sounding(durationS: number, room?: ApplauseRoom) {
  if (typeof performance === "undefined") return;
  quietAt = Math.max(quietAt, performance.now() + (durationS + (room?.decayS ?? 0) + 0.3) * 1000);
}

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

/** Gemeinsamer Audio-Ausgang aller Publikumsgeräusche (null ohne WebAudio) */
export function crowdAudio(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ctx;
}

/** Applaus läuft von vorn nach hinten durch: die hintersten Reihen setzen so viel später ein (s) */
export const APPLAUSE_SWEEP_S = 0.6;

/**
 * Klatscher in der Tiefe der Menge (`depth` 0 = erste Reihe … 1 = ganz hinten): vorne lauter und heller, hinten leiser,
 * dumpfer und später – der Applaus setzt vorne ein und läuft nach hinten durch (wie auf der Bühne, s. gStart im Shader).
 */
export function clapDepth(depth: number): { gain: number; freq: number; delayS: number } {
  const d = Math.min(1, Math.max(0, depth));
  return { gain: 1 - 0.55 * d, freq: 1 - 0.35 * d, delayS: d * APPLAUSE_SWEEP_S };
}

/** Ein Ton der Menge: eigener Regler (zum Abbrechen) und Beginn auf der Uhr des Ausgangs */
export type Ausgang = { a: AudioContext; master: GainNode; t0: number };

/** Hall für viele kurze Rufe hintereinander: einmal je Raum gebaut, statt bei jedem Ruf neu gerechnet */
let hall: { key: string; eingang: GainNode } | null = null;

/** Ausgang ohne eigenen Ton, auf Wunsch mit dem Hall des Raums; `rauschen` für Hauch und Zischen */
export function crowdAusgang(volume: number, room?: ApplauseRoom): (Ausgang & { rauschen: AudioBuffer }) | undefined {
  const r = playClaps([], volume);
  if (!r || !noise) return;
  if (room) {
    const key = `${room.decayS}:${room.wet}`;
    if (hall?.key !== key) {
      const eingang = r.a.createGain();
      addRoom(r.a, eingang, room);
      hall = { key, eingang };
    }
    r.master.connect(hall.eingang);
  }
  return { ...r, rauschen: noise };
}

function playClaps(claps: Clap[], volume: number, { depth = false } = {}): Ausgang | undefined {
  const a = crowdAudio();
  if (!a || !noise) return;
  const master = a.createGain();
  master.gain.value = volume;
  master.connect(a.destination);
  const t0 = a.currentTime + 0.05;
  // die Klatscher stehen über die ganze Menge verteilt: ein paar Plätze im Stereobild, jeder Klatscher an einem davon
  const spots = claps.length ? CLAP_SPOTS.map((x) => panned(a, master, x * CROWD_PAN)) : [];
  for (const c of claps) {
    // Applaus: jeder Klatscher steht irgendwo in der Tiefe der Menge (Zugabe-Klatschen bleibt im Takt, ohne Versatz)
    const place = depth ? clapDepth(Math.random()) : { gain: 1, freq: 1, delayS: 0 };
    const src = a.createBufferSource();
    src.buffer = noise;
    const bp = a.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = c.freq * place.freq;
    bp.Q.value = 1.2;
    const g = a.createGain();
    const at = t0 + c.at + place.delayS;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(c.gain * place.gain, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
    src
      .connect(bp)
      .connect(g)
      .connect(spots[Math.floor(Math.random() * spots.length)] ?? master);
    src.start(at, Math.random() * 0.8, 0.08);
  }
  return { a, master, t0 };
}

/** Sekunden bis zum Jubel: drei Viertel des letzten Schlags vor Songende (`leftMs` = Rest des Songs in ms) */
export const cheerAtS = (leftMs: number, beatMs: number) => (leftMs - 0.75 * beatMs) / 1000;

/**
 * Klang des Applauses nach Publikum: bei Balladen leiser und wärmer (tieferes Rauschen, kaum Pfiffe), bei Rock lauter,
 * heller und mit mehr Pfiffen. `volume` und `roar` sind Faktoren, `tone` die Mitte des Jubel-Rauschens (Hz).
 */
type ApplauseFeel = { volume: number; roar: number; tone: number; whistles: number; shouts: number };

const APPLAUSE_FEEL: Record<NonNullable<CrowdStyle> | "neutral", ApplauseFeel> = {
  ballade: { volume: 0.75, roar: 0.6, tone: 650, whistles: 1, shouts: 1 },
  neutral: { volume: 1, roar: 1, tone: 900, whistles: 3, shouts: 0 },
  rock: { volume: 1.2, roar: 1.3, tone: 1150, whistles: 5, shouts: 1 },
  rap: { volume: 1.15, roar: 1.3, tone: 1000, whistles: 3, shouts: 3 },
  techno: { volume: 1, roar: 1.2, tone: 1100, whistles: 7, shouts: 2 },
};

/** Nach so vielen Songs ist das Publikum ganz warm (lautester Applaus, meiste Rufe) */
const WARM_AFTER_SONGS = 5;

/** Wie warm das Publikum ist (0..1): wächst mit jedem fertig gespielten Song des Abends */
export const eveningWarmth = (songsBefore: number) => Math.min(1, Math.max(0, songsBefore) / WARM_AFTER_SONGS);

/**
 * Klang des Applauses nach Publikum (`style`) und Abend (`warmth`, s. `eveningWarmth`): je weiter der Abend, desto
 * lauter (bis +30 %), voller (Jubel bis +25 %) und mit mehr Pfiffen (+2) und „Wuuh!“-Rufen (+3)
 */
export function applauseFeel(style: CrowdStyle | undefined, warmth = 0): ApplauseFeel {
  const f = APPLAUSE_FEEL[style ?? "neutral"];
  const w = Math.min(1, Math.max(0, warmth));
  if (w === 0) return f;
  return {
    ...f,
    volume: f.volume * (1 + 0.3 * w),
    roar: f.roar * (1 + 0.25 * w),
    whistles: f.whistles + Math.round(2 * w),
    shouts: f.shouts + Math.round(3 * w),
  };
}

/** Lautstärke des Jubel-Rauschens im Applaus; zum letzten Schlag schwillt es auf `ROAR_CHEER` an */
export const ROAR_BASE = 0.35;
export const ROAR_CHEER = 0.6;

/**
 * Hüllkurve des Jubel-Rauschens (Sekunden ab Einsatz → Lautstärke): schwillt an und ab. Mit `cheerAtS` (letzter
 * Schlag, die Reihe reißt die Hände hoch) brandet er dort kurz zum Jubel auf – wie das Publikum auf der Bühne.
 */
/**
 * Abschied: so viele Sekunden nach dem Jubel winkt die Band beim Abgehen noch einmal – der Applaus ist bis dahin auf
 * `FAREWELL_EBB` des Grundpegels abgeebbt und flammt in `FAREWELL_RISE_S` auf `ROAR_FAREWELL` auf
 */
export const FAREWELL_AFTER_S = 2.4;
const FAREWELL_EBB = 0.5;
export const FAREWELL_RISE_S = 0.4;
export const ROAR_FAREWELL = 0.45;
/** Applausdauer (s) mit Abschied: reicht über das Aufflammen hinaus, bis er ausklingt */
export const FAREWELL_APPLAUSE_S = 8.5;

export function roarEnvelope(durationS: number, cheerAtS?: number, roar = 1, farewellAtS?: number): Array<[number, number]> {
  if (roar !== 1) return roarEnvelope(durationS, cheerAtS, 1, farewellAtS).map(([s, v]) => [s, v * roar]);
  const peak = durationS * 0.25;
  const base = (s: number) => (s <= peak ? (ROAR_BASE * s) / peak : (ROAR_BASE * (durationS - s)) / (durationS - peak));
  if (cheerAtS === undefined || !(cheerAtS > 0.1) || cheerAtS > durationS - 1) {
    return [
      [0, 0],
      [peak, ROAR_BASE],
      [durationS, 0],
    ];
  }
  // kurz davor kaum lauter, dann in einer Viertelsekunde zum Jubel, danach über 1,5 s wieder auf den Applaus
  const pts: Array<[number, number]> = [[0, 0]];
  const before = cheerAtS - 0.1;
  const fall = Math.min(cheerAtS + 1.5, durationS - 0.2);
  if (peak < before) pts.push([peak, ROAR_BASE]);
  pts.push([before, base(before)], [cheerAtS + 0.25, ROAR_CHEER]);
  if (peak > cheerAtS + 0.25 && peak < fall) pts.push([peak, ROAR_CHEER]);
  pts.push([fall, base(fall)]);
  // Abschied: abgeebbt bis zum Winken, dann flammt der Applaus noch einmal auf und klingt aus
  if (farewellAtS !== undefined && farewellAtS > fall + 0.3 && farewellAtS + FAREWELL_RISE_S < durationS - 1)
    pts.push([farewellAtS, base(farewellAtS) * FAREWELL_EBB], [farewellAtS + FAREWELL_RISE_S, ROAR_FAREWELL]);
  pts.push([durationS, 0]);
  return pts;
}

/**
 * Applaus mit Jubel am Songende. `cheerAtS`: Sekunden ab jetzt bis zum letzten Schlag – dort brandet der Jubel auf,
 * mit ein paar Pfiffen mehr.
 */
/**
 * Raum, in dem der Applaus nachklingt: `decayS` = Nachhallzeit (bis −60 dB), `wet` = Anteil des Halls. Je größer das
 * Publikum (`crowd` 0..1, Dichte der Bühne), desto größer der Raum. Unter freiem Himmel kaum Hall (nur ein kurzes Echo
 * von Tribünen und Bühne), in Hallen mehr, in der Kathedrale lange.
 */
export type ApplauseRoom = { decayS: number; wet: number };

export function applauseRoom(theme: ThemeId | undefined, crowd = 0.6): ApplauseRoom {
  const c = Math.min(1, Math.max(0, crowd));
  if (theme === "kathedrale") return { decayS: 3 + c, wet: 0.4 };
  if (theme && OPEN_AIR.has(theme)) return { decayS: 0.5 + 0.9 * c, wet: 0.08 + 0.08 * c };
  return { decayS: 0.7 + 1.3 * c, wet: 0.18 + 0.12 * c };
}

/**
 * Impulsantwort des Raums (ein Kanal): Rauschen, das in `decayS` um 60 dB abklingt; `rnd` liefert Zufall in 0..1.
 * Rein, damit testbar – das Abspielen legt je Kanal eine eigene an (Breite im Stereobild).
 */
export function roomImpulse(sampleRate: number, decayS: number, rnd: () => number = Math.random): Float32Array {
  const n = Math.max(1, Math.ceil(sampleRate * decayS));
  const out = new Float32Array(n);
  // ln(1000) ≈ 6.91: nach decayS ist die Hüllkurve bei 1/1000 (−60 dB)
  for (let i = 0; i < n; i++) out[i] = (rnd() * 2 - 1) * Math.exp((-6.91 * i) / n);
  return out;
}

/** Hall hinter `master` hängen: der Applaus klingt nach seinem Ende noch im Raum nach */
export function addRoom(a: AudioContext, master: GainNode, room: ApplauseRoom) {
  const conv = a.createConvolver();
  const n = Math.ceil(a.sampleRate * room.decayS);
  const buf = a.createBuffer(2, n, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) buf.getChannelData(ch).set(roomImpulse(a.sampleRate, room.decayS));
  conv.buffer = buf;
  const wet = a.createGain();
  wet.gain.value = room.wet;
  master.connect(conv).connect(wet).connect(a.destination);
}

/** Applaus mit Jubel und ein paar Pfiffen (Dauer in Sekunden) */
export function playApplause(
  durationS = 6,
  {
    volume = CROWD_VOLUME,
    cheerAtS,
    farewellAtS,
    style,
    warmth = 0,
    room,
  }: {
    volume?: number;
    cheerAtS?: number;
    /** Sekunden ab jetzt bis zum Abschied der Band: der abgeebbte Applaus flammt noch einmal auf */
    farewellAtS?: number;
    style?: CrowdStyle;
    warmth?: number;
    /** Raum für den Nachhall (applauseRoom) – ohne: trocken */
    room?: ApplauseRoom;
  } = {},
) {
  const feel = applauseFeel(style, warmth);
  const r = playClaps(applauseSchedule(durationS, Math.floor(Math.random() * 1e6) + 1, farewellAtS), volume * feel.volume, {
    depth: true,
  });
  if (!r || !noise) return;
  sounding(durationS, room);
  const { a, master, t0 } = r;
  if (room) addRoom(a, master, room);
  // Jubel: breites Rauschen, schwillt an und ab
  const roar = a.createBufferSource();
  roar.buffer = noise;
  roar.loop = true;
  const lp = a.createBiquadFilter();
  lp.type = "bandpass";
  lp.frequency.value = feel.tone;
  lp.Q.value = 0.4;
  const rg = a.createGain();
  const env = roarEnvelope(durationS, cheerAtS, feel.roar, farewellAtS);
  rg.gain.setValueAtTime(0, t0);
  for (const [s, v] of env.slice(1)) rg.gain.linearRampToValueAtTime(v, t0 + s);
  // beim Jubel klingt die Menge heller (mehr Stimmen, Schreie)
  if (env.length > 3 && cheerAtS !== undefined) {
    lp.frequency.setValueAtTime(feel.tone, t0 + cheerAtS - 0.1);
    lp.frequency.linearRampToValueAtTime(feel.tone * 1.65, t0 + cheerAtS + 0.25);
    lp.frequency.linearRampToValueAtTime(feel.tone, t0 + Math.min(cheerAtS + 1.5, durationS));
  }
  roar.connect(lp).connect(rg).connect(master);
  roar.start(t0);
  roar.stop(t0 + durationS + 0.1);
  // ein paar Pfiffe (je nach Publikum) – beim Jubel noch einmal so viele dazu
  const whistles = Array.from({ length: feel.whistles }, () => 0.6 + Math.random() * durationS * 0.6);
  if (env.length > 3 && cheerAtS !== undefined)
    for (let i = 0; i < feel.whistles; i++) whistles.push(cheerAtS + 0.1 + Math.random() * 0.8);
  // Rufe einzelner Fans (je später am Abend, desto mehr), gern um den Jubel herum: „Wuh!“, bei Balladen „Bravo!“
  const shouts: Syllable[] = Array.from({ length: feel.shouts }, (_, i) =>
    shout(
      style,
      cheerAtS !== undefined && i % 2 === 0 ? cheerAtS + 0.15 + Math.random() * 0.6 : 0.5 + Math.random() * durationS * 0.6,
      0.45 + Math.random() * 0.3,
      0.35 + Math.random() * 0.25,
      crowdPan(),
    ),
  ).flat();
  playChant(a, master, t0, shouts, 3);
  // zum Abschied noch ein, zwei Pfiffe
  if (farewellAtS !== undefined && env.some(([s]) => s === farewellAtS))
    for (let i = 0; i < Math.min(2, feel.whistles); i++) whistles.push(farewellAtS + 0.1 + Math.random() * 0.5);
  for (const s of whistles) whistle(a, master, t0 + s);
}

/**
 * Ein Ruf eines einzelnen Fans ab `at` (s), `dur` lang: „Wuh!“ – bei Balladen ein „Bravo!“ (kurzes „Bra“, gedehntes
 * „vo“ mit Betonung auf der ersten Silbe), beide Silben vom selben Platz in der Menge.
 */
export function shout(style: CrowdStyle | undefined, at: number, dur: number, gain: number, pan?: number): Syllable[] {
  if (style !== "ballade") return [{ at, dur, vowel: "u", text: "Wuh", gain, pan }];
  return [
    { at, dur: dur * 0.4, vowel: "a", text: "Bra", gain, pan },
    { at: at + dur * 0.4, dur: dur * 0.8, vowel: "o", text: "vo", gain: gain * 0.8, pan },
  ];
}

/** Sekunden bis zum nächsten Schlag des Songs (Raster ab `anchorMs`, Schlaglänge aus `bpm`) */
export function nextBeatS(positionMs: number, bpm: number, anchorMs = 0): number {
  const beatMs = 60000 / clapBpm(bpm);
  const phase = (((positionMs - anchorMs) % beatMs) + beatMs) % beatMs;
  return phase === 0 ? 0 : (beatMs - phase) / 1000;
}

/** Rhythmisches Klatschen mit „Zu-ga-be!“-Rufen zu Beginn einer Zugabe – im Tempo des Songs, auf seinen Schlag */
export function playEncoreClapping(durationS = 5, { volume = CROWD_VOLUME, bpm = 120, offsetS = 0 } = {}) {
  const r = playClaps(encoreSchedule(durationS, 7, bpm, offsetS), volume);
  if (r) sounding(durationS);
  if (r) playChant(r.a, r.master, r.t0, chantSchedule(durationS, bpm, offsetS));
}

/** Jubel beim Wiedereinsatz: so lange (s) brandet er auf und klingt ab */
export const SURGE_CHEER_S = 2.4;

/** Hüllkurve des Jubels beim Wiedereinsatz: in einer Fünftelsekunde fast auf vollen Jubel, dann langsam ab */
export function surgeCheerEnvelope(durationS = SURGE_CHEER_S): Array<[number, number]> {
  return [
    [0, 0],
    [0.2, ROAR_CHEER * 0.8],
    [0.6, ROAR_CHEER * 0.6],
    [durationS, 0],
  ];
}

/** Beginn des letzten Jubels (Uhr des Ausgangs) */
let jubelAb = -Infinity;

/**
 * Die Menge jubelt auf, wenn die Musik nach einer leisen Stelle zurückkommt (Mikrofon, s. `quietSurge`): kurzes
 * helles Jubel-Rauschen, ein paar „Wuh!“-Rufe und Pfiffe – ohne Klatschen.
 */
export function playSurgeCheer({
  volume = CROWD_VOLUME,
  room,
  offsetS = 0,
}: { volume?: number; room?: ApplauseRoom; offsetS?: number } = {}): Ausgang | undefined {
  const r = playClaps([], volume);
  if (!r || !noise) return;
  const { a, master } = r;
  const t0 = r.t0 + offsetS;
  // zwei Auslöser für denselben Einsatz (gehört und aus dem Tanzplan): einmal jubeln reicht
  if (Math.abs(t0 - jubelAb) < 1.5) return;
  jubelAb = t0;
  sounding(offsetS + SURGE_CHEER_S, room);
  if (room) addRoom(a, master, room);
  const roar = a.createBufferSource();
  roar.buffer = noise;
  roar.loop = true;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1400;
  bp.Q.value = 0.4;
  const g = a.createGain();
  const env = surgeCheerEnvelope();
  g.gain.setValueAtTime(0, t0);
  for (const [s, v] of env.slice(1)) g.gain.linearRampToValueAtTime(v, t0 + s);
  roar.connect(bp).connect(g).connect(master);
  roar.start(t0);
  roar.stop(t0 + SURGE_CHEER_S + 0.1);
  const shouts: Syllable[] = [0.1, 0.25, 0.4].map((at) => ({
    at: at + Math.random() * 0.15,
    dur: 0.5 + Math.random() * 0.3,
    vowel: "u",
    text: "Wuh",
    gain: 0.4 + Math.random() * 0.2,
    pan: crowdPan(),
  }));
  playChant(a, master, t0, shouts, 3);
  for (let i = 0; i < 2; i++) whistle(a, master, t0 + 0.15 + Math.random() * 0.6);
  return r;
}

/** Ein Pfiff (aufsteigend), von irgendwo aus der Menge */
function whistle(a: AudioContext, master: GainNode, at: number, pan = crowdPan()) {
  const o = a.createOscillator();
  o.frequency.setValueAtTime(2400 + Math.random() * 600, at);
  o.frequency.linearRampToValueAtTime(3200 + Math.random() * 500, at + 0.25);
  const g = a.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(0.05, at + 0.03);
  g.gain.linearRampToValueAtTime(0, at + 0.45);
  o.connect(g).connect(panned(a, master, pan));
  o.start(at);
  o.stop(at + 0.5);
}

/** Vokal einer Silbe: Formanten F1/F2 (Hz) */
export const VOWELS = { u: [320, 800], a: [750, 1200], e: [450, 1900], o: [500, 900] } as const;
export type Syllable = {
  at: number;
  dur: number;
  vowel: keyof typeof VOWELS;
  text: string;
  gain: number;
  /** so viele Stimmen rufen diese Silbe (ohne Angabe: alle des Chors) */
  voices?: number;
  /** Platz im Stereobild (−1 links … 1 rechts) – einzelne Rufer stehen irgendwo in der Menge; ohne: Mitte */
  pan?: number;
};

/** Einzelne Rufer und Pfeifer stehen so weit links bzw. rechts in der Menge (nie ganz außen) */
export const CROWD_PAN = 0.8;

/** Zufälliger Platz in der Menge (−CROWD_PAN … CROWD_PAN) */
export const crowdPan = (rnd: () => number = Math.random) => (rnd() * 2 - 1) * CROWD_PAN;

/** Ausgang an einem Platz im Stereobild (ohne StereoPanner, z. B. alte Browser: Mitte) */
function panned(a: AudioContext, dest: AudioNode, pan: number | undefined): AudioNode {
  if (pan === undefined || typeof a.createStereoPanner !== "function") return dest;
  const p = a.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(dest);
  return p;
}

/** Stimmen im vollen Sprechchor */
export const CHANT_VOICES = 8;

/** Sprechchor: im ersten Takt rufen zwei, mit jedem Takt stimmen zwei mehr ein – bis alle mitrufen */
export const chantVoices = (bar: number) => Math.min(CHANT_VOICES, 2 * Math.max(1, bar));

/**
 * „Zu-ga-be!“ als Sprechchor zwischen den Klatschern: ab dem zweiten Takt in jedem Takt auf die Schläge 1, 2 und 3
 * (das „be“ gedehnt), Schlag 4 bleibt frei fürs Klatschen. Wird wie das Klatschen lauter – erst rufen wenige, Takt
 * für Takt stimmen mehr ein (`chantVoices`).
 */
export function chantSchedule(durationS: number, bpm = 120, offsetS = 0): Syllable[] {
  const beat = 60 / clapBpm(bpm);
  const out: Syllable[] = [];
  for (let bar = 1; offsetS + (bar * 4 + 3) * beat <= durationS; bar++) {
    const t = offsetS + bar * 4 * beat;
    const gain = Math.min(1, 0.55 + bar * 0.15);
    const voices = chantVoices(bar);
    out.push(
      { at: t, dur: beat * 0.7, vowel: "u", text: "Zu", gain, voices },
      { at: t + beat, dur: beat * 0.7, vowel: "a", text: "ga", gain, voices },
      { at: t + 2 * beat, dur: beat * 1.3, vowel: "e", text: "be", gain, voices },
    );
  }
  return out;
}

/** Sprechchor abspielen: ein paar Dutzend Stimmen (Sägezahn, verschiedene Tonhöhen) durch die Formanten der Silbe */
function playChant(a: AudioContext, master: GainNode, t0: number, syllables: Syllable[], voices = CHANT_VOICES) {
  if (!syllables.length) return;
  const voice = a.createGain();
  voice.gain.value = 0.5;
  voice.connect(master);
  // ein Chor singt tief bis mittel; einzelne Rufer (wenige Stimmen) rufen höher
  const base = voices < 4 ? 190 : 105;
  const pitches = Array.from({ length: voices }, (_, i) => base + i * 14 + Math.random() * 8);
  for (const syl of syllables) {
    const at = t0 + syl.at;
    const env = a.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(syl.gain, at + 0.04);
    env.gain.setValueAtTime(syl.gain, at + syl.dur * 0.6);
    env.gain.linearRampToValueAtTime(0, at + syl.dur);
    const [f1, f2] = VOWELS[syl.vowel];
    for (const f of [f1, f2]) {
      const bp = a.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = f;
      bp.Q.value = 6;
      bp.connect(env);
      for (const p of pitches.slice(0, syl.voices ?? voices)) {
        const o = a.createOscillator();
        o.type = "sawtooth";
        // Silbenende fällt leicht ab (Rufen), jede Stimme etwas versetzt
        const start = at + Math.random() * 0.03;
        o.frequency.setValueAtTime(p * 1.06, start);
        o.frequency.linearRampToValueAtTime(p, start + syl.dur);
        o.connect(bp);
        o.start(start);
        o.stop(at + syl.dur + 0.05);
      }
    }
    env.connect(panned(a, voice, syl.pan));
    // „Z“: kurzer Zischlaut vor dem Vokal
    if (syl.text.startsWith("Z") && noise) {
      const src = a.createBufferSource();
      src.buffer = noise;
      const hp = a.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 4000;
      const g = a.createGain();
      g.gain.setValueAtTime(0, at - 0.04);
      g.gain.linearRampToValueAtTime(0.25 * syl.gain, at - 0.01);
      g.gain.linearRampToValueAtTime(0, at + 0.04);
      src.connect(hp).connect(g).connect(voice);
      src.start(Math.max(at - 0.05, a.currentTime), Math.random() * 0.5, 0.1);
    }
  }
}

export { COUNTDOWN_MIN_BEATS, countdownStarts } from "@/lib/dance/pauses";

/** „Drei! Zwei! Eins!“ auf drei Schläge ab `offsetS`, immer lauter – der ganze Chor ruft mit */
export function countdownSchedule(beatS: number, offsetS = 0): Syllable[] {
  return (["Drei", "Zwei", "Eins"] as const).map((text, i) => ({
    at: offsetS + i * beatS,
    dur: Math.min(0.45, beatS * 0.6),
    vowel: "a",
    text,
    gain: 0.7 + i * 0.15,
  }));
}

/** Countdown der Menge vor dem Wiedereinsatz nach einem bekannten Break abspielen */
export function playCountdown({
  volume = CROWD_VOLUME,
  bpm = 120,
  offsetS = 0,
  room,
}: { volume?: number; bpm?: number; offsetS?: number; room?: ApplauseRoom } = {}) {
  const r = playClaps([], volume);
  if (!r) return;
  if (room) addRoom(r.a, r.master, room);
  playChant(r.a, r.master, r.t0, countdownSchedule(60 / (bpm > 0 ? bpm : 120), offsetS));
}

/** So viele Stimmen der Menge rufen die Namen (ein Teil des Chors, `CHANT_VOICES`) */
export const NAME_VOICES = 6;

/**
 * Namensrufe (`nameCalls` in lib/stage/name-calls.ts) als Silben des Chors, in Sekunden ab `positionMs` – die
 * letzte Silbe jedes Namens lauter. Was schon vorbei ist, fällt weg.
 */
export function nameCallSyllables(
  calls: readonly NameCall[],
  positionMs: number,
  encore: readonly NameSyllable[] = [],
  finale: readonly NameSyllable[] = [],
): Syllable[] {
  // zum Schluss der Name des Leads ein letztes Mal: die ganze Menge, am lautesten
  const last = finale
    .filter((s) => s.atMs >= positionMs)
    .map((s) => ({
      at: (s.atMs - positionMs) / 1000,
      dur: s.durMs / 1000,
      vowel: s.vowel,
      text: s.text,
      gain: s.last ? 1 : 0.9,
      voices: FINAL_CALL_VOICES,
    }));
  // danach „Zu-ga-be!“ bis zum Songende: mehr Stimmen, lauter (das „be“ am lautesten)
  const chant = encore
    .filter((s) => s.atMs >= positionMs)
    .map((s) => ({
      at: (s.atMs - positionMs) / 1000,
      dur: s.durMs / 1000,
      vowel: s.vowel,
      text: s.text,
      gain: s.last ? 0.85 : 0.75,
      voices: ENCORE_CALL_VOICES,
    }));
  const names = calls.flatMap((call) =>
    call.syllables
      .filter((s) => s.atMs >= positionMs)
      .map((s) => ({
        at: (s.atMs - positionMs) / 1000,
        dur: s.durMs / 1000,
        vowel: s.vowel,
        text: s.text,
        gain: s.last ? 0.75 : 0.65,
        voices: NAME_VOICES,
      })),
  );
  return [...names, ...chant, ...last];
}

/**
 * Sprechchor im Vorspann (`vorspannChant`, lib/stage/vorspann-show.ts) als Silben in Sekunden ab `positionMs`: mit
 * jedem Ruf stimmen mehr ein und es wird lauter (`chantVoices`). Was schon vorbei ist, fällt weg.
 */
export function vorspannChantSyllables(chant: readonly NameSyllable[], positionMs: number): Syllable[] {
  let call = 0;
  return chant.flatMap((s, i) => {
    if (i > 0 && chant[i - 1]!.last) call++;
    if (s.atMs < positionMs) return [];
    return [
      {
        at: (s.atMs - positionMs) / 1000,
        dur: s.durMs / 1000,
        vowel: s.vowel,
        text: s.text,
        gain: Math.min(1, 0.55 + 0.15 * call) * (s.last ? 1 : 0.9),
        voices: chantVoices(call + 1),
      },
    ];
  });
}

/** „Check, eins, zwei“ des Roadies (`micCheckOf`) als eine Stimme über die Anlage, in Sekunden ab `positionMs` */
export function micCheckSyllables(check: MicCheck | null, positionMs: number): Syllable[] {
  const vowel = (text: string): Syllable["vowel"] => (text === "Check" ? "e" : "a");
  return (check?.words ?? [])
    .filter((w) => w.atMs >= positionMs)
    .map((w) => ({
      at: (w.atMs - positionMs) / 1000,
      dur: w.durMs / 1000,
      vowel: vowel(w.text),
      text: w.text,
      gain: 0.8,
      voices: 1,
    }));
}

/**
 * Vorspann beim ersten Song: der Roadie klopft ans Mikrofon (dumpfe Schläge über die Anlage) und sagt „Check, eins,
 * zwei“, danach ruft die Menge den Künstlernamen im Takt.
 */
export function playVorspann(
  chant: readonly NameSyllable[],
  check: MicCheck | null,
  positionMs: number,
  { volume = CROWD_VOLUME, room }: { volume?: number; room?: ApplauseRoom } = {},
) {
  const words = micCheckSyllables(check, positionMs);
  const calls = vorspannChantSyllables(chant, positionMs);
  if (!words.length && !calls.length) return;
  const r = playClaps([], volume);
  if (!r) return;
  const { a, master, t0 } = r;
  if (room) addRoom(a, master, room);
  playChant(a, master, t0, calls);
  playChant(a, master, t0, words, 1);
  for (const ms of check?.taps ?? []) {
    if (ms < positionMs || !noise) continue;
    const at = t0 + (ms - positionMs) / 1000;
    const src = a.createBufferSource();
    src.buffer = noise;
    const lp = a.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 160;
    const g = a.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(1.4, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    src.connect(lp).connect(g).connect(master);
    src.start(at, Math.random() * 0.5, 0.2);
  }
}

/** So viele Stimmen rufen nach den Namen „Zugabe!“ – mehr als die Namen, die ganze Menge stimmt ein */
export const ENCORE_CALL_VOICES = 10;
/** … und so viele den Namen des Leads ein letztes Mal zum Hochrecken der Schilder (`finalNameCall`) */
export const FINAL_CALL_VOICES = 12;

/** Johlen, wenn der Lead zurückwinkt: so laut wie der Jubel zum letzten Schlag, klingt danach in 0,6 s aus */
export const LEAD_CHEER_TAIL_S = 0.6;

/** Hüllkurve des Johlens für den Lead (Sekunden ab seinem Zurückwinken, `durationS` = so lange winkt er) */
export function leadCheerEnvelope(durationS: number): Array<[number, number]> {
  const d = Math.max(durationS, 0.3);
  return [
    [0, 0],
    [0.15, ROAR_CHEER],
    [d, ROAR_CHEER * 0.7],
    [d + LEAD_CHEER_TAIL_S, 0],
  ];
}

/**
 * Die Menge ruft im Winken des Abgangs die Namen der Sänger, danach „Zu-ga-be!“ bis zum Songende (`encore`). `cheer` (`leadCheerWindow`, Songzeit): winkt der Lead
 * zurück, johlt sie lauter – helles Rauschen, „Wuh!“-Rufe von überall und Pfiffe.
 */
export function playNameCalls(
  calls: readonly NameCall[],
  positionMs: number,
  {
    volume = CROWD_VOLUME,
    room,
    cheer,
    encore = [],
    finale = [],
  }: {
    volume?: number;
    room?: ApplauseRoom;
    cheer?: { fromMs: number; untilMs: number } | null;
    /** „Zu-ga-be!“ nach dem letzten Namen (`encoreCalls`) */
    encore?: readonly NameSyllable[];
    /** zum Schluss der Name des Leads ein letztes Mal (`finalNameCall`) */
    finale?: readonly NameSyllable[];
  } = {},
) {
  const syllables = nameCallSyllables(calls, positionMs, encore, finale);
  if (!syllables.length) return;
  const r = playClaps([], volume);
  if (!r) return;
  sounding(Math.max(...syllables.map((x) => x.at + x.dur)), room);
  const { a, master, t0 } = r;
  if (room) addRoom(a, master, room);
  playChant(a, master, t0, syllables);
  if (!cheer || cheer.fromMs < positionMs || !noise) return;
  const at = (cheer.fromMs - positionMs) / 1000;
  const env = leadCheerEnvelope((cheer.untilMs - cheer.fromMs) / 1000);
  const roar = a.createBufferSource();
  roar.buffer = noise;
  roar.loop = true;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1500;
  bp.Q.value = 0.4;
  const g = a.createGain();
  g.gain.setValueAtTime(0, t0 + at);
  for (const [s, v] of env.slice(1)) g.gain.linearRampToValueAtTime(v, t0 + at + s);
  roar.connect(bp).connect(g).connect(master);
  roar.start(t0 + at);
  roar.stop(t0 + at + env.at(-1)![0] + 0.1);
  const shouts: Syllable[] = [0.05, 0.2, 0.3, 0.45, 0.6].map((s) => ({
    at: at + s + Math.random() * 0.1,
    dur: 0.45 + Math.random() * 0.3,
    vowel: "u",
    text: "Wuh",
    gain: 0.45 + Math.random() * 0.2,
    pan: crowdPan(),
  }));
  playChant(a, master, t0, shouts, 3);
  for (let i = 0; i < 3; i++) whistle(a, master, t0 + at + 0.1 + Math.random() * 0.6);
}
