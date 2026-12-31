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

/** Übergabe an den nächsten Song derselben Richtung (lib/stage/uebergabe.ts): Techno, Deutschrap, Deutschrock */
export const uebergaben = ["mix", "cut", "anzaehler"] as const;

export type Uebergabe = (typeof uebergaben)[number];
