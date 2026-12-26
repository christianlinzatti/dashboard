type V3 = readonly [number, number, number];
type Bild = { pos: V3; target: V3; fov: number };

/** Chibi: kurzer Körper, der Kopf nimmt gut die halbe Figur ein */
export const istChibi = (avatarId: string | undefined) => !!avatarId?.startsWith("chibi-");

/** So viel tiefer sitzt die Mitte ihres Gesichts als bei den anderen (alle Figuren sind gleich groß) */
const TIEFER = 0.36;
/** … und so viel weiter weg geht die Kamera, damit der große Kopf samt Haaren ins Bild passt */
const ABSTAND = 1.25;

/** Nahaufnahme auf das Gesicht: für Chibis tiefer und weiter weg. `anteil`: weitere Einstellungen brauchen weniger davon */
export function aufsGesicht<T extends Bild>(bild: T, chibi: boolean | undefined, anteil = 1, abstand = ABSTAND): T {
  if (!chibi) return bild;
  const { pos, target } = bild;
  const y = TIEFER * anteil;
  const f = 1 + (abstand - 1) * anteil;
  const nach = (i: 0 | 1 | 2) => target[i] + (pos[i] - target[i]) * f;
  return { ...bild, pos: [nach(0), nach(1) - y, nach(2)], target: [target[0], target[1] - y, target[2]] };
}
