import { REF_ASPECT } from "@/lib/dance/evaluate";
import type { Cam } from "@/lib/dance/typen";

/**
 * Tiefenschärfe wie bei einer Konzertkamera (nur „hoch“): In Nahaufnahmen bleibt scharf, worauf die Kamera zielt, alles
 * dahinter verschwimmt – je weiter weg, desto mehr. Gerechnet wird wie bei einem echten Objektiv allein aus der Kamera
 * (Abstand und Bildausschnitt), darum wächst die Unschärfe bei einer Fahrt auf den Sänger von selbst mit. In weiten
 * Bildern ist alles scharf – außer die Kamera steht mitten in der Menge: dann verschwimmen Hände, Köpfe und Schilder dicht
 * vor der Linse (`vorn`). Beides zugleich gibt es nicht. Gezeichnet in components/stage/Tiefenschaerfe.tsx.
 */
export type Schaerfe = {
  /** ab hier (Abstand zur Kamera, m) wird es unscharf */
  abM: number;
  /** größter Radius der Unschärfe (Anteil der Bildhöhe), 0 = alles scharf */
  radius: number;
  /** unscharf ist, was näher ist als `abM`, statt was weiter weg ist */
  vorn?: true;
};

/** So groß wird ein Lichtpunkt weit hinten in der Nahaufnahme (Radius, Anteil der Bildhöhe) */
const RADIUS = 0.018;
/** So viel Platz (m) bleibt hinter der Figur scharf: Schultern, Haare, der Schritt zurück beim Tanzen */
const TIEFE_FIGUR = 0.7;
/** Bildausschnitt auf Höhe der Figur (m): bis hier volle Unschärfe, darüber immer weniger */
const NAH_M = 1.7;
const WEIT_M = 3.2;

/** … und so groß direkt vor der Linse */
const RADIUS_VORN = 0.024;
/** Der Vordergrund: bis zu diesem Anteil des Wegs zur Bühne, höchstens so weit (m) */
const VORN_ANTEIL = 0.65;
const VORN_M = 7;
/** So weit vor der Kamera stehen die nächsten Leute (m); noch näher zieht der Shader der Menge sie ein */
const NAECHSTE_M = 2.4;

const rampe = (v: number, von: number, bis: number) => {
  const x = Math.min(1, Math.max(0, (v - von) / (bis - von)));
  return x * x * (3 - 2 * x);
};

/**
 * Wie sehr Leute dicht vor der Linse ins Bild ragen 0..1: Die Kamera schaut aus der Menge zur Bühne, und der untere Bildrand
 * liegt dort, wo die Nächsten stehen, noch unter ihren Händen und Schildern. Von weit oben (Moshkreis, Wall of Death) ist die Menge das Bild.
 */
function mengeVorn({ pos, target, fov }: Cam): number {
  const [dx, dz] = [target[0] - pos[0], target[2] - pos[2]];
  const weg = Math.hypot(dx, dz);
  if (weg < 0.01) return 0;
  const platz = Math.hypot(pos[0] + (dx / weg) * NAECHSTE_M, pos[2] + (dz / weg) * NAECHSTE_M);
  if (platz > Math.hypot(pos[0], pos[2])) return 0;
  const unten = pos[1] + NAECHSTE_M * Math.tan(Math.max(-1.5, Math.atan2(target[1] - pos[1], weg) - (fov * Math.PI) / 360));
  return rampe(platz, 5, 6) * rampe(unten, 1.8, 1.4) * rampe(pos[1], 4.6, 3.8);
}

/** `arme`: vor der Linse werden Arme von Fans gezeichnet (components/stage/FanCamArms.tsx) */
export function schaerfeAus(cam: Cam, aspect: number, arme = false): Schaerfe {
  const abstand = Math.hypot(...([0, 1, 2] as const).map((i) => cam.target[i] - cam.pos[i]));
  // Hochkant steht die Kamera weiter weg (`fitAspect`): es zählt der Ausschnitt, der auch im Querformat zu sehen wäre
  const schmal = Math.min(1, aspect / REF_ASPECT);
  const ausschnitt = 2 * abstand * Math.tan((cam.fov * Math.PI) / 360) * schmal;
  const hinten = rampe(ausschnitt, WEIT_M, NAH_M);
  const vorn = hinten > 0 ? 0 : arme ? 1 : mengeVorn(cam);
  if (vorn > 0) return { abM: Math.min(VORN_M, abstand * VORN_ANTEIL), radius: RADIUS_VORN * schmal * vorn, vorn: true };
  return { abM: abstand + TIEFE_FIGUR, radius: RADIUS * schmal * hinten };
}

/** Unschärfe (Radius, Anteil der Bildhöhe) in `m` Metern Abstand – der Shader rechnet dasselbe */
export const unschaerfeBei = (s: Schaerfe, m: number) =>
  s.radius * Math.min(1, Math.max(0, s.vorn ? s.abM / m - 1 : 1 - s.abM / m));

/** `?schaerfe=0` schaltet sie ab, `?schaerfe=1` auch in „mittel“ ein (zum Vergleichen) */
export function forcedSchaerfe(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): boolean | null {
  const v = new URLSearchParams(search).get("schaerfe");
  return v === "1" ? true : v === "0" ? false : null;
}
