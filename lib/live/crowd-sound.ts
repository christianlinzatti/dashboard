/**
 * Publikumsgeräusche aus dem Browser (WebAudio, ohne Audiodateien): Applaus am Songende (viele einzelne Klatscher
 * aus gefiltertem Rauschen, darunter ein Jubel-Rauschen und ein paar Pfiffe) und rhythmisches Zugabe-Klatschen.
 * Leise gemischt – Spotify bleibt die Hauptsache. Die Zeitpläne sind rein (testbar), das Abspielen dünn darüber.
 */

/** Gesamtlautstärke (0..1) */
export const CROWD_VOLUME = 0.22;

export type Clap = { at: number; gain: number; freq: number };

/** Applaus: Klatscher-Dichte schwillt an und klingt aus; deterministisch aus `seed` */
export function applauseSchedule(durationS: number, seed = 1): Clap[] {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const out: Clap[] = [];
  for (let t = 0; t < durationS;) {
    const u = t / durationS;
    const density = 18 + 60 * Math.sin(Math.PI * Math.min(1, u * 1.4)) * (1 - u * 0.6); // Klatscher pro Sekunde
    t += (0.5 + rnd()) / density;
    if (t >= durationS) break;
    out.push({ at: t, gain: (0.35 + 0.65 * rnd()) * (1 - Math.max(0, u - 0.7) / 0.3), freq: 1100 + rnd() * 1600 });
  }
  return out;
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

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function audio(): AudioContext | null {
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

function playClaps(claps: Clap[], volume: number) {
  const a = audio();
  if (!a || !noise) return;
  const master = a.createGain();
  master.gain.value = volume;
  master.connect(a.destination);
  const t0 = a.currentTime + 0.05;
  for (const c of claps) {
    const src = a.createBufferSource();
    src.buffer = noise;
    const bp = a.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = c.freq;
    bp.Q.value = 1.2;
    const g = a.createGain();
    const at = t0 + c.at;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(c.gain, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
    src.connect(bp).connect(g).connect(master);
    src.start(at, Math.random() * 0.8, 0.08);
  }
  return { a, master, t0 };
}

/** Applaus mit Jubel und ein paar Pfiffen (Dauer in Sekunden) */
/** Sekunden bis zum Jubel: drei Viertel des letzten Schlags vor Songende (`leftMs` = Rest des Songs in ms) */
export const cheerAtS = (leftMs: number, beatMs: number) => (leftMs - 0.75 * beatMs) / 1000;

/**
 * Klang des Applauses nach Publikum: bei Balladen leiser und wärmer (tieferes Rauschen, kaum Pfiffe), bei Rock lauter,
 * heller und mit mehr Pfiffen. `volume` und `roar` sind Faktoren, `tone` die Mitte des Jubel-Rauschens (Hz).
 */
export type ApplauseFeel = { volume: number; roar: number; tone: number; whistles: number };

export const APPLAUSE_FEEL: Record<"rock" | "ballade" | "neutral", ApplauseFeel> = {
  ballade: { volume: 0.75, roar: 0.6, tone: 650, whistles: 1 },
  neutral: { volume: 1, roar: 1, tone: 900, whistles: 3 },
  rock: { volume: 1.2, roar: 1.3, tone: 1150, whistles: 5 },
};

export function applauseFeel(style: "rock" | "ballade" | null | undefined): ApplauseFeel {
  return APPLAUSE_FEEL[style ?? "neutral"];
}

/** Lautstärke des Jubel-Rauschens im Applaus; zum letzten Schlag schwillt es auf `ROAR_CHEER` an */
export const ROAR_BASE = 0.35;
export const ROAR_CHEER = 0.6;

/**
 * Hüllkurve des Jubel-Rauschens (Sekunden ab Einsatz → Lautstärke): schwillt an und ab. Mit `cheerAtS` (letzter
 * Schlag, die Reihe reißt die Hände hoch) brandet er dort kurz zum Jubel auf – wie das Publikum auf der Bühne.
 */
export function roarEnvelope(durationS: number, cheerAtS?: number, roar = 1): Array<[number, number]> {
  if (roar !== 1) return roarEnvelope(durationS, cheerAtS).map(([s, v]) => [s, v * roar]);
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
  pts.push([fall, base(fall)], [durationS, 0]);
  return pts;
}

/**
 * Applaus mit Jubel am Songende. `cheerAtS`: Sekunden ab jetzt bis zum letzten Schlag – dort brandet der Jubel auf,
 * mit ein paar Pfiffen mehr.
 */
export function playApplause(
  durationS = 6,
  { volume = CROWD_VOLUME, cheerAtS, style }: { volume?: number; cheerAtS?: number; style?: "rock" | "ballade" | null } = {},
) {
  const feel = applauseFeel(style);
  const r = playClaps(applauseSchedule(durationS, Math.floor(Math.random() * 1e6) + 1), volume * feel.volume);
  if (!r || !noise) return;
  const { a, master, t0 } = r;
  // Jubel: breites Rauschen, schwillt an und ab
  const roar = a.createBufferSource();
  roar.buffer = noise;
  roar.loop = true;
  const lp = a.createBiquadFilter();
  lp.type = "bandpass";
  lp.frequency.value = feel.tone;
  lp.Q.value = 0.4;
  const rg = a.createGain();
  const env = roarEnvelope(durationS, cheerAtS, feel.roar);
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
  for (const s of whistles) {
    const at = t0 + s;
    const o = a.createOscillator();
    o.frequency.setValueAtTime(2400 + Math.random() * 600, at);
    o.frequency.linearRampToValueAtTime(3200 + Math.random() * 500, at + 0.25);
    const g = a.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.05, at + 0.03);
    g.gain.linearRampToValueAtTime(0, at + 0.45);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + 0.5);
  }
}

/** Sekunden bis zum nächsten Schlag des Songs (Raster ab `anchorMs`, Schlaglänge aus `bpm`) */
export function nextBeatS(positionMs: number, bpm: number, anchorMs = 0): number {
  const beatMs = 60000 / clapBpm(bpm);
  const phase = (((positionMs - anchorMs) % beatMs) + beatMs) % beatMs;
  return phase === 0 ? 0 : (beatMs - phase) / 1000;
}

/** Rhythmisches Klatschen („Zugabe!“) zu Beginn einer Zugabe – im Tempo des Songs, auf seinen Schlag */
export function playEncoreClapping(durationS = 5, { volume = CROWD_VOLUME, bpm = 120, offsetS = 0 } = {}) {
  playClaps(encoreSchedule(durationS, 7, bpm, offsetS), volume);
}
