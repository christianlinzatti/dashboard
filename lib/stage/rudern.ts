import { easeInOut, lerp2, type Vec2 } from "@/lib/dance/formations";
import type { EveningPhase } from "@/lib/show/evening";
import { kurz, tanzRand, tanzZeit, type Gruppentanz, type PhraseLike, type Window, type Zeitmass } from "./gruppentanz";
import { RUNTER_CLIP, RUNTER_NACH, RUNTER_VOR } from "./pits";
import type { CrowdFrame } from "./typen";

/**
 * Rudern (KONZEPT Stufe 26, Deutschrock): Wo niemand singt, setzt sich die Menge in langen Reihen hintereinander auf den Boden und
 * rudert im Takt. Die Crew sitzt am Bühnenrand im selben Boot und gibt den Schlag vor: ein Zug je Takt, in den letzten beiden Takten
 * doppelt so schnell – dann springen alle auf. Ein Mal am Abend (`SELTENE`), nur in schwungvollen Songs.
 *
 * Eigener Zufall, nur an den Plan angehängt. Gezeichnet: `uRudern` in components/stage/crowd/shared.ts, Figuren als Clip.
 */
export type Rudern = Gruppentanz & {
  /** wer im Boot sitzt, von hinten nach vorn (im Bild von links nach rechts) */
  boot: readonly string[];
};

export const RUDER_CLIP = "Eigen_Rudern";
const PHASES: readonly EveningPhase[] = ["steigerung", "hoehepunkt", "zugabe"];
const CHANCE = 0.75;
/** acht Takte, sonst sechs (vor einem Refrain mit Countdown) */
const LAENGEN = [8, 6] as const;
/** in den letzten Takten wird doppelt so schnell gerudert – außer der Takt ist schon kurz */
const SPURT_BARS = 2;
const SPURT_AB_MS = 1500;
/** höchstens dieser Anteil der Zeit darf gesungen sein: gerudert wird mit beiden Händen */
const GESANG_MAX = 0.25;
/** von Sitz zu Sitz (m) und wie weit vorn das Boot der Crew liegt */
const ABSTAND = 0.82;
const BOOT_Z = 1.3;

type Zeile = { startMs: number; endMs: number };

export function planRudern(
  phrases: readonly PhraseLike[],
  barMs: number,
  {
    ids,
    phase,
    roll,
    force,
    ruhig,
    zeilen = [],
    busy = [],
  }: {
    ids: readonly string[];
    phase?: EveningPhase;
    roll: number;
    force?: boolean;
    ruhig?: boolean;
    zeilen?: readonly Zeile[];
    busy?: readonly Window[];
  },
): Rudern | null {
  if (!ids.length || (!force && (ruhig || !phase || !PHASES.includes(phase) || roll >= CHANCE))) return null;
  for (const bars of LAENGEN)
    for (const art of ["instrumental", "bridge"] as const)
      for (const [i, p] of phrases.entries()) {
        const davor = phrases[i - 1];
        if (p.section !== art || !davor || davor.section === art || p.startMs < 4 * barMs) continue;
        const w = { startMs: p.startMs, endMs: p.startMs + bars * barMs };
        const ende = phrases.slice(i).find((x, k, rest) => rest[k + 1]?.section !== art)!.endMs;
        if (ende < w.endMs - 1) continue;
        // mit dem Takt davor (Aufstellen) und danach (Aufspringen, zurück an den Platz)
        if (busy.some((b) => b && b.startMs < w.endMs + barMs - 1 && b.endMs > w.startMs - barMs)) continue;
        const gesang = zeilen.reduce((s, z) => s + Math.max(0, Math.min(z.endMs, w.endMs) - Math.max(z.startMs, w.startMs)), 0);
        if (!force && gesang > GESANG_MAX * (w.endMs - w.startMs)) continue;
        const x = (id: string) => davor.positions[id]?.[0] ?? 0;
        return { ...w, boot: [...ids].sort((a, b) => x(a) - x(b)) };
      }
  return null;
}

type MitRudern = Zeitmass & { rudern?: Rudern };
const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));
/** Takte des Spurts am Ende (0: keiner) */
export const spurtBars = (barMs: number) => (barMs >= SPURT_AB_MS ? SPURT_BARS : 0);

/** So viele Züge sind `bars` Takte nach dem Beginn gerudert */
const zuege = (bars: number, von: number, barMs: number) => bars + Math.max(0, bars - (von - spurtBars(barMs)));

/**
 * Ein Ruderzug, u = 0..1: auf der Eins greifen die Hände vorn, dann zieht der Rücken durch. `lehne` 1 = vorgebeugt, −1 = zurückgelehnt;
 * `zug` 0 = Arme vorn, 1 = Hände am Bauch. Auch der Clip der Crew ist so gebaut (scripts/eigene-taenze/taenze-rudern.ts).
 */
export function ruderzug(u: number): { lehne: number; zug: number } {
  const zurueck = weich(u / 0.45) * (1 - weich((u - 0.5) / 0.5));
  return { lehne: 1 - 2 * zurueck, zug: weich((u - 0.12) / 0.33) * (1 - weich((u - 0.48) / 0.3)) };
}

/** Zustand zur Songzeit; null außerhalb (je einen Takt davor und danach rücken alle an ihren Platz) */
export function rudernAt(c: MitRudern, songMs: number) {
  const k = c.rudern;
  const t = tanzZeit(k, c, songMs);
  if (!k || t === null) return null;
  const bars = (t - k.startMs) / c.barMs;
  const danach = (t - k.endMs) / c.beatMs;
  const u = Math.max(0, zuege(bars, (k.endMs - k.startMs) / c.barMs, c.barMs)) % 1;
  return {
    /** an seinem Platz im Boot 0..1 */
    platz: easeInOut(tanzRand(k, t, c.barMs)),
    /** die Crew setzt sich zuerst, die Menge macht es nach (im Shader einer nach dem anderen); auf springen alle zugleich */
    crew: weich(bars * 2) * (1 - weich(2 * danach + 1)),
    menge: weich(bars / 1.5) * (1 - weich((danach + 0.5) / 0.7)),
    /** Songzeit im Zug 0..1 */
    u,
    ...ruderzug(u),
    /** so weit ausgeholt wird schon 0..1 (die Menge findet den Takt erst im zweiten) */
    kraft: weich((bars - 0.75) / 0.75),
    /** Schläge nach dem Aufspringen (negativ: davor) */
    danach,
    /** Luftsprung auf den ersten Schlag danach 0..1 */
    sprung: danach > 0 && danach < 1 ? Math.sin(Math.PI * danach) : 0,
  };
}

/** Schritte der Crew: rudern, dann aus der Hocke hochspringen wie bei „Alle runter!“ */
export function rudernSchritte(c: MitRudern, id: string, t: number) {
  const s = c.rudern?.boot.includes(id) ? rudernAt(c, t) : null;
  if (!s) return null;
  const auf = weich(2 * s.danach + 1) * weich((RUNTER_NACH - s.danach) / 1.5);
  const schritte = [
    { clip: RUDER_CLIP, time: 2 * s.u, weight: s.crew },
    { clip: RUNTER_CLIP, time: Math.max(0, s.danach + RUNTER_VOR) / 2, weight: auf },
  ].filter((x) => x.weight > 0);
  return schritte.length ? schritte : null;
}

export const RUDER_CLIPS = [RUDER_CLIP, RUNTER_CLIP] as const;

export function rudernPlaetze(c: MitRudern, t: number, base: Record<string, Vec2>): Record<string, Vec2> {
  const s = rudernAt(c, t);
  if (!s) return base;
  const { boot } = c.rudern!;
  const out = { ...base };
  boot.forEach((id, i) => {
    if (base[id]) out[id] = lerp2(base[id], [(i - (boot.length - 1) / 2) * ABSTAND, BOOT_Z], s.platz);
  });
  return out;
}

/** im Boot schauen alle nach rechts im Bild, so sieht man den Zug von der Seite; beim Aufspringen wieder zum Publikum */
export function rudernBlick(c: MitRudern, id: string, t: number, sonst: number): number {
  const s = c.rudern?.boot.includes(id) ? rudernAt(c, t) : null;
  return s ? sonst + kurz(Math.PI / 2 - sonst) * s.platz * (1 - weich(s.danach + 0.5)) : sonst;
}

/** Kamera: zwischen den Köpfen, während sich die Menge setzt, dann das Boot auf der Bühne, zuletzt von oben auf alle Reihen und den Sprung */
export function rudernShotAt(c: MitRudern, t: number): "ueberkopf" | "halbnah" | "reihen" | null {
  const k = c.rudern;
  if (!k || t < k.startMs || t >= k.endMs + c.barMs) return null;
  const bars = (t - k.startMs) / c.barMs;
  return bars < 2 ? "ueberkopf" : (k.endMs - t) / c.barMs > 4 ? "halbnah" : "reihen";
}

/** Menge: im Sitzen hat niemand die Hände oben oder springt, nach dem Aufspringen jubeln alle bis zum Ende des Takts */
export function rudernMenge(c: MitRudern, t: number, frame: CrowdFrame): CrowdFrame {
  const s = rudernAt(c, t);
  if (!s) return frame;
  const sitzt = s.platz * (1 - weich(2 * s.danach + 1));
  const jubelt = weich(2 * s.danach + 1) * s.platz;
  const mix = (v: number, sitzend: number, oben: number) => v * (1 - sitzt - jubelt) + sitzend * sitzt + oben * jubelt;
  const still = (v: number) => mix(v, 0, 0);
  return {
    ...frame,
    hands: mix(frame.hands, 0, 1),
    jump: mix(frame.jump, 0, 1),
    phones: mix(frame.phones, 0.03, 0.05),
    bands: mix(frame.bands, 0.8, 1),
    sway: still(frame.sway),
    clap: still(frame.clap),
    wave: still(frame.wave),
    mosh: still(frame.mosh),
    circle: still(frame.circle),
    balls: still(frame.balls),
    surf: still(frame.surf),
  };
}

/** Demo und Sichtprüfung: ?rudern=1 */
export function forcedRudern(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("rudern") === "1";
}
