import type { Choreography } from "@/lib/dance/typen";
import { tonZeiten } from "@/lib/live/mitruf";

/**
 * Die Wand macht bei den Rufen der Menge mit (KONZEPT Stufe 24; die Rufe plant lib/live/mitruf.ts):
 *
 * - **„Ohoho“ (Deutschrock):** steht groß auf der LED-Wand, jede Silbe leuchtet auf ihrem Schlag auf – zum Mitsingen
 * - **Vor dem Drop (Techno):** Balken füllen die LED-Wand, je Schlag einer. Die Fabrikhalle hat keine LED-Wand: dort füllen sich die
 *   Leuchtröhren von unten nach oben. Im letzten halben Schlag ist beides dunkel, wie die Laserdecke (lib/stage/rave.ts)
 */
type MitRufen = Pick<Choreography, "beatMs" | "mitrufe">;

/** je Takt eine Zeile – zwei zugleich stünden zur Hälfte hinter den Figuren */
const OHO_ZEILEN = [
  ["O-", "HO-", "HOOO"],
  ["O-", "HO-", "HO!"],
] as const;
const BLENDE_MS = 200;
const PULS_MS = 180;

function ohohoTafelAt(c: MitRufen, t: number) {
  const oho = c.mitrufe?.filter((m) => m.art === "oho") ?? [];
  const m = oho.find((x) => t >= x.startMs && t < x.endMs);
  if (!m) return null;
  const nachbar = (ms: number, ende: "startMs" | "endMs") => oho.some((x) => Math.abs(x[ende] - ms) < 1);
  const auf = nachbar(m.startMs, "endMs") ? 1 : (t - m.startMs) / BLENDE_MS;
  const ab = nachbar(m.endMs, "startMs") ? 1 : (m.endMs - t) / c.beatMs;
  // im Dreiertakt singt niemand auf dem Raster – dann steht der Ruf einfach da
  const gesungen = tonZeiten(m, c.beatMs, m.startMs).filter((s) => s.ms <= t + 1);
  const zeile = t + 1 < (m.startMs + m.endMs) / 2 ? 0 : 1;
  const silben = OHO_ZEILEN[zeile]!;
  const lit = gesungen.length ? gesungen.length - zeile * OHO_ZEILEN[0].length : silben.length;
  const seit = t - (gesungen.at(-1)?.ms ?? -Infinity);
  return {
    kind: "ohoho" as const,
    text: silben.join(""),
    words: [...silben],
    lit,
    amount: Math.max(0, Math.min(1, auf, ab)),
    pulse: Math.exp(-Math.max(0, seit) / PULS_MS),
  };
}

const aufbau = (c: MitRufen, t: number) => c.mitrufe?.find((m) => m.art === "spannung" && t >= m.startMs && t < m.endMs);
type Aufbau = Extract<NonNullable<Choreography["mitrufe"]>[number], { art: "spannung" }>;

function balkenTafelAt(c: MitRufen, t: number) {
  const m = aufbau(c, t) as Aufbau | undefined;
  if (!m) return null;
  const von = Math.max(1, Math.round((m.endMs - m.startMs) / c.beatMs));
  const schlag = ((t - m.startMs) / (m.endMs - m.startMs)) * von;
  return {
    kind: "balken" as const,
    text: "",
    balken: { voll: Math.min(von, Math.floor(schlag + 1e-6) + 1), von },
    amount: Math.max(0, Math.min(1, (t - m.startMs) / BLENDE_MS, (m.endMs - t) / (0.5 * c.beatMs))),
    pulse: Math.exp((-(schlag % 1) * c.beatMs) / PULS_MS),
  };
}

export const mitmachTafelAt = (c: MitRufen, t: number) => ohohoTafelAt(c, t) ?? balkenTafelAt(c, t);

/** Leuchtröhren der Fabrikhalle: wie weit sie von unten gefüllt sind (0..1) und wie hell; null: sie blitzen wie sonst im Takt */
export function roehrenAt(c: MitRufen, t: number): { hoehe: number; hell: number } | null {
  const m = aufbau(c, t) as Aufbau | undefined;
  if (!m) return null;
  const u = (t - m.startMs) / (m.endMs - m.startMs);
  // im ersten Schlag laufen sie leer
  return {
    hoehe: Math.max(u, 1 - (t - m.startMs) / c.beatMs),
    hell: Math.max(0, Math.min(1, (m.endMs - t) / (0.5 * c.beatMs))),
  };
}
