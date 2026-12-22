import { z } from "zod";
import { createStore } from "zustand/vanilla";
import type { Choreography } from "@/lib/dance/plan";
import type { Cue } from "@/lib/stage/effects";
import { manualCue } from "@/lib/stage/manual-cues";
import { blocksOf } from "@/lib/stage/show-arc";
import { effectKinds, type EffectKind } from "@/lib/stage/themes";

/**
 * Regie-Notizen (KONZEPT Stufe 20, „Gespeicherte Lieblingsmomente“): eigene Anweisungen zu einem Song – „beim letzten
 * Refrain Konfetti“, „Bridge dunkel“, „bei 2:14 CO₂“. Gesetzt auf der Fernbedienung (nur mit Konto), gespeichert je
 * Konto und Song, gelten bei jedem Abspielen. Sie kommen zu Choreografie und Effekten nur dazu: der Planer und seine
 * Zufallsfolgen ändern sich nicht. Rein bis auf den Store; Laden in `components/live/useRegieNotizen.ts`.
 */
export const notizOrte = ["erster-refrain", "jeder-refrain", "letzter-refrain", "bridge", "ende", "stelle"] as const;
export type NotizOrt = (typeof notizOrte)[number];

/** Orte im Songablauf (ohne „stelle“, die gibt es immer) */
export type AblaufOrt = Exclude<NotizOrt, "stelle">;

export const MAX_NOTIZEN = 8;

export const notizSchema = z
  .object({
    ort: z.enum(notizOrte),
    /** nur bei „stelle“: Songzeit */
    ms: z
      .number()
      .int()
      .min(0)
      .max(4 * 3600_000)
      .optional(),
    aktion: z.enum(["dunkel", ...effectKinds]),
  })
  .refine((n) => (n.ort === "stelle") === (n.ms !== undefined), "Zeit genau bei „stelle“");
export type RegieNotiz = z.infer<typeof notizSchema>;
export type NotizAktion = RegieNotiz["aktion"];

export const notizenSchema = z.array(notizSchema).max(MAX_NOTIZEN);

export const ORT_LABEL: Record<AblaufOrt, string> = {
  "erster-refrain": "Erster Refrain",
  "jeder-refrain": "Jeder Refrain",
  "letzter-refrain": "Letzter Refrain",
  bridge: "Bridge",
  ende: "Zum Schluss",
};

const uhr = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;
export const ortLabel = (n: Pick<RegieNotiz, "ort" | "ms">) => (n.ort === "stelle" ? `Bei ${uhr(n.ms ?? 0)}` : ORT_LABEL[n.ort]);

export const gleicheNotiz = (a: RegieNotiz, b: RegieNotiz) => a.ort === b.ort && a.ms === b.ms && a.aktion === b.aktion;

export type Dunkel = { startMs: number; endMs: number };

/** Refrain bzw. Stelle dunkel: nur so viele Takte, dann ist das Licht wieder da (die Bridge bleibt ganz dunkel) */
export const DUNKEL_BARS = { refrain: 2, stelle: 4 } as const;
/** „Zum Schluss“: so viele Takte vor dem Songende */
export const ENDE_BARS = 4;

type Plan = Pick<Choreography, "phrases" | "barMs" | "beatMs" | "durationMs">;

/** Welche Orte der Song hat (die Fernbedienung bietet nur diese an) */
export function orteIn(c: Pick<Choreography, "phrases">): AblaufOrt[] {
  const blocks = blocksOf(c);
  const refrains = blocks.filter((b) => b.section === "chorus").length;
  return [
    ...(refrains ? (["erster-refrain"] as const) : []),
    ...(refrains > 1 ? (["jeder-refrain", "letzter-refrain"] as const) : []),
    ...(blocks.some((b) => b.section === "bridge") ? (["bridge"] as const) : []),
    "ende",
  ];
}

/** Zeitfenster einer Notiz im Song (leer, wenn es den Ort nicht gibt); das Ende gilt nur für „dunkel“ */
function fensterFor(n: RegieNotiz, c: Plan): Dunkel[] {
  const refrains = blocksOf(c).filter((b) => b.section === "chorus");
  const kurz = (startMs: number, endMs: number, bars: number) => ({ startMs, endMs: Math.min(endMs, startMs + bars * c.barMs) });
  switch (n.ort) {
    case "erster-refrain":
      return refrains.slice(0, 1).map((b) => kurz(b.startMs, b.endMs, DUNKEL_BARS.refrain));
    case "jeder-refrain":
      return refrains.map((b) => kurz(b.startMs, b.endMs, DUNKEL_BARS.refrain));
    case "letzter-refrain":
      return refrains.slice(-1).map((b) => kurz(b.startMs, b.endMs, DUNKEL_BARS.refrain));
    case "bridge":
      return blocksOf(c)
        .filter((b) => b.section === "bridge")
        .map(({ startMs, endMs }) => ({ startMs, endMs }));
    case "ende":
      return [{ startMs: Math.max(0, c.durationMs - ENDE_BARS * c.barMs), endMs: c.durationMs }];
    case "stelle":
      return n.ms! < c.durationMs ? [kurz(n.ms!, c.durationMs, DUNKEL_BARS.stelle)] : [];
  }
}

/** Dunkle Strecken aus den Notizen */
export const notizDunkel = (notizen: readonly RegieNotiz[], c: Plan): Dunkel[] =>
  notizen.filter((n) => n.aktion === "dunkel").flatMap((n) => fensterFor(n, c));

/**
 * Geplante Effekte plus die der Notizen – nur was die Bühne hat (`effects`). Zündet der Plan denselben Effekt dort
 * schon (auf einen Schlag genau), kommt keiner dazu.
 */
export function mitNotizCues(cues: Cue[], notizen: readonly RegieNotiz[], c: Plan, effects: readonly EffectKind[]): Cue[] {
  const extra: Cue[] = [];
  for (const n of notizen) {
    const kind = n.aktion;
    if (kind === "dunkel" || !effects.includes(kind)) continue;
    for (const f of fensterFor(n, c))
      if (![...cues, ...extra].some((q) => q.kind === kind && Math.abs(q.startMs - f.startMs) < c.beatMs))
        extra.push(manualCue(kind, f.startMs, c));
  }
  return extra.length ? [...cues, ...extra].sort((a, b) => a.startMs - b.startMs) : cues;
}

/** Wie dunkel es laut Notiz gerade ist (0..1): über einen Schlag hinein, am Ende schlagartig hell */
export function notizDunkelAt(c: { notizDunkel?: readonly Dunkel[]; beatMs: number }, t: number): number {
  const d = c.notizDunkel?.find((x) => t >= x.startMs && t < x.endMs);
  return d ? Math.min(1, (t - d.startMs) / c.beatMs) : 0;
}

/** Notizen zum laufenden Song (Kiosk) */
export const notizStore = createStore<{
  trackKey: string | null;
  notizen: RegieNotiz[];
  set: (trackKey: string, notizen: RegieNotiz[]) => void;
}>()((set) => ({
  trackKey: null,
  notizen: [],
  set: (trackKey, notizen) => set({ trackKey, notizen }),
}));

/** Demo und Sichtprüfung: ?notiz=bridge:dunkel,letzter-refrain:konfetti,stelle@12000:co2 */
export function forcedNotizen(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): RegieNotiz[] | null {
  const raw = search && new URLSearchParams(search).get("notiz");
  if (!raw) return null;
  return raw
    .split(",")
    .flatMap((x) => {
      const [wo = "", aktion] = x.split(":");
      const [ort, ms] = wo.split("@");
      const p = notizSchema.safeParse({ ort, aktion, ...(ms !== undefined ? { ms: Number(ms) } : {}) });
      return p.success ? [p.data] : [];
    })
    .slice(0, MAX_NOTIZEN);
}
