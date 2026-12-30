/**
 * Hardware-Test (`/hardware`): spielt anspruchsvolle Stellen der Demo in jeder Qualitätsstufe und misst die Bildrate. Die Bühne läuft dazu in
 * einem Rahmen (`/messung`) in genau der gewählten Auflösung, je Stufe frisch geladen. Nichts davon verlässt das Gerät. Was die Werte
 * bedeuten, steht in `urteil.ts`.
 */
export type Aufloesung = {
  id: string;
  breite: number;
  hoehe: number;
  name: string;
  zusatz: string;
  /** Pixeldichte dieses Bildschirms statt einem Pixel je Punkt */
  echt?: true;
};
export const AUFLOESUNGEN: readonly Aufloesung[] = [
  { id: "1280x800", breite: 1280, hoehe: 800, name: "1280 × 800", zusatz: "10-Zoll-Display" },
  { id: "1024x600", breite: 1024, hoehe: 600, name: "1024 × 600", zusatz: "7-Zoll-Display" },
  { id: "1920x1080", breite: 1920, hoehe: 1080, name: "1920 × 1080", zusatz: "Fernseher, Monitor" },
  { id: "1920x1200", breite: 1920, hoehe: 1200, name: "1920 × 1200", zusatz: "scharfes 10-Zoll-Display" },
];

/** der Bildschirm, vor dem man sitzt, so wie das Dashboard ihn im Vollbild füllt */
export function eigenerBildschirm(breite: number, hoehe: number, dichte: number): Aufloesung {
  const d = Math.round(dichte * 100) / 100;
  const zusatz = d === 1 ? "dieser Bildschirm" : `dieser Bildschirm, Pixeldichte ${String(d).replace(".", ",")}`;
  return { id: "eigen", breite, hoehe, name: `${breite} × ${hoehe}`, zusatz, echt: true };
}

export const MESS_DEMO = "neonlicht";
/** Stellen im Song (ms). „Stadion“ hat die meisten Zeichenaufrufe und Partikel (playwright/tests/render-budget.json) */
export const STELLEN = [
  // Nahaufnahme über die ganze Messung: dort arbeitet in „hoch“ die Tiefenschärfe
  { name: "Strophe", von: 16_000, buehne: "stadion" },
  { name: "Refrain", von: 42_000, buehne: "stadion" },
  { name: "Finale", von: 125_000, buehne: "stadion" },
  // die einzige Bühne mit spiegelndem Boden
  { name: "Club", von: 42_000, buehne: "club" },
] as const;
/** nach dem Sprung laden Bilder und Effekte nach, das zählt nicht */
export const EINSCHWINGEN_MS = 2500;
export const MESSDAUER_MS = 8000;

/** Dauertest: immer dieselbe Songminute (Refrain, Bridge, Finale), damit nur das Gerät den Unterschied macht */
export const DAUER_MINUTEN = 20;
export const DAUER_VON = 85_000;

/** länger als vier Bilder eines 60-Hz-Bildschirms: das sieht man als Hänger */
export const HAENGER_MS = 60;

export type Messwert = {
  /** Bilder je Sekunde im Mittel */
  fps: number;
  /** … in der schwächsten Sekunde */
  tief: number;
  /** ms: 95 % der Bilder kamen schneller */
  p95: number;
  /** Bilder über `HAENGER_MS` und das längste (ms) */
  haenger: number;
  laengstes: number;
  sekunden: number;
};

/** Diagnose (diagnose.ts): Arbeit je Bild in ms, Prozessor und Grafikchip zusammen; `p95`: 95 % der Bilder sind schneller fertig */
export type Aufwand = { fps: number; ms: number; p95: number };

/** aus den Abständen zwischen den Bildern (ms); anders als `fpsFrom` zählen Hänger hier mit */
export function messwert(abstaende: readonly number[]): Messwert {
  const gesamt = abstaende.reduce((s, x) => s + x, 0);
  if (!gesamt) return { fps: 0, tief: 0, p95: 0, haenger: 0, laengstes: 0, sekunden: 0 };
  const fps = (abstaende.length / gesamt) * 1000;
  let tief = fps;
  let zeit = 0;
  let bilder = 0;
  for (const d of abstaende) {
    zeit += d;
    bilder++;
    if (zeit < 1000) continue;
    tief = Math.min(tief, (bilder / zeit) * 1000);
    zeit = bilder = 0;
  }
  const sortiert = [...abstaende].sort((a, b) => a - b);
  return {
    fps: Math.round(fps),
    tief: Math.round(tief),
    p95: Math.round(sortiert[Math.ceil(sortiert.length * 0.95) - 1]!),
    haenger: abstaende.filter((d) => d > HAENGER_MS).length,
    laengstes: Math.round(sortiert.at(-1)!),
    sekunden: Math.round(gesamt / 1000),
  };
}

export type Geraet = { grafik: string; software: boolean };
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
/** ohne Grafikbeschleunigung rechnet der Prozessor die Bilder – das sagt nichts über den Grafikchip */
export const geraetAus = (grafik: string): Geraet => ({ grafik, software: SOFTWARE.test(grafik) });

/** Name des Grafikchips, den der Browser verwendet */
export function grafikchip(gl: WebGL2RenderingContext): string {
  const mehr = gl.getExtension("WEBGL_debug_renderer_info");
  return String(gl.getParameter(mehr ? mehr.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/** Nachrichten aus dem Rahmen */
export type MessNachricht =
  | { messung: "stelle"; nr: number }
  | { messung: "minute"; wert: Messwert; geraet: Geraet }
  | { messung: "fertig"; werte: Messwert[]; geraet: Geraet }
  | { messung: "aufwand"; werte: Aufwand[]; geraet: Geraet }
  | { messung: "fehler"; text: string };
