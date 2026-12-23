import { z } from "zod";
import { create } from "zustand";
import { avatarStyles } from "@/lib/avatars/overrides";
import { tickerKinds, type TickerFact, type TickerKind } from "@/lib/info/ticker";
import type { DiscoverArtist, SongStatic } from "@/lib/song-context/schema";

/**
 * Vorschau in den Einstellungen: `/einstellungen` zeigt in einem Rahmen (`/vorschau`) die Demo „Neonlicht“ mit den
 * Einstellungen dieses Geräts. Die Geräte-Einstellungen kommen über den gemeinsamen Browser-Speicher (`storage`-Ereignis),
 * Avatar-Stil und gewünschte Stelle als Nachricht (`postMessage`, nur von der eigenen Adresse).
 */
export const VORSCHAU_DEMO = "neonlicht";

/** Stellen der Demo, die in einer Schleife laufen (ms) */
export const VORSCHAU_MOMENTE = {
  strophe: { label: "Strophe", von: 12_000, bis: 39_500 },
  refrain: { label: "Refrain", von: 40_000, bis: 59_500 },
  // erste Einblendung des Fakten-Tickers: zeigt immer den ersten Fakt der Liste (`factAt`)
  fakten: { label: "Fakten", von: 23_500, bis: 31_500 },
  // „Neu für dich“, danach die Konzertkarte
  ende: { label: "Songende", von: 168_500, bis: 195_000 },
} as const;
export type VorschauMoment = keyof typeof VORSCHAU_MOMENTE;
export const vorschauMomente = Object.keys(VORSCHAU_MOMENTE) as VorschauMoment[];

/** Nachricht an den Rahmen; `nr` zählt hoch – auch dieselbe Stelle beginnt dann von vorn */
export const vorschauStandSchema = z.object({
  vorschau: z.literal("stand"),
  moment: z.enum(["strophe", "refrain", "fakten", "ende"]),
  /** Fakten: mit dieser Kategorie anfangen */
  fakt: z.enum(tickerKinds).optional(),
  stil: z.enum(avatarStyles),
  nr: z.number().int(),
});
export type VorschauStand = z.infer<typeof vorschauStandSchema>;
/** Der Rahmen hört zu – jetzt den Stand schicken */
export const VORSCHAU_BEREIT = { vorschau: "bereit" } as const;

type Store = {
  an: boolean;
  moment: VorschauMoment;
  fakt?: TickerKind;
  nr: number;
  umschalten: (an: boolean) => void;
  /** zu der Stelle springen, an der man die geänderte Einstellung sieht (nur bei offener Vorschau) */
  zeige: (moment: VorschauMoment, fakt?: TickerKind) => void;
};
export const vorschauStore = create<Store>()((set) => ({
  an: false,
  moment: "refrain",
  nr: 0,
  umschalten: (an) => set({ an }),
  zeige: (moment, fakt) => set((s) => (s.an ? { moment, fakt, nr: s.nr + 1 } : s)),
}));

const FAKTEN: Record<TickerKind, string> = {
  trivia: "Entstanden in einer einzigen Nacht",
  songwriting: "Produziert von Lumen Labs",
  samples: "Zitiert „Sternfall“ von Mira Sol",
  charts: "1,2 Mio. Aufrufe",
};
const ENTDECKT: DiscoverArtist[] = [
  { name: "Lumen Labs", fans: 821_000, genres: ["Synthpop"] },
  { name: "Nachtfalter", fans: 120_000, genres: ["Dance-Pop"] },
  { name: "Glutnest", fans: 48_000, genres: ["Indietronica"] },
];

/** Fakten mit `zuerst` am Anfang (die Demo hat selbst nur einen) */
export const vorschauFakten = (zuerst: TickerKind): TickerFact[] =>
  [zuerst, ...tickerKinds.filter((k) => k !== zuerst)].map((kind) => ({ kind, text: FAKTEN[kind] }));

/** Welche Kategorie im Durchlauf `runde` an der Reihe ist: reihum die eingeschalteten, ab der gewünschten */
export function faktFuer(an: readonly TickerKind[], ab: TickerKind | undefined, runde: number): TickerKind {
  if (!an.length) return tickerKinds[0];
  const start = ab ? Math.max(0, an.indexOf(ab)) : 0;
  return an[(start + runde) % an.length]!;
}

/** Was der Demo für die Vorschau fehlt: Fakten jeder Kategorie und Künstler für „Neu für dich“ */
export function vorschauSong(song: SongStatic, zuerst: TickerKind): Partial<SongStatic> {
  return {
    discover: ENTDECKT,
    ...(song.info
      ? {
          info: {
            ...song.info,
            song: { ...song.info.song, trivia: song.info.song?.trivia ?? [], facts: vorschauFakten(zuerst) },
          },
        }
      : {}),
  };
}
