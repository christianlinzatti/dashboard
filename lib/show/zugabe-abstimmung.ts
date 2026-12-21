import { create } from "zustand";
import { eveningPhase, type EveningEntry } from "./evening";

/**
 * Zugabe-Abstimmung (KONZEPT Stufe 18): kurz vor der Zugabe stehen drei Songs des Künstlers zur Wahl (seine
 * populärsten, ohne den laufenden und ohne die heute schon gespielten). Gäste und Gastgeber stimmen auf der
 * Fernbedienung ab, der Kiosk zeigt Kandidaten und Countdown; der Sieger kommt in die Spotify-Warteschlange und wird so
 * zur Zugabe.
 *
 * Der Kiosk führt die Abstimmung (er zählt die Stimmen, je Gerät eine – die letzte gilt) und meldet ihren Stand im
 * Schnappschuss an die Fernbedienungen. Rein bis auf den Store; Laden und Abspielen in
 * `components/live/useZugabeAbstimmung.ts`.
 */

/** so viele Songs stehen zur Wahl */
export const VOTE_OPTIONS = 3;
/** so lange läuft die Abstimmung */
export const VOTE_MS = 25_000;
/** von selbst beginnt sie so lange vor dem Ende eines Songs, nach dem die Zugabe kommt (nur mit offener Fernbedienung) */
export const VOTE_LEAD_MS = 45_000;
/** … aber nur, wenn danach noch so viel Song bleibt, dass der Sieger vor dem Ende in der Warteschlange steht */
export const VOTE_MIN_LEFT_MS = VOTE_MS + 4000;
/** so lange bleibt der Sieger zu sehen */
export const VOTE_RESULT_MS = 12_000;

export type VoteOption = { title: string; artist: string; uri?: string };
export type Vote = {
  /** Kennung der Abstimmung (Stimmen für eine alte zählen nicht) */
  id: string;
  /** für diesen Song (je Song höchstens eine Abstimmung) */
  trackKey: string;
  endsAt: number;
  options: VoteOption[];
  /** Geräte-ID → gewählter Platz */
  ballots: Record<string, number>;
  winner?: number;
  /** Songzeit (ms) im Song der Abstimmung, als der Sieger feststand – ab da schreiben die Laser seinen Titel */
  winnerAtMs?: number;
  /** Sieger steht in der Warteschlange (oder es ging schief: `error`) */
  queued?: boolean;
  error?: string;
};

/** Titel vergleichbar machen: ohne Zusätze in Klammern und „- Remastered …“, klein, ohne Satzzeichen */
export function sameSong(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\s*[([].*?[)\]]/g, "")
      .replace(/\s+-\s+.*$/, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  return norm(a) === norm(b);
}

/** Kandidaten: die populärsten Songs ohne den laufenden und die heute schon gespielten, doppelte Fassungen nur einmal */
export function voteCandidates(top: readonly VoteOption[], skip: readonly string[]): VoteOption[] {
  const out: VoteOption[] = [];
  for (const t of top) {
    if (out.length >= VOTE_OPTIONS) break;
    if (skip.some((s) => sameSong(s, t.title)) || out.some((o) => sameSong(o.title, t.title))) continue;
    out.push(t);
  }
  return out;
}

/** Stimmen je Platz */
export function tally(v: Pick<Vote, "options" | "ballots">): number[] {
  const counts = v.options.map(() => 0);
  for (const i of Object.values(v.ballots)) if (i >= 0 && i < counts.length) counts[i]!++;
  return counts;
}

/** Sieger: die meisten Stimmen; bei Gleichstand (auch ohne Stimmen) der populärere Song (weiter vorn) */
export function voteWinner(counts: readonly number[]): number {
  let best = 0;
  counts.forEach((c, i) => c > counts[best]! && (best = i));
  return best;
}

/**
 * Kommt nach diesem Song die Zugabe, wenn er zu Ende läuft? (Abend-Gedächtnis bis einschließlich dieses Songs, er
 * zählt dann als ausgespielt)
 */
export function encoreFollows(played: readonly EveningEntry[]): boolean {
  const last = played.at(-1);
  if (!last) return false;
  return eveningPhase([...played.slice(0, -1), { ...last, finished: true }], undefined) === "zugabe";
}

/** Von selbst starten? Kurz vor dem Ende eines Songs, nach dem die Zugabe kommt – nur mit offener Fernbedienung */
export function voteDue(o: { leftMs: number; encore: boolean; remoteOpen: boolean; already: boolean }): boolean {
  return !o.already && o.encore && o.remoteOpen && o.leftMs <= VOTE_LEAD_MS && o.leftMs >= VOTE_MIN_LEFT_MS;
}

/** Stand für den Schnappschuss (Fernbedienung): ohne Stimmzettel, nur Zahlen; nach der Anzeige des Siegers nichts */
export function voteSnapshot(v: Vote | null, now: number) {
  if (!v || now > v.endsAt + VOTE_RESULT_MS) return undefined;
  return {
    id: v.id,
    endsAt: v.endsAt,
    options: v.options.map((o) => ({ title: o.title.slice(0, 200), artist: o.artist.slice(0, 200) })),
    counts: tally(v),
    ...(v.winner !== undefined ? { winner: v.winner } : {}),
  };
}
export type VoteSnapshot = NonNullable<ReturnType<typeof voteSnapshot>>;

type VoteStore = {
  vote: Vote | null;
  /** Songs, für die es schon eine Abstimmung gab */
  done: string[];
  /** jemand hat „Zugabe!“ gerufen – die nächste Gelegenheit startet eine Abstimmung */
  requested: boolean;
  /** eine Fernbedienung ist offen (vom Befehlsabruf gemeldet) */
  remoteOpen: boolean;
  start: (trackKey: string, options: VoteOption[], now?: number) => void;
  cast: (voteId: string, device: string, option: number, now?: number) => boolean;
  decide: (winner: number, songMs?: number) => void;
  settle: (r: { queued: boolean; error?: string }) => void;
  request: () => void;
  setRemote: (open: boolean) => void;
  reset: () => void;
};

let seq = 0;

export const zugabeVote = create<VoteStore>((set, get) => ({
  vote: null,
  done: [],
  requested: false,
  remoteOpen: false,
  start: (trackKey, options, now = Date.now()) =>
    set((s) => ({
      vote: { id: `v${now.toString(36)}${++seq}`, trackKey, endsAt: now + VOTE_MS, options, ballots: {} },
      done: [...s.done.filter((k) => k !== trackKey), trackKey].slice(-20),
      requested: false,
    })),
  cast: (voteId, device, option, now = Date.now()) => {
    const v = get().vote;
    if (!v || v.id !== voteId || now > v.endsAt || v.winner !== undefined || !(option >= 0 && option < v.options.length))
      return false;
    set({ vote: { ...v, ballots: { ...v.ballots, [device]: option } } });
    return true;
  },
  decide: (winner, songMs) =>
    set((s) => (s.vote ? { vote: { ...s.vote, winner, ...(songMs !== undefined ? { winnerAtMs: songMs } : {}) } } : s)),
  settle: (r) => set((s) => (s.vote ? { vote: { ...s.vote, ...r } } : s)),
  request: () => set({ requested: true }),
  setRemote: (remoteOpen) => (get().remoteOpen === remoteOpen ? undefined : set({ remoteOpen })),
  reset: () => set({ vote: null, done: [], requested: false, remoteOpen: false }),
}));

/** Zum Ansehen in Demos: `?abstimmung=1` zeigt eine laufende Abstimmung mit erfundenen Stimmen, `=sieger` das Ergebnis */
/** Kennung der Demo-Abstimmung (`?abstimmung=`) */
export const DEMO_ID = "demo";

export function forcedVote(search?: string, now = Date.now()): Vote | null {
  const v = new URLSearchParams(search ?? (typeof location === "undefined" ? "" : location.search)).get("abstimmung");
  if (v !== "1" && v !== "sieger") return null;
  return {
    id: DEMO_ID,
    trackKey: "demo",
    endsAt: v === "sieger" ? now - 1000 : now + 14_000,
    options: [
      { title: "Lichterkette", artist: "Mira Sol" },
      { title: "Sommer in der Stadt", artist: "Mira Sol" },
      { title: "Nachtfalter", artist: "Mira Sol" },
    ],
    ballots: { a: 0, b: 1, c: 1, d: 2, e: 1 },
    ...(v === "sieger" ? { winner: 1, queued: true } : {}),
  };
}

/** Titel des Siegers (für die Laser-Schrift), sonst leer */
export function winnerTitle(v: Vote | null | undefined): string {
  return v && v.winner !== undefined ? (v.options[v.winner]?.title ?? "") : "";
}
