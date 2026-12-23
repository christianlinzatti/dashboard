/**
 * Klangbild für die Songstruktur (lib/song-memory/struktur.ts): Welche Töne klingen gerade (Tonklassen c … h, über alle
 * Oktaven zusammengelegt) und wie laut sind Bass, Mitten und Höhen? Wiederholt sich der Refrain, wiederholt sich auch
 * diese Folge – unabhängig von Lautstärke, Raum und Text. Daraus lässt sich weder Musik noch Sprache zurückgewinnen.
 */

/** FFT für das Klangbild: tiefe Halbtöne liegen nur wenige Hertz auseinander, das braucht ein langes Fenster */
export const KLANGBILD_FFT = 16384;
/** So oft wird es gemessen (ms) – das Fenster ist ohnehin ≈ 0,35 s lang */
export const KLANGBILD_MS = 125;

/** Tonumfang (Hz): Grundton der Bassgitarre bis Obertöne der Stimme */
const VON_HZ = 98;
const BIS_HZ = 2100;
/** Nur Spitzen zählen, die so viel (dB) über ihrer Umgebung liegen: Becken und Rauschen haben keine Tonhöhe */
const SPITZE_DB = 6;
/** Umgebung einer Spitze (Bins je Seite) */
const UMGEBUNG = 12;

/** Bass, untere Mitten, Stimme, Präsenz, Höhen (Hz) */
const BAENDER: ReadonlyArray<readonly [number, number]> = [
  [40, 160],
  [160, 500],
  [500, 2000],
  [2000, 5000],
  [5000, 12000],
];
export const TOENE = 12;
export const BAND_ZAHL = BAENDER.length;

/** Klangbild eines dB-Spektrums (`KLANGBILD_FFT`): 12 Tonklassen (Amplitude), dann die Pegel der Bänder (dB) */
export function klangbild(db: ArrayLike<number>, sampleRate: number, fftSize = KLANGBILD_FFT): number[] {
  const hz = sampleRate / fftSize;
  const out = new Array<number>(TOENE + BAND_ZAHL).fill(0);
  const a = Math.max(UMGEBUNG + 1, Math.floor(VON_HZ / hz));
  const b = Math.min(db.length - UMGEBUNG - 1, Math.ceil(BIS_HZ / hz));
  let summe = 0;
  for (let i = a - UMGEBUNG; i <= a + UMGEBUNG; i++) summe += Math.max(db[i]!, -140);
  for (let i = a; i < b; i++) {
    const v = Math.max(db[i]!, -140);
    if (v > db[i - 1]! && v >= db[i + 1]! && v - summe / (2 * UMGEBUNG + 1) > SPITZE_DB) {
      // Spitze zwischen den Bins genauer bestimmen (Parabel durch drei Punkte)
      const l = Math.max(db[i - 1]!, -140);
      const r = Math.max(db[i + 1]!, -140);
      const f = (i + (0.5 * (l - r)) / Math.min(l - 2 * v + r, -1e-6)) * hz;
      const ton = 12 * Math.log2(f / 440) + 69;
      const k = Math.floor(ton);
      const anteil = ton - k;
      const amp = 10 ** (v / 20);
      out[((k % 12) + 12) % 12]! += amp * (1 - anteil);
      out[(((k + 1) % 12) + 12) % 12]! += amp * anteil;
    }
    summe += Math.max(db[i + UMGEBUNG + 1]!, -140) - Math.max(db[i - UMGEBUNG]!, -140);
  }
  BAENDER.forEach(([lo, hi], n) => {
    const von = Math.max(1, Math.floor(lo / hz));
    const bis = Math.min(db.length - 1, Math.ceil(hi / hz));
    let p = 0;
    for (let i = von; i <= bis; i++) p += 10 ** (Math.max(db[i]!, -140) / 10);
    out[TOENE + n] = 10 * Math.log10(Math.max(p / Math.max(bis - von + 1, 1), 1e-14));
  });
  return out;
}
