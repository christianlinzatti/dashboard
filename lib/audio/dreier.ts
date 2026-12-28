/**
 * Dreiertakt aus dem Mikrofon heraushören (Walzer, langsame 6/8 und 12/8) – für Songs, bei denen weder Titel noch Genre ihn
 * nennen. In jedem Takt kehrt derselbe Ablauf wieder: Gemessen wird, wie ähnlich der Klang sich nach zwei, drei, vier, sechs
 * und acht Schlägen selbst ist. Im Dreiertakt sind drei Schläge klarer als zwei und vier und sechs klarer als vier und acht.
 *
 * Gemessen an beschrifteten ganzen Songs (docs/KONZEPT.md, „Taktart aus dem Klang“): Er überhört gut die Hälfte der
 * Walzer, hält aber praktisch nie einen Vierer für einen. Zuerst das Tempo, dann der Takt: Wer die Taktlänge frei sucht,
 * findet in fast jedem zweiten Vierer eine passende Drei.
 */

/** Werte je Sekunde: so genau reicht es, und einzelne ausgelassene Bilder stören nicht */
const RATE = 50;
/** So viel Musik wird auf einmal verglichen (s) und so oft (s) */
const FENSTER_S = 20;
const SCHRITT_S = 10;
const N = RATE * FENSTER_S;
/** Um so viel muss der Dreier klarer sein (Ähnlichkeit 0..1) */
const VORSPRUNG = 0.04;
/**
 * Ein Treffer: zwei Fenster hintereinander hören ihn mit demselben Schlag. Gültig ist er erst mit einem zweiten, der ganz
 * aus anderer Musik stammt (ein Fenster später) – einzelne kommen auch in geraden Songs vor (2 von 270).
 */
const GLEICHES_TEMPO = 0.04;
/** Schlagtempo wie bei der Tempo-Schätzung (lib/audio/tempo.ts) */
const BPM_VON = 70;
const BPM_BIS = 180;
/** Längster Vergleich: acht Schläge beim langsamsten Tempo, mit etwas Luft */
const MAX_ABSTAND = Math.ceil((8 * 1.03 * 60 * RATE) / BPM_VON) + 3;

/** Grenzen der Teilbänder (Hz) */
const KANTEN = [20, 60, 120, 250, 500, 1000, 2000, 5000, 12000];
/** Teilbänder je Kanal: Bass, Mitten, Höhen – dazu alles zusammen */
const KANAELE: ReadonlyArray<readonly [number, number]> = [
  [0, 3],
  [3, 6],
  [6, 8],
];
const ALLES = KANAELE.length;

/** Gemittelter Verlauf ohne sein gleitendes Mittel (1 s), nur die Einsätze */
function einsaetze(x: Float32Array): Float32Array {
  const n = x.length;
  const at = (i: number) => (i < 0 || i >= n ? 0 : x[i]!);
  const glatt = x.map((v, i) => 0.25 * at(i - 1) + 0.5 * v + 0.25 * at(i + 1));
  const halb = RATE / 2;
  const out = new Float32Array(n);
  let summe = 0;
  for (let i = 0; i < halb; i++) summe += glatt[i]!;
  for (let i = 0; i < n; i++) {
    if (i + halb < n) summe += glatt[i + halb]!;
    if (i - halb > 0) summe -= glatt[i - halb - 1]!;
    out[i] = Math.max(0, glatt[i]! - summe / RATE);
  }
  return out;
}

/** Ähnlichkeit mit sich selbst nach 0 … `MAX_ABSTAND` Werten (1 = gleich) */
function aehnlichkeit(x: Float32Array): Float32Array {
  const n = x.length;
  const mittel = x.reduce((a, b) => a + b, 0) / n;
  const out = new Float32Array(MAX_ABSTAND + 1);
  const y = x.map((v) => v - mittel);
  for (let l = 0; l <= MAX_ABSTAND; l++) {
    let s = 0;
    for (let i = l; i < n; i++) s += y[i]! * y[i - l]!;
    out[l] = s / (n - l);
  }
  const null_ = Math.max(out[0]!, 1e-12);
  return out.map((v) => v / null_);
}

const zwischen = (a: Float32Array, l: number) => {
  const i = Math.min(a.length - 2, Math.floor(l));
  return a[i]! + (a[i + 1]! - a[i]!) * (l - i);
};

/** Schlaglänge (in Werten): wie `estimateTempo`, danach an den Vielfachen genauer gestellt */
function schlag(a: Float32Array): number {
  let best = 0;
  let bestWert = -Infinity;
  for (let l = (60 * RATE) / BPM_BIS; l <= (60 * RATE) / BPM_VON; l += 0.25) {
    const vorliebe = Math.exp(-0.5 * (Math.log2((60 * RATE) / l / 120) / 0.9) ** 2);
    const wert = (zwischen(a, l) + 0.5 * zwischen(a, 2 * l)) * vorliebe;
    if (wert > bestWert) [bestWert, best] = [wert, l];
  }
  let fein = best;
  bestWert = -Infinity;
  for (let l = best * 0.97; l <= best * 1.03; l += 0.02) {
    const wert = [1, 2, 3, 4, 6, 8].reduce((s, k) => s + zwischen(a, k * l), 0);
    if (wert > bestWert) [bestWert, fein] = [wert, l];
  }
  return fein;
}

/** Ein Fenster: um wie viel der Dreier klarer ist als der Vierer (negativ = Vierer oder unklar) und das Tempo der Schläge */
function dreierWert(kanaele: readonly Float32Array[]): { wert: number; bpm: number } {
  const alle = [...kanaele];
  alle[ALLES] = kanaele[0]!.map((_, i) => kanaele.reduce((s, k) => s + k[i]!, 0));
  const a = alle.map((k) => aehnlichkeit(einsaetze(k)));
  const l = schlag(a[ALLES]!);
  const r = 0.03 * RATE;
  /** Ähnlichkeit nach so vielen Schlägen (±30 ms), über alle Kanäle gemittelt */
  const nach = (schlaege: number) =>
    a.reduce((s, k) => {
      let max = -1;
      for (let i = Math.ceil(schlaege * l - r); i <= schlaege * l + r && i < k.length; i++) max = Math.max(max, k[i]!);
      return s + max;
    }, 0) / a.length;
  const vier = nach(4);
  // schwächer als anderthalb Schläge: dann ist der gefundene Schlag keiner (z. B. punktierte Viertel im Vierer)
  const wert = nach(1) > nach(1.5) ? Math.min(nach(3) - Math.max(nach(2), vier), nach(6) - Math.max(vier, nach(8))) : -1;
  return { wert, bpm: (60 * RATE) / l };
}

/** Hört laufend mit; `push` meldet das Tempo der Schläge, sobald (und solange) der Dreiertakt sicher ist */
export class DreierOhr {
  private readonly prev = new Float32Array(4096);
  private kalt = true;
  private readonly ring = KANAELE.map(() => new Float32Array(N));
  /** laufender Wert (Zeit × RATE), bis zu dem der Ring gefüllt ist */
  private pos = -1;
  private seit = 0;
  private gefuellt = 0;
  private letztes: number | null = null;
  private erster: { pos: number; bpm: number } | null = null;

  /** dB-Spektrum zur Audio-Zeit `t` (s) */
  push(db: ArrayLike<number>, sampleRate: number, fftSize: number, t: number): number | null {
    const hz = sampleRate / fftSize;
    const pos = Math.floor(t * RATE);
    if (this.pos < 0 || pos < this.pos || pos - this.pos > RATE) this.leeren(pos);
    // Werte seit dem letzten Bild (meist einer oder keiner); ausgelassene bekommen ihren Anteil vom Anstieg
    const neu = pos - this.pos;
    for (let i = this.pos + 1; i <= pos; i++) for (const k of this.ring) k[i % N] = 0;
    this.pos = pos;
    this.gefuellt += neu;
    this.seit += neu;
    const baender = new Array<number>(KANTEN.length - 1).fill(0);
    for (let b = 0; b < baender.length; b++) {
      const von = Math.max(1, Math.floor(KANTEN[b]! / hz));
      const bis = Math.min(db.length, Math.max(von + 1, Math.floor(KANTEN[b + 1]! / hz)));
      let s = 0;
      for (let i = von; i < bis; i++) {
        const v = Math.max(db[i]!, -100);
        s += Math.max(0, v - this.prev[i]!);
        this.prev[i] = v;
      }
      baender[b] = s / (bis - von);
    }
    if (this.kalt) {
      this.kalt = false;
      return null;
    }
    KANAELE.forEach(([von, bis], k) => {
      let s = 0;
      for (let b = von; b < bis; b++) s += baender[b]!;
      for (let i = 0; i < Math.max(1, neu); i++) this.ring[k]![(pos - i) % N]! += s / Math.max(1, neu);
    });
    if (this.gefuellt < N || this.seit < RATE * SCHRITT_S) return null;
    this.seit = 0;
    const ab = (pos + 1) % N;
    const { wert, bpm } = dreierWert(this.ring.map((k) => Float32Array.from({ length: N }, (_, i) => k[(ab + i) % N]!)));
    const vorher = this.letztes;
    this.letztes = wert > VORSPRUNG ? bpm : null;
    if (!this.letztes || !vorher || Math.abs(bpm / vorher - 1) >= GLEICHES_TEMPO) return null;
    if (!this.erster || Math.abs(bpm / this.erster.bpm - 1) >= GLEICHES_TEMPO) this.erster = { pos, bpm };
    return pos - this.erster.pos >= N ? bpm : null;
  }

  /** Songwechsel: nichts vom vorigen Song mitnehmen */
  reset() {
    this.pos = -1;
    this.letztes = null;
    this.erster = null;
  }

  private leeren(pos: number) {
    this.pos = pos;
    this.gefuellt = this.seit = 0;
    this.kalt = true;
    this.letztes = null;
    for (const k of this.ring) k.fill(0);
  }
}
