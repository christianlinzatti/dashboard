import type { Fetched } from "@/lib/net/validated";
import type { SongContextActions, SongContextState } from "./store";
import type { SongStatic, SourceName, SourceStatus } from "./schema";

type State = SongContextState & SongContextActions;
type Store = {
  getState: () => State;
  subscribe: <T>(sel: (s: State) => T, fn: (v: T) => void, opts?: { fireImmediately?: boolean }) => () => void;
};

/** Was eine Quelle aus ihrer Antwort macht */
export type SourceResult = {
  state: "ok" | "missing";
  /** Ergänzungen am Song-Kontext */
  patch?: Partial<SongStatic>;
  provider?: string;
  detail?: string;
  /**
   * später noch einmal fragen: „vorübergehend“ = eigentlich ein Fehler (alle Quellen im Timeout) – solange Versuche
   * übrig sind, gilt der Zustand als Fehler mit Countdown; „auffrischen“ = Ergebnis gilt, später still nachladen
   */
  retry?: "vorübergehend" | "auffrischen";
};

/**
 * Eine Song-Quelle (Lyrics, Infos, Regie, Persönliches, Tempo …) für den gemeinsamen Lader. Sie beschreibt nur, wann
 * sie lädt, was sie abruft und wie das Ergebnis in den Song-Kontext kommt – Zustände, Neuversuche, Abbruch beim
 * Songwechsel und veraltete Antworten regelt der Lader für alle gleich.
 */
export type SourceDef<T> = {
  /** Zustand im Song-Kontext (song.status[status]); ohne: nur laden */
  status?: SourceName;
  /** Name für Fehlermeldungen („Lyrics-Dienst nicht erreichbar“) */
  label: string;
  /** Muss dieser Song (noch) geladen werden? */
  needed: (song: SongStatic) => boolean;
  /** Bereit? true = jetzt, Zahl = spätestens nach so vielen ms trotzdem laden (sonst neu bewerten bei `trigger`) */
  ready?: (song: SongStatic, state: State) => true | number;
  /** wann neu bewerten (Standard: Songwechsel) – z. B. „Lyrics fertig“ für die Regie */
  trigger?: (state: State) => string;
  load: (song: SongStatic, signal: AbortSignal) => Promise<Fetched<T>>;
  apply: (data: T, song: SongStatic, state: State) => SourceResult;
  /** Abstände der Neuversuche nach Fehlern bzw. bei `retry` */
  retryDelays?: readonly number[];
};

const secs = (ms: number) => `${Math.round(ms / 1000)} s`;

/** Fehlertext je Art des Fehlschlags (einheitlich für alle Quellen) */
export function failureDetail(label: string, r: Exclude<Fetched<unknown>, { ok: true }>): string {
  switch (r.kind) {
    case "netz":
      return `${label} nicht erreichbar`;
    case "http":
      return r.status === 401 ? `${label}: nicht angemeldet` : `${label}: ${r.detail}`;
    default:
      return `${label}: ${r.detail}`;
  }
}

/**
 * Startet den Lader für eine Quelle am Song-Kontext; Rückgabe beendet ihn. Ablauf je Song:
 * `loading` → `ok` | `missing` | `error` (mit „neuer Versuch in … s“, solange Versuche übrig sind), jeweils mit
 * `updatedAt`. Antworten für einen inzwischen gewechselten Song werden verworfen.
 */
export function startSourceLoader<T>(store: Store, def: SourceDef<T>): () => void {
  let ctrl: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  /** für diesen Song schon gestartet (ein Auslöser wie „Lyrics fertig“ startet nicht noch einmal) */
  let startedFor: string | undefined;

  const current = (key: string) => store.getState().song?.trackKey === key;
  const setStatus = (key: string, st: SourceStatus) => {
    if (def.status && current(key)) store.getState().mergeSong({ status: { [def.status]: st } });
  };

  const run = async (song: SongStatic, attempt: number) => {
    clearTimeout(timer);
    if (stopped || !current(song.trackKey)) return;
    ctrl?.abort();
    ctrl = new AbortController();
    if (attempt === 0) setStatus(song.trackKey, { state: "loading" });
    const r = await def.load(song, ctrl.signal);
    if (stopped || (!r.ok && r.kind === "abgebrochen") || !current(song.trackKey)) return;
    const delay = def.retryDelays?.[attempt];
    const later = () => (timer = setTimeout(() => void run(store.getState().song ?? song, attempt + 1), delay));
    if (!r.ok) {
      const detail = failureDetail(def.label, r);
      setStatus(song.trackKey, {
        state: "error",
        detail: delay ? `${detail} – neuer Versuch in ${secs(delay)}` : detail,
        updatedAt: Date.now(),
      });
      if (delay) later();
      return;
    }
    const res = def.apply(r.data, store.getState().song!, store.getState());
    const transient = res.retry === "vorübergehend" && delay !== undefined;
    const status: SourceStatus = {
      state: transient ? "error" : res.state,
      ...(res.provider ? { provider: res.provider } : {}),
      ...(res.detail || transient
        ? { detail: transient ? `${res.detail ?? def.label} – neuer Versuch in ${secs(delay!)}` : res.detail }
        : {}),
      updatedAt: Date.now(),
    };
    store
      .getState()
      .mergeSong({ ...res.patch, ...(def.status ? { status: { ...res.patch?.status, [def.status]: status } } : {}) });
    if (res.retry && delay !== undefined) later();
  };

  const evaluate = () => {
    const state = store.getState();
    const song = state.song;
    if (!song || startedFor === song.trackKey || !def.needed(song)) return;
    const ready = def.ready ? def.ready(song, state) : true;
    clearTimeout(timer);
    const start = () => {
      if (!current(song.trackKey) || startedFor === song.trackKey) return;
      startedFor = song.trackKey;
      void run(song, 0);
    };
    if (ready === true) start();
    else timer = setTimeout(start, ready);
  };

  const unsub = store.subscribe(
    (s) => `${s.song?.trackKey ?? ""}|${def.trigger ? def.trigger(s) : ""}`,
    (key) => {
      // Songwechsel: laufende Abfrage und Neuversuch des vorigen Songs verwerfen
      if (!key.startsWith(`${startedFor ?? "\u0000"}|`)) {
        ctrl?.abort();
        clearTimeout(timer);
      }
      evaluate();
    },
    { fireImmediately: true },
  );
  return () => {
    stopped = true;
    unsub();
    clearTimeout(timer);
    ctrl?.abort();
  };
}
