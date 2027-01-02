import { roehrenWechsel } from "./uebergabe";
import type { Choreography } from "@/lib/dance/typen";
import { eroeffnungsAufbau } from "./eroeffnung";
import { heyZeiten, tonZeiten } from "@/lib/live/mitruf";

/**
 * Die Wand macht bei den Rufen der Menge mit (KONZEPT Stufe 24; die Rufe plant lib/live/mitruf.ts):
 *
 * - **„Ohoho“ (Deutschrock):** steht groß auf der LED-Wand, jede Silbe leuchtet auf ihrem Schlag auf – zum Mitsingen
 * - **Vor dem Drop (Techno):** Balken füllen die LED-Wand, je Schlag einer. Die Fabrikhalle hat keine LED-Wand: dort füllen sich die
 *   Leuchtröhren von unten nach oben. Im letzten halben Schlag ist beides dunkel, wie die Laserdecke (lib/stage/rave.ts)
 * - **Rap:** „HEY!“ als Graffiti, wenn die Menge es ruft – im Moshkreis auf jeden Schlag, im Cypher auf Zwei und Vier. Nach der Punchline
 *   ein „OHH!“, „EY!“ oder „WUH!“, je nachdem, was die Leute rufen
 * - **Rudern (Deutschrock):** „HEY!“ zu jedem Zug, in der Schrift des „Ohoho“
 */
type MitRufen = Pick<Choreography, "beatMs" | "mitrufe" | "rudern">;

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

type Aufbau = Extract<NonNullable<Choreography["mitrufe"]>[number], { art: "spannung" }>;
const aufbau = (c: MitRufen, t: number) =>
  c.mitrufe?.find((m) => m.art === "spannung" && t >= m.startMs && t < m.endMs) as Aufbau | undefined;

function balkenTafelAt(c: MitRufen, t: number) {
  const m = aufbau(c, t);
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

/** kürzer als so (über 180 BPM) blitzte es mehr als dreimal je Sekunde: dann nur jeder zweite Schlag */
const HEY_ABSTAND_MS = 334;
/** zwischen zwei „HEY!“ bleibt im Moshkreis so viel stehen; im Cypher fast nichts – ganz weg hieße: das Logo käme dazwischen hoch */
const HEY_REST = { 1: 0.3, 2: 0.01, 4: 0.01 } as const;

function heyTafelAt(c: MitRufen, t: number) {
  const m = c.mitrufe?.find((x) => x.art === "hey" && t >= x.startMs && t < x.endMs);
  if (m?.art !== "hey") return null;
  const jeden = m.jeden === 1 && c.beatMs < HEY_ABSTAND_MS ? 2 : m.jeden;
  const ms = heyZeiten({ ...m, jeden }, c.beatMs, m.startMs).findLast((x) => x <= t + 1);
  if (ms === undefined) return null;
  const schlaege = (t - ms) / c.beatMs;
  const weg = Math.max(0, Math.min(1, (schlaege - 0.45) / 0.5));
  const text = "HEY!";
  const stand = { amount: 1 - (1 - HEY_REST[jeden]) * weg, pulse: Math.exp(-Math.max(0, t - ms) / PULS_MS) };
  if (c.rudern) return { kind: "ohoho" as const, text, words: [text], lit: 1, ...stand };
  // abwechselnd nach links und rechts gekippt
  const kippt = Math.round((ms - m.startMs) / c.beatMs / jeden - (jeden - 1) / 2) % 2 ? 1 : -1;
  return { kind: "graffiti" as const, text, kippt, ...stand };
}

const REAKTION_TEXT = { a: "AHH!", o: "OHH!", e: "EY!", u: "WUH!" } as const;
/** so lange steht die Reaktion – wie die Arme der Leute (lib/stage/menge-rufe.ts) */
const REAKTION_MS = 1100;

/** `t` in Lyrics-Zeit */
function reaktionTafelAt(c: MitRufen, t: number) {
  const m = c.mitrufe?.find((x) => x.art === "reaktion" && t >= x.startMs && t < x.startMs + REAKTION_MS);
  if (m?.art !== "reaktion") return null;
  const seit = t - m.startMs;
  return {
    kind: "graffiti" as const,
    text: REAKTION_TEXT[m.vowel],
    kippt: -1,
    amount: Math.max(0, Math.min(1, seit / 60, (REAKTION_MS - seit) / 400)),
    pulse: Math.exp(-seit / PULS_MS),
  };
}

/** `offsetMs`: Verschiebung der Lyrics */
export const mitmachTafelAt = (c: MitRufen, t: number, offsetMs = 0) =>
  ohohoTafelAt(c, t) ?? balkenTafelAt(c, t) ?? heyTafelAt(c, t) ?? reaktionTafelAt(c, t - offsetMs);

/** Leuchtröhren der Fabrikhalle vor dem Drop, zur Eröffnung des Abends und beim Wechsel der Richtung: wie weit sie von unten gefüllt sind (0..1) und wie hell; null: sie blitzen wie sonst im Takt */
export function roehrenAt(
  c: MitRufen & Pick<Choreography, "staging" | "uebergabe" | "durationMs" | "barMs">,
  t: number,
): { hoehe: number; hell: number } | null {
  const m = aufbau(c, t) ?? eroeffnungsAufbau(c, t);
  if (!m) return roehrenWechsel(c, t);
  const u = (t - m.startMs) / (m.endMs - m.startMs);
  // im ersten Schlag laufen sie leer
  return {
    hoehe: Math.max(u, 1 - (t - m.startMs) / c.beatMs),
    hell: Math.max(0, Math.min(1, (m.endMs - t) / (0.5 * c.beatMs))),
  };
}
