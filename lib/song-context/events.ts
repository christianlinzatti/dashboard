import type { SectionKind } from "@/lib/song-context/basis";

/** Typisierte Ereignisse des Song-Kontexts. Directors reagieren darauf. */
export type SongEvents = {
  trackChanged: { trackKey: string | null };
  lyricsReady: { quality: string };
  lineChanged: { lineIdx: number };
  sectionChanged: { section: SectionKind | null };
  chorusStart: Record<string, never>;
  singerChanged: { artistId: string | undefined };
  paused: Record<string, never>;
  resumed: Record<string, never>;
  beat: { count: number };
  tempoLocked: { bpm: number };
  /** Schlag sicher gehört (Mikrofon, `lib/audio/schlag-ohr.ts`): Songzeit und das Tempo, in dem gesucht wurde */
  schlag: { songMs: number; bpm: number };
  /** Beginn eines Takts gehört (Mikrofon, `lib/audio/eins-ohr.ts`): Songzeit und Tempo */
  eins: { songMs: number; bpm: number };
  drop: { songMs: number };
  /** Break gehört (Mikrofon): Songzeit von Beginn und Ende */
  pause: { startMs: number; endMs: number };
  /** Dreiertakt gehört (Mikrofon, `lib/audio/dreier.ts`): Tempo der Schläge – meldet sich alle 10 s, solange er zu hören ist */
  dreiertakt: { bpm: number };
  /** Töne und Klangfarbe um diese Songzeit (Mikrofon, `lib/audio/klangbild.ts`) – für die Songstruktur */
  klangbild: { songMs: number; werte: number[] };
};

type Handler<T> = (payload: T) => void;

export function createEmitter<E extends Record<string, unknown>>() {
  const handlers = new Map<keyof E, Set<Handler<never>>>();
  return {
    on<K extends keyof E>(type: K, fn: Handler<E[K]>): () => void {
      let set = handlers.get(type);
      if (!set) handlers.set(type, (set = new Set()));
      set.add(fn as Handler<never>);
      return () => set.delete(fn as Handler<never>);
    },
    emit<K extends keyof E>(type: K, payload: E[K]) {
      handlers.get(type)?.forEach((fn) => (fn as Handler<E[K]>)(payload));
    },
  };
}
