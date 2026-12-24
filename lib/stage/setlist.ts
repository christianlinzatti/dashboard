import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import type { ThemeId } from "./themes";
import { eveningPhase, singAlongDue, type EveningEntry, type EveningPhase } from "@/lib/show/evening";
import type { Mood } from "@/lib/show/brief";
import { CHEER_MAX as MAX_CHEERS, stimmungNach } from "@/lib/show/stimmung";
import { fanStoryFor, type FanStory } from "@/lib/show/fan-geschichte";

/**
 * Gedächtnis des Abends: welche Songs schon liefen, auf welcher Bühne und mit welchen Tänzen.
 * Daraus entsteht Abwechslung über die Setlist – der nächste Song meidet die Bühne des vorigen und
 * (weich) die Tänze der letzten beiden. Nur im Speicher: ein Neuladen beginnt einen neuen Abend
 * (und Demos/Tests bleiben reproduzierbar).
 */
export type PlayedSong = {
  trackKey: string;
  theme?: ThemeId;
  clips?: string[];
  /** Lead-Künstler (Spotify-ID) – für den Tour-Look; fehlt bei Remixen */
  artistId?: string;
  /** Fassung des Auftritts (ENTRANCE_CLIPS) – der nächste Song beginnt anders */
  entrance?: string;
  /** Fassung des Abgangs (FAREWELL_CLIPS) – der nächste Song endet anders */
  farewell?: string;
  /** Fassung der Verbeugung (BOW_STYLES) – der nächste Song verbeugt sich anders */
  bow?: string;
  /** Fassung des Einsatzes ohne Countdown (QUIET_CUES) – der nächste Song bereitet seinen Refrain anders vor */
  cue?: string;
  /** Fassung des Finales (FINALE_KINDS) – der nächste Song kommt anders zusammen */
  finale?: string;
  /** Handschrift für Kamera und Licht (lib/stage/handschrift.ts) – der nächste Song filmt und leuchtet anders */
  handschrift?: string;
  /** der Fan mit Schild war in diesem Song auf der Bühne (lib/show/fan-geschichte.ts) – danach beginnt eine neue Geschichte */
  fanOnStage?: boolean;
} & EveningEntry;

const KEEP = 6;
/** Tänze der letzten so vielen Songs werden seltener gewählt */
export const AVOID_SONGS = 2;

type State = {
  played: PlayedSong[];
  /** Song festhalten bzw. ergänzen: der Abend (Stimmung, Like, Phase) und die Bühne (Thema, Tänze) melden getrennt */
  record: (song: PlayedSong) => void;
  /** Song wurde (fast) bis zum Ende gespielt – Voraussetzung für eine Zugabe */
  finish: (trackKey: string) => void;
  /** Zugabe gerufen: der nächste Song wird zur Zugabe (false = es gab nichts, wonach man rufen könnte) */
  askEncore: () => boolean;
  /** Abend-Werte eines schon gespielten Songs nachtragen (Applaus im Raum, Pause danach) – nur, wenn er noch im Gedächtnis ist */
  note: (trackKey: string, patch: Pick<EveningEntry, "roomRounds" | "pauseAfterMs">) => void;
  /** ein Gerät jubelt per Fernbedienung (je Song und Gerät einmal gezählt) */
  cheer: (trackKey: string, device: string) => void;
  reset: () => void;
};

export const setlistStore = createStore<State>()((set) => ({
  played: [],
  // derselbe Song (neu geplant, Daten nachgeladen, zweite Meldung) ergänzt seinen Eintrag statt einen neuen anzuhängen
  record: (song) =>
    set((s) => {
      const same = s.played.at(-1)?.trackKey === song.trackKey ? s.played.at(-1) : undefined;
      const rest = same ? s.played.slice(0, -1) : s.played;
      const defined = Object.fromEntries(Object.entries(song).filter(([, v]) => v !== undefined)) as PlayedSong;
      return { played: [...rest, { ...same, ...defined }].slice(-KEEP) };
    }),
  finish: (trackKey) =>
    set((s) => {
      const last = s.played.at(-1);
      if (!last || last.trackKey !== trackKey || last.finished) return s;
      return { played: [...s.played.slice(0, -1), { ...last, finished: true }] };
    }),
  askEncore: () => {
    const last = setlistStore.getState().played.at(-1);
    if (!last) return false;
    set((s) => ({ played: [...s.played.slice(0, -1), { ...last, encoreAsked: true }] }));
    return true;
  },
  note: (trackKey, patch) =>
    set((s) => {
      const i = s.played.findLastIndex((p) => p.trackKey === trackKey);
      if (i < 0) return s;
      const played = [...s.played];
      played[i] = { ...played[i]!, ...patch };
      return { played };
    }),
  cheer: (trackKey, device) =>
    set((s) => {
      const last = s.played.at(-1);
      if (!last || last.trackKey !== trackKey || last.cheeredBy?.includes(device)) return s;
      // mehr als CHEER_MAX Geräte zählen nicht – die Liste bleibt kurz
      if ((last.cheeredBy?.length ?? 0) >= MAX_CHEERS) return s;
      return { played: [...s.played.slice(0, -1), { ...last, cheeredBy: [...(last.cheeredBy ?? []), device] }] };
    }),
  reset: () => set({ played: [] }),
}));

/** Die Songs vor dem aktuellen (ohne ihn selbst – auch wenn er gerade aufgezeichnet wurde) */
export function before(played: readonly PlayedSong[], trackKey: string | undefined): PlayedSong[] {
  return played.filter((p) => p.trackKey !== trackKey);
}

/** Bühne des vorigen Songs */
export function previousTheme(played: readonly PlayedSong[], trackKey: string | undefined): ThemeId | undefined {
  return before(played, trackKey).at(-1)?.theme;
}

/** Tänze der letzten Songs als stabiler Schlüssel (für useMemo) */
export function recentClipsKey(played: readonly PlayedSong[], trackKey: string | undefined): string {
  return [
    ...new Set(
      before(played, trackKey)
        .slice(-AVOID_SONGS)
        .flatMap((p) => p.clips ?? []),
    ),
  ]
    .sort()
    .join(",");
}

/**
 * Tour-Look: Bühne, auf der derselbe Lead-Künstler an diesem Abend zuletzt stand. Kommt er wieder, steht er auf
 * derselben Bühne – wie eine Tour mit festem Bühnenbild.
 */
export function tourTheme(
  played: readonly PlayedSong[],
  artistId: string | undefined,
  trackKey: string | undefined,
): ThemeId | undefined {
  if (!artistId) return undefined;
  return before(played, trackKey).findLast((p) => p.artistId === artistId && p.theme)?.theme;
}

export function useTourTheme(artistId: string | undefined, trackKey: string | undefined) {
  return useStore(setlistStore, (s) => tourTheme(s.played, artistId, trackKey));
}

export function usePreviousTheme(trackKey: string | undefined) {
  return useStore(setlistStore, (s) => previousTheme(s.played, trackKey));
}

/** Phase des Abends für diesen Song (aus den Songs davor) */
export function eveningPhaseFor(
  played: readonly PlayedSong[],
  trackKey: string | undefined,
  mood: Mood | undefined,
): EveningPhase {
  return eveningPhase(before(played, trackKey), mood);
}

/** Stimmungspegel zu Beginn dieses Songs (lib/show/stimmung.ts, aus den Songs davor) */
export const stimmungFor = (played: readonly PlayedSong[], trackKey: string | undefined) =>
  stimmungNach(before(played, trackKey));

export function useStimmung(trackKey: string | undefined) {
  return useStore(setlistStore, (s) => stimmungFor(s.played, trackKey));
}

export function useEveningPhase(trackKey: string | undefined, mood: Mood | undefined) {
  return useStore(setlistStore, (s) => eveningPhaseFor(s.played, trackKey, mood));
}

type Gesture = "entrance" | "farewell" | "bow" | "cue" | "finale" | "handschrift";

/** Auftritte, Abgänge, Verbeugungen, Einsätze bzw. Finale der letzten Songs als stabiler Schlüssel (für useMemo) */
export function recentGesturesKey(played: readonly PlayedSong[], trackKey: string | undefined, field: Gesture): string {
  return [
    ...new Set(
      before(played, trackKey)
        .slice(-AVOID_SONGS)
        .flatMap((p) => (p[field] ? [p[field]] : [])),
    ),
  ]
    .sort()
    .join(",");
}

export function useRecentGesturesKey(trackKey: string | undefined, field: Gesture) {
  return useStore(setlistStore, (s) => recentGesturesKey(s.played, trackKey, field));
}

/** Darf dieser Song einen Mitsing-Moment haben (Abend-Budget, `singAlongDue`)? */
export function useSingAlongDue(trackKey: string | undefined, phase: EveningPhase) {
  return useStore(setlistStore, (s) => singAlongDue(before(s.played, trackKey), phase));
}

export function useRecentClipsKey(trackKey: string | undefined) {
  return useStore(setlistStore, (s) => recentClipsKey(s.played, trackKey));
}

/** Stand der Fan-Geschichte für diesen Song (aus den Songs davor) */
export const fanStoryOf = (played: readonly PlayedSong[], trackKey: string | undefined, phase: EveningPhase): FanStory | null =>
  fanStoryFor(before(played, trackKey), phase);

/** … als stabiler Schlüssel („Stufe:Bühne“, leer ohne Geschichte) – ein Objekt aus dem Store hieße bei jedem Lesen neu */
export function useFanStoryKey(trackKey: string | undefined, phase: EveningPhase): string {
  return useStore(setlistStore, (s) => {
    const f = fanStoryOf(s.played, trackKey, phase);
    return f ? `${f.step}:${f.buehne ? 1 : 0}` : "";
  });
}
