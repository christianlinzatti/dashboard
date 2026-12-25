import type { Cam } from "@/lib/dance/evaluate";
import type { RoadieState } from "./vorspann-show";

/**
 * Soundcheck im Leerlauf: was auf der leeren Bühne geschieht, als reine Funktion der Zeit seit dem Beginn (ohne Zufall und
 * ohne gemerkten Zustand – `?soundcheck=<ms>` zeigt jede Stelle). Eine Runde dauert 48 s: links prüft einer das Mikrofon,
 * danach schiebt ein anderer eine Kiste herein (in der nächsten Runde wieder hinaus); hinten rechts stimmt der
 * Schlagzeuger ein Fell nach dem anderen. Die Mitte bleibt frei, dort steht der Text des Startbildschirms.
 */

export const RUNDE_MS = 48_000;

const ease = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};

/** Haltung der Figur (`RoadieFigur`); `schieben` 0..1: beide Arme nach vorn an der Kiste */
export type Haltung = Omit<RoadieState, "phase"> & { schieben?: number };

/** Mikrofon links vorn; der Roadie steht direkt dahinter */
export const MIKRO: readonly [number, number] = [-2.75, 1];
const AUSSEN_L = -6.4;
const AUSSEN_R = 6.6;

/** Klopfen ans Mikrofon und „Check, eins, zwei“ (ms in der Runde) – die Anzeigen der Boxen schlagen dazu aus */
const KLOPFER = [7200, 7800];
const WORTE = [9200, 10_200, 11_000, 13_200, 14_000].map((ab, i) => ({ ab, bis: ab + (i === 0 || i === 3 ? 600 : 450) }));

const wegAt = (von: readonly [number, number], nach: readonly [number, number], u: number) => ({
  x: von[0] + (nach[0] - von[0]) * u,
  z: von[1] + (nach[1] - von[1]) * u,
  walked: Math.hypot(nach[0] - von[0], nach[1] - von[1]) * u,
});
const STILL = { walked: 0, walking: false, mic: 0, tap: 0, thumb: 0 };

/** Der Roadie am Mikrofon; null, wenn er hinter der Bühne ist */
export function tonAt(ms: number): Haltung | null {
  const t = ms % RUNDE_MS;
  const platz = [MIKRO[0] + 0.1, MIKRO[1] - 0.45] as const;
  const aussen = [AUSSEN_L, platz[1]] as const;
  if (t < 6000) {
    const u = t / 5400;
    if (u < 1) return { ...STILL, ...wegAt(aussen, platz, u), walking: true, yaw: (Math.PI / 2) * (1 - ease((u - 0.9) / 0.1)) };
    return { ...STILL, x: platz[0], z: platz[1], yaw: 0 };
  }
  if (t < 18_000) {
    const klopf = Math.max(0, ...KLOPFER.map((k) => (t >= k && t < k + 140 ? 1 - (t - k) / 140 : 0)));
    const nah = ease((t - 6500) / 400) * (1 - ease((t - 8200) / 400));
    // Daumen hoch zum Mischpult, wenn alles passt
    const thumb = ease((t - 15_000) / 300) * (1 - ease((t - 17_300) / 500));
    return { ...STILL, x: platz[0], z: platz[1], yaw: 0, tap: nah * (0.6 + 0.4 * klopf), thumb };
  }
  if (t < 23_400) {
    const u = (t - 18_000) / 5400;
    return { ...STILL, ...wegAt(platz, aussen, u), walking: true, yaw: (-Math.PI / 2) * ease(u / 0.1) };
  }
  return null;
}

/** Pegel am Mikrofon 0..1 (Klopfen und Sprechen) für die Anzeigen an den Boxen */
export function pegelAt(ms: number): number {
  const t = ms % RUNDE_MS;
  const klopf = Math.max(0, ...KLOPFER.map((k) => (t >= k && t < k + 260 ? 1 - (t - k) / 260 : 0)));
  const w = WORTE.find((x) => t >= x.ab && t < x.bis);
  return Math.max(klopf, w ? Math.sin((Math.PI * (t - w.ab)) / (w.bis - w.ab)) * 0.8 : 0);
}

/** Abstand Roadie – Kiste beim Schieben (m) */
const ARM = 0.85;
/** hier steht die Kiste, bis sie wieder abgeholt wird */
export const KISTE: readonly [number, number] = [1.5, 1.35];
const SCHIEB_AB = 24_000;
const SCHIEB_MS = 8000;

/** Wer die Kiste schiebt, und wo sie steht (null: hinter der Bühne). Gerade Runden bringen sie, ungerade holen sie ab */
export function kisteAt(ms: number): { kiste: readonly [number, number] | null; roadie: Haltung | null } {
  const bringt = Math.floor(ms / RUNDE_MS) % 2 === 0;
  const t = (ms % RUNDE_MS) - SCHIEB_AB;
  const [kx, kz] = KISTE;
  if (bringt) {
    const u = t / SCHIEB_MS;
    if (u < 0) return { kiste: null, roadie: null };
    // schiebt sie von rechts herein: die Kiste voran, er dahinter
    if (u < 1) {
      const p = wegAt([AUSSEN_R, kz], KISTE, u);
      return { kiste: [p.x, kz], roadie: { ...STILL, ...p, x: p.x + ARM, walking: true, yaw: -Math.PI / 2, schieben: 1 } };
    }
    const v = (t - SCHIEB_MS - 1200) / 5000;
    if (v >= 1) return { kiste: KISTE, roadie: null };
    const los = ease((t - SCHIEB_MS) / 500);
    const geht = v > 0;
    const p = wegAt([kx + ARM, kz], [AUSSEN_R, kz], Math.max(0, v));
    return {
      kiste: KISTE,
      roadie: { ...STILL, ...p, walking: geht, yaw: -Math.PI / 2 + Math.PI * ease(v / 0.12), schieben: 1 - los },
    };
  }
  // holt sie ab: geht links herum an sie heran und schiebt sie nach rechts hinaus
  const v = t / 5000;
  if (v < 0) return { kiste: KISTE, roadie: null };
  if (v < 1) {
    const p = wegAt([AUSSEN_R, kz - 0.9], [kx - ARM, kz - 0.9], v);
    return { kiste: KISTE, roadie: { ...STILL, ...p, walking: true, yaw: -Math.PI / 2 } };
  }
  const w = (t - 5000) / 1200;
  if (w < 1) {
    const p = wegAt([kx - ARM, kz - 0.9], [kx - ARM, kz], w);
    return {
      kiste: KISTE,
      roadie: { ...STILL, ...p, walking: true, yaw: -Math.PI / 2 + Math.PI * ease(w), schieben: ease((w - 0.7) / 0.3) },
    };
  }
  const u = (t - 6200) / SCHIEB_MS;
  if (u >= 1) return { kiste: null, roadie: null };
  const p = wegAt(KISTE, [AUSSEN_R + ARM, kz], u);
  return { kiste: [p.x, kz], roadie: { ...STILL, ...p, x: p.x - ARM, walking: true, yaw: Math.PI / 2, schieben: 1 } };
}

export const FELLE = ["tom1", "tom2", "floor", "snare"] as const;
export type Fell = (typeof FELLE)[number];
/** so lange bleibt der Schlagzeuger an einem Fell: drei Schläge zum Hören, dann dreht er mit dem Stimmschlüssel nach */
export const FELL_MS = 7000;
const SCHLAEGE = [900, 1700, 2500];

export type Schlagzeuger = {
  fell: Fell;
  /** Stock 0 (oben) .. 1 (auf dem Fell) */
  stock: number;
  /** das Fell schwingt nach 0..1 */
  klang: number;
  /** beugt sich zum Fell und lauscht 0..1 */
  beugen: number;
  /** Stimmschlüssel: Drehung (Rad), solange `beugen` > 0 */
  dreh: number;
};

export function schlagzeugerAt(ms: number): Schlagzeuger {
  const t = ms % FELL_MS;
  const fell = FELLE[Math.floor(ms / FELL_MS) % FELLE.length]!;
  let stock = 0;
  let klang = 0;
  for (const s of SCHLAEGE) {
    if (t >= s - 180 && t < s) stock = Math.max(stock, ease((t - s + 180) / 180));
    if (t >= s && t < s + 260) stock = Math.max(stock, 1 - ease((t - s) / 260));
    if (t >= s) klang = Math.max(klang, Math.exp(-(t - s) / 260));
  }
  const beugen = ease((t - 3000) / 700) * (1 - ease((t - 6200) / 700));
  // drei kurze Drehungen mit Pause dazwischen
  const dreh = [3800, 4600, 5400].reduce((sum, ab) => sum + 0.9 * ease((t - ab) / 450), 0);
  return { fell, stock, klang, beugen, dreh };
}

/** Arbeitslicht: die Röhren springen beim Einschalten zweimal an, dann bleibt es (0..1) */
export function arbeitslichtAt(ms: number): number {
  if (ms >= 1500) return 1;
  if (ms < 250) return 0.25;
  if (ms < 400) return 0.8;
  if (ms < 700) return 0.3;
  return 0.3 + 0.7 * ease((ms - 700) / 800);
}

/** ganz langsame Fahrt hin und her (Burn-in: nichts steht lange am selben Fleck) */
export function soundcheckKamera(ms: number): Cam {
  const a = (ms / 70_000) * Math.PI * 2;
  return { pos: [1.1 * Math.sin(a), 2.05 + 0.2 * Math.cos(a), 9.2], target: [0.15 * Math.sin(a), 1.55, -0.5], fov: 33 };
}
