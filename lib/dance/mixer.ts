import type { AnimationMixer } from "three";

/** Interner Teil eines PropertyMixer von three (Puffer: eingehend, accu0, accu1, Original …) */
type MixerInternals = {
  _accuIndex: number;
  _bindings: Array<{ buffer: ArrayLike<number> & { [i: number]: number }; valueSize: number }>;
};

/**
 * three schreibt einen Knochen nur, wenn das Ergebnis vom letzten Bild abweicht. Wir setzen aber vor jedem Bild alle
 * Knochen auf die Ruhehaltung zurück – bei stehender Zeit (eingefrorene Demo, gleiche Pose) blieb die Figur darum ab
 * dem dritten Bild in der Ruhehaltung. Das Ergebnis des letzten Bilds leicht verfälschen, damit der Vergleich immer anschlägt.
 */
export function forceMixerApply(mixer: AnimationMixer) {
  const m = mixer as unknown as MixerInternals;
  if (!Array.isArray(m._bindings)) return;
  const region = m._accuIndex;
  for (const b of m._bindings) {
    const at = region * b.valueSize + b.valueSize;
    b.buffer[at] = b.buffer[at]! + 1;
  }
}
