import { hash } from "./casting";
import { hats, type Hat, type LookOverride } from "./look-override";

export { hats, type Hat };

/**
 * Looks: Zubehör und Statur für die Avatare – aus 11 Grundmodellen werden viele verschiedene Figuren. Künstler tragen
 * immer denselben Look (stabil über den Künstler), die Crew wechselt von Song zu Song. Rein und deterministisch;
 * die Formen baut der Avatar (components/stage/Accessories.ts).
 */

export type Look = {
  hat?: Hat;
  /** Kopfhörer um den Kopf (nicht mit breitkrempigen Hüten) */
  headphones: boolean;
  /** Sonnenbrille (nur Comic-Gesichter – Visier und LED-Gesicht haben keine Augen) */
  glasses: boolean;
  /** Statur: Größe relativ zur Normalgröße */
  height: number;
  /** Farbe von Hut/Kopfhörer: 0..1 → Index in die Farben des Auftritts */
  tint: number;
};

/** Gleichverteilter Wert 0..1 aus einem Schlüssel (mehrere unabhängige Würfe je Schlüssel) */
function roll(seed: string, what: string) {
  return (hash(`${seed}:${what}`) % 10_000) / 10_000;
}

/**
 * Stil des Auftritts für die Crew: Kopfbedeckungen, Kopfhörer und Sonnenbrillen nach Genre und Stimmung des Songs.
 * Gewichte der Hüte (Rest: barhäuptig), Anteil mit Kopfhörern und Sonnenbrillen.
 */
type LookStyle = { hats: Partial<Record<Hat, number>>; headphones: number; glasses: number };

const DEFAULT_STYLE: LookStyle = {
  hats: { basecap: 0.15, muetze: 0.1, cowboyhut: 0.07, zylinder: 0.06, fischerhut: 0.07 },
  headphones: 0.16,
  glasses: 0.3,
};

const STYLES: Array<[RegExp, LookStyle]> = [
  [/hip ?hop|rap|trap|r&b|grime/i, { hats: { basecap: 0.45, fischerhut: 0.15, muetze: 0.1 }, headphones: 0.2, glasses: 0.45 }],
  [
    /techno|house|edm|electro|trance|drum|dubstep|rave|synth/i,
    { hats: { basecap: 0.15, fischerhut: 0.15 }, headphones: 0.45, glasses: 0.4 },
  ],
  [/country|folk|bluegrass|americana|western/i, { hats: { cowboyhut: 0.55, basecap: 0.1 }, headphones: 0, glasses: 0.25 }],
  [/jazz|swing|soul|blues|chanson|cabaret|lounge/i, { hats: { zylinder: 0.3, fischerhut: 0.1 }, headphones: 0.05, glasses: 0.2 }],
  [/rock|metal|punk|grunge|indie/i, { hats: { muetze: 0.3, basecap: 0.1 }, headphones: 0.05, glasses: 0.45 }],
  [/reggae|ska|latin|reggaeton|samba|tropical/i, { hats: { fischerhut: 0.35, basecap: 0.15 }, headphones: 0.05, glasses: 0.55 }],
];

/** Stil für die Crew nach Genres und Stimmung; ruhige Songs: weniger Sonnenbrillen, mehr Mützen */
export function lookStyle(genres: readonly string[], mood?: string): LookStyle {
  const base = STYLES.find(([re]) => genres.some((g) => re.test(g)))?.[1] ?? DEFAULT_STYLE;
  if (mood !== "ruhig") return base;
  return { ...base, glasses: base.glasses * 0.5, hats: { ...base.hats, muetze: (base.hats.muetze ?? 0) + 0.1 } };
}

export function lookFor(seed: string, style: LookStyle = DEFAULT_STYLE): Look {
  const h = roll(seed, "hut");
  // Hut nach den Gewichten des Stils (Rest: keiner)
  let acc = 0;
  let hat: Hat | undefined;
  for (const [name, w] of Object.entries(style.hats) as Array<[Hat, number]>) {
    acc += w;
    if (h < acc) {
      hat = name;
      break;
    }
  }
  const wide = hat === "cowboyhut" || hat === "zylinder";
  return {
    hat,
    headphones: !wide && roll(seed, "kopfhoerer") < style.headphones,
    glasses: roll(seed, "brille") < style.glasses,
    height: 0.94 + roll(seed, "groesse") * 0.12,
    tint: roll(seed, "farbe"),
  };
}

/**
 * Figuren mit eigener Kopfbedeckung oder auffälligem Kopf (Helm, Cowboyhut, Ohren, Fühler, Haar-Puffs) bekommen
 * keinen zusätzlichen Hut und keine Kopfhörer – Brille und Statur bleiben.
 */
export const OWN_HEADWEAR: ReadonlySet<string> = new Set([
  "astro-nova",
  "cowboy-joe",
  "eisen-ritter",
  "mietz-katze",
  "disco-baer",
  "kosmo-alien",
  "mc-flow",
  "dirndl-vroni",
  "lederhosn-sepp",
  "tolle-teddy",
  "disco-king",
  "mariachi-miguel",
  "weihnachtsmann",
  "rentier",
  "schneemann",
  "kuerbis-kopf",
  "vampir-vlad",
  "dino-rex",
  "einhorn",
  "fuchs-fritzi",
  "hai-kostuem",
  "zauberer-zarko",
  "pirat-paula",
  "ninja-nori",
  "drache-drago",
  "roboterhund-rex",
  "pharao-ramses",
  // Chibis mit Ohren, Kapuze, Mütze, Zöpfen oder Haarknoten
  "chibi-mika",
  "chibi-fuchsi",
  "chibi-hana",
  "chibi-momo",
  "chibi-rin",
  "chibi-sora",
  "chibi-tora",
  "chibi-pixel",
]);

/**
 * Look einer Figur. `style` nur für die Crew – Künstler tragen immer denselben Look (wiedererkennbar über alle Songs),
 * die Band ebenso.
 */
export function lookForAvatar(avatarId: string, seed: string, style?: LookStyle): Look {
  const look = lookFor(seed, style);
  // der Kraken ist DJ: immer Kopfhörer, dazu passt weder Hut noch Brille
  if (avatarId === "kraken-dj") return { ...look, hat: undefined, headphones: true, glasses: false };
  // Chibis: keine Sonnenbrille über den großen Augen
  const own = avatarId.startsWith("chibi-") ? { ...look, glasses: false } : look;
  return OWN_HEADWEAR.has(avatarId) ? { ...own, hat: undefined, headphones: false } : own;
}

/**
 * Wünsche aus dem Avatar-Baukasten über den gewürfelten Look legen – der ausdrückliche Wunsch gewinnt, auch bei
 * Figuren mit eigener Kopfbedeckung. Breitkrempige Hüte und Kopfhörer schließen sich weiter aus.
 */
export function applyLookOverride(look: Look, o: LookOverride | undefined): Look {
  if (!o) return look;
  const hat = o.hat === "keiner" ? undefined : (o.hat ?? look.hat);
  const wide = hat === "cowboyhut" || hat === "zylinder";
  return {
    ...look,
    hat,
    headphones: wide ? false : (o.headphones ?? look.headphones),
    glasses: o.glasses ?? look.glasses,
    height: o.height ?? look.height,
  };
}

/** Schlüssel des Looks: Künstler stabil, Crew je Song anders, Band je Musiker */
export function lookSeed(member: { avatarId: string; artistId?: string }, trackKey: string, band = false): string {
  if (band) return `band:${member.avatarId}`;
  return member.artistId ? `kuenstler:${member.artistId}` : `crew:${member.avatarId}:${trackKey}`;
}
