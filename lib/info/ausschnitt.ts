import type { Ausschnitt } from "@/lib/song-context/schema";

/** Seitenverhältnis der Bildfläche auf der LED-Wand (components/stage/PhotoWall.tsx) */
export const WAND = 10 / 4.4;
/** so viele Spalten hat das verkleinerte Graubild: Text wird dort zu gleichmäßigem Grau, ein Foto nicht */
export const SPALTEN = 32;

/** Unterschied zwischen Nachbarfeldern (0–255), ab dem ein Feld zu einem Foto gehört */
const KONTRAST = 38;
/** ab dieser Helligkeit ist ein Feld leeres Papier */
const PAPIER = 215;
/** ab dieser Güte ist es ein Foto – gemessen an 111 Booklet-Seiten: Textseiten lagen unter 0,7 */
export const FOTO_AB = 0.75;

/** Verkleinertes Graubild, zeilenweise */
export type Graubild = { data: ArrayLike<number>; breite: number; hoehe: number };

/**
 * Der Ausschnitt im Format der LED-Wand, in dem am meisten Foto steckt. Booklet-Seiten sind oft halb Foto, halb Text:
 * Doppelseiten dürfen darum bis auf eine Hälfte beschnitten werden. Von hohen Bildern bleibt lieber der obere Teil –
 * dort sind die Gesichter.
 */
export function besterAusschnitt({ data, breite: W, hoehe: H }: Graubild): { guete: number; ausschnitt: Ausschnitt } {
  const an = (x: number, y: number) => data[y * W + x]!;
  // Summentabellen (eine Zeile und Spalte mehr): Foto- und Papierfelder je Rechteck ohne Schleifen
  const S = W + 1;
  const foto = new Uint32Array(S * (H + 1));
  const papier = new Uint32Array(S * (H + 1));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let min = 255;
      let max = 0;
      for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) {
          min = Math.min(min, an(i, j));
          max = Math.max(max, an(i, j));
        }
      const o = (y + 1) * S + x + 1;
      foto[o] = (max - min > KONTRAST ? 1 : 0) + foto[o - 1]! + foto[o - S]! - foto[o - S - 1]!;
      papier[o] = (an(x, y) > PAPIER ? 1 : 0) + papier[o - 1]! + papier[o - S]! - papier[o - S - 1]!;
    }
  const summe = (t: Uint32Array, x: number, y: number, w: number, h: number) =>
    t[(y + h) * S + x + w]! - t[y * S + x + w]! - t[(y + h) * S + x]! + t[y * S + x]!;

  let best = { guete: -Infinity, ausschnitt: { x: 0, y: 0, b: 1, h: 1 } };
  for (const teil of W / H >= 1.6 ? [1, 0.75, 0.5] : [1]) {
    let w = Math.round(W * teil);
    let h = Math.round(w / WAND);
    if (h > H) [w, h] = [Math.min(W, Math.round(H * WAND)), H];
    for (let y = 0; y <= H - h; y++)
      for (let x = 0; x <= W - w; x++) {
        const f = w * h;
        // wo oben im Bild die Mitte des Ausschnitts am liebsten liegt: gut ein Drittel von oben
        const oben = Math.abs((y + h / 2) / H - Math.max(0.36, h / 2 / H));
        const guete = summe(foto, x, y, w, h) / f - (0.6 * summe(papier, x, y, w, h)) / f + 0.12 * teil - 0.4 * oben;
        if (guete > best.guete) best = { guete, ausschnitt: { x: x / W, y: y / H, b: w / W, h: h / H } };
      }
  }
  return best;
}

/** Fast dasselbe Bild (zwei Scans derselben Seite)? */
export function gleich(a: Graubild, b: Graubild): boolean {
  if (a.breite !== b.breite || Math.abs(a.hoehe - b.hoehe) > 1) return false;
  const n = Math.min(a.data.length, b.data.length);
  let d = 0;
  for (let i = 0; i < n; i++) d += Math.abs(a.data[i]! - b.data[i]!);
  return d / n < 12;
}
