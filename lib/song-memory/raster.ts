import { z } from "zod";
import { GENAUER, neben } from "@/lib/audio/lock";

/**
 * Wo der Schlag in einem Song liegt: Songzeit (ms) eines Schlags nahe dem Anfang und das genaue Tempo. Beim nächsten Abspielen liegt
 * die Bühne damit schon im Takt, bevor das Mikrofon ihn hört (2 bis 5 s, lib/audio/schlag-ohr.ts).
 *
 * Wie genau das trifft, hängt an der Songzeit von Spotify. Darum gilt es erst, wenn zwei Abspielungen dieselbe Stelle ergeben haben.
 */
export const rasterSchema = z.object({
  ms: z
    .number()
    .nonnegative()
    .max(4 * 3600_000),
  bpm: z.number().min(40).max(250),
});
export type Raster = z.infer<typeof rasterSchema>;
export const gemerktesRasterSchema = rasterSchema.extend({ seen: z.number().int().positive() });
type Gemerkt = z.infer<typeof gemerktesRasterSchema>;

/** so lange (ms) ab dem ersten gehörten Schlag wird gesammelt, und so viel davon braucht es mindestens */
const SAMMELN_MS = 60_000;
const MINDESTENS_MS = 15_000;
const MIN_SCHLAEGE = 40;
/** so weit (Schläge) darf ein Schlag im Mittel neben dem errechneten Raster liegen */
const GENAU = 0.08;
/** ab hier (Schläge) ist der gehörte Schlag ein anderer, nicht nur ungenau */
const SPRUNG = 0.25;
/** nach so langer Lücke (ms) ist nicht mehr sicher, wie viele Schläge dazwischen lagen */
const LUECKE_MS = 15_000;
/** So viel der gehörten Schläge muss auf einem Raster liegen: das Ohr fängt manchmal auf der Hi-Hat an und rückt nach ein paar Sekunden */
const EINIG = 2 / 3;

type Schlag = { n: number; ms: number };

/** Sammelt die gehörten Schläge (Songzeit) am Anfang eines Songs und rechnet daraus Lage und genaues Tempo */
export class RasterSammler {
  /** je Stück, in dem der Schlag nicht gesprungen ist, seine Schläge */
  private stuecke: Schlag[][] = [];
  private abMs = 0;
  private bpm = 0;

  dazu(ms: number, bpm: number) {
    const letzter = this.stuecke.at(-1)?.at(-1);
    // zurückgespult, lange nichts gehört oder ein anderes Tempo: ganz von vorn
    const weiter =
      letzter && ms >= letzter.ms - 60_000 / bpm && ms - letzter.ms < LUECKE_MS && Math.abs(bpm / this.bpm - 1) <= GENAUER;
    if (weiter && ms - this.abMs > SAMMELN_MS) return;
    if (!weiter) {
      this.stuecke = [];
      this.abMs = ms;
    }
    this.bpm = bpm;
    const schlaege = weiter ? ((ms - letzter.ms) * bpm) / 60_000 : 0;
    const n = Math.round(schlaege);
    if (!weiter || Math.abs(schlaege - n) > SPRUNG) this.stuecke.push([{ n: 0, ms }]);
    else this.stuecke.at(-1)!.push({ n: letzter.n + n, ms });
  }

  /** null: zu wenig gehört, oder das Tempo schwankt (live gespielt) */
  raster(): Raster | null {
    const s = this.stuecke.reduce<Schlag[]>((a, b) => (b.length > a.length ? b : a), []);
    const alle = this.stuecke.reduce((a, b) => a + b.length, 0);
    if (s.length < Math.max(MIN_SCHLAEGE, alle * EINIG) || s.at(-1)!.ms - s[0]!.ms < MINDESTENS_MS) return null;
    // Gerade durch alle Schläge: Steigung = Länge eines Schlags
    const mn = s.reduce((a, b) => a + b.n, 0) / s.length;
    const mms = s.reduce((a, b) => a + b.ms, 0) / s.length;
    const laenge = s.reduce((a, b) => a + (b.n - mn) * (b.ms - mms), 0) / s.reduce((a, b) => a + (b.n - mn) ** 2, 0);
    const erster = mms - mn * laenge;
    const daneben = s.map((b) => Math.abs(b.ms - erster - b.n * laenge) / laenge).sort((a, b) => a - b);
    if (!(laenge > 0) || daneben[daneben.length >> 1]! > GENAU / 2 || daneben[Math.floor(daneben.length * 0.9)]! > GENAU)
      return null;
    const out = { ms: Math.round(Math.max(0, erster)), bpm: Math.round((60_000 / laenge) * 100) / 100 };
    return rasterSchema.safeParse(out).success ? out : null;
  }
}

/** Abstand zweier Raster in Schlägen (±½) an der Stelle `ms` */
const abstand = (a: Raster, b: Raster) => neben(b.ms, a.ms, 60_000 / a.bpm) / (60_000 / a.bpm);

/** so nah (Schläge, Anteil am Tempo) sind zwei Abspielungen einer Meinung */
const GLEICH = 0.12;
const GLEICHES_TEMPO = 0.005;
/** mehr Stimmen sammelt es nicht, und so viele braucht es */
const STIMMEN_MAX = 6;
const BESTAETIGT = 2;

/** Messung einrechnen: dieselbe Stelle bestätigt und mittelt, eine andere nimmt eine Stimme weg; erst ohne Stimmen gilt die neue */
export function mergeRaster(alt: Gemerkt | undefined, neu: Raster | undefined): Gemerkt | undefined {
  if (!neu) return alt;
  if (!alt) return { ...neu, seen: 1 };
  const weg = abstand(alt, neu);
  if (Math.abs(neu.bpm / alt.bpm - 1) <= GLEICHES_TEMPO && Math.abs(weg) <= GLEICH) {
    const anteil = 1 / (alt.seen + 1);
    return {
      ms: Math.round(Math.max(0, alt.ms + (weg * 60_000 * anteil) / alt.bpm)),
      bpm: Math.round((alt.bpm + (neu.bpm - alt.bpm) * anteil) * 100) / 100,
      seen: Math.min(STIMMEN_MAX, alt.seen + 1),
    };
  }
  return alt.seen > 1 ? { ...alt, seen: alt.seen - 1 } : { ...neu, seen: 1 };
}

/** weiter weg (ms) von der gemessenen Stelle wäre das Raster zu ungenau */
const GILT_MS = 45_000;

/**
 * Gemerkter Schlag (Songzeit, ms), der `songMs` am nächsten liegt, und ob er schon bestätigt ist – null, wenn er zu weit weg gemessen
 * wurde oder nicht zum Tempo passt, in dem getanzt wird.
 */
export function gemerkterSchlag(r: Gemerkt | undefined, songMs: number, bpm: number): { ms: number; sicher: boolean } | null {
  if (!r || Math.abs(r.bpm / bpm - 1) > GENAUER || Math.abs(songMs - r.ms) > GILT_MS) return null;
  const schlag = 60_000 / r.bpm;
  return { ms: r.ms + Math.round((songMs - r.ms) / schlag) * schlag, sicher: r.seen >= BESTAETIGT };
}

/** so lange (ms) muss das Ohr einem bestätigten Schlag widersprechen, bis es gilt */
const WIDERSPRUCH_MS = 6000;

/**
 * Welcher Schlag gilt: bis zum ersten gehörten der gemerkte, danach der gehörte. Nur wenn beide weit auseinanderliegen, wartet es ab –
 * am Songanfang erwischt das Ohr manchmal die Hi-Hat zwischen den Schlägen.
 */
export class SchlagWahl {
  private selbst = false;
  private gegenAb: number | null = null;

  /** Songzeit eines Schlags oder null (nichts Neues); `gehoert` und `gemerkt` liegen nahe `songMs` */
  push(gehoert: number | null, gemerkt: { ms: number; sicher: boolean } | null, songMs: number, schlagMs: number): number | null {
    const bekannt = !this.selbst && gemerkt?.sicher ? gemerkt.ms : null;
    if (gehoert === null || bekannt === null) {
      if (gehoert !== null) this.selbst = true;
      return gehoert ?? bekannt;
    }
    if (Math.abs(neben(gehoert, bekannt, schlagMs)) > SPRUNG * schlagMs) {
      if (this.gegenAb === null || songMs < this.gegenAb) this.gegenAb = songMs;
      if (songMs - this.gegenAb < WIDERSPRUCH_MS) return bekannt;
    }
    this.selbst = true;
    return gehoert;
  }

  neuerSong() {
    this.selbst = false;
    this.gegenAb = null;
  }
}
