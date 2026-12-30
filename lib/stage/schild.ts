/**
 * Namensschilder über den Figuren weichen der Schrift oben links aus (Titel, Künstler, Fakten-Ticker): Kommt eine Figur dort
 * vorbei, rutscht ihr Schild unter die Zeile; müsste es dafür zu weit herunter, blendet es aus statt das Gesicht zu verdecken.
 * Die Zeilen melden ihren Platz selbst an (`schildFrei` als `ref`), gemessen wird nur, wenn sich ihre Größe ändert.
 */

/** Zeile am linken Rand: reicht von links bis `rechts` und von oben bis `unten` (px) */
type Zeile = { rechts: number; unten: number };

/** Luft zwischen Schild und Zeile (px) */
const ABSTAND = 6;
/** so weit vor der Zeile beginnt das Ausweichen (px) */
const ANLAUF = 48;
/** so weit rutscht das Schild höchstens (Vielfaches seiner Höhe), danach blendet es über eine Schildhöhe aus */
const HOECHSTENS = 2.5;

const klemm = (v: number) => Math.max(0, Math.min(1, v));

/** Mitte des Schilds (px) und Deckkraft; `breite`/`hoehe` sind die Maße des Schilds */
export function weicheAus(
  [x, y]: readonly [number, number],
  { breite, hoehe }: { breite: number; hoehe: number },
  zeilen: Iterable<Zeile>,
): { y: number; deckkraft: number } {
  let tiefer = 0;
  for (const z of zeilen) {
    const nah = klemm(1 - (x - breite / 2 - z.rechts - ABSTAND) / ANLAUF);
    tiefer = Math.max(tiefer, nah * (z.unten + ABSTAND + hoehe / 2 - y));
  }
  const weit = HOECHSTENS * hoehe;
  return { y: y + Math.min(tiefer, weit), deckkraft: hoehe ? klemm(1 - (tiefer - weit) / hoehe) : 1 };
}

/**
 * Mittige Einblendung auf Höhe dieser Zeilen („Jetzt nur ihr!“): so weit (px) rückt sie nach rechts, damit sie keine verdeckt –
 * viele Folgen-Knöpfe reichen bis über die Bildmitte. Eine Zeile knapp darüber zählt nicht (ihr Kasten hat unten Luft). Rechts bleibt immer `rand` frei.
 */
export function rueckeNachRechts(
  { oben, breite, bild, rand }: { oben: number; breite: number; bild: number; rand: number },
  zeilen: Iterable<Zeile>,
): number {
  const links = (bild - breite) / 2;
  let noetig = 0;
  for (const z of zeilen) if (z.unten > oben + ABSTAND) noetig = Math.max(noetig, z.rechts + 2 * ABSTAND - links);
  return Math.min(noetig, Math.max(0, bild - rand - breite - links));
}

const zeilen = new Map<HTMLElement, Zeile>();
const hoerer = new Set<() => void>();

export const schildZeilen = (): Iterable<Zeile> => zeilen.values();
/** meldet sich, wenn eine Zeile kommt, geht oder ihre Größe ändert */
export function beiZeilen(f: () => void): () => void {
  hoerer.add(f);
  return () => void hoerer.delete(f);
}

/** Platz im Bild ohne laufende Animationen (`getBoundingClientRect` sähe die Einblendung) */
function messe(el: HTMLElement): Zeile {
  let [x, y] = [el.offsetWidth, el.offsetHeight];
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) {
    x += e.offsetLeft;
    y += e.offsetTop;
  }
  return { rechts: x, unten: y };
}

/** Als `ref` an eine Zeile oben links: Namensschilder halten sie frei */
export function schildFrei(el: HTMLElement | null): (() => void) | void {
  if (!el) return;
  const neu = () => {
    zeilen.set(el, messe(el));
    hoerer.forEach((f) => f());
  };
  const waechter = new ResizeObserver(neu);
  waechter.observe(el);
  neu();
  return () => {
    waechter.disconnect();
    zeilen.delete(el);
    hoerer.forEach((f) => f());
  };
}
