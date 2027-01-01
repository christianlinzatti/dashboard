import { GENAUER, neben } from "./lock";

/**
 * Hört heraus, wo der Schlag liegt, wenn das Tempo schon bekannt ist (Deezer, ReccoBeats, Song-Gedächtnis oder vom Mikrofon
 * eingerastet). Dann ist nur noch die Lage zu finden, und dafür reichen zwei bis vier Sekunden: Die Einsätze der letzten Sekunden
 * werden auf einen Schlag übereinandergelegt, und wo sie sich häufen, liegt er.
 *
 * Sicher ist er erst, wenn beide Hälften des Gehörten dieselbe Stelle nennen, das Tempo zu den Abständen der Einsätze passt und
 * das dreimal hintereinander. Zwischen Schlag und „und“ entscheidet im Zweifel die Bassdrum: Im Techno ist die Hi-Hat dazwischen
 * oft lauter.
 *
 * Gemessen an 407 Stücken (docs/KONZEPT.md, „Schlag in den ersten Sekunden“): nach 5 s liegt das Raster bei fast zwei Dritteln
 * richtig, vorher gab es dort noch keins; wo eins da ist, stimmt es in neun von zehn Fällen.
 */
const MAX_BILDER = 600;
/** Bilder je Sekunde, auf die das Gehörte für den Vergleich der Abstände gebracht wird */
const RASTER = 100;
/** so weit zurück (s) hört es, und so viel braucht es mindestens */
const FENSTER_S = 5;
const MINDESTENS_S = 1.5;
/** so oft (s) wird gerechnet */
const ALLE_S = 0.25;
/** einzelne laute Einsätze (Songbeginn, Becken) zählen höchstens so viel Mal so viel wie der Durchschnitt */
const KAPPE = 4;
/** In den Tiefen ist es still bis auf die Bassdrum: mit derselben Kappe bliebe von 6:1 gegen die Hi-Hat nicht einmal 3:1 übrig */
const KAPPE_TIEF = 8;
/** Teile, in die ein Schlag geteilt wird */
const TEILE = 24;
/** so viel stärker als der Durchschnitt muss die Stelle sein */
const KONTRAST = 1.5;
/** so weit (Schläge) dürfen die beiden Hälften und zwei Messungen hintereinander auseinanderliegen */
const HAELFTEN = 0.12;
const FOLGE = 0.1;
/** so viele Messungen hintereinander müssen übereinstimmen – und so viele, damit eine neue Stelle die alte ablöst */
const SICHER = 3;
const UMZUG = 8;
/** so viel stärker muss die Bassdrum einen halben Schlag weiter sein, damit sie gilt */
const BASS = 3;
/** näher (Schläge) an der bisherigen Stelle ist es dieselbe */
const NAH = 0.2;
/** So gut muss der Abstand eines Schlags zu den Einsätzen passen, verglichen mit dem besten (1) und dem Durchschnitt (0) */
const PASST = 0.5;
/** Abstände (s) für diesen Vergleich: etwa 65 bis 215 BPM, in Schritten von 10 ms */
const ABSTAENDE = Array.from({ length: 63 }, (_, i) => 0.28 + i * 0.01);

/** Abstand in Schlägen, auf ±½ gefaltet */
const weg = (a: number, b: number, schlagS: number) => neben(a, b, schlagS) / schlagS;

/** Zeit (s), Einsatz über alle Töne und nur in den Tiefen */
type Einsatz = { t: number; x: number; tief: number };

/** Gehörtes auf einen Schlag übereinandergelegt: Stärke je Teil des Schlags, geglättet */
function profil(e: Einsatz[], schlagS: number, was: "x" | "tief"): Float64Array {
  const summe = new Float64Array(TEILE);
  const zahl = new Float64Array(TEILE);
  for (const o of e) {
    const x = o[was];
    const q = (((o.t / schlagS) % 1) + 1) % 1;
    const a = Math.floor(q * TEILE) % TEILE;
    const f = q * TEILE - Math.floor(q * TEILE);
    const b = (a + 1) % TEILE;
    summe[a]! += x * (1 - f);
    zahl[a]! += 1 - f;
    summe[b]! += x * f;
    zahl[b]! += f;
  }
  const roh = summe.map((s, i) => s / Math.max(zahl[i]!, 1e-9));
  return roh.map((v, i) => (nachbar(roh, i - 1) + 2 * v + nachbar(roh, i + 1)) / 4);
}

const nachbar = (w: Float64Array, i: number) => w[(i + TEILE) % TEILE]!;

/** Lage des Schlags (s, 0 bis `schlagS`) und wie deutlich er heraussticht */
function kamm(e: Einsatz[], schlagS: number): { lage: number; kontrast: number } {
  const glatt = profil(e, schlagS, "x");
  const k = glatt.indexOf(Math.max(...glatt));
  const [l, m, r] = [nachbar(glatt, k - 1), glatt[k]!, nachbar(glatt, k + 1)];
  // zwischen den Teilen: Scheitel der Parabel durch die drei höchsten
  const d = l - 2 * m + r;
  const fein = d ? Math.max(-0.5, Math.min(0.5, (0.5 * (l - r)) / d)) : 0;
  const mittel = glatt.reduce((a, b) => a + b, 0) / TEILE;
  return { lage: (((k + fein) / TEILE + 1) % 1) * schlagS, kontrast: mittel > 0 ? m / mittel : 0 };
}

/** Wie gut die Einsätze zu einem Abstand von `schlagS` passen: 1 = kein anderer passt besser, 0 = nicht besser als der Durchschnitt */
function passt(e: Einsatz[], schlagS: number): number {
  // auf gleichen Abstand bringen: auf langsamen Geräten fehlen Bilder
  const ab = e[0]!.t;
  const x = new Float64Array(Math.round((e.at(-1)!.t - ab) * RASTER) + 1);
  for (const o of e) {
    const i = Math.round((o.t - ab) * RASTER);
    x[i] = Math.max(x[i]!, o.x);
  }
  const gleich = (s: number) => {
    const n = Math.round(s * RASTER);
    let sum = 0;
    for (let i = n; i < x.length; i++) sum += x[i]! * x[i - n]!;
    return sum / (x.length - n);
  };
  const alle = ABSTAENDE.filter((s) => s < x.length / RASTER / 2).map(gleich);
  const mittel = alle.reduce((a, b) => a + b, 0) / alle.length;
  const best = Math.max(...alle);
  const hier = Math.max(...[-0.01, 0, 0.01].map((d) => gleich(schlagS + d)));
  return best > mittel ? (hier - mittel) / (best - mittel) : 0;
}

/** Spielt die Bassdrum deutlich auf der Stelle `lage` (1) oder einen halben Schlag weiter (-1)? 0 = nicht zu sagen */
function bassdrum(e: Einsatz[], schlagS: number, lage: number): -1 | 0 | 1 {
  const p = profil(e, schlagS, "tief");
  const k = Math.round((lage / schlagS) * TEILE);
  const um = (i: number) => Math.max(nachbar(p, (i % TEILE) - 1), nachbar(p, i % TEILE), nachbar(p, (i + 1) % TEILE));
  const [hier, dort] = [um(k), um(k + TEILE / 2)];
  return dort > BASS * hier ? -1 : hier > BASS * dort ? 1 : 0;
}

export class SchlagOhr {
  private gehoert: Einsatz[] = [];
  private bpm: number | null = null;
  private rechneAb = 0;
  /** Schlag (s) der letzten Messung und der letzte sichere */
  private vorher: number | null = null;
  private stelle: number | null = null;
  private folge = 0;

  /**
   * Nächster Einsatz-Wert zur Zeit `t` (s), derselbe nur für die Tiefen, und das Tempo, in dem getanzt wird (null: nur geraten). Gibt die Zeit eines Schlags
   * zurück, sooft er sicher zu hören ist, sonst null.
   */
  push(einsatz: number, tief: number, t: number, bpm: number | null): number | null {
    this.gehoert.push({ t, x: einsatz, tief });
    if (this.gehoert.length > MAX_BILDER) this.gehoert.splice(0, this.gehoert.length - MAX_BILDER);
    if (bpm !== this.bpm) {
      // was schon gehört ist, bleibt: mit dem neuen Tempo ist die Stelle gleich gefunden
      if (!bpm || !this.bpm || Math.abs(bpm / this.bpm - 1) > GENAUER) {
        this.vorher = this.stelle = null;
        this.folge = 0;
      }
      this.bpm = bpm;
      this.rechneAb = 0;
    }
    if (!bpm || t < this.rechneAb) return null;
    const ab = this.gehoert.findIndex((e) => e.t > t - FENSTER_S);
    const fenster = this.gehoert.slice(ab);
    if (t - fenster[0]!.t < MINDESTENS_S - 0.02 || fenster.length < 30) return null;
    this.rechneAb = t + ALLE_S - 0.001;
    return this.hoere(fenster, 60 / bpm);
  }

  private hoere(roh: Einsatz[], schlagS: number): number | null {
    const ueber = (was: "x" | "tief") => {
      const mittel = roh.reduce((s, e) => s + e[was], 0) / roh.length;
      return (v: number) => Math.max(0, Math.min(v, (was === "x" ? KAPPE : KAPPE_TIEF) * mittel) - mittel);
    };
    const [alles, tiefe] = [ueber("x"), ueber("tief")];
    const e = roh.map(({ t, x, tief }) => ({ t, x: alles(x), tief: tiefe(tief) }));
    const { lage, kontrast } = kamm(e, schlagS);
    const halb = e.length >> 1;
    const einig = [e.slice(0, halb), e.slice(halb)].every((h) => Math.abs(weg(kamm(h, schlagS).lage, lage, schlagS)) < HAELFTEN);
    const gut = kontrast >= KONTRAST && einig && passt(e, schlagS) >= PASST;
    const jetzt = e.at(-1)!.t;
    const bass = bassdrum(e, schlagS, lage);
    const auf = bass < 0 ? lage + schlagS / 2 : lage;
    const schlag = auf + Math.floor((jetzt - auf) / schlagS) * schlagS;
    const gleich = this.vorher === null || Math.abs(weg(schlag, this.vorher, schlagS)) < FOLGE;
    this.vorher = schlag;
    this.folge = gut ? (gleich ? this.folge + 1 : 1) : 0;
    const weit = this.stelle === null ? 0 : Math.abs(weg(schlag, this.stelle, schlagS));
    const bleibt = this.stelle !== null && weit < NAH;
    // ohne Bassdrum (Breakdown) ist oft nur die Hi-Hat dazwischen zu hören: kein Grund, um einen halben Schlag zu rücken
    if (!bass && weit > 0.5 - NAH) return null;
    if (!gut || this.folge < (this.stelle === null ? SICHER : bleibt ? 1 : UMZUG)) return null;
    return (this.stelle = schlag);
  }

  /** Neuer Song: der Schlag des alten gilt nicht mehr */
  reset() {
    this.gehoert = [];
    this.bpm = this.vorher = this.stelle = null;
    this.folge = this.rechneAb = 0;
  }
}
