import { neben } from "./lock";

/**
 * Hört heraus, welcher der vier Schläge die Eins ist, wenn der Schlag schon feststeht (lib/audio/schlag-ohr.ts). Zu jedem Schlag merkt
 * es sich, was dort neu einsetzt, was einen halben Schlag später kommt, wie laut es ist und ob der Akkord wechselt. Auf der Eins liegen
 * meist Bassdrum, Bass und der neue Akkord, auf zwei und vier die Snare. Verglichen werden die vier Stellen im Takt über bis zu 16 Takte.
 *
 * Im Techno sagt das wenig: jeder Schlag klingt gleich, Akkorde fehlen oft. Dort zählt, wo Bassdrum, Becken oder Bass ein- und aussetzen –
 * das geschieht fast immer auf einer Eins. Diese Umbrüche sammelt es über den ganzen Song.
 *
 * Die Gewichte sind an 250 Ausschnitten (30 s) gelernt und an 45 ganzen Songs geprüft, die dabei nicht vorkamen (docs/KONZEPT.md, „Eins im
 * Takt“): In gut der Hälfte der Zeit ist es sich sicher, dann stimmt es fast immer. Sonst sagt es nichts – eine falsche Eins wäre
 * schlimmer als keine.
 */

/** Teilbänder (Hz): Bassdrum und Bass, tiefe Mitten, Stimme und Gitarren, Snare, Präsenz, Becken */
const BAENDER: ReadonlyArray<readonly [number, number]> = [
  [30, 150],
  [150, 400],
  [400, 1200],
  [1200, 3000],
  [3000, 6000],
  [6000, 10500],
];
/**
 * So sehr spricht jedes Merkmal für die Eins (erste Spalte) und dafür, dass es auf zwei, drei oder vier liegt (gelernt). Zeilen: Einsätze je
 * Teilband auf dem Schlag, dann auf dem „und“, Pegel je Teilband, Akkordwechsel, Wechsel des Basstons.
 */
const GEWICHTE: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.48, -0.12, -0.16, -0.21],
  [0.03, 0.16, -0.19, 0],
  [0, 0.16, -0.13, -0.03],
  [-0.08, 0.22, -0.19, 0.05],
  [-0.17, 0.08, 0, 0.08],
  [-0.04, 0, -0.01, 0.04],
  [-0.18, 0.13, 0.02, 0.03],
  [-0.31, 0.05, 0.25, 0.02],
  [-0.09, -0.06, -0.01, 0.15],
  [-0.13, 0, 0.22, -0.09],
  [-0.06, -0.17, 0.1, 0.14],
  [-0.1, -0.09, 0.11, 0.08],
  [0.54, -0.55, -0.07, 0.08],
  [-0.07, 0.02, -0.15, 0.21],
  [0.27, -0.29, 0.11, -0.09],
  [0.1, -0.09, -0.12, 0.11],
  [-0.13, 0.2, -0.14, 0.07],
  [-0.09, 0.14, -0.32, 0.27],
  [0.96, -0.46, -0.28, -0.21],
  [0.67, -0.44, -0.25, 0.01],
];
/** Einsätze zählen so weit (s) vor und nach dem Schlag */
const VOR_S = 0.04;
const NACH_S = 0.1;
/** Das Fenster für die Tonhöhen ist lang: sie gelten für die Zeit so viel (s) davor */
const TON_S = 0.17;
/** so lange (s) nach seinem Ende ist ein Schlag ganz gehört */
const FERTIG_S = 0.3;
/** So lange (s) hebt es Gehörtes auf und zählt ohne neuen Schlag weiter */
const PUFFER_S = 20;
const WEITER_S = 15;
/** ab hier (Schläge) ist der gehörte Schlag ein anderer: neu zählen */
const SPRUNG = 0.25;
/** Schläge, die verglichen werden, und so viele braucht es mindestens */
const MAX_SCHLAEGE = 64;
const MIN_SCHLAEGE = 16;
/** so sicher (0..1) muss die Stelle sein, und das so viele Schläge hintereinander */
const SICHER = 0.85;
const FOLGE = 4;
/** Umbruch: der Pegel je Teilband über so viele Schläge davor und danach */
const UMBRUCH = 8;
/** so viel Mal so stark wie der Durchschnitt muss er sein, und mehr als das zählt er nicht */
const UMBRUCH_AB = 1.5;
const UMBRUCH_MAX = 6;
/**
 * Gewicht je Umbruch. Mehr machte es im Techno öfter sicher, aber in Songs mit Gesang öfter falsch (gemessen an 78 Techno-Stücken und
 * 40 Songs, docs/KONZEPT.md, „Mit echtem Techno gemessen“)
 */
const UMBRUCH_GEWICHT = 0.2;
/** so viele Schläge weit zurück zählen Umbrüche */
const MAX_UMBRUECHE = 600;
/** Der Akkordwechsel vergleicht so viele Schläge davor und danach */
const AKKORD = 2;

type Bild = { t: number; einsatz: number[]; pegel: number[] };
type Ton = { t: number; toene: number[]; bass: number[] };
type Schlag = { n: number; werte: number[]; toene: number[]; bass: number[] };
type Umbruch = { n: number; staerke: number };

const summe = (w: readonly number[]) => w.reduce((a, b) => a + b, 0);
/** Mittelwert je Spalte */
const mittel = (zeilen: readonly (readonly number[])[]) =>
  zeilen[0]!.map((_, i) => zeilen.reduce((a, z) => a + z[i]!, 0) / zeilen.length);

/** Wie sehr sich die Töne an der Stelle `k` ändern (0 = gar nicht, 1 = ganz andere) */
function wechsel(s: readonly Schlag[], k: number, was: "toene" | "bass"): number {
  if (!k) return 0;
  const davor = mittel(s.slice(Math.max(0, k - AKKORD), k).map((x) => x[was]));
  const danach = mittel(s.slice(k, k + AKKORD).map((x) => x[was]));
  const laenge = Math.sqrt(summe(davor.map((v) => v * v)) * summe(danach.map((v) => v * v)));
  return 1 - summe(davor.map((v, i) => v * danach[i]!)) / Math.max(1e-9, laenge);
}

/**
 * Wie sehr sich die Pegel am Schlag `k` auf Dauer ändern. Zählt nur, soweit es auf genau diesem Schlag geschieht: ein Becken, das
 * langsam lauter wird, verrät keine Eins.
 */
function umbruch(s: readonly Schlag[], k: number): number {
  const pegel = s.slice(k - UMBRUCH, k + UMBRUCH).map((x) => x.werte.slice(2 * BAENDER.length));
  const davor = mittel(pegel.slice(0, UMBRUCH));
  const danach = mittel(pegel.slice(UMBRUCH));
  return summe(
    davor.map((v, i) => {
      const d = Math.abs(danach[i]! - v);
      return d * Math.min(1, Math.abs(pegel[UMBRUCH]![i]! - pegel[UMBRUCH - 1]![i]!) / (d + 1));
    }),
  );
}

/** Was die Umbrüche je Stelle im Takt dafür sagen, dass dort die Eins liegt */
function ausUmbruechen(u: readonly Umbruch[]): number[] {
  const punkte = [0, 0, 0, 0];
  const mittlere = summe(u.map((x) => x.staerke)) / Math.max(1, u.length) + 1e-6;
  u.forEach(({ n, staerke }, k) => {
    if (staerke <= UMBRUCH_AB * mittlere) return;
    // nur der stärkste weit und breit
    if (u.slice(Math.max(0, k - UMBRUCH), k + UMBRUCH + 1).some((x) => x.staerke > staerke)) return;
    punkte[n % 4]! += UMBRUCH_GEWICHT * Math.min(staerke / mittlere, UMBRUCH_MAX);
  });
  return punkte;
}

/** Auf welcher der vier Stellen (gezählte Schläge modulo 4) die Eins liegt, und wie sicher (0..1) */
function einsIn(s: readonly Schlag[], umbrueche: readonly Umbruch[]): { stelle: number; sicher: number } {
  const zeilen = s.map((x, k) => [...x.werte, wechsel(s, k, "toene"), wechsel(s, k, "bass")]);
  const m = mittel(zeilen);
  const streuung = mittel(zeilen.map((z) => z.map((v, i) => (v - m[i]!) ** 2))).map((v) => Math.sqrt(v) + 1e-6);
  const jeStelle = [0, 1, 2, 3].map((p) =>
    mittel(zeilen.filter((_, k) => s[k]!.n % 4 === p)).map((v, i) => (v - m[i]!) / streuung[i]!),
  );
  const dazu = ausUmbruechen(umbrueche);
  const punkte = [0, 1, 2, 3].map(
    (p) => dazu[p]! + summe(GEWICHTE.flatMap((g, i) => g.map((w, j) => w * jeStelle[(p + j) % 4]![i]!))),
  );
  const best = Math.max(...punkte);
  return { stelle: punkte.indexOf(best), sicher: 1 / summe(punkte.map((x) => Math.exp(x - best))) };
}

export class EinsOhr {
  private vorher: Float32Array | null = null;
  private bilder: Bild[] = [];
  private toene: Ton[] = [];
  private schlaege: Schlag[] = [];
  private umbrueche: Umbruch[] = [];
  /** nächster Schlag, der noch nicht ganz gehört ist */
  private offen: { t: number; n: number } | null = null;
  private bpm = 0;
  private stelle = -1;
  private folge = 0;

  /** Nächstes dB-Spektrum (kurzes Fenster) zur Zeit `t` (s) */
  bild(db: ArrayLike<number>, sampleRate: number, fft: number, t: number) {
    const hz = sampleRate / fft;
    const alt = this.vorher;
    const neu = (this.vorher ??= new Float32Array(Math.ceil(BAENDER.at(-1)![1] / hz) + 1));
    const einsatz: number[] = [];
    const pegel: number[] = [];
    for (const [lo, hi] of BAENDER) {
      const a = Math.max(1, Math.floor(lo / hz));
      const b = Math.min(db.length, Math.max(a + 1, Math.floor(hi / hz)));
      let mehr = 0;
      let alles = 0;
      for (let i = a; i < b; i++) {
        const v = Math.max(db[i]!, -100);
        if (alt) mehr += Math.max(0, v - alt[i]!);
        neu[i] = v;
        alles += v;
      }
      einsatz.push(mehr / (b - a));
      pegel.push(alles / (b - a));
    }
    this.bilder.push({ t, einsatz, pegel });
    if (this.bilder[0]!.t < t - PUFFER_S - 2) this.bilder = this.bilder.filter((x) => x.t > t - PUFFER_S);
  }

  /** Tonklassen zur Zeit `t` (s): über alles und nur im Bass */
  ton(toene: readonly number[], bass: readonly number[], t: number) {
    this.toene.push({ t, toene: toene.map(Math.sqrt), bass: bass.map(Math.sqrt) });
    if (this.toene[0]!.t < t - PUFFER_S - 2) this.toene = this.toene.filter((x) => x.t > t - PUFFER_S);
  }

  /** Gehörter Schlag (s) zur Zeit `jetzt`: gibt die Zeit einer Eins zurück, sobald sie sicher ist, sonst null */
  schlag(s: number, bpm: number, jetzt: number): number | null {
    const l = 60 / bpm;
    const o = this.offen;
    if (!o || bpm !== this.bpm || s - o.t > WEITER_S || Math.abs(neben(o.t, s, l)) > SPRUNG * l) {
      this.neuZaehlen();
      this.bpm = bpm;
      this.offen = { t: s, n: 0 };
      return null;
    }
    let eins: number | null = null;
    let { n } = o;
    let t = s - Math.round((s - o.t) / l) * l;
    for (; t + l + FERTIG_S <= jetzt; t += l, n++) {
      if (!this.dazu(t, n, l) || this.schlaege.length < MIN_SCHLAEGE) continue;
      const { stelle, sicher } = einsIn(this.schlaege, this.umbrueche);
      this.folge = sicher < SICHER ? 0 : stelle === this.stelle ? this.folge + 1 : 1;
      this.stelle = stelle;
      if (this.folge >= FOLGE) eins = t - ((n - stelle + 4) % 4) * l;
    }
    this.offen = { t, n };
    return eins;
  }

  /** Was vom Schlag bei `t` (s) bis zum nächsten zu hören war; false: nichts aufgenommen */
  private dazu(t: number, n: number, l: number): boolean {
    const staerkste = (um: number) => {
      const nah = this.bilder.filter((f) => f.t >= um - VOR_S && f.t <= um + NACH_S);
      return BAENDER.map((_, i) => nah.reduce((m, f) => Math.max(m, f.einsatz[i]!), 0));
    };
    const ganz = this.bilder.filter((f) => f.t >= t && f.t < t + l);
    const toene = this.toene.filter((f) => f.t >= t + TON_S && f.t < t + l + TON_S);
    if (!ganz.length || !toene.length) return false;
    this.schlaege.push({
      n,
      werte: [...staerkste(t), ...staerkste(t + l / 2), ...mittel(ganz.map((f) => f.pegel))],
      toene: mittel(toene.map((f) => f.toene)),
      bass: mittel(toene.map((f) => f.bass)),
    });
    if (this.schlaege.length > MAX_SCHLAEGE) this.schlaege.shift();
    const k = this.schlaege.length - UMBRUCH;
    if (k >= UMBRUCH) this.umbrueche.push({ n: this.schlaege[k]!.n, staerke: umbruch(this.schlaege, k) });
    if (this.umbrueche.length > MAX_UMBRUECHE) this.umbrueche.shift();
    return true;
  }

  /** Der Schlag ist gesprungen: welcher der vier er ist, ist wieder offen */
  neuZaehlen() {
    this.schlaege = [];
    this.umbrueche = [];
    this.offen = null;
    this.stelle = -1;
    this.folge = 0;
  }

  /** Neuer Song */
  reset() {
    this.neuZaehlen();
    this.vorher = null;
    this.bilder = [];
    this.toene = [];
  }
}
