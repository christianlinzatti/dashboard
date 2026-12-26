/**
 * Gestaltung der Bedienseiten (Einstellungen, Fernbedienung, Konzerte, Playlists, Künstler) an einer Stelle: Knöpfe,
 * Felder und Zeilen als Klassen, weil sie an `button`, `Link`, `a` und `input` gleichermaßen hängen. Karten, Meldungen und
 * Seitengerüst stehen in `bausteine.tsx`, Farben und Zeiten als Theme-Variablen in `app/globals.css`.
 *
 * Regel: alles Antippbare ist mindestens 44 px hoch (`min-h-11`). `tests/unit/gestaltung.test.ts` hält eigene Knöpfe und
 * Karten von den Seiten fern.
 */

/** neben: normal · haupt: das Wichtigste oder das Gewählte · spotify: abspielen, folgen · favorit: gemerkt */
export type KnopfArt = "neben" | "haupt" | "spotify" | "favorit";
/** gross: Tasten der Fernbedienung · m: Einstellungen · s: Auswahl in Reihen · klein: in Listen · rund: nur ein Zeichen */
export type KnopfGroesse = "gross" | "m" | "s" | "klein" | "rund";

const ART: Record<KnopfArt, string> = {
  neben: "bg-white/10 text-white hover:bg-white/20",
  haupt: "bg-white text-black",
  spotify: "bg-spotify text-black",
  favorit: "bg-favorit text-black",
};
const GROESSE: Record<KnopfGroesse, string> = {
  gross: "min-h-14 rounded-2xl px-2 py-1 text-lg leading-tight wrap-break-word hyphens-auto",
  m: "min-h-12 rounded-full px-5 text-lg",
  s: "min-h-11 rounded-full px-4 text-base",
  klein: "min-h-11 rounded-full px-3 text-sm",
  rund: "size-11 shrink-0 rounded-full text-lg",
};
/** gleiches Verhalten für alles Antippbare: gibt beim Drücken nach, verblasst gesperrt, zeigt den Tastatur-Fokus */
export const DRUCK =
  "transition active:scale-95 disabled:opacity-40 disabled:active:scale-100 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export const knopf = (art: KnopfArt = "neben", groesse: KnopfGroesse = "m") =>
  `font-semibold ${GROESSE[groesse]} ${ART[art]} ${DRUCK}`;

/** Knopf einer Auswahl: das Gewählte ist hell (dazu `aria-pressed` bzw. `aria-checked` setzen) */
export const wahl = (gewaehlt: boolean, groesse: KnopfGroesse = "m") => knopf(gewaehlt ? "haupt" : "neben", groesse);

/** `Link` oder `a`, der wie ein Knopf aussieht (ein `button` zentriert seinen Text von selbst, ein Link nicht) */
export const linkKnopf = (art: KnopfArt = "neben", groesse: KnopfGroesse = "s") =>
  `inline-flex items-center justify-center whitespace-nowrap ${knopf(art, groesse)}`;

/** Kachel mit Bild oder zwei Zeilen Text, als Ganzes antippbar */
export const kachel = (gewaehlt = false) =>
  `rounded-xl ${gewaehlt ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"} ${DRUCK}`;

/** unauffällige Aktion als unterstrichener Text („Entfernen“, „Zurücksetzen“) */
export const textKnopf = `min-h-11 text-white/70 underline underline-offset-4 ${DRUCK}`;

/** Eingabefeld */
export const feld = "min-h-12 rounded-xl bg-white/10 px-4 text-lg text-white placeholder:text-white/40 [color-scheme:dark]";

/** Karte ohne eigene Überschrift (sonst `Karte` aus `bausteine.tsx`); `dicht` auf der Fernbedienung */
export const karte = (dicht = false) => `flex flex-col rounded-2xl bg-white/5 ${dicht ? "gap-3 p-4" : "gap-4 p-5"}`;

/** Zeile einer Liste in einer Karte */
export const zeile = "flex items-center gap-3 rounded-xl bg-white/5 p-3";

/** Link im Fließtext, der zu Spotify führt */
export const spotifyLink = "font-bold text-spotify underline";

/** kleines Etikett ohne Funktion („Gast“, „● live“) */
export type EtikettTon = "neutral" | "gut" | "warnung" | "info" | "neu";
const TON: Record<EtikettTon, string> = {
  neutral: "bg-white/10",
  gut: "bg-emerald-600/40",
  warnung: "bg-amber-500/30",
  info: "bg-sky-500/30",
  neu: "bg-neu font-bold text-black",
};
export const etikett = (ton: EtikettTon = "neutral") =>
  `inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm ${TON[ton]}`;
