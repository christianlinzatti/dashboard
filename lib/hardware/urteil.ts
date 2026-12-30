import type { Quality } from "@/lib/stage/quality";
import { HAENGER_MS, STELLEN, type Aufloesung, type Geraet, type Messwert } from "./messung";

/**
 * Was die Messwerte bedeuten (`/hardware`): „stabil“, „grenzwertig“ oder „nicht stabil“ für das gewählte Ziel, dazu jedes Kriterium mit
 * Soll und Ist. Das Ziel wählt man auf der Seite; ein anderes bewertet dieselben Werte neu, ohne noch einmal zu messen.
 */
export const ZIELE = [
  { fps: 30, name: "30", zusatz: "reicht aus der Entfernung" },
  { fps: 45, name: "45", zusatz: "weicher" },
  { fps: 60, name: "60", zusatz: "so weich wie möglich" },
] as const;
export type Ziel = (typeof ZIELE)[number]["fps"];
/** darunter ruckelt es für jeden: dann lohnt es nicht, die höheren Stufen zu messen */
export const MINDEST_ZIEL: Ziel = 30;

/** ein wenig Luft unter dem Ziel; bei 30 sind das 28 und 20, wie in `perfGrade` */
export const grenzen = (ziel: Ziel) => ({
  fps: Math.round(ziel * 0.93),
  schwach: Math.round((ziel * 2) / 3),
  p95: Math.round((1000 / ziel) * 1.6),
});
/** ein Hänger je so vielen Sekunden darf sein */
const HAENGER_ABSTAND_S = 8;

export type Urteil = "stabil" | "grenzwertig" | "nicht stabil";
export type Kriterium = { name: string; soll: string; ist: string; ok: boolean };

const haengerKriterium = (werte: readonly Messwert[]): Kriterium => {
  const summe = werte.reduce((s, w) => s + w.haenger, 0);
  const erlaubt = Math.max(1, Math.round(werte.reduce((s, w) => s + w.sekunden, 0) / HAENGER_ABSTAND_S));
  const laengstes = Math.max(...werte.map((w) => w.laengstes));
  return {
    name: `Hänger über ${HAENGER_MS} ms`,
    soll: `höchstens ${erlaubt}`,
    ist: `${summe}${summe ? `, der längste ${laengstes} ms` : ""}`,
    ok: summe <= erlaubt,
  };
};
const mindestens = (name: string, ist: number, soll: number): Kriterium => ({
  name,
  soll: `mindestens ${soll}`,
  ist: String(ist),
  ok: ist >= soll,
});
const zeitJeBild = (name: string, ist: number, soll: number): Kriterium => ({
  name,
  soll: `höchstens ${soll} ms`,
  ist: `${ist} ms`,
  ok: ist <= soll,
});
const urteilAus = (kriterien: readonly Kriterium[], fps: number, ziel: Ziel): Urteil =>
  fps < grenzen(ziel).schwach ? "nicht stabil" : kriterien.every((k) => k.ok) ? "stabil" : "grenzwertig";

export type StufenErgebnis = { stufe: Quality; werte: Messwert[] };
const mindestFps = (werte: readonly Messwert[]) => Math.min(...werte.map((w) => w.fps));

/** Es zählt immer die schwächste Stelle */
export function kriterien({ werte }: StufenErgebnis, ziel: Ziel): Kriterium[] {
  const g = grenzen(ziel);
  return [
    mindestens("Bilder pro Sekunde", mindestFps(werte), g.fps),
    mindestens("Schwächste Sekunde", Math.min(...werte.map((w) => w.tief)), g.schwach),
    zeitJeBild("Zeit je Bild (95 % der Bilder)", Math.max(...werte.map((w) => w.p95)), g.p95),
    haengerKriterium(werte),
  ];
}
export const urteil = (e: StufenErgebnis, ziel: Ziel): Urteil => urteilAus(kriterien(e, ziel), mindestFps(e.werte), ziel);

type Fazit = { art: Urteil | "ungültig"; stufe?: Quality; text: string };

export const UNGUELTIG = {
  art: "ungültig",
  text: "Kein gültiges Ergebnis: Die Grafikbeschleunigung ist in diesem Browser aus, die Bilder rechnet der Prozessor.",
} as const;

const verfehlt = (k: readonly Kriterium[]) =>
  k
    .filter((x) => !x.ok)
    .map((x) => `${x.name} ${x.ist} statt ${x.soll}`)
    .join("; ");

/** Die höchste Stufe, die stabil läuft – sonst die höchste, die gerade noch geht */
export function fazit(ergebnisse: readonly StufenErgebnis[], geraet: Geraet | null, ziel: Ziel): Fazit {
  if (geraet?.software) return UNGUELTIG;
  const letzte = (u: Urteil) => ergebnisse.filter((e) => urteil(e, ziel) === u).at(-1);
  const gut = letzte("stabil");
  if (gut)
    return {
      art: "stabil",
      stufe: gut.stufe,
      text: `Dieses Gerät schafft „${gut.stufe}“ stabil: mindestens ${mindestFps(gut.werte)} Bilder pro Sekunde (Ziel ${ziel}).`,
    };
  const geht = letzte("grenzwertig");
  if (geht)
    return {
      art: "grenzwertig",
      stufe: geht.stufe,
      text: `Dieses Gerät schafft „${geht.stufe}“ nur grenzwertig (Ziel ${ziel}): ${verfehlt(kriterien(geht, ziel))}.`,
    };
  const beste = Math.max(0, ...ergebnisse.map((e) => mindestFps(e.werte)));
  return {
    art: "nicht stabil",
    text: `Dieses Gerät ist zu langsam: Es kommt nur auf ${beste} Bilder pro Sekunde (Ziel ${ziel}).`,
  };
}

const kopf = (titel: string, a: Aufloesung, geraet: Geraet | null, ziel: Ziel) => [
  `Sonic Stage ${titel}, ${a.name}${a.echt ? ` (${a.zusatz})` : ""}, Ziel ${ziel} Bilder pro Sekunde`,
  ...(geraet ? [`Grafik: ${geraet.grafik}`] : []),
];

/** Ergebnis zum Kopieren und Speichern, damit man mehrere Geräte vergleichen kann */
export function alsText(ergebnisse: readonly StufenErgebnis[], a: Aufloesung, geraet: Geraet | null, ziel: Ziel): string {
  return [
    ...kopf("Hardware-Test", a, geraet, ziel),
    ...ergebnisse.map(
      (e) =>
        `${e.stufe}: ${e.werte.map((w, i) => `${STELLEN[i]?.name} ${w.fps} (tiefster Wert ${w.tief}, p95 ${w.p95} ms, Hänger ${w.haenger})`).join(", ")} → ${urteil(e, ziel)}`,
    ),
    fazit(ergebnisse, geraet, ziel).text,
  ].join("\n");
}

/** ab so vielen Minuten lassen sich Anfang und Ende vergleichen */
export const MINDEST_MINUTEN = 6;
const VERGLEICH_MINUTEN = 3;
/** so viel Prozent langsamer am Ende gilt als Einbruch; darunter ist es Messrauschen */
const EINBRUCH = 10;

const tempo = (werte: readonly Messwert[]) => {
  const mittel = (w: readonly Messwert[]) => Math.round(w.reduce((s, x) => s + x.fps, 0) / w.length);
  const anfang = mittel(werte.slice(0, VERGLEICH_MINUTEN));
  const ende = mittel(werte.slice(-VERGLEICH_MINUTEN));
  return { anfang, ende, abfall: anfang ? Math.max(0, Math.round((1 - ende / anfang) * 100)) : 0 };
};

/** Dauertest: es zählt, wie es am Ende läuft, wenn das Gerät warm ist */
export function dauerKriterien(werte: readonly Messwert[], ziel: Ziel): Kriterium[] {
  const g = grenzen(ziel);
  const { ende, abfall } = tempo(werte);
  const ruckler = werte.filter((w) => w.tief < g.schwach).length;
  const erlaubt = Math.max(1, Math.floor(werte.length / 10));
  return [
    mindestens("Bilder pro Sekunde am Ende", ende, g.fps),
    { name: "Langsamer als am Anfang", soll: `unter ${EINBRUCH} %`, ist: `${abfall} %`, ok: abfall < EINBRUCH },
    zeitJeBild("Zeit je Bild am Ende (95 % der Bilder)", Math.max(...werte.slice(-VERGLEICH_MINUTEN).map((w) => w.p95)), g.p95),
    {
      name: `Minuten mit einer Sekunde unter ${g.schwach}`,
      soll: `höchstens ${erlaubt}`,
      ist: `${ruckler} von ${werte.length}`,
      ok: ruckler <= erlaubt,
    },
    haengerKriterium(werte),
  ];
}

/** Vergleicht die ersten mit den letzten drei Minuten */
export function dauerFazit(werte: readonly Messwert[], stufe: Quality, geraet: Geraet | null, ziel: Ziel): Fazit {
  if (geraet?.software) return UNGUELTIG;
  const { anfang, ende, abfall } = tempo(werte);
  const k = dauerKriterien(werte, ziel);
  const art = urteilAus(k, ende, ziel);
  const langsamer = abfall >= EINBRUCH;
  const verlauf = langsamer
    ? `Das Gerät wird langsamer, von ${anfang} auf ${ende} Bilder pro Sekunde in ${werte.length} Minuten.`
    : `Das Gerät hält sein Tempo, nach ${werte.length} Minuten sind es ${ende} Bilder pro Sekunde, am Anfang waren es ${anfang}.`;
  const tiefer = stufe !== "niedrig";
  const rat =
    art === "stabil"
      ? ""
      : langsamer
        ? tiefer
          ? " Nimm eine Stufe niedriger oder kühle das Gerät besser."
          : " Es braucht eine bessere Kühlung."
        : tiefer
          ? " Eine Stufe niedriger läuft es ruhiger."
          : "";
  return { art, stufe, text: `„${stufe}“ läuft ${art} (Ziel ${ziel}). ${verlauf}${rat}` };
}

export function dauerAlsText(
  werte: readonly Messwert[],
  stufe: Quality,
  a: Aufloesung,
  geraet: Geraet | null,
  ziel: Ziel,
): string {
  const reihe = (name: string, f: (w: Messwert) => number) => `${name}: ${werte.map(f).join(", ")}`;
  return [
    ...kopf(`Dauertest „${stufe}“`, a, geraet, ziel),
    reihe("Bilder pro Sekunde je Minute", (w) => w.fps),
    reihe("schwächste Sekunde je Minute", (w) => w.tief),
    reihe("95 % der Bilder schneller als (ms)", (w) => w.p95),
    reihe(`Hänger über ${HAENGER_MS} ms`, (w) => w.haenger),
    ...dauerKriterien(werte, ziel).map((k) => `${k.ok ? "erfüllt" : "verfehlt"}: ${k.name} ${k.ist} (Soll ${k.soll})`),
    dauerFazit(werte, stufe, geraet, ziel).text,
  ].join("\n");
}
