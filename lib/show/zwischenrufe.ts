import { hash } from "@/lib/avatars/casting";
import type { Choreography } from "@/lib/dance/typen";
import { spurtBars } from "@/lib/stage/rudern";
import type { Ton } from "./ton";

/**
 * Zwischenrufe (KONZEPT Stufe 24): Was der Sänger während des Songs in die Menge ruft, kurz bevor dort etwas passiert – „Macht den Kreis
 * auf!“ vor dem Moshkreis, „Nehmt euch in den Arm!“ in der Hymne. Der Rapper heizt dazu vor einem Refrain an, die Deutschrock-Band ruft
 * zum Mitsingen, der DJ meldet sich nur einmal unter der Laserdecke.
 *
 * Rein aus dem Tanzplan: Er ändert nichts daran, und derselbe Song bekommt dieselben Rufe.
 */
export type Zwischenruf = {
  startMs: number;
  endMs: number;
  text: string;
  /** Aufforderung, auf die die Menge mit Jubel antwortet (lib/live/mitruf.ts) */
  antwort?: true;
};

/** vorher steht noch die Ansage an derselben Stelle (components/hud/Announcement.tsx) */
const AB_MS = 15_000;
/** So lange stehen ein Aufruf („Macht den Kreis auf!“) und ein Startsignal („Los!“) */
const AUFRUF_MS = 2800;
const LOS_MS = 1500;
/** Atempause zwischen zwei Rufen */
const LUFT_MS = 200;

type Pit = "kreis" | "wall" | "runter" | "circle";
const PIT_RUFE: Record<Exclude<Ton, "techno">, Record<Pit, { auf: readonly string[]; los?: string }>> = {
  rap: {
    kreis: { auf: ["Macht den Kreis auf!", "Platz da in der Mitte!"], los: "Rein da!" },
    wall: { auf: ["Links, rechts – teilt euch!", "Macht die Mitte frei!"], los: "Jetzt!" },
    runter: { auf: ["Alle runter! Noch tiefer!", "Runter mit euch, alle!"], los: "Und hoch!" },
    circle: { auf: ["Rennt im Kreis!"] },
  },
  deutschrock: {
    kreis: { auf: ["Macht mal Platz da vorne!", "Kreis auf – und passt aufeinander auf!"], los: "Los!" },
    wall: { auf: ["Teilt euch! Eine Gasse bis nach hinten!", "Links und rechts – wartet auf mich!"], los: "Jetzt!" },
    runter: { auf: ["Alle runter!"], los: "Und hoch!" },
    circle: { auf: ["Wer hinfällt, dem helft ihr auf!", "Alle im Kreis – keiner bleibt liegen!"] },
  },
};
/** vor einem Refrain, in dem sonst nichts ansteht – so früh (Takte), dass der letzte Takt davor dem Countdown gehört */
const EINSATZ_VOR = 2.5;
const EINSATZ: Record<Exclude<Ton, "techno">, readonly string[]> = {
  rap: ["Wo sind die Hände?", "Macht mal Lärm!", "Jetzt will ich euch hören!"],
  deutschrock: ["Und jetzt alle!", "Den könnt ihr!", "Lauter! Ich hör euch noch nicht!"],
};
const CYPHER = ["Macht Platz, jetzt wird getanzt!", "Wer traut sich in die Mitte?"] as const;
const ARM_IN_ARM = ["Nehmt euch in den Arm!", "Arme um die Schultern!"] as const;
const RUDERN = ["Alle hinsetzen! Wir rudern!", "Setzt euch hin – und dann wird gerudert!"] as const;
const LASERDECKE = ["Augen zu.", "Wartet noch …", "Gleich."] as const;

type Plan = Pick<
  Choreography,
  | "trackKey"
  | "barMs"
  | "phrases"
  | "crowdStyle"
  | "pits"
  | "cypher"
  | "arminarm"
  | "rudern"
  | "rave"
  | "singAlong"
  | "doubletime"
>;

export function planZwischenrufe(c: Plan, ton: Ton | null): Zwischenruf[] {
  if (!ton) return [];
  const rufe: Zwischenruf[] = [];
  const frei = (startMs: number, endMs: number) =>
    startMs >= AB_MS &&
    !(c.singAlong && startMs < c.singAlong.endMs && endMs > c.singAlong.startMs) &&
    // wer doppelt so schnell rappt, ruft nicht nebenbei etwas in die Menge
    !c.doubletime?.some((d) => startMs < d.endMs && endMs > d.startMs) &&
    !rufe.some((r) => startMs < r.endMs + LUFT_MS && endMs > r.startMs - LUFT_MS);
  const ruf = (startMs: number, text: string, dauerMs: number, mehr?: { antwort: true }) => {
    if (frei(startMs, startMs + dauerMs)) rufe.push({ startMs, endMs: startMs + dauerMs, text, ...mehr });
  };
  const waehle = (liste: readonly string[], wofuer: string) => liste[hash(`${c.trackKey}:zwischenruf:${wofuer}`) % liste.length]!;

  if (ton === "techno") {
    const decke = c.rave?.find((r) => r.startMs < r.dropMs);
    // kurz bevor es losgeht: bis dahin hat sich die Decke über die Menge gelegt
    if (decke) ruf(decke.dropMs - 2.5 * c.barMs, waehle(LASERDECKE, "decke"), AUFRUF_MS);
    return rufe;
  }
  (c.pits ?? []).forEach((k, i) => {
    const { auf, los } = PIT_RUFE[ton][k.art];
    ruf(k.startMs, waehle(auf, `pit${i}`), Math.min(AUFRUF_MS, k.sprungMs - k.startMs - LUFT_MS));
    if (los) ruf(k.sprungMs, los, LOS_MS);
  });
  // die Crew stellt sich im Takt davor auf
  if (c.cypher) ruf(c.cypher.startMs - c.barMs, waehle(CYPHER, "cypher"), AUFRUF_MS);
  if (c.arminarm) ruf(c.arminarm.startMs, waehle(ARM_IN_ARM, "arm"), AUFRUF_MS);
  if (c.rudern) {
    ruf(c.rudern.startMs - c.barMs, waehle(RUDERN, "rudern"), AUFRUF_MS);
    ruf(c.rudern.endMs - spurtBars(c.barMs) * c.barMs, "Schneller!", LOS_MS);
    ruf(c.rudern.endMs, "Und hoch!", LOS_MS);
  }
  if (c.crowdStyle !== "ballade") {
    const einsatz = c.phrases.find(
      (p, i) =>
        i > 0 &&
        p.section === "chorus" &&
        c.phrases[i - 1]!.section !== "chorus" &&
        frei(p.startMs - EINSATZ_VOR * c.barMs, p.startMs + 2 * c.barMs),
    );
    if (einsatz)
      ruf(einsatz.startMs - EINSATZ_VOR * c.barMs, waehle(EINSATZ[ton], "einsatz"), Math.min(AUFRUF_MS, 1.4 * c.barMs), {
        antwort: true,
      });
  }
  return rufe.sort((a, b) => a.startMs - b.startMs);
}

export const zwischenrufAt = (rufe: readonly Zwischenruf[], t: number): Zwischenruf | null =>
  rufe.find((r) => t >= r.startMs && t < r.endMs) ?? null;

/** Einblendung, während die Menge im letzten Refrain allein singt (lib/show/singalong.ts) */
export const mitsingRuf = (ton: Ton | null): string =>
  ton === "rap" ? "Jetzt nur ihr!" : ton === "deutschrock" ? "Aus voller Kehle!" : "Alle zusammen!";
