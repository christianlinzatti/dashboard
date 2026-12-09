import type { Live } from "@/lib/song-context/schema";
import { COOL_WHITE, WARM_WHITE } from "./head-motion";
import type { CrowdFrame } from "./crowd";
import type { LightFrame } from "./lights";
import { mixHex } from "./time-of-day";

/**
 * Audio-Mapping: Was das Mikrofon hört, wird konkret auf die Bühne verteilt – statt nur „BPM“. Kick, Snare und Hi-Hat
 * als kurze Impulse mit Nachklingen, Bänder zu Bass/Mitten/Höhen, die Klangfarbe (Höhen gegenüber Bass) und der Gesang.
 * Ohne Mikrofon ist alles neutral (`active: false`) – dann läuft die Bühne wie geplant aus der Songzeit (Demos,
 * Screenshots unverändert).
 */
export type AudioDrive = {
  active: boolean;
  /** 0..1 Impulse (1 im Moment des Schlags, klingen ab) */
  kick: number;
  snare: number;
  hat: number;
  /** 0..1 aus den Bändern (Sub+Bass, Low-Mid+Mid, High+Air) */
  bass: number;
  mids: number;
  highs: number;
  /** Klangfarbe −1 (dumpf, viel Bass) … 1 (hell, viele Höhen) */
  brightness: number;
  vocal: number;
  energy: number;
};

export const NO_AUDIO: AudioDrive = {
  active: false,
  kick: 0,
  snare: 0,
  hat: 0,
  bass: 0,
  mids: 0,
  highs: 0,
  brightness: 0,
  vocal: 0,
  energy: 0,
};

/** Nachklingen der Impulse (ms): Kick satt, Snare knapp, Hi-Hat spitz */
export const DECAY_MS = { kick: 140, snare: 110, hat: 70 } as const;

const impulse = (hitMs: number | null, t: number, decay: number) =>
  hitMs === null || t < hitMs || t - hitMs > decay * 6 ? 0 : Math.exp(-(t - hitMs) / decay);

const avg = (a: number[], i: number, j: number) => ((a[i] ?? 0) + (a[j] ?? 0)) / 2;

/** Aus dem Live-Zustand (Mikrofon) zur Songzeit `t` die Steuergrößen der Bühne */
export function audioDrive(live: Pick<Live, "micActive" | "drums" | "bands" | "vocal" | "energy">, t: number): AudioDrive {
  if (!live.micActive) return NO_AUDIO;
  const bands = live.bands.length === 6 ? live.bands : [0, 0, 0, 0, 0, 0];
  const bass = avg(bands, 0, 1);
  const mids = avg(bands, 2, 3);
  const highs = avg(bands, 4, 5);
  return {
    active: true,
    kick: impulse(live.drums.kick, t, DECAY_MS.kick),
    snare: impulse(live.drums.snare, t, DECAY_MS.snare),
    hat: impulse(live.drums.hat, t, DECAY_MS.hat),
    bass,
    mids,
    highs,
    brightness: bass + highs > 0.05 ? (highs - bass) / (highs + bass) : 0,
    vocal: live.vocal,
    energy: live.energy,
  };
}

/** Was wohin geht – für das Debug-Panel (Drilldown) und die Doku */
export const AUDIO_ROUTES: ReadonlyArray<{ key: keyof AudioDrive; label: string; drives: string }> = [
  { key: "kick", label: "Kick", drives: "Lichtpuls, Bodenmarken, LED-Wand-Puls" },
  { key: "snare", label: "Snare", drives: "Stoß der Moving Heads, Kamera-Stoß (Refrain/Drop), LED-Wand" },
  { key: "hat", label: "Hi-Hat", drives: "Laser flackern und fächern auf" },
  { key: "vocal", label: "Gesang", drives: "Sänger-Spot, Münder, LED-Gesichter, Publikum singt mit" },
  { key: "bass", label: "Bass", drives: "Nebeldichte, Publikum springt höher" },
  { key: "highs", label: "Höhen", drives: "LED-Armbänder im Publikum heller" },
  { key: "brightness", label: "Klangfarbe", drives: "Farbtemperatur (hell → kühl, dumpf → warm)" },
  { key: "energy", label: "Energie", drives: "Helligkeit, Szene (Refrain gedämpft/angehoben)" },
];

/** Nebel: Grundwert der Szene, mit Bass dichter (bis +40 %), ohne Bass etwas lichter */
export const fogWithBass = (fog: number, d: AudioDrive) => (d.active ? Math.min(1, fog * (0.8 + 0.6 * d.bass)) : fog);

/** Snare-Stoß auf die Lampenhelligkeit (nur in energiereichen Szenen spürbar) */
export const SNARE_BOOST = 0.22;
/** Höchstens so weit zieht die Klangfarbe die Lampenfarbe zu Glühlicht bzw. LED-Weiß */
export const TINT_MAX = 0.18;
const PUNCHY = new Set(["refrain", "instrumental", "drop"]);

/**
 * Hörbares über die geplante Lichtszene legen (rein, nur mit Mikrofon): Snare-Stoß auf die Moving Heads in
 * energiereichen Szenen, Klangfarbe auf die Farbtemperatur, Bass auf den Nebel. Blackout und Aufbau bleiben unberührt –
 * dort gehört das Licht dem Plan.
 */
export function applyAudio(lf: LightFrame, d: AudioDrive): LightFrame {
  if (!d.active || lf.blackout > 0 || lf.scene === "aufbau") return lf;
  const boost = PUNCHY.has(lf.scene) ? 1 + SNARE_BOOST * d.snare : 1;
  const tint = Math.min(1, Math.abs(d.brightness)) * TINT_MAX;
  const toward = d.brightness > 0 ? COOL_WHITE : WARM_WHITE;
  return {
    ...lf,
    heads: lf.heads.map((h) => ({
      ...h,
      intensity: Math.min(1, h.intensity * boost),
      color: tint > 0.01 ? mixHex(h.color, toward, tint) : h.color,
    })),
    fog: fogWithBass(lf.fog, d),
  };
}

/** Puls aus dem gezählten Schlag, mit Mikrofon getragen von der echten Bassdrum */
export const pulseWithKick = (beatPulse: number, d: AudioDrive) => (d.active ? Math.max(beatPulse * 0.5, d.kick) : beatPulse);

/** Sänger-Spot: Grundhelligkeit plus Gesang (ohne Mikrofon wie geplant) */
export const spotWithVocal = (base: number, d: AudioDrive) => (d.active ? base * (0.75 + 0.5 * d.vocal) : base);

/** Kamera-Stoß auf der Snare: kurzes Hineinzoomen (Anteil des Bildwinkels) – wie ein Kameramann, der mitgeht */
export const SNARE_PUNCH = 0.035;

/** Bildwinkel der Kamera mit Snare-Stoß – nur in energiereichen Szenen, sonst unverändert */
export const fovWithSnare = (fov: number, scene: string, d: AudioDrive) =>
  d.active && PUNCHY.has(scene) ? fov * (1 - SNARE_PUNCH * d.snare) : fov;

/** So viele Lichter sind an der leisesten Stelle oben (Anteil der Menge) */
export const QUIET_PHONES = 0.9;

/** Wie leise es gerade ist (0 ab Lautstärke 0,35, 1 unter 0,1) – Grundlage fürs Lichtermeer an leisen Stellen */
export const quietAt = (energy: number) => Math.min(1, Math.max(0, (0.35 - energy) / 0.25));

/** So lange (ms) klingt das Gedächtnis einer leisen Stelle ab – so lange gilt ein Einsatz danach als „Wiedereinsatz“ */
export const QUIET_RELEASE_MS = 2500;

/**
 * Gedächtnis der leisen Stelle (0..1): folgt einem leiser werden sofort, klingt danach über `QUIET_RELEASE_MS` ab.
 * `dtMs` = vergangene Songzeit seit dem letzten Bild (rückwärts oder große Sprünge: vergessen).
 */
export function quietMemoryAt(prev: number, quiet: number, dtMs: number): number {
  if (dtMs < 0 || dtMs > 1000) return quiet;
  return Math.max(quiet, prev - dtMs / QUIET_RELEASE_MS);
}

/** Wiedereinsatz nach der leisen Stelle (0..1): wie viel lauter es gerade ist als im Gedächtnis */
export const quietSurge = (quietMemory: number, energy: number) => Math.max(0, quietMemory - quietAt(energy));

/** Ab diesem Wiedereinsatz schneidet die Kamera auf die Menge (solange er anhält) */
export const SURGE_CUT = 0.35;

/**
 * Publikum hört mit: Bass trägt das Springen (dumpf und schwer → höher), Gesang das Mitsingen (nur wo geplant), Höhen
 * die LED-Armbänder; an leisen Stellen gehen mehr Lichter hoch, beim
 * Wiedereinsatz schlagartig runter und die Hände hoch. Was die Szene nicht vorsieht (Springen in der Ballade, Mitsingen in der Strophe), bleibt aus.
 */
export function crowdWithAudio(c: CrowdFrame, sing: number, d: AudioDrive, quietMemory = 0): { crowd: CrowdFrame; sing: number } {
  if (!d.active) return { crowd: c, sing };
  const quiet = quietAt(d.energy);
  // leise Stelle: mehr Handys und Feuerzeuge gehen hoch (nicht im Moshpit oder Circle-Pit)
  const q = quiet * (1 - Math.max(c.mosh, c.circle));
  const phones = c.phones + Math.max(0, QUIET_PHONES - c.phones) * q;
  // Wiedereinsatz nach der leisen Stelle: Lichter schlagartig runter, Hände hoch (klingt mit dem Gedächtnis ab)
  const surge = quietSurge(quietMemory, d.energy);
  return {
    crowd: {
      ...c,
      jump: Math.min(1, c.jump * (0.75 + 0.5 * d.bass)),
      bands: Math.min(1, c.bands * (0.7 + 0.6 * d.highs)),
      phones: phones * (1 - surge),
      hands: Math.max(c.hands, surge),
      lighter: c.lighter * (1 - surge),
    },
    sing: Math.min(1, sing * (0.6 + 0.6 * d.vocal)),
  };
}
