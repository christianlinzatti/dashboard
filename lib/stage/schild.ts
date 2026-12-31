/**
 * Namensschilder über den Figuren weichen der Schrift oben links aus (Titel, Künstler, Fakten-Ticker): Kommt eine Figur dort
 * vorbei, rutscht ihr Schild unter die Zeile; müsste es dafür zu weit herunter, blendet es aus statt das Gesicht zu verdecken.
 * Die Zeilen melden ihren Platz selbst an (`schildFrei` als `ref`), gemessen wird nur, wenn sich ihre Größe ändert.
 */

type Punkt = readonly [x: number, y: number, z: number];

/** Zeile am linken Rand: reicht von links bis `rechts` und von oben bis `unten` (px) */
type Zeile = { rechts: number; unten: number };

/** Luft zwischen Schild und Zeile (px) */
const ABSTAND = 6;
/** so weit vor der Zeile beginnt das Ausweichen (px) */
const ANLAUF = 48;
/** so weit rutscht das Schild höchstens (Vielfaches seiner Höhe), danach blendet es über eine Schildhöhe aus */
const HOECHSTENS = 2.5;
/** … bei großen Köpfen auch weiter: bis zu diesem Anteil des Wegs zum Kopfgelenk liegt es noch auf Stirn oder Hut */
const BIS_STIRN = 0.4;

/** So schnell folgt das Schild dem Kopf (ms, Zeitkonstante): zur Seite flott, in der Höhe ruhig – Nicken und Wippen im Takt machten es unlesbar */
const TRAEGE_SEITE_MS = 110;
const TRAEGE_HOEHE_MS = 320;

/** Abstand des Schilds zum Standplatz der Figur (m), `dt` ms nach `alt`; ohne `alt` oder `sofort` (stehendes Bild) gleich am Ziel */
export function folge(alt: Punkt | null, ziel: Punkt, dt: number, sofort = false): Punkt {
  if (!alt || sofort) return ziel;
  const nach = (i: 0 | 1 | 2, ms: number) => ziel[i] + (alt[i] - ziel[i]) * Math.exp(-Math.max(0, dt) / ms);
  return [nach(0, TRAEGE_SEITE_MS), nach(1, TRAEGE_HOEHE_MS), nach(2, TRAEGE_SEITE_MS)];
}

/** Ragt der Scheitel oben aus dem Bild (Chibi in der Nahaufnahme), bleibt das Schild am Rand stehen – aber nie tiefer als das Kopfgelenk (px) */
export const amOberenRand = (y: number, gelenk: number, hoehe: number): number =>
  Math.max(y, Math.min(hoehe / 2 + ABSTAND, gelenk));

const klemm = (v: number) => Math.max(0, Math.min(1, v));

/** Mitte des Schilds (px) und Deckkraft; `breite`/`hoehe` sind die Maße des Schilds, `gelenk` ist die Höhe des Kopfgelenks im Bild (px) */
export function weicheAus(
  [x, y]: readonly [number, number],
  { breite, hoehe }: { breite: number; hoehe: number },
  zeilen: Iterable<Zeile>,
  gelenk = -Infinity,
): { y: number; deckkraft: number } {
  let tiefer = 0;
  for (const z of zeilen) {
    const nah = klemm(1 - (x - breite / 2 - z.rechts - ABSTAND) / ANLAUF);
    tiefer = Math.max(tiefer, nah * (z.unten + ABSTAND + hoehe / 2 - y));
  }
  const weit = Math.max(HOECHSTENS * hoehe, BIS_STIRN * (gelenk - y));
  return { y: y + Math.min(tiefer, weit), deckkraft: hoehe ? klemm(1 - (tiefer - weit) / hoehe) : 1 };
}

/** Ein Schild im Bild: Mitte über dem Kopf (px), Maße, Höhe des Kopfgelenks; `versatz` ist, wie weit es gerade für andere rückt */
type SchildImBild = { x: number; y: number; breite: number; hoehe: number; gelenk: number; versatz: number };

/** Luft zwischen zwei Schildern übereinander (px) */
const LUFT_DAZWISCHEN = 4;
/** so nah beginnt das Rücken neben einem anderen Schild (px) */
const ANLAUF_DANEBEN = 24;
/** wer schon oben (unten) ist, bleibt es, bis der andere so viel höher (tiefer) steht (Vielfaches der Höhe) – sonst tauschten zwei gleich hohe Köpfe im Takt */
const TREUE = 0.6;
const RUECK_TRAEGE_MS = 160;

/**
 * Plätze aller Namensschilder: über dem Kopf, im Bild und neben der Schrift oben links. Überdecken sich welche (Sänger hintereinander),
 * bleibt das untere stehen und das obere rückt hoch; hat es dort wegen Schrift oder Bildrand keinen Platz, rückt das untere tiefer.
 * `versatz` ist der Weg für die anderen (px, nach unten positiv); `sofort` (stehendes Bild) hängt nicht davon ab, was vorher war.
 */
export function plaetze(
  schilder: readonly SchildImBild[],
  zeilen: Iterable<Zeile>,
  sofort = false,
): { y: number; deckkraft: number; versatz: number }[] {
  const schrift = [...zeilen];
  const frei = (s: SchildImBild, y: number) => weicheAus([s.x, amOberenRand(y, s.gelenk, s.hoehe)], s, schrift, s.gelenk);
  const treu = (s: SchildImBild) => s.y + (!sofort && Math.abs(s.versatz) > 0.5 ? Math.sign(s.versatz) * TREUE * s.hoehe : 0);
  const alle = schilder.map((s, i) => ({ s, i, ...frei(s, s.y), roh: s.y }));
  const reihe = alle.map((a) => ({ ...a })).sort((a, b) => treu(b.s) - treu(a.s) || a.i - b.i);
  // wer nicht zu sehen ist, steht keinem im Weg
  const da = reihe.filter((a) => a.s.breite && a.deckkraft > 0);
  const nah = (a: SchildImBild, b: SchildImBild) => klemm(1 - (Math.abs(a.x - b.x) - (a.breite + b.breite) / 2) / ANLAUF_DANEBEN);
  const abstand = (a: SchildImBild, b: SchildImBild) => (a.hoehe + b.hoehe) / 2 + LUFT_DAZWISCHEN;
  // von unten nach oben: hochrücken, so weit Schrift und Bildrand es lassen …
  da.forEach((oben, n) => {
    for (const unten of da.slice(0, n))
      oben.y -= Math.max(0, oben.y - (unten.y - abstand(oben.s, unten.s))) * nah(oben.s, unten.s);
    oben.y = Math.min(alle[oben.i]!.y, frei(oben.s, oben.y).y);
  });
  // … und von oben nach unten: was dann noch darunter liegt, rückt tiefer
  da.reverse().forEach((unten, n) => {
    for (const oben of da.slice(0, n)) unten.y += Math.max(0, oben.y + abstand(oben.s, unten.s) - unten.y) * nah(oben.s, unten.s);
  });
  for (const a of da) alle[a.i]!.roh = a.y;
  return alle.map(({ y, deckkraft, roh, s }) => ({ y, deckkraft, versatz: s.breite && deckkraft > 0 ? roh - y : 0 }));
}

/** … dorthin rückt das Schild sanft */
export const ruecke = (alt: number, ziel: number, dt: number, sofort = false): number =>
  sofort ? ziel : ziel + (alt - ziel) * Math.exp(-Math.max(0, dt) / RUECK_TRAEGE_MS);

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

/** alle Namensschilder der Bühne; jedes trägt sich selbst ein (`Namensschild.tsx`) */
export const schilderImBild = new Map<object, SchildImBild>();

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
