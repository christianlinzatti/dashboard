import { UMSTAND_TEXT, URSACHE_TEXT, type Haenger, type Umstand, type Ursache } from "@/lib/stage/haenger";
import type { LogEntry } from "./log-schema";

/**
 * Leistungsproben des Kiosks: alle 5 Minuten Mittel und schlechtester Wert der Bildrate (gemessen alle 2 s), dazu
 * Qualitätsstufe und Bühne, die Zeit je Bild (p95) und die längsten Hänger mit Ursache. Sie laufen über das Kiosk-Protokoll (`/api/log`, Quelle „leistung“) als lesbarer Text –
 * hier geschrieben und wieder gelesen, damit /debug sie je Bühne und Stufe auswerten kann.
 */
export type PerfSample = {
  at: number;
  fps: number;
  minFps: number;
  quality: string;
  theme: string;
  /** ms; fehlt bei älteren Proben */
  p95?: number;
  /** Zahl der Hänger und die längsten davon; fehlt bei älteren Proben */
  haenger?: { zahl: number; laengste: ProbenHaenger[] };
};
type ProbenHaenger = { ms: number; ursache: Ursache; umstand?: Umstand };
/** so viele stehen einzeln in der Probe, das Protokoll soll lesbar bleiben */
const EINZELN = 5;

export function perfMessage(
  s: Pick<PerfSample, "fps" | "minFps" | "quality" | "theme"> & {
    p95: number;
    haenger: ReadonlyArray<Pick<Haenger, "ms" | "ursache" | "umstand">>;
  },
  size: string,
): string {
  const einzeln = s.haenger
    .slice(0, EINZELN)
    .map((h) => `${h.ms} ms ${URSACHE_TEXT[h.ursache]}${h.umstand ? ` (${UMSTAND_TEXT[h.umstand]})` : ""}`);
  return `${s.fps} fps (min ${s.minFps}), Qualität ${s.quality}, Bühne ${s.theme}, ${size}, 95 % unter ${s.p95} ms, Hänger ${s.haenger.length}${einzeln.length ? `: ${einzeln.join("; ")}` : ""}`;
}

const kennung = <T extends string>(texte: Record<T, string>, text: string | undefined) =>
  (Object.keys(texte) as T[]).find((k) => texte[k] === text);

function parseHaenger(message: string): PerfSample["haenger"] {
  const m = message.match(/, Hänger (\d+)(?:: (.*))?$/);
  if (!m) return undefined;
  const laengste = (m[2] ?? "").split("; ").flatMap((t) => {
    const h = t.match(/^(\d+) ms ([^(]+?)(?: \((.+)\))?$/);
    const ursache = kennung(URSACHE_TEXT, h?.[2]);
    return h && ursache ? [{ ms: Number(h[1]), ursache, umstand: kennung(UMSTAND_TEXT, h[3]) }] : [];
  });
  return { zahl: Number(m[1]), laengste };
}

/** Liest eine Probe aus dem Protokoll; ältere Proben ohne Mindestwert und Bühne zählen als „?“ */
export function parsePerfSample(e: Pick<LogEntry, "source" | "message" | "at">): PerfSample | null {
  if (e.source !== "leistung") return null;
  const fps = e.message.match(/^(\d+) fps/);
  if (!fps) return null;
  const min = e.message.match(/\(min (\d+)\)/);
  const p95 = e.message.match(/95 % unter (\d+) ms/);
  const haenger = parseHaenger(e.message);
  return {
    at: e.at,
    fps: Number(fps[1]),
    minFps: min ? Number(min[1]) : Number(fps[1]),
    quality: e.message.match(/Qualität (\w+)/)?.[1] ?? "?",
    theme: e.message.match(/Bühne ([\w-]+)/)?.[1] ?? "?",
    ...(p95 && { p95: Number(p95[1]) }),
    ...(haenger && { haenger }),
  };
}

type PerfGroup = {
  theme: string;
  quality: string;
  samples: number;
  avgFps: number;
  minFps: number;
  lastAt: number;
  /** schlechteste Probe (ms) und Hänger zusammen, sobald eine Probe sie nennt */
  p95?: number;
  haenger?: number;
};

/** Je Bühne und Stufe: Zahl der Proben, mittlere Bildrate, schlechtester Wert, letzte Probe (schwächste zuerst) */
export function summarizePerf(samples: readonly PerfSample[]): PerfGroup[] {
  const groups = new Map<string, PerfSample[]>();
  for (const s of samples) {
    const k = `${s.theme}|${s.quality}`;
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  return [...groups.values()]
    .map((list) => ({ list, p95: list.flatMap((s) => s.p95 ?? []), haenger: list.flatMap((s) => s.haenger?.zahl ?? []) }))
    .map(({ list, p95, haenger }) => ({
      ...(p95.length > 0 && { p95: Math.max(...p95) }),
      ...(haenger.length > 0 && { haenger: haenger.reduce((a, b) => a + b, 0) }),
      theme: list[0]!.theme,
      quality: list[0]!.quality,
      samples: list.length,
      avgFps: Math.round(list.reduce((sum, s) => sum + s.fps, 0) / list.length),
      minFps: Math.min(...list.map((s) => s.minFps)),
      lastAt: Math.max(...list.map((s) => s.at)),
    }))
    .sort((a, b) => a.avgFps - b.avgFps);
}

type HaengerGruppe = { ursache: Ursache; umstand?: Umstand; zahl: number; laengster: number };

/** Woran es hing: die längsten Hänger aller Proben nach Ursache und Umstand, der längste zuerst */
export function summarizeHaenger(samples: readonly PerfSample[]): HaengerGruppe[] {
  const gruppen = new Map<string, HaengerGruppe>();
  for (const { ms, ursache, umstand } of samples.flatMap((s) => s.haenger?.laengste ?? [])) {
    const k = `${ursache}|${umstand ?? ""}`;
    const g = gruppen.get(k) ?? { ursache, umstand, zahl: 0, laengster: 0 };
    gruppen.set(k, { ...g, zahl: g.zahl + 1, laengster: Math.max(g.laengster, ms) });
  }
  return [...gruppen.values()].sort((a, b) => b.laengster - a.laengster);
}

/** Bewertung für die Anzeige: flüssig ab 28 fps, ruckelt sichtbar unter 20 */
export const perfGrade = (fps: number) => (fps >= 28 ? "flüssig" : fps >= 20 ? "knapp" : "ruckelt");

/**
 * Konkrete Empfehlungen aus dem Verlauf (nur Gruppen mit mindestens zwei Proben, also ≥ 10 Minuten Musik):
 * ruckelnde Bühnen eine Stufe tiefer oder – wenn schon „niedrig“ – aus der Auswahl; sehr flüssig auf „mittel“ → „hoch“
 * ausprobieren. Ohne genug Daten ein Hinweis, wie lange es noch dauert.
 */
export function perfAdvice(groups: readonly PerfGroup[]): string[] {
  const solid = groups.filter((g) => g.samples >= 2);
  if (!solid.length) return ["Noch zu wenig Daten – nach etwa 10 Minuten Musik je Bühne gibt es hier Empfehlungen."];
  const out: string[] = [];
  for (const g of solid) {
    if (g.avgFps < 20)
      out.push(
        g.quality === "niedrig"
          ? `Bühne „${g.theme}“ ruckelt selbst auf „niedrig“ (Ø ${g.avgFps} fps) – in den Einstellungen eine andere Bühne wählen.`
          : `Bühne „${g.theme}“ ruckelt auf „${g.quality}“ (Ø ${g.avgFps} fps) – Qualität „niedrig“ einstellen (oder „Automatisch“).`,
      );
    else if (g.minFps < 15)
      out.push(
        `Bühne „${g.theme}“ (${g.quality}) läuft meist ${perfGrade(g.avgFps)}, hat aber Einbrüche bis ${g.minFps} fps – meist beim Songwechsel, wenn neue Figuren laden.`,
      );
  }
  const mittel = solid.filter((g) => g.quality === "mittel");
  if (mittel.length && mittel.every((g) => g.avgFps >= 45 && g.minFps >= 30))
    out.push("Auf „mittel“ läuft alles sehr flüssig – „hoch“ ausprobieren (mehr Lichter, Live-Bildschirme schärfer).");
  return out.length ? out : ["Alles im grünen Bereich – keine Änderung nötig."];
}
