/**
 * Gestaltung dessen, was über der Bühne und auf dem Startbildschirm liegt (Karten, Knöpfe, Marken, Meldungen) – das
 * Gegenstück zu `stil.ts` für den großen Bildschirm: Er wird aus ein paar Metern gelesen, darum wachsen Schrift
 * (`text-b-…` in `app/globals.css`) und Abstände mit dem Bildschirm (vmin).
 *
 * `tests/unit/gestaltung.test.ts` hält eigene Flächen, Knöpfe und Schriftgrößen von den Bühnenteilen fern.
 */
import { DRUCK } from "./stil";

/** feine helle Kante: vor einer dunklen Bühne sähe man sonst nicht, wo eine Fläche aufhört */
export const kante = "ring-1 ring-inset ring-white/15";

/** Karte über der Bühne: dunkel genug, um auch vor hellem Licht lesbar zu sein */
export const glas = `${kante} rounded-2xl bg-grund/70 text-white shadow-2xl backdrop-blur-md`;

/** einzeilige Einblendung */
export const glasPille = `${kante} rounded-full bg-grund/70 text-white backdrop-blur-md`;

/** kleine Angabe („Live“, „Lieblingssong“) */
export const marke = "rounded-full bg-white/10 px-[1.4vmin] py-[0.4vmin]";

/** Zeile einer Liste auf dem Startbildschirm */
export const buehnenZeile = "flex items-center gap-[1.5vmin] rounded-xl bg-white/5 p-[1vmin]";

/** kurze Rückmeldung oben in der Mitte (Höhe selbst setzen) */
export const buehnenMeldung = `absolute left-1/2 z-40 -translate-x-1/2 ${glasPille} px-5 py-2 text-b-betont`;

/** alles abdunkeln, etwas Großes in die Mitte (QR-Code) */
export const vorhang =
  "absolute inset-0 z-50 flex flex-col items-center justify-center gap-[2vmin] bg-grund/85 text-white backdrop-blur";

/** leiste: Steuerleiste direkt über der Bühne · karte: auf einer Karte oder dem Startbildschirm · leise: Nebensache (Demos) · spotify: anmelden */
export type BuehnenKnopfArt = "leiste" | "karte" | "leise" | "spotify";
const ART: Record<BuehnenKnopfArt, string> = {
  leiste: `${kante} min-h-12 min-w-12 bg-grund/60 px-4 text-b-betont font-semibold text-white backdrop-blur hover:bg-white/20 active:bg-white/25`,
  karte: "min-h-11 bg-white/15 px-[2.4vmin] py-[1vmin] text-b-text font-semibold text-white hover:bg-white/25",
  leise: "min-h-11 bg-white/10 px-4 text-b-neben text-white/70 hover:bg-white/20",
  spotify: "min-h-14 bg-spotify px-8 py-4 text-b-gross font-bold text-black",
};
export const buehnenKnopf = (art: BuehnenKnopfArt = "karte") =>
  `inline-grid place-items-center rounded-full ${ART[art]} ${DRUCK}`;

/**
 * kleiner Knopf, wo kein Platz für 44 px ist: Er sieht klein aus, die unsichtbare Fläche darum nimmt den Tipp trotzdem an.
 * Das Element braucht `relative` oder `absolute`.
 */
export const tippflaeche = "after:absolute after:-inset-y-2 after:inset-x-0 after:content-['']";
