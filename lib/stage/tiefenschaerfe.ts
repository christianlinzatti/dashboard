import { REF_ASPECT, type Cam } from "@/lib/dance/evaluate";

/**
 * Tiefenschärfe wie bei einer Konzertkamera (nur „hoch“): In Nahaufnahmen bleibt scharf, worauf die Kamera zielt, alles
 * dahinter verschwimmt – je weiter weg, desto mehr. Gerechnet wird wie bei einem echten Objektiv allein aus der Kamera
 * (Abstand und Bildausschnitt), darum wächst die Unschärfe bei einer Fahrt auf den Sänger von selbst mit. In weiten
 * Bildern ist alles scharf. Gezeichnet in components/stage/Tiefenschaerfe.tsx.
 */
export type Schaerfe = {
  /** ab hier (Abstand zur Kamera, m) wird es unscharf */
  abM: number;
  /** Radius der Unschärfe ganz hinten (Anteil der Bildhöhe), 0 = alles scharf */
  radius: number;
};

/** So groß wird ein Lichtpunkt weit hinten in der Nahaufnahme (Radius, Anteil der Bildhöhe) */
const RADIUS = 0.018;
/** So viel Platz (m) bleibt hinter der Figur scharf: Schultern, Haare, der Schritt zurück beim Tanzen */
const TIEFE_FIGUR = 0.7;
/** Bildausschnitt auf Höhe der Figur (m): bis hier volle Unschärfe, darüber immer weniger */
const NAH_M = 1.7;
const WEIT_M = 3.2;

export function schaerfeAus(cam: Cam, aspect: number): Schaerfe {
  const abstand = Math.hypot(...([0, 1, 2] as const).map((i) => cam.target[i] - cam.pos[i]));
  // Hochkant steht die Kamera weiter weg (`fitAspect`): es zählt der Ausschnitt, der auch im Querformat zu sehen wäre
  const schmal = Math.min(1, aspect / REF_ASPECT);
  const ausschnitt = 2 * abstand * Math.tan((cam.fov * Math.PI) / 360) * schmal;
  const x = Math.min(1, Math.max(0, (WEIT_M - ausschnitt) / (WEIT_M - NAH_M)));
  return { abM: abstand + TIEFE_FIGUR, radius: RADIUS * schmal * x * x * (3 - 2 * x) };
}

/** Unschärfe (Radius, Anteil der Bildhöhe) in `m` Metern Abstand – der Shader rechnet dasselbe */
export const unschaerfeBei = (s: Schaerfe, m: number) => s.radius * Math.max(0, 1 - s.abM / m);

/** `?schaerfe=0` schaltet sie ab, `?schaerfe=1` auch in „mittel“ ein (zum Vergleichen) */
export function forcedSchaerfe(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean | null {
  const v = new URLSearchParams(search).get("schaerfe");
  return v === "1" ? true : v === "0" ? false : null;
}
