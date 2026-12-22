import type { EffectKind } from "@/lib/stage/themes";
import type { Handschrift } from "@/lib/stage/handschrift";
import type { Groesse } from "@/lib/stage/groesse";

/**
 * Show-Profile (KONZEPT Stufe 20): je ein Satz Regeln für Kamera, Effekte und Publikumsenergie – derselbe Song wirkt
 * im Club anders als auf dem Festival, im Wohnzimmer, beim Karaoke oder auf einer Hochzeit. „Standard“ lässt alles,
 * wie es ist (Demos und Referenzbilder stehen darauf).
 *
 * - **club:** wilde Kamera, kleine Halle, Nebel, Funken und Stroboskop – kein Feuerwerk, keine Pyro, kein Konfetti
 * - **festival:** Handkamera, Stadion, Menge in Hochstimmung, das große Programm (Konfetti, Feuerwerk) gibt es immer
 * - **wohnzimmer:** ruhige Kamera, kleine Bühne, gedämpfte Menge, nur sanfte Effekte, kein Stroboskop
 * - **karaoke:** ruhige Kamera, keine Feuereffekte, die Lyrics stehen im Vordergrund
 * - **hochzeit:** ruhige Kamera, gute Stimmung, Konfetti, Luftschlangen und Glitzer, nichts Brennendes, kein Stroboskop
 *
 * Dazu der Bildmodus: Lyrics im Vordergrund (groß, die Bühne tritt zurück), Bühne im Vordergrund (Lyrics klein,
 * keine Karten) oder ruhige Hintergrundshow (ohne Lyrics und Einblendungen, langsame Kamera). „Standard“ folgt dem
 * Profil.
 */
export const showProfile = ["standard", "club", "festival", "wohnzimmer", "karaoke", "hochzeit"] as const;
export type ShowProfil = (typeof showProfile)[number];

export const bildmodi = ["standard", "lyrics", "buehne", "hintergrund"] as const;
export type Bildmodus = (typeof bildmodi)[number];

export type ProfilRegeln = {
  label: string;
  hint: string;
  /** Kamera- und Lichtstil für jeden Song (sonst wählt der Planer je Song) */
  handschrift?: Handschrift;
  /** Verschiebung des Stimmungspegels der Menge (lib/show/stimmung.ts) */
  stimmung: number;
  /** Bühnengröße (Anteil und Tiefe der Menge), sonst nach Reichweite */
  groesse?: Groesse;
  /** diese Effekte gibt es nicht (auch wenn die Bühne sie hätte) */
  ohne: readonly EffectKind[];
  /** das große Programm (Konfetti, Feuerwerk beim ersten Refrain) immer, nicht erst am Höhepunkt */
  bigNight?: boolean;
  /** Stroboskop erlaubt (zusätzlich zur Geräte-Einstellung) */
  strobe: boolean;
  /** Bildmodus, wenn die Einstellung „Standard“ steht */
  bildmodus: Exclude<Bildmodus, "standard">;
};

const FEUER: readonly EffectKind[] = ["pyro", "flammen", "feuerwerk"];

export const PROFIL: Record<ShowProfil, ProfilRegeln> = {
  standard: {
    label: "Standard",
    hint: "Jeder Song wählt seinen Stil selbst",
    stimmung: 0,
    ohne: [],
    strobe: true,
    bildmodus: "lyrics",
  },
  club: {
    label: "Club",
    hint: "Wilde Schnitte, Nebel und Stroboskop, enge Halle",
    handschrift: "wild",
    stimmung: 0.1,
    groesse: "club",
    ohne: ["pyro", "feuerwerk", "konfetti", "schaum", "luftschlangen", "sternschnuppen"],
    strobe: true,
    bildmodus: "buehne",
  },
  festival: {
    label: "Festival",
    hint: "Handkamera, riesige Menge, großes Programm in jedem Song",
    handschrift: "dokumentarisch",
    stimmung: 0.25,
    groesse: "stadion",
    ohne: [],
    bigNight: true,
    strobe: true,
    bildmodus: "buehne",
  },
  wohnzimmer: {
    label: "Wohnzimmer",
    hint: "Ruhige Kamera, kleine Bühne, sanfte Effekte, kein Stroboskop",
    handschrift: "ruhig",
    stimmung: -0.15,
    groesse: "club",
    ohne: [...FEUER, "funken", "co2", "ringe", "schaum"],
    strobe: false,
    bildmodus: "hintergrund",
  },
  karaoke: {
    label: "Karaoke",
    hint: "Die Lyrics groß im Vordergrund, ruhige Kamera, kein Feuer",
    handschrift: "ruhig",
    stimmung: 0,
    ohne: FEUER,
    strobe: true,
    bildmodus: "lyrics",
  },
  hochzeit: {
    label: "Hochzeit",
    hint: "Konfetti, Luftschlangen und Glitzer, nichts Brennendes, kein Stroboskop",
    handschrift: "ruhig",
    stimmung: 0.1,
    ohne: [...FEUER, "funken", "co2"],
    strobe: false,
    bildmodus: "lyrics",
  },
};

export const BILDMODUS_LABEL: Record<Bildmodus, { label: string; hint: string }> = {
  standard: { label: "Wie das Profil", hint: "Der Bildmodus folgt dem Show-Profil" },
  lyrics: { label: "Lyrics im Vordergrund", hint: "Große Lyrics, die Bühne tritt zurück" },
  buehne: { label: "Bühne im Vordergrund", hint: "Kleine Lyrics, keine Karten über der Show" },
  hintergrund: { label: "Ruhige Hintergrundshow", hint: "Keine Lyrics und Einblendungen, langsame Kamera" },
};

export const isShowProfil = (v: unknown): v is ShowProfil => showProfile.includes(v as ShowProfil);
export const isBildmodus = (v: unknown): v is Bildmodus => bildmodi.includes(v as Bildmodus);

/** Bildmodus, der gilt: die Einstellung, bei „Standard“ der des Profils („standard“ beim Profil Standard: wie bisher) */
export function bildmodusFor(profil: ShowProfil, modus: Bildmodus): Bildmodus {
  if (modus !== "standard") return modus;
  return profil === "standard" ? "standard" : PROFIL[profil].bildmodus;
}

/** Stimmungspegel nach dem Profil (0..1) */
export const profilStimmung = (profil: ShowProfil, level: number) => Math.max(0, Math.min(1, level + PROFIL[profil].stimmung));

/** Effekte der Bühne, die das Profil erlaubt */
export const profilEffects = (profil: ShowProfil, effects: readonly EffectKind[]): EffectKind[] =>
  effects.filter((e) => !PROFIL[profil].ohne.includes(e));

/** Handschrift im Bildmodus „ruhige Hintergrundshow“: immer ruhig (lange Einstellungen) */
export function profilHandschrift(profil: ShowProfil, modus: Bildmodus): Handschrift | undefined {
  return bildmodusFor(profil, modus) === "hintergrund" ? "ruhig" : PROFIL[profil].handschrift;
}

/** Demos: Profil bzw. Bildmodus aus der Adresse (`?profil=club`, `?bildmodus=lyrics`) */
export function forcedProfil(search: string | undefined = typeof location === "undefined" ? undefined : location.search) {
  const v = new URLSearchParams(search ?? "").get("profil");
  return isShowProfil(v) ? v : undefined;
}
export function forcedBildmodus(search: string | undefined = typeof location === "undefined" ? undefined : location.search) {
  const v = new URLSearchParams(search ?? "").get("bildmodus");
  return isBildmodus(v) ? v : undefined;
}
