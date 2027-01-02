import { schlagMs } from "@/lib/dance/taktuhr";
import { phraseIndexAt, taktVon } from "@/lib/dance/zeit";
import type { Choreography } from "@/lib/dance/typen";
import { COUNTDOWN_MIN_BEATS } from "@/lib/dance/pauses";
import { rng } from "@/lib/dance/rng";
import type { Theme } from "./themes";
import { mixHex } from "./time-of-day";
import type { EffectKind } from "@/lib/show/auswahl";
import type { Cue, ActiveCue } from "@/lib/stage/typen";

/** Wie lange Partikel nach dem Ende der Auslösung noch sichtbar sind (Flugzeit). */
export const LINGER_MS: Record<EffectKind, number> = {
  pyro: 1600,
  // Lebensdauer 1,7 s (EMITTERS) – mit Aufprall und Hüpfer
  funken: 1900,
  flammen: 500,
  co2: 1800,
  // Konfetti wird in einer halben Sekunde verschossen, schwebt herab und bleibt liegen (CONFETTI_LIFE in Effects3D)
  konfetti: 16000,
  // Schaumflocken leben 9 s: sinken und liegen als Teppich (FOAM_LIFE in Effects3D)
  schaum: 9000,
  feuerwerk: 2600,
  ringe: 1200,
  sternschnuppen: 1500,
  glitzer: 0,
  // Luftschlangen fliegen hoch über die Menge und segeln langsam herab (STREAMER_LIFE in effects/Streamers.tsx)
  luftschlangen: 12000,
};

/**
 * Effekt-Regie: plant die Spezialeffekte eines Songs aus der Choreografie –
 * deterministisch (gleicher Song, gleiche Effekte; gleiche Songzeit, gleiches Bild).
 *
 * - Refrain-Beginn: Pyro-Fontänen / CO₂-Jets / Funkenregen (je nach Bühne)
 * - erster großer Einsatz (nach dem Countdown): kurzer Konfetti-Schuss
 * - vorletzter Refrain: Schaumkanonen über dem Publikum (Schaumparty), wenn die Bühne sie hat
 * - letzter Refrain: Konfetti-Kanonen und Feuerwerk, vier Takte später Luftschlangen über die Menge
 * - Einsatz nach einem bekannten Break mit Countdown: Konfetti-Kanonen schießen auf die Rückkehr der Musik (ohne
 *   Kanonen: ein CO2-Stoß)
 * - letzter Schlag (die Reihe reißt die Hände hoch): Konfetti-Kanonen ein letztes Mal – mit „Zugabe!“-Rufen schon zum
 *   gemeinsamen Sprung der Menge beim letzten „be!“, in den Farben des Leads
 * - Abschnitte mit hoher Energie: Beat-Ringe auf dem Boden, Funken auf jedem zweiten Takt
 * - ruhige Abschnitte: Sternschnuppen bzw. Spiegelkugel-Glitzer
 */
/** Konfetti-Schuss zum Einsatz nach einem bekannten Break (ms) */
export const BREAK_KONFETTI_MS = 1000;

export function planEffects(
  c: Choreography,
  theme: Theme,
  opts: {
    bigNight?: boolean;
    /** Silben der „Zu-ga-be!“-Rufe (`encoreCalls`): zum letzten „be!“ regnet das letzte Konfetti */
    encore?: readonly { atMs: number }[];
    /** Farbe des Leads: das Konfetti zum Sprung regnet in seinen Farben (`leadConfetti`) */
    leadColor?: string;
  } = {},
): Cue[] {
  const allowed = new Set(theme.effects);
  const r = rng(`${c.trackKey}:fx:${theme.id}`);
  const out: Cue[] = [];
  // `ohne`: nicht zünden, aber den Zufall wie sonst verbrauchen
  const add = (kind: EffectKind, startMs: number, durationMs: number, intensity: number, ohne = false) => {
    if (!allowed.has(kind)) return;
    const q = { kind, startMs, durationMs, intensity, seed: Math.floor(r.next() * 1e6) };
    if (!ohne) out.push(q);
  };
  // die Ruhe-Phrase des Vorspanns zählt nicht (dort gibt es keine Effekte) – gleiche Zufallsfolge wie ohne Vorspann
  const phrases = c.vorspann ? c.phrases.filter((p) => p.endMs > c.vorspann!.einsatzMs) : c.phrases;
  const sectionStarts = phrases.filter((p, i) => i === 0 || phrases[i - 1]!.section !== p.section);
  // Finale: letzter Refrain – ohne Refrain (z. B. Instrumental) der letzte energiereiche Abschnitt
  const lastChorus =
    sectionStarts.filter((p) => p.section === "chorus").at(-1) ??
    sectionStarts.filter((p) => p.section === "instrumental" && p.energy >= 2).at(-1);
  // Schaumparty im vorletzten Refrain – so bleiben Schaum und Konfetti-Finale getrennte Höhepunkte
  const foam = sectionStarts.filter((p) => p.section === "chorus").at(-2);

  phrases.forEach((p, i) => {
    const first = i === 0 || phrases[i - 1]!.section !== p.section;
    const len = p.endMs - p.startMs;
    // Taktanfänge auf der Takt-Uhr; endet der Abschnitt mitten im Takt, fiele der letzte Stoß fast mit dem nächsten Einsatz zusammen
    const nr = c.phrases.indexOf(p);
    const eins = (b: number) => schlagMs(c, nr, b * taktVon(c));
    const weiter = (phrases[i + 1]?.energy ?? 0) >= 3;
    const angebrochen = (b: number) => weiter && b > 0 && len - b * c.barMs < 0.9 * c.barMs;

    // Regieanweisung (KI): leere Liste = ausdrücklich nichts für diesen Abschnitt
    const quiet = p.effects !== undefined && p.effects.length === 0;
    const hits = theme.effects.filter((k) => k === "pyro" || k === "co2" || k === "funken");
    const wanted = hits.filter((k) => p.effects?.includes(k));

    if (first && !quiet && (p.section === "chorus" || (p.section === "instrumental" && p.energy >= 2) || wanted.length)) {
      // Knall zum Einsatz: eine Hauptattraktion (Wunsch der Regie zuerst), dazu evtl. Funken
      const main = wanted.length ? r.pick(wanted) : hits.length ? r.pick(hits) : undefined;
      if (main) add(main, p.startMs, main === "co2" ? 1000 : 2 * c.barMs, 1);
      if (main !== "funken" && r.next() < 0.6) add("funken", p.startMs + 4 * c.barMs, c.barMs, 0.8);
    }
    if (first && !quiet && p !== lastChorus && p.effects?.includes("konfetti")) add("konfetti", p.startMs, 6000, 0.7);
    if (first && !quiet && (p === foam || p.effects?.includes("schaum"))) add("schaum", p.startMs, Math.min(len, 4 * c.barMs), 1);
    if (p === lastChorus) {
      add("konfetti", p.startMs, 8000, 1);
      add("feuerwerk", p.startMs + c.barMs, Math.min(len, 16 * c.barMs), 1);
      if (len > 4 * c.barMs) add("luftschlangen", p.startMs + 4 * c.barMs, 600, 1);
    }
    if (p.energy >= 2) add("ringe", p.startMs, len, p.energy >= 3 ? 1 : 0.6);
    // Flammen auf jeden Taktanfang, solange die Energie am Anschlag ist
    if (p.energy >= 3 && !quiet)
      for (let b = 0; b * c.barMs < len - c.beatMs; b++) add("flammen", eins(b), 320, 1, angebrochen(b));
    if (p.energy >= 3) for (let b = 2; b * c.barMs < len - c.barMs; b += 4) add("funken", eins(b), c.barMs, 0.6);
    if (p.section === "intro" || p.section === "bridge" || p.section === "outro" || p.energy <= 0)
      add("sternschnuppen", p.startMs, len, 0.7);
    add("glitzer", p.startMs, len, p.energy >= 2 ? 1 : 0.5);
  });
  // Großer Einsatz nach dem Countdown: alles, was die Bühne hergibt, gleichzeitig
  for (const k of c.climaxes ?? [])
    if (k.countdown) {
      out.push(...dropCues(k.atMs, c, theme));
      // erster großer Einsatz: kurzer Konfetti-Schuss (nicht zugleich mit Schaum; das Finale hat sein eigenes)
      if (!k.finale && !out.some((q) => q.kind === "schaum" && q.startMs === k.atMs))
        add("konfetti", k.atMs, 1000, opts.bigNight ? 1 : 0.7);
      // Höhepunkt des Abends / Zugabe: Feuerwerk schon beim ersten großen Einsatz
      if (!k.finale && opts.bigNight) add("feuerwerk", k.atMs + c.barMs, 8 * c.barMs, 1);
    }
  // Bekannter Break mit Countdown: die Konfetti-Kanonen schießen genau auf den Einsatz (nicht doppelt zu einem Drop)
  for (const p of c.knownPauses ?? [])
    if (p.endMs - p.startMs >= COUNTDOWN_MIN_BEATS * c.beatMs && p.endMs < (c.durationMs || Infinity))
      if (allowed.has("konfetti") && !p.still) {
        if (!out.some((q) => q.kind === "konfetti" && Math.abs(q.startMs - p.endMs) < c.beatMs))
          add("konfetti", p.endMs, BREAK_KONFETTI_MS, 0.8);
        // ohne Konfetti-Kanonen: ein CO2-Stoß (nicht doppelt zu einem Knall am selben Einsatz)
      } else if (!out.some((q) => q.kind === "co2" && Math.abs(q.startMs - p.endMs) < c.beatMs))
        add("co2", p.endMs, BREAK_KONFETTI_MS, 1);
  // Letzter Schlag: die Reihe reißt die Hände hoch, die Konfetti-Kanonen schießen ein letztes Mal – mit „Zugabe!“-Rufen
  // schon zum letzten „be!“, wenn die ganze Menge hochspringt (eine Wolke: ein zweiter Schuss danach ersetzte sie)
  const raw = opts.encore?.at(-1)?.atMs;
  const leap = raw !== undefined && raw < c.durationMs ? raw : undefined;
  // … nicht, wenn der Song ohne Abgang in den nächsten geht (lib/stage/uebergabe.ts)
  const weiter = c.uebergabe?.raus && c.uebergabe.raus !== "mix";
  if (c.durationMs > 0 && allowed.has("konfetti") && !weiter)
    out.push({
      kind: "konfetti",
      ...(leap !== undefined && opts.leadColor ? { colors: leadConfetti(opts.leadColor) } : {}),
      startMs: leap ?? c.durationMs - c.beatMs,
      durationMs: 500,
      intensity: 1,
      seed: Math.floor(r.next() * 1e6),
      lastBeat: true,
    });
  return out.sort((a, b) => a.startMs - b.startMs);
}

/**
 * Konfetti in den Farben des Leads (zum gemeinsamen Sprung beim letzten „be!“): seine Farbe, aufgehellt, abgedunkelt
 * und ein fast weißer Glanz – vier Töne wie die Bühnenpalette
 */
export function leadConfetti(color: string): string[] {
  return [color, mixHex(color, "#ffffff", 0.45), mixHex(color, "#000000", 0.3), mixHex(color, "#ffffff", 0.85)];
}

/** Bei einem (per Mikrofon erkannten) Drop: alles, was die Bühne hergibt. */
export function dropCues(dropMs: number, c: Choreography, theme: Pick<Theme, "effects">): Cue[] {
  const kinds: EffectKind[] = ["co2", "pyro", "funken", "flammen"];
  return kinds
    .filter((k) => theme.effects.includes(k))
    .map((kind) => ({
      kind,
      startMs: dropMs,
      durationMs: kind === "co2" ? 1200 : c.barMs,
      intensity: 1,
      seed: Math.round(dropMs),
    }));
}

/**
 * Alles, was die Bühne hat, auf einen Schlag: zum fertigen Schriftzug der Halbzeit (lib/stage/halbzeit.ts, dazu Konfetti) und zum Einsatz eines
 * Songs nach einer Übergabe (lib/stage/uebergabe.ts)
 */
export function mitKnall(cues: Cue[], c: Choreography | null, theme: Pick<Theme, "effects"> | null): Cue[] {
  const h = c?.staging?.halbzeit;
  const einsatz = c?.uebergabe?.rein?.einsatzMs;
  if (!c || !theme || (!h?.art && einsatz === undefined)) return cues;
  return [
    ...cues,
    ...(einsatz === undefined ? [] : dropCues(einsatz, c, theme)),
    ...(h?.art ? dropCues(h.fertigMs, c, theme) : []),
    ...(h?.art && theme.effects.includes("konfetti")
      ? [{ kind: "konfetti" as const, startMs: h.fertigMs, durationMs: 1000, intensity: 1, seed: Math.round(h.fertigMs) }]
      : []),
  ].sort((a, b) => a.startMs - b.startMs);
}

/**
 * Startzeiten (ms) aller Funken-Einsätze, auf die die Tänzer reagieren (Ausweichen vor den Funkenbrunnen,
 * `fountainFlinchAt`): geplante, der zum letzten Drop (`dropCues`) und die auf Knopfdruck (`manualCues`, nur für den
 * laufenden Song) – alles nur auf Bühnen mit Funken.
 */
export function sparkStartsFor(
  planned: readonly Cue[],
  theme: Pick<Theme, "effects">,
  dropMs: number | null,
  manual: { trackKey: string | null; cues: readonly { kind: EffectKind; songMs: number }[] },
  trackKey: string,
  /** Songzeit minus Planzeit: gedrückt wird zur Songzeit, der Rest gilt im Plan */
  wegMs = 0,
): number[] {
  if (!theme.effects.includes("funken")) return [];
  const out = planned.filter((q) => q.kind === "funken").map((q) => q.startMs);
  if (dropMs !== null) out.push(dropMs);
  if (manual.trackKey === trackKey) for (const m of manual.cues) if (m.kind === "funken") out.push(m.songMs - wegMs);
  return out;
}

/** Pause zwischen zwei Snare-Flammenstößen: höchstens einer je Takt (sonst brennt die Bühne durchgehend) */
export const SNARE_FLAME_BARS = 1;

/**
 * Mit Mikrofon: eine gehörte Snare zündet einen kurzen Flammenstoß – nur wo es knallen darf (Refrain, Drop-Energie)
 * und nur auf Bühnen mit Flammenwerfern; höchstens einer je Takt. `lastMs` ist der letzte Snare-Flammenstoß.
 */
export function snareFlame(c: Choreography, theme: Theme, snareMs: number | null, lastMs: number | null): Cue | null {
  if (snareMs === null || !theme.effects.includes("flammen")) return null;
  if (lastMs !== null && snareMs - lastMs < SNARE_FLAME_BARS * c.barMs) return null;
  const p = c.phrases[phraseIndexAt(c, snareMs)];
  if (!p || (p.section !== "chorus" && p.energy < 3)) return null;
  return {
    kind: "flammen",
    startMs: snareMs,
    durationMs: Math.min(450, c.beatMs * 0.9),
    intensity: 0.8,
    seed: Math.round(snareMs),
  };
}

/**
 * Aktive Effekte zur Songzeit t (inkl. nachfliegender Partikel). Spätere Einsätze zuerst. Die geplanten kommen mit Mikrofon um `versatzMs`
 * später, auf dem gehörten Schlag (lib/dance/planuhr.ts); `extra` (gehört, auf Knopfdruck) gilt genau.
 */
export function effectsAt(cues: readonly Cue[], t: number, versatzMs = 0, extra: readonly Cue[] = []): ActiveCue[] {
  const out: ActiveCue[] = [];
  for (const [list, da] of [
    [extra, t],
    [cues, t - versatzMs],
  ] as const)
    for (const q of list) {
      if (q.startMs > da) continue;
      if (da < q.startMs + q.durationMs + LINGER_MS[q.kind]) out.push({ ...q, ageMs: da - q.startMs });
    }
  return out.sort((a, b) => b.startMs - a.startMs);
}
