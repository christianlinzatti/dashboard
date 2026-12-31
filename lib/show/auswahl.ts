/**
 * Auswahllisten der Regie: Bühnen, Effekte und Lyrics-Effekte. Eigene Datei ohne Abhängigkeiten, weil das Schema der
 * KI-Regie (brief.ts) sie braucht und selbst im Song-Schema steckt.
 */

export const themeIds = [
  "club",
  "festival",
  "synthwave",
  "jazz",
  "weltraum",
  "stadion",
  "strand",
  "lagerhalle",
  "kathedrale",
  "hinterhof",
  "zeche",
] as const;

export type ThemeId = (typeof themeIds)[number];

export const effectKinds = [
  "pyro",
  "funken",
  "flammen",
  "co2",
  "konfetti",
  "schaum",
  "feuerwerk",
  "ringe",
  "sternschnuppen",
  "glitzer",
  "luftschlangen",
] as const;

export type EffectKind = (typeof effectKinds)[number];

/** Schrift-Effekte – unabhängig von der Darstellung (Karaoke, Stapel …) */
export const lyricsEffects = ["gluehen", "neon", "feuer", "welle", "echo", "glitch"] as const;

export type LyricsEffect = (typeof lyricsEffects)[number];

/** So beginnt ein Song, der ohne Pause an den vorigen anschließt (lib/stage/uebergabe.ts): Techno, Deutschrap, Deutschrock – und Techno nach etwas anderem */
export const uebergaben = ["mix", "cut", "anzaehler", "drop"] as const;

export type Uebergabe = (typeof uebergaben)[number];

/** … und so hört der davor auf; die letzten drei nur, wenn die Richtung wechselt */
export const abgaenge = ["mix", "cut", "anzaehler", "aufdrehen", "wirbel", "bremse"] as const;

export type Abgang = (typeof abgaenge)[number];

/** Beide Seiten derselben Übergabe */
export type Uebergang = { raus: Abgang; rein: Uebergabe };
