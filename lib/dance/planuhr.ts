import type { Live } from "@/lib/song-context/schema";
import type { Choreography } from "./typen";

/**
 * Plan-Uhr: Der Tanzplan kennt den Beginn jedes Teils aus Songtext und Analyse, bis zu einem halben Schlag neben der Musik. Hört das
 * Mikrofon den Schlag, rechnet diese Uhr die Songzeit in die Zeit des Plans um – so, dass jeder Teil genau auf dem gehörten Schlag
 * beginnt, der ihm am nächsten liegt. Licht, Kamera, Rufe und Gesten lesen den Plan zu dieser Zeit und treffen ihn damit alle zugleich.
 *
 * Was sich zwischen zwei Teilen nicht ausgeht, verteilt sie auf den letzten Takt davor: bis dahin liegen auch die Schnitte mitten im Teil
 * auf dem Schlag. Vor einem großen Einsatz oder Break-Ende ist es der vorletzte, denn Countdown und Verdunkeln zählen von hinten.
 * Ohne Mikrofon ist Planzeit gleich Songzeit.
 *
 * Gesang (Mund, Mitsingen, Antworten) bleibt auf der Songzeit: er folgt dem Songtext, nicht dem Schlag.
 */
type Plan = Pick<Choreography, "trackKey" | "phrases" | "beatMs" | "barMs" | "climaxes" | "knownDrops" | "knownPauses">;

/** Stelle, die auf dem Schlag liegen muss: `ms` im Plan, `weg` ist, wie viel später (ms) sie in der Musik kommt; `gross`: davor wird heruntergezählt */
type Halt = { ms: number; weg: number; gross?: boolean };

/** zwei Stellen dichter als das (Schläge) sind dieselbe – sonst müsste die Zeit dazwischen springen */
const MIN_SCHLAEGE = 4;
/** so schnell wandert sie dem gehörten Schlag nach, wenn das Mikrofon ihn genauer kennt (Anteil der Zeit) */
const NACH = 0.1;
/** so viele Takte dauert es, bis sie nach dem ersten sicheren Schlag ganz darauf liegt */
const EIN_TAKTE = 2;
/** so lange Lücken (ms) sind ein Sprung im Song: dort gleich auf den gehörten Schlag */
const SPRUNG_MS = 1500;

/** Anfänge der Teile, dazu gemerkte Drops und Breaks: die liegen wirklich auf dem Schlag, gehen darum vor und bekommen keinen Versatz */
function stellen(c: Plan): number[] {
  const weit = (a: number) => (b: number) => Math.abs(a - b) >= MIN_SCHLAEGE * c.beatMs;
  const out: number[] = [];
  for (const ms of [
    ...(c.knownDrops ?? []),
    ...(c.knownPauses ?? []).flatMap((p) => [p.endMs, p.startMs]),
    ...c.phrases.map((p) => p.startMs),
  ])
    if (out.every(weit(ms))) out.push(ms);
  return out.sort((a, b) => a - b);
}

/** Anfang und Ende des Ausgleichs vor einer Stelle (ms im Plan) */
function ausgleich(vor: Halt, h: Halt, barMs: number): [number, number] {
  const takt = Math.min(barMs, (h.ms - vor.ms) / 2);
  const bis = h.gross ? h.ms - takt : h.ms;
  return [bis - takt, bis];
}

const linear = (x: number, x0: number, x1: number, y0: number, y1: number) =>
  x1 <= x0 ? y1 : y0 + (y1 - y0) * Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));

export const planuhr = {
  /** Songzeit minus Planzeit im laufenden Bild */
  weg: 0,
  halte: [] as Halt[],
  /** gehörtes Raster, geglättet; null, solange in diesem Song noch keins sicher war */
  anker: null as number | null,
  /** 0..1: wie weit sie nach dem ersten sicheren Schlag schon darauf liegt */
  ein: 0,
  song: "",
  barMs: 0,
  phrasen: null as Plan["phrases"] | null,
  lastMs: 0,

  /** Stellt die Uhr auf die Songzeit `t`; `gehoert` wie bei der Takt-Uhr. Gibt die Planzeit zurück. */
  stelle(c: Plan, t: number, gehoert: number | null): number {
    const neu = this.song !== c.trackKey;
    const dt = t - this.lastMs;
    const sprung = neu || dt < 0 || dt > SPRUNG_MS;
    const nah = (ms: number) => ms - Math.round(ms / c.beatMs) * c.beatMs;
    if (neu) this.anker = null;
    this.song = c.trackKey;
    this.barMs = c.barMs;
    this.lastMs = t;
    if (gehoert !== null) {
      const fehlt = this.anker === null ? 0 : nah(gehoert - this.anker);
      if (this.anker === null) this.ein = sprung ? 1 : 0;
      this.anker = this.anker === null || sprung ? gehoert : this.anker + Math.max(-NACH * dt, Math.min(NACH * dt, fehlt));
    }
    const anker = this.anker;
    if (anker === null) {
      this.halte = [];
      this.phrasen = null;
      return t - (this.weg = 0);
    }
    this.ein = sprung ? 1 : Math.min(1, this.ein + dt / (EIN_TAKTE * c.barMs));
    if (sprung || this.phrasen !== c.phrases) {
      const gross = [...(c.climaxes ?? []).map((k) => k.atMs), ...(c.knownPauses ?? []).map((p) => p.endMs)];
      this.halte = stellen(c).map((ms) => ({
        ms,
        weg: nah(anker - ms),
        gross: gross.some((g) => Math.abs(g - ms) < c.beatMs),
      }));
      this.phrasen = c.phrases;
    }
    // der laufende und der nächste Teil bleiben bei ihrem Schlag, auch wenn er inzwischen mehr als einen halben entfernt ist
    const jetzt = this.halte.findLastIndex((h) => h.ms + h.weg <= t);
    this.halte.forEach((h, i) => (h.weg = i > jetzt + 1 ? nah(anker - h.ms) : h.weg + nah(anker - h.ms - h.weg)));
    return t - (this.weg = t - this.plan(t));
  },

  /** Planzeit zur Songzeit `t` */
  plan(t: number): number {
    const punkte = this.punkte();
    if (!punkte.length) return t;
    const k = punkte.findIndex((p) => p.ms + p.weg > t);
    if (k === 0) return t - punkte[0]!.weg;
    if (k < 0) return t - punkte.at(-1)!.weg;
    const [a, b] = [punkte[k - 1]!, punkte[k]!];
    return linear(t, a.ms + a.weg, b.ms + b.weg, a.ms, b.ms);
  },

  /** Songzeit, zu der etwas wirklich kommt, das im Plan bei `ms` steht (Umkehrung von `plan`) */
  echt(ms: number): number {
    const punkte = this.punkte();
    if (!punkte.length) return ms;
    const k = punkte.findIndex((p) => p.ms > ms);
    if (k === 0) return ms + punkte[0]!.weg;
    if (k < 0) return ms + punkte.at(-1)!.weg;
    const [a, b] = [punkte[k - 1]!, punkte[k]!];
    return ms + linear(ms, a.ms, b.ms, a.weg, b.weg);
  },

  /** Stützpunkte der Umrechnung: je Stelle, dazu Anfang und Ende des Ausgleichs davor */
  punkte(): Halt[] {
    return this.halte.flatMap((h, i) => {
      const vor = this.halte[i - 1];
      const ich = { ms: h.ms, weg: this.ein * h.weg };
      if (!vor) return [ich];
      const [ab, bis] = ausgleich(vor, h, this.barMs);
      return [{ ms: ab, weg: this.ein * vor.weg }, { ms: bis, weg: ich.weg }, ich];
    });
  },
};

/** Was das Mikrofon gehört hat, steht in Songzeit: hier dieselben Zeitpunkte in Planzeit, damit beides zusammenpasst */
export function imPlan(live: Live, weg: number): Live {
  if (!weg) return live;
  const ms = <T extends number | null | undefined>(x: T) => (typeof x === "number" ? x - weg : x) as T;
  const d = live.dynamik;
  return {
    ...live,
    gridAnchorMs: ms(live.gridAnchorMs),
    lastDropMs: ms(live.lastDropMs),
    pauseStartMs: ms(live.pauseStartMs),
    pauseEndMs: ms(live.pauseEndMs),
    fillMs: ms(live.fillMs),
    dynamik: d && { ...d, seitMs: ms(d.seitMs), bisMs: ms(d.bisMs), ...(d.vonMs !== undefined && { vonMs: ms(d.vonMs) }) },
    drums: Object.fromEntries(Object.entries(live.drums).map(([k, v]) => [k, ms(v)])) as Live["drums"],
  };
}
