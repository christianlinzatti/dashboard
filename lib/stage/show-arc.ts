import { easeInOut } from "@/lib/dance/formations";
import type { Choreography, Phrase } from "@/lib/dance/plan";
import type { SectionKind } from "@/lib/song-context/schema";

/**
 * Spannungsbogen eines Songs – der Song als kleine Show:
 *
 * - Auftritt (Intro): Bühne noch dunkel, die Crew tritt auf, das Licht kommt langsam
 * - Strophe: Fokus auf Sänger und Band, Licht und Publikum bleiben ruhig
 * - Anlauf (Vor-Refrain): die Bühne baut sichtbar Energie auf
 * - Refrain: klar, aber nicht der größte Moment – jeder weitere Refrain etwas größer
 * - Kontrast (Bridge): fast Blackout, ruhige Nahaufnahme
 * - Finale (letzter Refrain): größter Bühnenmoment – Publikum, Licht und Effekte zusammen
 * - Ausklang (Outro): die Effekte klingen sichtbar ab, statt abrupt zu verschwinden
 *
 * Reine Funktion von Choreografie und Songzeit (gleiche Songzeit, gleiches Bild).
 */
export type ArcStep = "auftritt" | "strophe" | "anlauf" | "refrain" | "kontrast" | "instrumental" | "finale" | "ausklang";

export type ArcState = {
  step: ArcStep;
  /** Größe des Moments 0..1: dimmt Lampen, Laser und LED-Wand (1 = Finale) */
  level: number;
  /** Nummer des Refrains (0 = erster), sonst −1 */
  chorus: number;
};

/** Zusammenhängender Abschnitt (aufeinanderfolgende Phrasen gleicher Art) */
export type Block = { section: SectionKind; startMs: number; endMs: number; energy: number; solo: boolean };

const blockCache = new WeakMap<readonly Phrase[], Block[]>();

/** Abschnitte der Choreografie (zwischengespeichert – wird in jedem Bild gebraucht) */
export function blocksOf(c: Pick<Choreography, "phrases">): Block[] {
  const hit = blockCache.get(c.phrases);
  if (hit) return hit;
  const out: Block[] = [];
  for (const p of c.phrases) {
    const last = out.at(-1);
    if (last && last.section === p.section) {
      last.endMs = p.endMs;
      last.energy = Math.max(last.energy, p.energy);
      last.solo ||= !!p.solo;
    } else out.push({ section: p.section, startMs: p.startMs, endMs: p.endMs, energy: p.energy, solo: !!p.solo });
  }
  blockCache.set(c.phrases, out);
  return out;
}

/** Abschnitt zur Songzeit t (vor dem ersten: der erste) */
export function blockIndexAt(blocks: readonly Block[], t: number): number {
  let i = 0;
  while (i + 1 < blocks.length && blocks[i + 1]!.startMs <= t) i++;
  return i;
}

/** Abschnitt des Finales: der Refrain (bzw. energiereiche Teil), in dem der letzte Höhepunkt einsetzt */
export function finaleBlock(c: Pick<Choreography, "phrases" | "climaxes">): Block | null {
  const f = c.climaxes?.find((k) => k.finale);
  if (!f) return null;
  const blocks = blocksOf(c);
  return blocks[blockIndexAt(blocks, f.atMs)] ?? null;
}

/** Helligkeit je Schritt (Refrain: je nach Nummer, siehe unten) */
const LEVEL = { strophe: 0.72, kontrast: 0.32, instrumental: 0.92, finale: 1 } as const;
/** Intro: von so dunkel … */
const INTRO_FROM = 0.28;
/** … bis so hell, Outro klingt bis hierher ab */
const INTRO_TO = 0.72;
const OUTRO_TO = 0.22;
/** Vor-Refrain steigt bis hierher */
const ANLAUF_TO = 0.95;

/** Refrain Nummer k (ohne Finale): erster 0,86, dann +0,04 je Refrain, höchstens 0,94 */
export const chorusLevel = (k: number) => Math.min(0.86 + 0.04 * k, 0.94);

/** Ausklang: so viele Takte klingt das Licht ab, danach bleibt es gedämpft */
export const FADE_BARS = 8;

type ArcInput = Pick<Choreography, "phrases" | "climaxes"> & Partial<Pick<Choreography, "barMs">>;

function levelOf(c: ArcInput, blocks: readonly Block[], i: number, t: number): ArcState {
  const b = blocks[i];
  if (!b) return { step: "strophe", level: LEVEL.strophe, chorus: -1 };
  const u = Math.min(Math.max((t - b.startMs) / Math.max(b.endMs - b.startMs, 1), 0), 1);
  const finale = finaleBlock(c);
  const isFinale = finale?.startMs === b.startMs;
  const chorusNo = b.section === "chorus" ? blocks.slice(0, i).filter((x) => x.section === "chorus").length : -1;
  if (isFinale) return { step: "finale", level: LEVEL.finale, chorus: chorusNo };
  switch (b.section) {
    case "intro":
      return { step: "auftritt", level: INTRO_FROM + (INTRO_TO - INTRO_FROM) * easeInOut(u), chorus: -1 };
    case "prechorus":
      return { step: "anlauf", level: LEVEL.strophe + (ANLAUF_TO - LEVEL.strophe) * u, chorus: -1 };
    case "chorus":
      return { step: "refrain", level: chorusLevel(chorusNo), chorus: chorusNo };
    case "bridge":
      // eine wilde Bridge (Regie: Energie am Anschlag) bleibt hell – sonst Kontrast
      return b.energy >= 3
        ? { step: "instrumental", level: LEVEL.instrumental, chorus: -1 }
        : { step: "kontrast", level: LEVEL.kontrast, chorus: -1 };
    case "instrumental":
      return { step: "instrumental", level: LEVEL.instrumental, chorus: -1 };
    case "outro": {
      // vom Licht des vorigen Abschnitts (am Ende) hinunter – gleich sichtbar, dann immer langsamer
      const from = i > 0 ? levelOf(c, blocks, i - 1, blocks[i - 1]!.endMs - 1).level : INTRO_TO;
      const span = Math.min(b.endMs - b.startMs, c.barMs ? FADE_BARS * c.barMs : Infinity);
      const w = Math.min(Math.max((t - b.startMs) / Math.max(span, 1), 0), 1);
      return { step: "ausklang", level: from + (OUTRO_TO - from) * (1 - (1 - w) * (1 - w)), chorus: -1 };
    }
    default:
      return { step: "strophe", level: LEVEL.strophe, chorus: -1 };
  }
}

/** Spannungsbogen zur Songzeit t */
export function showArcAt(c: ArcInput, t: number): ArcState {
  const blocks = blocksOf(c);
  return levelOf(c, blocks, blockIndexAt(blocks, t), t);
}

/**
 * Bühnenbereiche: Nicht alle Teile der Bühne sind immer aktiv. Ein Song beginnt vor der Rückwand (LED-Wand, Logo),
 * spielt meist auf der Vorderbühne; im Band-Solo übernimmt das Bandpodest, im Instrumental (ohne Solo) bzw. im
 * Finale der Laufsteg, beim Mitsingen und bei der Lichtwelle im Stadion das Publikum; im Finale kommt die ganze
 * Band nach vorn.
 */
export type StageZone = "rueckwand" | "vorderbuehne" | "bandpodest" | "laufsteg" | "publikum" | "alle";
