import { KREIS_CLIP } from "@/lib/stage/kreistanz";
import { LINE_CLIP } from "@/lib/stage/linedance";
import { PAAR_CLIP, PAAR_CLIP_WEIT, TANGO_CLIPS } from "@/lib/stage/paartanz";
import { grid } from "@/lib/stage/musiker/raster";
import { POLONAISE_CLIP } from "@/lib/stage/polonaise";
import { grooveStaerke } from "@/lib/stage/groove";
import type { Choreography } from "@/lib/dance/typen";
import { ENTRANCE_CLIPS, FAREWELL_CLIPS, IDLE_CLIP } from "./clips";
import { STAGE_CLIPS, type Layer } from "./evaluate";
import { easeInOut } from "./formations";

/**
 * Tanzart (KONZEPT Stufe 23): Alle Figuren tanzen dieselben Aufnahmen – aber jede auf ihre Art. Der Roboter ruckt von Pose
 * zu Pose, der Bär watschelt, das Einhorn hüpft, dem Skelett schlackern die Knochen. Dazu trifft jeder den Schlag
 * etwas knackiger, als er aufgenommen wurde: kurz vorher schneller, danach steht die Pose.
 *
 * Liegt über dem Tanzplan (der weiß nichts davon) und hängt nur an der Songzeit. Auf dem Schlag stimmt die Clip-Zeit immer
 * mit dem Plan überein – im Gleichtakt bleiben alle zusammen. Knochen: components/stage/figur/tanzart.ts.
 */
const TANZARTEN = {
  maschine: { text: "ruckt wie eine Maschine", figuren: /^(atlas-prism|chrome-beat|quantum-bass|retro-bot|roboter|chibi-pixel)/ },
  schwer: { text: "watschelt schwer", figuren: /^(disco-baer|schneemann|weihnachtsmann|dino-rex|drache-drago|frack-pinguin)/ },
  huepfend: { text: "hüpft", figuren: /^(einhorn|rentier|chibi-)/ },
  klapprig: { text: "schlackert", figuren: /^(knochen-kalle|kuerbis-kopf|kraken-dj)/ },
  geschmeidig: { text: "tanzt geschmeidig", figuren: /^(mietz-katze|fuchs-fritzi|ninja-nori|vampir-vlad|frau-hexe|tolle-teddy)/ },
  zackig: { text: "tanzt zackig", figuren: /^(eisen-ritter|pharao-ramses|frau-soldatin|mann-swat|mann-koenig)/ },
  schwerelos: { text: "schwebt", figuren: /^(astro-nova|kosmo-alien|mann-astronaut|frau-scifi)/ },
} as const;
export type Tanzart = keyof typeof TANZARTEN;
const ARTEN = Object.entries(TANZARTEN) as [Tanzart, (typeof TANZARTEN)[Tanzart]][];

/** wie diese Figur tanzt (die meisten: wie aufgenommen, im persönlichen Stil aus style.ts) */
export const tanzartOf = (avatarId: string): Tanzart | undefined => ARTEN.find(([, a]) => a.figuren.test(avatarId))?.[0];

export const tanzartText = (avatarId: string) => {
  const art = tanzartOf(avatarId);
  return art && TANZARTEN[art].text;
};

/** so scharf trifft die Figur den Schlag (0 = wie aufgenommen; unter 1, sonst liefe der Tanz rückwärts) */
const BISS = 0.45;
const BISS_ART: Partial<Record<Tanzart, number>> = { zackig: 0.85, schwer: 0.65, geschmeidig: 0, schwerelos: 0 };
/** am schnellsten so viele Schläge vor dem Schlag */
const VORLAUF = 0.12;
/** Maschine: so lange (Anteil eines halben Schlags) steht jede Pose, bevor sie in die nächste schnappt */
const HALT = 0.5;

/** Schlag im Clip → gezeigter Schlag; ganze Schläge bleiben, wo sie sind */
export function schlagTreffen(beat: number, art: Tanzart | undefined, staerke: number): number {
  if (art === "maschine") {
    const y = beat * 2;
    const s = Math.floor(y);
    const u = y - s;
    const stufe = u < HALT ? 0 : easeInOut((u - HALT) / (1 - HALT));
    return (s + u + (stufe - u) * staerke) / 2;
  }
  const k = ((art && BISS_ART[art]) ?? BISS) * staerke;
  const phi = 2 * Math.PI * VORLAUF;
  return beat + (k / (2 * Math.PI)) * (Math.sin(2 * Math.PI * beat + phi) - Math.sin(phi));
}

/** keine Tänze: Gehen (Schritte passen zum Weg), Gesten, Ruhe – und die Tänze der ganzen Crew, deren Füße zum Weg passen */
const KEIN_TANZ = new Set<string>([
  ...STAGE_CLIPS,
  ...FAREWELL_CLIPS,
  ...ENTRANCE_CLIPS,
  IDLE_CLIP,
  KREIS_CLIP,
  POLONAISE_CLIP,
  LINE_CLIP,
  PAAR_CLIP,
  PAAR_CLIP_WEIT,
  ...TANGO_CLIPS.eng,
  ...TANGO_CLIPS.weit,
]);

/** wie viel der Figur gerade tanzt (0..1) */
export const tanzAnteil = (layers: readonly Layer[]) =>
  Math.min(
    1,
    layers.reduce((s, l) => s + (KEIN_TANZ.has(l.clip) ? 0 : l.weight), 0),
  );

/** Die Ebenen des Tanzes auf die Art dieser Figur (Clips: 1 Schlag = 0,5 s) */
export function aufIhreArt(layers: Layer[], art: Tanzart | undefined, staerke: number): Layer[] {
  if (staerke <= 0) return layers;
  return layers.map((l) => (KEIN_TANZ.has(l.clip) ? l : { ...l, time: schlagTreffen(l.time * 2, art, staerke) / 2 }));
}

/** Stärke zur Songzeit: ruhige Strophe sanft, Refrain kräftig (wie der Grundgroove) */
export function tanzStaerke(c: Choreography, t: number): number {
  const phrase = grid(c, t, null).phrase;
  return phrase ? grooveStaerke(c, t, phrase) : 0;
}

type Koerper = {
  /** Sprunghöhe (m) */
  hub: number;
  /** ganze Figur kippt zur Seite (Rad) */
  kippen: number;
  /** zusätzlich in die Knie (Anteil der Körperhöhe) */
  druck: number;
  /** Beugung nach vorn für Bauch, Brust und Hals (Rad) */
  welle: readonly [number, number, number];
  /** Kopf dreht zur Seite (Rad) */
  kopf: number;
  /** Unterarme schlackern (Rad, links und rechts gegengleich) */
  schlackern: number;
};

const TAU = 2 * Math.PI;
/** auf dem Schlag schnell in die Knie, federt bis zum nächsten zurück */
const federn = (u: number, hart: number) => Math.min(1, u / 0.08) * (1 - u) ** hart;
/** von Seite zu Seite, an jedem zweiten Schlag schnell hinüber und dann gehalten (−1..1) */
const ruck = (b: number) => {
  const s = Math.floor(b / 2);
  const u = Math.min(1, (b / 2 - s) / 0.12);
  return (s % 2 ? 1 : -1) * (2 * easeInOut(u) - 1);
};

/**
 * Körper zur Songzeit, voll ausgeschlagen (`staerke` 1). `b` = Schläge seit Songbeginn (im Halftime halb so schnell),
 * `mirror` = Nachbar, kippt und dreht andersherum.
 */
export function koerperAt(art: Tanzart, b: number, staerke: number, mirror = false): Koerper {
  const u = b - Math.floor(b);
  const seite = mirror ? -1 : 1;
  const k: Koerper = { hub: 0, kippen: 0, druck: 0, welle: [0, 0, 0], kopf: 0, schlackern: 0 };
  switch (art) {
    case "maschine":
      return { ...k, kopf: 0.3 * ruck(b) * seite * staerke };
    case "schwer":
      return { ...k, kippen: 0.1 * Math.sin(Math.PI * b) * seite * staerke, druck: 0.035 * federn(u, 2) * staerke };
    case "huepfend":
      // landet auf dem Schlag
      return { ...k, hub: 0.13 * 4 * u * (1 - u) * staerke, druck: 0.03 * federn(u, 4) * staerke };
    case "klapprig": {
      const w = Math.exp(-3 * u) * Math.sin(TAU * 3 * u);
      return { ...k, schlackern: 0.7 * w * staerke, kopf: 0.25 * w * seite * staerke };
    }
    case "geschmeidig": {
      // läuft von der Hüfte zum Kopf
      const w = (spaeter: number) => 0.13 * Math.sin(Math.PI * b - spaeter) * staerke;
      return { ...k, welle: [w(0), w(0.9), w(1.8)], druck: 0.015 * staerke };
    }
    case "zackig":
      return { ...k, welle: [-0.03 * staerke, -0.07 * staerke, 0.05 * staerke], kopf: 0.4 * ruck(b) * seite * staerke };
    case "schwerelos": {
      // ein Mondsprung über vier Schläge, der Körper kippt langsam mit
      const s = Math.sin((Math.PI * b) / 4) ** 2;
      return { ...k, hub: 0.24 * s * staerke, kippen: 0.09 * Math.sin((Math.PI * b) / 8) * seite * staerke };
    }
  }
}
