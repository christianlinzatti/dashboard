import { hash } from "@/lib/avatars/casting";

/**
 * Ablauf der Gesprächsbühne: Wer gerade spricht, erfährt der Bildschirm nicht – die beiden wechseln sich darum in
 * ruhigen, je Folge festen Abständen ab. Alles hängt an der Stelle der Folge: angehalten sitzt die Szene still.
 */
const ZUG_MS = 9000;
/** so lange dauert ein Wechsel (Kopf drehen, vorbeugen) */
const WECHSEL_MS = 1400;

const glatt = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Wer den Zug `n` hat: meist abwechselnd, manchmal redet einer weiter */
export function sprecher(folge: string, n: number): 0 | 1 {
  // höchstens drei Züge am Stück, sonst wirkte der andere wie eine Puppe
  const laenger = (k: number) => hash(`${folge}:${k}`) % 3 === 0;
  let wer: 0 | 1 = 0;
  const start = Math.max(0, n - (n % 12));
  let amStueck = 1;
  for (let k = start + 1; k <= n; k++) {
    if (laenger(k) && amStueck < 3) amStueck++;
    else {
      wer = wer === 0 ? 1 : 0;
      amStueck = 1;
    }
  }
  return wer;
}

/** Anteil 0..1, mit dem Platz `i` gerade das Wort hat (weich beim Wechsel) */
export function redet(folge: string, i: 0 | 1, ms: number): number {
  const n = Math.floor(ms / ZUG_MS);
  const jetzt = sprecher(folge, n) === i ? 1 : 0;
  const vorher = n > 0 ? (sprecher(folge, n - 1) === i ? 1 : 0) : jetzt;
  const x = glatt((ms - n * ZUG_MS) / WECHSEL_MS);
  return vorher + (jetzt - vorher) * x;
}

export type Haltung = {
  /** Kopf: zur Seite (zum anderen), nicken */
  kopfY: number;
  kopfX: number;
  /** Oberkörper nach vorn (Rad) */
  beugen: number;
  /** Hände beim Reden: links/rechts angehoben 0..1 */
  handL: number;
  handR: number;
  /** Mund auf 0..1 */
  mund: number;
};

/** Haltung im Sessel; `allein`: Vorleser mit Buch (Blick ins Buch, ab und zu in den Raum) */
export function haltungAt(folge: string, i: 0 | 1, ms: number, allein = false): Haltung {
  const s = ms / 1000 + i * 3.7;
  const r = allein ? 1 : redet(folge, i, ms);
  // Silben: zwei Schwingungen ohne gemeinsame Periode, dazwischen Atempausen
  const satz = glatt(Math.sin(s * 0.9) * 2 + 1.6);
  const mund = r * satz * Math.max(0, 0.55 + 0.45 * Math.sin(s * 13.1)) * (0.6 + 0.4 * Math.sin(s * 5.3));
  if (allein) {
    const auf = glatt((Math.sin(s * 0.21) - 0.75) * 6);
    return { kopfY: 0.25 * auf, kopfX: 0.42 * (1 - auf), beugen: 0.05, handL: 0, handR: 0, mund };
  }
  const geste = r * satz;
  // wer zuhört, nickt ab und zu
  const nicken = (1 - r) * glatt((Math.sin(s * 0.5) - 0.6) * 5) * Math.sin(s * 5) * 0.12;
  return {
    kopfY: 0.35 + 0.12 * Math.sin(s * 0.37),
    kopfX: 0.03 + nicken + 0.04 * r * Math.sin(s * 2.3),
    beugen: 0.02 + 0.13 * r,
    handL: geste * Math.max(0, Math.sin(s * 1.3)),
    handR: geste * Math.max(0, Math.sin(s * 1.1 + 2)),
    mund,
  };
}

export type Kamera = { pos: [number, number, number]; ziel: [number, number, number] };
/** so lange steht eine Einstellung – das Bild soll begleiten, nicht ablenken; der Wechsel schont auch das Display */
export const EINSTELLUNG_MS = 75_000;

/** Einstellungen; das Ziel liegt rechts der Mitte, dort steht die Kapitelliste über dem Bild */
const EINSTELLUNGEN: Kamera[] = [
  { pos: [0.6, 1.75, 6.4], ziel: [0.95, 1.35, 0] },
  { pos: [-1.5, 1.6, 5.6], ziel: [0.75, 1.25, 0] },
  { pos: [1.9, 2.1, 6], ziel: [0.95, 1.3, 0] },
];

export function kameraAt(ms: number, mittig = false): Kamera {
  const n = Math.floor(ms / EINSTELLUNG_MS);
  const u = (ms - n * EINSTELLUNG_MS) / EINSTELLUNG_MS - 0.5;
  const { pos, ziel } = EINSTELLUNGEN[n % EINSTELLUNGEN.length]!;
  // ganz langsame Fahrt
  const dx = mittig ? -0.75 : 0;
  return { pos: [pos[0] + dx + 0.5 * u, pos[1], pos[2] - 0.35 * u], ziel: [ziel[0] + dx, ziel[1], ziel[2]] };
}
