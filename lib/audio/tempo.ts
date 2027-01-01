/**
 * Tempo-Schätzung aus einer Onset-Hüllkurve (z. B. 100 Werte/s über 8 s):
 * Autokorrelation im Bereich 70–180 BPM, Oberton-Verstärkung und eine sanfte Vorliebe für
 * ~120 BPM gegen Oktavfehler (Halb-/Doppeltempo). Die Phase gibt an, wann der letzte Schlag war.
 *
 * Spielt ein Muster aus Sechzehnteln, passt manchmal ein krummer Abstand besser als der Schlag: 125 BPM klingen dann wie 100.
 * Der echte Schlag verrät sich daran, dass auch zwei, drei und vier Abstände weiter etwas kommt, vor allem die Bassdrum (`geradegerueckt`).
 */
type TempoEstimate = {
  bpm: number;
  /** 0..1 – wie deutlich der Puls ist */
  confidence: number;
  /** Frames seit dem letzten Schlag (bezogen auf das Ende der Hüllkurve) */
  framesSinceBeat: number;
};

/** Krumme Verhältnisse, in denen ein Muster den Schlag vortäuscht; halb und doppelt zählen nicht, dort tanzt die Bühne trotzdem auf dem Schlag */
const KRUMM = [4 / 5, 5 / 4, 2 / 3, 3 / 2, 3 / 4, 4 / 3];
/** so viele Abstände weit muss es passen, und so viel besser als der erste Fund */
const WEIT = 4;
const BESSER = 1.1;
/** einzelne laute Schläge der Bassdrum zählen höchstens so viel Mal so viel wie der Durchschnitt */
const KAPPE_TIEF = 8;

/** Nur was über dem Mittelwert liegt (Einsätze) und seine Energie */
function einsaetze(env: ArrayLike<number>, kappe = Infinity): { x: Float32Array; energie: number } {
  const n = env.length;
  let mittel = 0;
  for (let i = 0; i < n; i++) mittel += env[i]!;
  mittel /= n;
  const x = new Float32Array(n);
  let energie = 0;
  for (let i = 0; i < n; i++) {
    x[i] = Math.max(Math.min(env[i]!, kappe * mittel) - mittel, 0);
    energie += x[i]! * x[i]!;
  }
  return { x, energie };
}

/** Wie ähnlich sich die Hülle nach 1, 2, … Bildern ist */
function autokorrelation(x: Float32Array, abstaende: number): Float32Array {
  const n = x.length;
  const ac = new Float32Array(Math.min(n, abstaende));
  for (let lag = 1; lag < ac.length; lag++) {
    let s = 0;
    for (let i = lag; i < n; i++) s += x[i]! * x[i - lag]!;
    ac[lag] = s / (n - lag);
  }
  return ac;
}

/** Scheitel der Parabel um den Abstand `lag`: genauer als ein Bild */
function scheitel(ac: Float32Array, lag: number): number {
  const [l, m, r] = [ac[lag - 1] ?? ac[lag]!, ac[lag]!, ac[lag + 1] ?? ac[lag]!];
  const d = l - 2 * m + r;
  return lag + (d ? Math.max(-0.5, Math.min(0.5, (0.5 * (l - r)) / d)) : 0);
}

/** Nimmt statt `best` einen Abstand in krummem Verhältnis dazu, wenn er über vier Schläge deutlich besser passt */
function geradegerueckt(ac: Float32Array, passt: (lag: number) => number, best: number, von: number, bis: number): number {
  const weit = (lag: number) => {
    let summe = 0;
    let zahl = 0;
    for (let k = 1; k <= WEIT && k * lag + 2 < ac.length; k++, zahl++) {
      const m = Math.round(k * lag);
      summe += Math.max(passt(m - 1), passt(m), passt(m + 1));
    }
    return zahl ? summe / zahl : 0;
  };
  const genau = scheitel(ac, best);
  let hoechstens = BESSER * weit(genau);
  let neu = best;
  for (const q of KRUMM) {
    const ziel = genau * q;
    if (ziel < von || ziel > bis) continue;
    let lag = Math.round(ziel);
    const mitte = lag;
    for (let i = mitte - 2; i <= mitte + 2; i++) if (ac[i]! > ac[lag]!) lag = i;
    const w = weit(scheitel(ac, lag));
    if (w > hoechstens) {
      hoechstens = w;
      neu = lag;
    }
  }
  return neu;
}

/** `tief`: dieselbe Hüllkurve nur für die Tiefen (Bassdrum) */
export function estimateTempo(
  env: ArrayLike<number>,
  frameRate: number,
  range: [number, number] = [70, 180],
  tief?: ArrayLike<number>,
): TempoEstimate | null {
  const n = env.length;
  if (n < frameRate * 3) return null;

  const { x, energie } = einsaetze(env);
  if (energie <= 1e-12) return null;

  const minLag = Math.max(2, Math.floor((60 * frameRate) / range[1]));
  const maxLag = Math.min(Math.floor(n / 2), Math.ceil((60 * frameRate) / range[0]));
  const ac = autokorrelation(x, WEIT * maxLag + 6);

  let best = -1;
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * frameRate) / lag;
    // Oberton: echter Puls korreliert auch beim doppelten Abstand
    const harmonic = ac[lag]! + 0.5 * (ac[2 * lag] ?? 0);
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
    const score = harmonic * prior;
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  if (best < 0) return null;

  const ac0 = energie / n;
  const bass = tief && einsaetze(tief, KAPPE_TIEF);
  const acBass = bass && bass.energie > 1e-12 ? autokorrelation(bass.x, ac.length) : null;
  const acBass0 = bass ? bass.energie / n : 1;
  const passt = (lag: number) => (ac[lag] ?? 0) / ac0 + (acBass?.[lag] ?? 0) / acBass0;
  best = geradegerueckt(ac, passt, best, minLag, maxLag);

  const period = scheitel(ac, best);
  const bpm = (60 * frameRate) / period;

  // Phase: Kammfilter über die Hüllkurve, rückwärts vom Ende
  const p = Math.round(period);
  let bestPhase = 0;
  let bestSum = -Infinity;
  for (let phi = 0; phi < p; phi++) {
    let s = 0;
    for (let k = n - 1 - phi; k >= 0; k -= period) s += x[Math.round(k)] ?? 0;
    if (s > bestSum) {
      bestSum = s;
      bestPhase = phi;
    }
  }

  // Sicherheit = wie stark der Puls über der mittleren Korrelation liegt (Rauschen ≈ 0)
  let acMean = 0;
  for (let lag = minLag; lag <= maxLag; lag++) acMean += ac[lag]!;
  acMean /= maxLag - minLag + 1;
  const confidence = (ac[best]! - acMean) / Math.max(ac0 - acMean, 1e-12);
  return { bpm, confidence: Math.max(0, Math.min(1, confidence)), framesSinceBeat: bestPhase };
}
