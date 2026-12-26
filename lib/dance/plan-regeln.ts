import type { Phrase, Handschrift, Moment } from "@/lib/dance/typen";
import { FAN_CHANCE } from "@/lib/stage/handschrift";
import type { CrowdStyle } from "@/lib/stage/band";
import { crowdProfile } from "@/lib/stage/crowd";
import type { SectionKind } from "@/lib/song-context/basis";
import type { Energy } from "@/lib/dance/clips";
import type { SongStatic } from "@/lib/song-context/schema";
import { briefFor } from "@/lib/show/brief";

/**
 * Feste Regeln des Planers: Momente je Phrase und Kamerafahrten zu Welle, Fan und Abschied.
 */

/** Letzte Phrase im Outro: der Kran zieht sich nach hinten oben zurück – Abschied von der Bühne */
export function farewell(p: Phrase, last: boolean): Phrase {
  if (!last || p.section !== "outro" || p.turn) return p;
  return { ...p, camera: "kran", cut: undefined };
}

/** Handkamera: in Strophen (ohne Kamerafahrt, lang genug) jede zweite Schnittfolge aus der ersten Reihe */
export function fanShots(p: Phrase, barMs: number, r: { next(): number }, h?: Handschrift): Phrase {
  const fits =
    p.section === "verse" &&
    !p.cut &&
    !p.turn &&
    p.moment !== "solo" &&
    !["kreisfahrt", "zoom", "kran", "solo"].includes(p.camera) &&
    p.endMs - p.startMs >= 8 * barMs;
  return fits && r.next() < (h ? FAN_CHANCE[h] : 0.6) ? { ...p, cut: "fan" } : p;
}

/** La-Ola: im Wechsel mit der Bühnen-Einstellung eine weite Einstellung, damit man die Welle durch die Menge sieht */
export function waveShots(p: Phrase, style: CrowdStyle): Phrase {
  if (crowdProfile(p, style).wave < 0.5 || p.turn) return p;
  return { ...p, cut: p.camera === "totale" ? "ueberkopf" : "totale" };
}

/**
 * Moment einer Phrase. Regie (KI) gilt für die erste Phrase des Abschnitts; spätere Phrasen variieren
 * (synchron ↔ Kanon, nach einem Solo frei), damit lange Abschnitte nicht erstarren.
 */
export function momentFor(
  kind: SectionKind,
  energy: Energy,
  inSection: number,
  r: { next(): number },
  directed?: Moment,
): Moment {
  const roll = r.next();
  if (directed) {
    if (inSection === 0) return directed;
    if (directed === "synchron") return roll < 0.5 ? "kanon" : "synchron";
    if (directed === "solo") return "frei";
    return directed;
  }
  switch (kind) {
    case "chorus":
      return inSection === 0 ? "synchron" : roll < 0.5 ? "kanon" : "synchron";
    case "instrumental":
      if (energy >= 3) return inSection === 0 ? "synchron" : roll < 0.5 ? "kanon" : "synchron";
      return roll < 0.35 ? "kanon" : roll > 0.8 ? "kontrast" : roll > 0.65 ? "paare" : "frei";
    case "bridge":
      return inSection === 0 ? (roll < 0.6 ? "solo" : "kanon") : "frei";
    case "verse":
      if (inSection === 0 && roll < 0.2) return "solo";
      return roll > 0.85 ? "kanon" : roll > 0.75 ? "frage" : roll > 0.65 ? "kontrast" : roll > 0.55 ? "paare" : "frei";
    case "prechorus":
      return roll < 0.35 ? "kanon" : roll > 0.8 ? "kontrast" : roll > 0.65 ? "paare" : "frei";
    default:
      return "frei";
  }
}

export function directives(song: SongStatic, kind: SectionKind): Pick<Phrase, "crowd" | "effects"> {
  const d = briefFor(song.show, kind);
  return d ? { crowd: d.crowd, effects: d.effects } : {};
}
