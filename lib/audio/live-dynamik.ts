import type { DrumOnsets } from "./drums";
import { smooth, toDb } from "./features";

/**
 * Live-Dynamik aus dem Mikrofon: was die Band gerade macht, ohne Vorwissen über den Song (Drops und Breaks erkennt
 * dynamics.ts). Verglichen wird immer mit dem Song selbst – wie laut Bass und Höhen und wie dicht das Schlagzeug in
 * seinem Groove sind –, deshalb gelten die Schwellen unabhängig von Lautstärke und Mikrofon-Abstand:
 *
 * - **Breakdown**: Bass und Schlagzeug setzen aus, die Musik läuft weiter (Flächen, Klavier, Gesang)
 * - **A cappella**: wie Breakdown, dazu fehlen die Höhen (Becken), es wird gesungen, und zwischen den Wörtern wird es
 *   fast still (bei Begleitung klingt immer etwas weiter)
 * - **Solo**: niemand singt, der Groove läuft, und ein Instrument führt mit einer beweglichen Melodie – so laut wie sonst
 *   die Stimme (Riffs und Flächen dahinter sind leiser)
 * - **Schlagzeug-Solo**: das Schlagzeug läuft weiter, aber zwischen den Schlägen klingt nichts mehr nach
 * - **Fill**: auf den Trommeln ist einen Schlag lang mehr los als irgendwann in den letzten vier Takten – die Zahl der
 *   Schläge allein taugt nicht, in dichter Musik zählt die Analyse auch Gitarren und Synthesizer als Trommeln
 *
 * Ob gesungen wird, weiß die Bühne aus den synchronen Lyrics (`gesang`) – am Klang allein lassen sich Stimme und
 * Melodieinstrument nicht trennen. Ohne synchrone Lyrics (`null`) gibt es darum weder A cappella noch Melodie-Solo.
 */
export type DynamikArt = "breakdown" | "acappella" | "solo" | "schlagzeugsolo";

export type DynamikFrame = {
  /** Audio-Zeit (s) und Abstand zum letzten Frame */
  t: number;
  dt: number;
  /** Bandleistungen (`bandPowers`) */
  powers: readonly number[];
  /** normalisierte Energie 0..1 (`EnergyMeter`) */
  energy: number;
  drums: DrumOnsets;
  /** Anstieg in den tiefen Mitten (dB): wie viel gerade auf Snare und Toms los ist (`DrumDetector.trommeln`) */
  trommeln: number;
  /** Melodie: wie weit der stärkste Ton herausragt (dB), wie laut (dB) und welcher er ist (Halbton), s. `leadOf` */
  lead: Lead;
  /** wird gerade gesungen? null = unbekannt (keine synchronen Lyrics) */
  gesang: boolean | null;
  /** Länge eines Schlags (s) */
  beatS: number;
};

export type Lead = { ragtDb: number; ton: number; db: number };

/** Bereich der Melodie (Hz): über den Grundtönen von Toms und Bass, unter dem Zischen der Becken */
const LEAD_HZ = [350, 3500] as const;

/** Nachbarschaft, gegen die der Ton gemessen wird: so viele Bins zu jeder Seite, ohne die nächsten beiden (Fenster) */
const LEAD_UM = 12;

/**
 * Stärkster Ton im Melodiebereich: wie weit er über seine Nachbarschaft im Spektrum ragt (dB; Trommeln und Rauschen
 * bleiben unter ≈ 12, ein gehaltener Ton liegt ab ≈ 18) – gegen die Nachbarn, nicht gegen den ganzen Bereich, weil
 * Musik zu den Höhen hin ohnehin leiser wird.
 */
export function leadOf(db: ArrayLike<number>, sampleRate: number, fftSize: number): Lead {
  const binHz = sampleRate / fftSize;
  const a = Math.max(1, Math.floor(LEAD_HZ[0] / binHz));
  const b = Math.min(db.length - 1, Math.ceil(LEAD_HZ[1] / binHz));
  let at = a;
  for (let i = a; i <= b; i++) if (db[i]! > db[at]!) at = i;
  let sum = 0;
  let n = 0;
  for (let i = Math.max(1, at - LEAD_UM); i <= Math.min(db.length - 1, at + LEAD_UM); i++)
    if (Math.abs(i - at) > 2) {
      sum += Math.max(db[i]!, -120);
      n++;
    }
  return {
    db: Math.max(db[at]!, -120),
    ragtDb: Math.max(db[at]!, -120) - sum / Math.max(1, n),
    ton: Math.round(12 * Math.log2((at * binHz) / 440)),
  };
}

/** Erst nach so viel Groove (s) ist bekannt, wie der Song normalerweise klingt */
export const ANLAUF_S = 8;
/** Groove: mindestens so viele Schläge auf Bassdrum und Snare je Sekunde */
const GROOVE_RATE = 0.6;
/** Bass so weit unter dem Groove (dB): er fehlt; erst wenn er näher als `BASS_ZURUECK_DB` herankommt, ist er wieder da */
export const BASS_WEG_DB = 9;
const BASS_ZURUECK_DB = 5;
/** Schlagzeug höchstens so dicht wie dieser Anteil des Grooves: es setzt aus */
const SCHLAGZEUG_WEG = 0.5;
/** so lange (s) müssen Bass und Schlagzeug fehlen – eine Lücke im Takt ist noch kein Breakdown */
export const BREAKDOWN_AB_S = 1.2;
/** A cappella: Höhen und Bass so weit unter dem Groove (dB), Täler zwischen den Wörtern mindestens so tief (dB) */
const HOEHEN_WEG_DB = 9;
const BASS_STUMM_DB = 13;
export const TAL_DB = 16;
const ACAPPELLA_AB_S = 2;
/** Täler der Lautstärke über so viele Sekunden */
const TAL_FENSTER_S = 2.5;
/** Solo: so weit ragt die Melodie heraus (dB), so oft je Sekunde wechselt ihr Ton, so viele Takte hält das an */
export const SOLO_LEAD_DB = 18;
const SOLO_TOENE = 1.5;
/** … und höchstens so viel leiser als sonst die Stimme (dB), die dafür so lange (s) zu hören gewesen sein muss */
const SOLO_LEISER_DB = 3;
const STIMME_AB_S = 6;
export const SOLO_AB_TAKTE = 2;
/** zu Ende, wenn die Bedingung etwa eine Sekunde lang fehlt (die Zeitzähler bauen doppelt so schnell ab) */
const SOLO_ENDE_S = 1.5;
/** Schlagzeug-Solo: Mitten zwischen den Schlägen so weit unter dem Groove (dB), so lange (s) */
export const NACHKLANG_WEG_DB = 10;
const TROMMEL_AB_S = 3;
/** … und das Schlagzeug mindestens so dicht wie dieser Anteil des Grooves */
const TROMMEL_ANTEIL = 0.6;
/** leiseste Stelle der Mitten über so viele Sekunden: länger als der Abstand zweier Schläge */
const NACHKLANG_FENSTER_S = 0.5;
/** Fill: so viel mehr (Faktor) als der Höchstwert der letzten vier Takte (ohne die letzte Sekunde) */
const FILL_MEHR = 1.12;
const FILL_ZURUECK_BEATS = 16;
const FILL_JETZT_S = 1;
/** Mindestabstand zweier Fills (Schläge) */
const FILL_ABSTAND_BEATS = 8;
/** kleinster Anstieg (dB), der als Trommelwirbel gelten kann, und Deckel gegen einzelne Ausreißer */
const FILL_MIN_DB = 1;
const FILL_DECKEL_DB = 12;
/** Mitten so weit unter dem Groove (dB): es ist still (Break, Songende) – das ist kein Breakdown */
const STILL_DB = 20;
/** länger dauert kein Breakdown: dann hat sich der Song verändert, sein neuer Klang gilt */
export const DYNAMIK_MAX_S = 45;

/** Zeitzähler: wie lange eine Bedingung schon gilt (kurze Aussetzer bauen langsam ab statt zu löschen) */
const halte = (prev: number, ok: boolean, dt: number) => (ok ? prev + dt : Math.max(0, prev - 2 * dt));

export class DynamikDetector {
  private tiefP = 0;
  private hochP = 0;
  private mitteP = 0;
  private refTief = -Infinity;
  private refHoch = -Infinity;
  private refMitte = -Infinity;
  private grooveS = 0;
  private rate = 0;
  private refRate = 0;
  private lead = 0;
  private leadDb: number | null = null;
  /** so laut führt sonst die Stimme (dB), gelernt über `stimmeS` Sekunden Gesang im Groove */
  private stimmeDb = 0;
  private stimmeS = 0;
  private toene = 0;
  private ton: number | null = null;
  private tonS = 0;
  private pegel: number | null = null;
  private pegelListe: Array<{ t: number; db: number }> = [];
  private wegS = 0;
  private acappellaS = 0;
  private soloS = 0;
  private trommelS = 0;
  private zurueckS = 0;
  private mitteKurz = 0;
  private mitteListe: Array<{ t: number; db: number }> = [];
  private refNachklang = -Infinity;
  private trommeln = 0;
  private trommelListe: Array<{ t: number; wert: number }> = [];
  private letzterFill = -Infinity;
  private seit = 0;
  art: DynamikArt | null = null;

  /** neuer Song: Groove neu lernen */
  reset() {
    Object.assign(this, new DynamikDetector());
  }

  private setze(art: DynamikArt | null, t: number) {
    if (art !== this.art) this.seit = t;
    this.art = art;
    this.zurueckS = 0;
  }

  /** Ein Frame: aktueller Zustand (null = normaler Groove) und ob gerade ein Fill gespielt wird */
  push(f: DynamikFrame): { art: DynamikArt | null; fill: boolean } {
    const { t, dt, powers: p, drums: d } = f;
    const total = p.reduce((a, b) => a + b, 0);
    this.tiefP = smooth(this.tiefP, p[0]! + p[1]!, dt, 0.4);
    this.hochP = smooth(this.hochP, p[4]! + p[5]!, dt, 0.4);
    this.mitteP = smooth(this.mitteP, p[2]! + p[3]!, dt, 0.4);
    const tief = toDb(this.tiefP);
    const mitte = toDb(this.mitteP);
    const hoch = toDb(this.hochP);

    // Dichte von Bassdrum und Snare (Schläge je s, gleitend)
    const kern = Number(d.kick) + Number(d.snare);
    this.rate = this.rate * Math.exp(-dt / 2) + kern / 2;

    // Was zwischen den Schlägen in den Mitten nachklingt (leiseste Stelle des letzten halben Taktes)
    this.mitteKurz = smooth(this.mitteKurz, p[2]! + p[3]!, dt, 0.03);
    this.mitteListe.push({ t, db: toDb(this.mitteKurz) });
    while (this.mitteListe[0]!.t < t - NACHKLANG_FENSTER_S) this.mitteListe.shift();
    const nachklang = this.mitteListe.reduce((m, x) => Math.min(m, x.db), Infinity);

    // Melodie: herausragender Ton (geglättet) und wie oft er wechselt; ein Ton zählt erst, wenn er kurz steht
    this.lead = smooth(this.lead, f.lead.ragtDb, dt, 0.4);
    this.leadDb = this.leadDb === null ? f.lead.db : smooth(this.leadDb, f.lead.db, dt, 0.4);
    this.toene *= Math.exp(-dt / 3);
    if (f.lead.ton === this.ton) {
      const vorher = this.tonS;
      this.tonS += dt;
      if (vorher < 0.06 && this.tonS >= 0.06) this.toene += 1 / 3;
    } else {
      this.ton = f.lead.ton;
      this.tonS = 0;
    }

    // Täler der Lautstärke (kurz geglättet)
    this.pegel = this.pegel === null ? toDb(total) : smooth(this.pegel, toDb(total), dt, 0.03);
    this.pegelListe.push({ t, db: this.pegel });
    while (this.pegelListe[0] && this.pegelListe[0].t < t - TAL_FENSTER_S) this.pegelListe.shift();

    // Wie der Song im Groove klingt: nur dort lernen, nicht im Breakdown selbst
    const ohne = this.art === "breakdown" || this.art === "acappella";
    const groovt = this.rate >= GROOVE_RATE;
    if (!ohne) {
      const lerne = (ref: number, now: number) => (ref === -Infinity ? now : smooth(ref, now, dt, now > ref ? 3 : 40));
      if (groovt) {
        this.refTief = lerne(this.refTief, tief);
        this.refHoch = lerne(this.refHoch, hoch);
        this.refMitte = lerne(this.refMitte, mitte);
        // im Schlagzeug-Solo nicht umlernen: es wäre sonst nach kurzer Zeit der Normalfall
        if (this.art !== "schlagzeugsolo") this.refNachklang = lerne(this.refNachklang, nachklang);
        this.grooveS += dt;
        if (f.gesang === true) {
          this.stimmeDb =
            this.stimmeS === 0 ? this.leadDb : smooth(this.stimmeDb, this.leadDb, dt, Math.min(8, 1 + this.stimmeS));
          this.stimmeS += dt;
        }
      }
      this.refRate = smooth(this.refRate, this.rate, dt, this.rate > this.refRate ? 4 : 40);
    }
    const fill = this.fill(f, groovt);
    if (this.grooveS < ANLAUF_S) return { art: null, fill };

    const bassWeg = this.refTief - tief;
    const hoerbar = this.refMitte - mitte < STILL_DB;
    const wegJetzt = hoerbar && bassWeg >= BASS_WEG_DB && this.rate <= SCHLAGZEUG_WEG * this.refRate;
    this.wegS = halte(this.wegS, wegJetzt, dt);
    // Täler erst zählen, wenn das Schlagzeug weg ist – seine Schläge machen selbst welche
    if (!wegJetzt) this.pegelListe = [];

    if (ohne) {
      // zurück: der Bass ist wieder da – oder die Stelle dauert zu lange, dann gilt der neue Klang
      this.zurueckS = bassWeg < BASS_ZURUECK_DB ? this.zurueckS + dt : 0;
      const lang = t - this.seit > DYNAMIK_MAX_S;
      if (this.zurueckS > 0.15 || lang) {
        this.wegS = this.acappellaS = 0;
        if (lang) {
          this.refTief = this.refHoch = this.refMitte = this.refNachklang = -Infinity;
          this.grooveS = this.refRate = 0;
        }
        this.setze(null, t);
        return { art: null, fill };
      }
    } else if (this.wegS >= BREAKDOWN_AB_S) this.setze("breakdown", t);

    // A cappella: nur die Stimme – Höhen weg, zwischen den Wörtern fast still
    const nurStimme =
      wegJetzt && f.gesang === true && bassWeg >= BASS_STUMM_DB && this.refHoch - hoch >= HOEHEN_WEG_DB && this.tal() >= TAL_DB;
    this.acappellaS = Math.min(ACAPPELLA_AB_S + 0.5, halte(this.acappellaS, nurStimme, dt));
    if (this.art === "breakdown" && this.acappellaS >= ACAPPELLA_AB_S) this.art = "acappella";
    // setzt wieder etwas ein oder hört die Stimme auf, ist es ein gewöhnlicher Breakdown
    else if (this.art === "acappella" && this.acappellaS <= 0) this.art = "breakdown";
    if (this.art === "breakdown" || this.art === "acappella") {
      this.soloS = this.trommelS = 0;
      return { art: this.art, fill: false };
    }

    // Schlagzeug-Solo: es wird weiter getrommelt, dazwischen klingt nichts nach
    const trommelt =
      f.gesang !== true &&
      hoerbar &&
      this.rate >= TROMMEL_ANTEIL * this.refRate &&
      this.refNachklang - nachklang >= NACHKLANG_WEG_DB;
    this.trommelS = Math.min(TROMMEL_AB_S + 0.5, halte(this.trommelS, trommelt, dt));
    // Solo: niemand singt, der Groove läuft, eine bewegliche Melodie führt
    const taktS = 4 * f.beatS;
    const soliert =
      f.gesang === false &&
      this.stimmeS >= STIMME_AB_S &&
      this.leadDb >= this.stimmeDb - SOLO_LEISER_DB &&
      f.energy > 0.35 &&
      this.rate >= SCHLAGZEUG_WEG * this.refRate &&
      this.lead >= SOLO_LEAD_DB &&
      this.toene >= SOLO_TOENE;
    this.soloS = Math.min(SOLO_AB_TAKTE * taktS + 0.5, halte(this.soloS, soliert, dt));
    if (f.gesang === true) this.soloS = this.trommelS = 0;

    if (this.trommelS >= TROMMEL_AB_S) this.setze("schlagzeugsolo", t);
    else if (this.soloS >= SOLO_AB_TAKTE * taktS) this.setze("solo", t);
    else if (
      (this.art === "schlagzeugsolo" && this.trommelS <= TROMMEL_AB_S - SOLO_ENDE_S) ||
      (this.art === "solo" && this.soloS <= SOLO_AB_TAKTE * taktS - SOLO_ENDE_S) ||
      f.gesang === true
    )
      this.setze(null, t);
    return { art: this.art, fill: this.art === "schlagzeugsolo" ? false : fill };
  }

  /** Abstand (dB) zwischen lautester und leisester Stelle der letzten Sekunden */
  private tal(): number {
    let lo = Infinity;
    let hi = -Infinity;
    for (const x of this.pegelListe) {
      lo = Math.min(lo, x.db);
      hi = Math.max(hi, x.db);
    }
    return this.pegelListe.length > 1 ? hi - lo : 0;
  }

  private fill(f: DynamikFrame, groovt: boolean): boolean {
    const { t, dt, beatS } = f;
    this.trommeln = smooth(this.trommeln, Math.min(f.trommeln, FILL_DECKEL_DB), dt, 0.25);
    const liste = this.trommelListe;
    if (!liste.length || t - liste.at(-1)!.t >= 0.05) liste.push({ t, wert: this.trommeln });
    while (liste[0]!.t < t - FILL_ZURUECK_BEATS * beatS) liste.shift();
    if (!groovt || this.grooveS < ANLAUF_S || t - this.letzterFill < FILL_ABSTAND_BEATS * beatS) return false;
    let rekord = FILL_MIN_DB;
    for (const x of liste) if (x.t < t - FILL_JETZT_S) rekord = Math.max(rekord, x.wert);
    if (this.trommeln < FILL_MEHR * rekord) return false;
    this.letzterFill = t;
    return true;
  }
}
