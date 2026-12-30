import { perfGrade } from "@/lib/live/perf-samples";
import type { Quality } from "@/lib/stage/quality";

/**
 * Hardware-Test (`/hardware`): spielt anspruchsvolle Stellen der Demo in jeder Qualitätsstufe und misst die Bildrate. Die Bühne läuft dazu in
 * einem Rahmen (`/messung`) in genau der gewählten Auflösung, je Stufe frisch geladen. Nichts davon verlässt das Gerät.
 */
export const AUFLOESUNGEN = [
  { id: "1280x800", breite: 1280, hoehe: 800, name: "1280 × 800", zusatz: "10-Zoll-Display" },
  { id: "1024x600", breite: 1024, hoehe: 600, name: "1024 × 600", zusatz: "7-Zoll-Display" },
  { id: "1920x1080", breite: 1920, hoehe: 1080, name: "1920 × 1080", zusatz: "Fernseher, Monitor" },
  { id: "1920x1200", breite: 1920, hoehe: 1200, name: "1920 × 1200", zusatz: "scharfes 10-Zoll-Display" },
] as const;
export type Aufloesung = (typeof AUFLOESUNGEN)[number];

/** die Bühne mit den meisten Zeichenaufrufen und Partikeln (playwright/tests/render-budget.json) */
export const MESS_BUEHNE = "stadion";
export const MESS_DEMO = "neonlicht";
/** Stellen im Song (ms) */
export const STELLEN = [
  // Nahaufnahme über die ganze Messung: dort arbeitet in „hoch“ die Tiefenschärfe
  { name: "Strophe", von: 16_000 },
  { name: "Refrain", von: 42_000 },
  { name: "Finale", von: 125_000 },
] as const;
/** nach dem Sprung laden Bilder und Effekte nach, das zählt nicht */
export const EINSCHWINGEN_MS = 2500;
export const MESSDAUER_MS = 8000;

/** Dauertest: immer dieselbe Songminute (Refrain, Bridge, Finale), damit nur das Gerät den Unterschied macht */
export const DAUER_MINUTEN = 20;
export const DAUER_VON = 85_000;
/** ab so vielen Minuten lassen sich Anfang und Ende vergleichen */
export const MINDEST_MINUTEN = 6;
const VERGLEICH_MINUTEN = 3;
/** so viel langsamer am Ende gilt als Einbruch; darunter ist es Messrauschen */
const EINBRUCH = 0.1;

/** `fps`: Bilder je Sekunde im Mittel, `tief`: in der schwächsten Sekunde */
export type Messwert = { fps: number; tief: number };

/** Diagnose (diagnose.ts): Arbeit je Bild in ms, Prozessor und Grafikchip zusammen; `p95`: 95 % der Bilder sind schneller fertig */
export type Aufwand = { fps: number; ms: number; p95: number };

/** aus den Abständen zwischen den Bildern (ms); anders als `fpsFrom` zählen Hänger hier mit */
export function messwert(abstaende: readonly number[]): Messwert {
  const gesamt = abstaende.reduce((s, x) => s + x, 0);
  if (!gesamt) return { fps: 0, tief: 0 };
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
  return { fps: Math.round(fps), tief: Math.round(tief) };
}

export type Geraet = { grafik: string; software: boolean };
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
/** ohne Grafikbeschleunigung rechnet der Prozessor die Bilder – das sagt nichts über den Grafikchip */
export const geraetAus = (grafik: string): Geraet => ({ grafik, software: SOFTWARE.test(grafik) });

/** Nachrichten aus dem Rahmen */
export type MessNachricht =
  | { messung: "stelle"; nr: number }
  | { messung: "minute"; wert: Messwert; geraet: Geraet }
  | { messung: "fertig"; werte: Messwert[]; geraet: Geraet }
  | { messung: "aufwand"; werte: Aufwand[]; geraet: Geraet }
  | { messung: "fehler"; text: string };

type Urteil = ReturnType<typeof perfGrade>;
export type StufenErgebnis = { stufe: Quality; werte: Messwert[] };

/** Es zählt die schwächste Stelle; kurze Hänger dürfen sein, solange es dabei nicht ruckelt */
export function urteil({ werte }: StufenErgebnis): Urteil {
  const fps = Math.min(...werte.map((w) => w.fps));
  const stufe = perfGrade(fps);
  return stufe === "flüssig" && Math.min(...werte.map((w) => w.tief)) < 20 ? "knapp" : stufe;
}

type Fazit = { art: "gut" | "knapp" | "schwach" | "ungültig"; stufe?: Quality; text: string };

export const UNGUELTIG = {
  art: "ungültig",
  text: "Kein gültiges Ergebnis: Die Grafikbeschleunigung ist in diesem Browser aus, die Bilder rechnet der Prozessor.",
} as const;

/** Die höchste Stufe, die flüssig läuft – sonst die höchste, die gerade noch geht */
export function fazit(ergebnisse: readonly StufenErgebnis[], geraet: Geraet | null): Fazit {
  if (geraet?.software) return UNGUELTIG;
  const letzte = (u: Urteil) => ergebnisse.filter((e) => urteil(e) === u).at(-1);
  const mitte = (e: StufenErgebnis) => Math.min(...e.werte.map((w) => w.fps));
  const gut = letzte("flüssig");
  if (gut)
    return {
      art: "gut",
      stufe: gut.stufe,
      text: `Dieses Gerät schafft „${gut.stufe}“ flüssig: mindestens ${mitte(gut)} Bilder pro Sekunde.`,
    };
  const geht = letzte("knapp");
  if (geht)
    return {
      art: "knapp",
      stufe: geht.stufe,
      text: `Dieses Gerät schafft „${geht.stufe}“ nur knapp: ${mitte(geht)} Bilder pro Sekunde, manchmal ruckelt es.`,
    };
  return { art: "schwach", text: "Dieses Gerät ist für die Bühne zu langsam: Schon „niedrig“ ruckelt." };
}

/** Ergebnis zum Kopieren, damit man mehrere Geräte vergleichen kann */
export function alsText(ergebnisse: readonly StufenErgebnis[], a: Aufloesung, geraet: Geraet | null): string {
  return [
    `Sonic Stage Hardware-Test, ${a.name}`,
    ...(geraet ? [`Grafik: ${geraet.grafik}`] : []),
    ...ergebnisse.map(
      (e) =>
        `${e.stufe}: ${e.werte.map((w, i) => `${STELLEN[i]?.name} ${w.fps} (tiefster Wert ${w.tief})`).join(", ")} → ${urteil(e)}`,
    ),
    fazit(ergebnisse, geraet).text,
  ].join("\n");
}

type DauerFazit = { art: "hält" | "langsamer" | "einbruch" | "knapp" | "ungültig"; text: string };

/** Vergleicht die ersten mit den letzten drei Minuten */
export function dauerFazit(werte: readonly Messwert[], stufe: Quality, geraet: Geraet | null): DauerFazit {
  if (geraet?.software) return UNGUELTIG;
  const mittel = (w: readonly Messwert[]) => Math.round(w.reduce((s, x) => s + x.fps, 0) / w.length);
  const anfang = mittel(werte.slice(0, VERGLEICH_MINUTEN));
  const ende = mittel(werte.slice(-VERGLEICH_MINUTEN));
  const gut = perfGrade(ende) === "flüssig";
  const minuten = werte.length;
  const ruckler = werte.filter((w) => w.tief < 20).length;
  const zusatz = ruckler ? ` Kurze Ruckler gab es in ${ruckler} von ${minuten} Minuten.` : "";
  if (anfang - ende < EINBRUCH * anfang)
    return gut
      ? {
          art: "hält",
          text: `„${stufe}“ läuft auch nach ${minuten} Minuten flüssig: ${ende} Bilder pro Sekunde, am Anfang ${anfang}.${zusatz}`,
        }
      : {
          art: "knapp",
          text: `Das Gerät hält sein Tempo, ist für „${stufe}“ aber von Anfang an zu langsam: ${ende} Bilder pro Sekunde.`,
        };
  if (gut)
    return {
      art: "langsamer",
      text: `Das Gerät wird langsamer, bleibt aber flüssig: von ${anfang} auf ${ende} Bilder pro Sekunde in ${minuten} Minuten.${zusatz}`,
    };
  const rat = stufe === "niedrig" ? "Es braucht eine bessere Kühlung." : "Nimm eine Stufe niedriger oder kühle das Gerät besser.";
  return {
    art: "einbruch",
    text: `Das Gerät bricht ein: von ${anfang} auf ${ende} Bilder pro Sekunde in ${minuten} Minuten, zu wenig für „${stufe}“. ${rat}`,
  };
}

export function dauerAlsText(werte: readonly Messwert[], stufe: Quality, a: Aufloesung, geraet: Geraet | null): string {
  return [
    `Sonic Stage Dauertest, ${a.name}, „${stufe}“`,
    ...(geraet ? [`Grafik: ${geraet.grafik}`] : []),
    `Bilder pro Sekunde je Minute: ${werte.map((w) => w.fps).join(", ")}`,
    `schwächste Sekunde je Minute: ${werte.map((w) => w.tief).join(", ")}`,
    dauerFazit(werte, stufe, geraet).text,
  ].join("\n");
}
