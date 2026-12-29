import { easeInOut } from "@/lib/dance/formations";
import type { SectionKind } from "@/lib/song-context/basis";
import type { LightFrame } from "@/lib/stage/typen";
import { mixHex } from "./time-of-day";

/**
 * Fankurve (KONZEPT Stufe 24, „Deutschrock-Momente“): was die Menge zu Deutschrock mitbringt.
 *
 * - **Fahnenmeer**: Zu jedem Refrain gehen große Schwenkfahnen hoch, im ersten die Hälfte, im letzten alle.
 * - **Bengalos**: Mit dem ersten Schlag des letzten Refrains brennen in der Menge rote Fackeln. Ihr Schein liegt auf Crew und Menge
 *   (`scheinOf`) und auf den Lampen im Raum. Kein echtes Licht, kein Stroboskop – er flackert nur sanft.
 *
 * Gezeichnet in components/stage/crowd/Fankurve.tsx. Nur an den Plan angehängt.
 */
type Fenster = { startMs: number; endMs: number };
export type Fankurve = {
  /** Refrains mit Fahnen und welcher Anteil davon oben ist */
  fahnen: Array<Fenster & { anteil: number }>;
  bengalo?: Fenster;
};

const DEUTSCHROCK = /deutsch.?(rock|punk)|german\b.*\b(rock|punk|metal|hardcore)|neue deutsche h(ä|ae?)rte|\bndh\b|onkelz/i;
export const istDeutschrock = (genres: readonly string[]) => genres.some((g) => DEUTSCHROCK.test(g));

/** Anteil der Songs mit Bengalos, je Song fest */
const CHANCE = 0.7;
/** so lange brennt eine Fackel höchstens (Takte und ms) */
const BRENNT_BARS = 12;
const BRENNT_MS = 26_000;

type PhraseLike = { section: SectionKind; energy: number; startMs: number; endMs: number };
type Window = Fenster | null | undefined | false;

export function planFankurve(
  phrases: readonly PhraseLike[],
  barMs: number,
  { roll, force, ruhig, busy = [] }: { roll: number; force?: boolean; ruhig?: boolean; busy?: readonly Window[] },
): Fankurve | null {
  const refrains: Array<Fenster & { energy: number }> = [];
  phrases.forEach((p, i) => {
    if (p.section !== "chorus") return;
    if (i > 0 && phrases[i - 1]!.section === "chorus") refrains.at(-1)!.endMs = p.endMs;
    else refrains.push({ startMs: p.startMs, endMs: p.endMs, energy: p.energy });
  });
  const letzter = refrains.at(-1);
  if (!letzter) return null;
  const fahnen = refrains.map(({ startMs, endMs }, i) => ({
    startMs,
    endMs,
    anteil: i === refrains.length - 1 ? 1 : i === 0 ? 0.5 : 0.75,
  }));
  const brennt = {
    startMs: letzter.startMs,
    endMs: Math.min(letzter.endMs, letzter.startMs + Math.min(BRENNT_BARS * barMs, BRENNT_MS)),
  };
  const frei = !busy.some((b) => b && b.startMs < brennt.endMs && b.endMs > brennt.startMs);
  const zuendet = frei && (force || (!ruhig && letzter.energy >= 2 && roll < CHANCE));
  return { fahnen, ...(zuendet && { bengalo: brennt }) };
}

type MitFankurve = { fankurve?: Fankurve; barMs: number };
const weich = (v: number) => easeInOut(Math.max(0, Math.min(1, v)));

/** Anteil der Fahnen, die zur Songzeit t oben sind (0..1): im Takt vor dem Refrain gehen sie hoch, im Takt danach wieder herunter */
export const fahnenAt = (c: MitFankurve, t: number): number =>
  Math.max(
    0,
    ...(c.fankurve?.fahnen ?? []).map(
      (f) => f.anteil * weich(Math.min((t - f.startMs) / c.barMs + 1, (f.endMs - t) / c.barMs + 1)),
    ),
  );

export const BENGALO_FARBE = "#ff2a12";
/** Schein auf Crew und Menge (wie `BildSchein.level`) */
const SCHEIN = 0.6;
const AN_MS = 700;
const AUS_MS = 1500;

/** Bengalos zur Songzeit t: Helligkeit 0..1 mit sanftem Flackern (0 = brennt keins) */
export function bengaloAt(c: MitFankurve, t: number): number {
  const k = c.fankurve?.bengalo;
  if (!k || t <= k.startMs || t >= k.endMs) return 0;
  const s = t / 1000;
  const flackern = 0.88 + 0.07 * Math.sin(s * 9.1) + 0.05 * Math.sin(s * 14.7 + 1);
  return weich((t - k.startMs) / AN_MS) * weich((k.endMs - t) / AUS_MS) * flackern;
}

/** Zeigt die Kamera hier die Fackeln? Nach dem Kameraflug zum letzten Refrain, sobald der Rauch steht */
export function bengaloShotAt(c: MitFankurve, t: number): boolean {
  const k = c.fankurve?.bengalo;
  return !!k && t >= k.startMs + 2 * c.barMs && t < Math.min(k.startMs + 5 * c.barMs, k.endMs - AUS_MS);
}

/** Rotes Licht zu den Fackeln: die Scheinwerfer gehen ein Stück mit und nehmen sich etwas zurück, damit man die Fackeln sieht */
export function withBengalo(lf: LightFrame, c: MitFankurve, t: number): LightFrame {
  const bengalo = bengaloAt(c, t);
  if (bengalo <= 0) return lf;
  return {
    ...lf,
    bengalo,
    heads: lf.heads.map((h) => ({
      ...h,
      color: mixHex(h.color, BENGALO_FARBE, 0.55 * bengalo),
      intensity: h.intensity * (1 - 0.35 * bengalo),
    })),
  };
}

/** Farbiger Schein auf Crew und Menge: vom Wandbild oder von den Bengalos, was heller ist; `x` ist die Seite −1..1 */
export function scheinOf(lf: Pick<LightFrame, "bild" | "bengalo"> | null | undefined): {
  farbe: string;
  level: number;
  x: number;
} {
  const rot = SCHEIN * (lf?.bengalo ?? 0);
  const bild = lf?.bild;
  if (bild && bild.level >= rot) return bild;
  return { farbe: rot > 0 ? BENGALO_FARBE : "#ffffff", level: rot, x: 0 };
}

/** Demo und Sichtprüfung: ?deutschrock=1 – Fahnen, Bengalos und Arm in Arm in jedem Song */
export function forcedDeutschrock(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean {
  return !!search && new URLSearchParams(search).get("deutschrock") === "1";
}
