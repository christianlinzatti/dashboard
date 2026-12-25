import { createStore } from "zustand/vanilla";
import { normalizeLine } from "@/lib/lyrics/text";
import type { EveningPhase } from "@/lib/show/evening";
import type { ThemeId } from "@/lib/stage/themes";
import { programmKennung, type PlaylistStil, type Programm, type ProgrammSong } from "./schema";

/**
 * Programm des Abends: läuft eine Playlist, ein Album oder ein geplantes Konzert, weiß die Bühne, wo sie darin steht –
 * „Song 5 von 24“, was danach kommt und welcher Song der letzte ist (großes Finale). Rein; geladen wird es in
 * `components/show/useProgramm.ts`, Demos zeigen eins nur mit `?programm=…`.
 */
export type Kurzsong = { title: string; artist: string; uri?: string; imageUrl?: string };

export type ProgrammStand = {
  /** Platz des laufenden Songs, ab 1; null: gehört nicht dazu (Wunsch eines Gasts) oder Liste nicht lesbar */
  nr: number | null;
  /** Anzahl der Songs, wenn bekannt */
  von: number | null;
  erster: boolean;
  letzter: boolean;
  /** Zufallswiedergabe: die Reihenfolge der Liste sagt nichts */
  gemischt: boolean;
};

const erster = (artist: string) => normalizeLine(artist.split(",")[0] ?? artist);

/** Platz des Songs im Programm (0…): über die Spotify-ID, sonst Titel und Künstler – Spotify spielt oft eine andere Ausgabe */
export function platzIn(p: Pick<Programm, "songs">, song: { trackKey: string; title: string; artist: string }): number {
  const direkt = p.songs.findIndex((s) => s.uri === `spotify:track:${song.trackKey}`);
  if (direkt >= 0) return direkt;
  const [titel, kuenstler] = [normalizeLine(song.title), erster(song.artist)];
  return p.songs.findIndex((s) => normalizeLine(s.title) === titel && erster(s.artist) === kuenstler);
}

/**
 * Stand im Programm. Gemischt sagt die Liste nichts über den Platz – eine Nummer wäre geraten; der letzte Song steht
 * trotzdem fest, sobald alle anderen liefen (`gehoert` zählt den laufenden mit).
 */
export function standOf(p: Programm, platz: number, gemischt: boolean, gehoert: number): ProgrammStand {
  const von = Math.max(p.total ?? 0, p.songs.length) || null;
  const nr = platz < 0 || gemischt ? null : platz + 1;
  const stelle = gemischt && platz >= 0 ? gehoert : nr;
  return { nr, von, erster: stelle === 1, letzter: stelle !== null && von !== null && von > 1 && stelle >= von, gemischt };
}

/** „Song 5 von 24“, „Letzter Song“, gemischt „24 Songs, gemischt“ */
export function standText(s: ProgrammStand): string {
  if (s.letzter) return "Letzter Song";
  if (s.nr !== null) return s.von ? `Song ${s.nr} von ${s.von}` : `Song ${s.nr}`;
  return s.von ? `${s.von} Songs${s.gemischt ? ", gemischt" : ""}` : "";
}

const ART: Record<Programm["art"], string> = { playlist: "Playlist", album: "Album", konzert: "Konzert" };
export const artText = (art: Programm["art"]) => ART[art];

/** `fest`: geplante Rolle (Konzert) – sonst geht eine Zugabe vor, die das Publikum gerade ruft */
export type Vorgabe = { phase: EveningPhase; fest: boolean };

/**
 * Abendphase aus dem Programm: beim geplanten Konzert die Rolle des Songs, sonst wird der letzte Song zum großen Finale.
 * null: das Programm weiß nichts, der Abend entscheidet selbst (lib/show/evening.ts).
 */
export function programmPhase(p: Programm, platz: number, stand: ProgrammStand): Vorgabe | null {
  const song = platz >= 0 ? p.songs[platz] : undefined;
  if (song?.phase) return { phase: song.phase, fest: true };
  return stand.letzter ? { phase: "hoehepunkt", fest: false } : null;
}

type State = {
  programm: Programm | null;
  /** Zufallswiedergabe (laut Spotify oder an der Reihenfolge erkannt) */
  gemischt: boolean;
  /** Songs des Programms, die schon liefen (Plätze, der laufende eingeschlossen) */
  gehoert: number[];
  /** laufender Song und sein Platz (−1: gehört nicht dazu) */
  trackKey: string | null;
  platz: number;
  /** was laut Spotify wirklich als Nächstes kommt (Warteschlange, Wünsche eingeschlossen) */
  naechste: Kurzsong[];
  /** eigene Handschrift der Playlist (lib/playlists/stil.ts) */
  stil: PlaylistStil | null;
  /** während das Programm läuft von Hand umgestellt: das geht der Handschrift vor */
  vonHand: { buehne?: true; profil?: true };
  /** so viele Songs hintereinander gehören nicht zum Programm (nur `ohneKontext`, sonst weiß es Spotify) */
  fremd: number;
  /** Albumabend: das Bühnenbild, das für alle Songs des Albums stehen bleibt */
  albumBuehne: ThemeId | null;
  /** Songwechsel: Platz bestimmen, Mischen an der Reihenfolge erkennen */
  spiele: (song: { trackKey: string; title: string; artist: string }) => void;
  /** `gehoert`: nach einem Neustart des Kiosks aus dem Browser */
  lade: (
    programm: Programm | null,
    opts?: { gemischt?: boolean | null; naechste?: Kurzsong[]; gehoert?: number[]; stil?: PlaylistStil | null },
  ) => void;
  umgestellt: (was: "buehne" | "profil") => void;
  /** eine andere Playlist beginnt: die alte Handschrift gilt sofort nicht mehr */
  stilWeg: () => void;
  /** Dieses Bühnenbild steht beim laufenden Song – der erste Song des Albums legt es für den Albumabend fest */
  steht: (trackKey: string, buehne: ThemeId) => void;
  leeren: () => void;
};

/** so viele Titel weiter ist im Album noch „der Reihe nach“ (übersprungen) */
const UEBERSPRUNGEN_MAX = 3;
const imAlbumWeiter = (von: number, nach: number) => nach > von && nach - von <= UEBERSPRUNGEN_MAX;

/**
 * Albumabend: Songs eines Albums laufen der Reihe nach (ab dem zweiten). Dann bleibt das Bühnenbild stehen, es gibt
 * keinen Umbau, und die LED-Wand zeigt am Songende die Titelliste. Ein Wunsch dazwischen beendet ihn nicht.
 */
export function albumAbend(s: Pick<State, "programm" | "gemischt" | "gehoert" | "platz">): boolean {
  if (s.programm?.art !== "album" || s.gemischt) return false;
  const [vor, zuletzt] = s.gehoert.slice(-2);
  return (
    vor !== undefined && zuletzt !== undefined && imAlbumWeiter(vor, zuletzt) && (s.platz < 0 || s.gehoert.includes(s.platz))
  );
}

/** Einzelne Songs statt einer Spotify-Playlist (Konzert, Deezer): Spotify nennt nicht, wozu der laufende Song gehört */
const ohneKontext = (p: Programm) => p.art === "konzert" || !p.id.startsWith("spotify:");

const leer = {
  programm: null,
  gemischt: false,
  gehoert: [],
  trackKey: null,
  platz: -1,
  naechste: [],
  stil: null,
  vonHand: {},
  fremd: 0,
  albumBuehne: null,
};

export const programmStore = createStore<State>()((set, get) => {
  let laufend: { trackKey: string; title: string; artist: string } | null = null;
  let steht: { trackKey: string; buehne: ThemeId } | null = null;
  /** solange der Albumabend noch nicht läuft, gilt die Bühne des laufenden Album-Songs; danach steht sie fest */
  const merkeBuehne = () => {
    const s = get();
    if (s.programm?.art !== "album" || s.platz < 0 || !steht || steht.trackKey !== s.trackKey) return;
    if (s.albumBuehne !== steht.buehne && !(s.albumBuehne && albumAbend(s))) set({ albumBuehne: steht.buehne });
  };
  return {
    ...leer,
    spiele: (song) => {
      laufend = song;
      const s = get();
      if (s.trackKey === song.trackKey) return;
      if (!s.programm) return set({ trackKey: song.trackKey, platz: -1, naechste: [] });
      const platz = platzIn(s.programm, song);
      // Sprung statt des nächsten Songs, und der vorige gehörte zum Programm: es wird gemischt. Ein Sprung zurück auf
      // den Anfang ist die Wiederholung, ein Tipp auf einen anderen Song sieht genauso aus – dann zählt eben, was lief
      const zuletzt = s.gehoert.at(-1);
      const sprung =
        platz > 0 &&
        zuletzt !== undefined &&
        platz !== zuletzt + 1 &&
        platz !== zuletzt &&
        // im Album zurück oder ein paar Titel weiter gedrückt ist noch keine Zufallswiedergabe
        !(s.programm.art === "album" && (s.gehoert.includes(platz) || imAlbumWeiter(zuletzt, platz)));
      // von vorn: der erste Song der Liste bzw. gemischt einer, der schon lief
      const neu = (s.gemischt ? s.gehoert.includes(platz) : platz === 0) ? [] : s.gehoert;
      set({
        trackKey: song.trackKey,
        platz,
        gemischt: s.gemischt || (sprung && s.programm.art !== "konzert"),
        gehoert: platz < 0 || neu.includes(platz) ? neu : [...neu, platz],
        fremd: platz < 0 && ohneKontext(s.programm) ? s.fremd + 1 : 0,
        naechste: [],
      });
    },
    lade: (programm, { gemischt, naechste, gehoert: gemerkt, stil } = {}) => {
      const s = get();
      const dasselbe = !!programm && !!s.programm && programmKennung(s.programm) === programmKennung(programm);
      const platz = programm && laufend ? platzIn(programm, laufend) : -1;
      const gehoert = dasselbe ? s.gehoert : (gemerkt ?? []);
      set({
        programm,
        gemischt: programm ? (gemischt ?? (dasselbe && s.gemischt)) && programm.art !== "konzert" : false,
        trackKey: laufend?.trackKey ?? null,
        platz,
        gehoert: platz < 0 || gehoert.includes(platz) ? gehoert : [...gehoert, platz],
        naechste: naechste ?? (dasselbe ? s.naechste : []),
        stil: programm ? (stil !== undefined ? stil : dasselbe ? s.stil : null) : null,
        vonHand: dasselbe ? s.vonHand : {},
        fremd: dasselbe ? s.fremd : 0,
        albumBuehne: dasselbe ? s.albumBuehne : null,
      });
      merkeBuehne();
    },
    umgestellt: (was) => set((s) => (s.programm ? { vonHand: { ...s.vonHand, [was]: true } } : s)),
    stilWeg: () => set((s) => (s.stil ? { stil: null } : s)),
    steht: (trackKey, buehne) => {
      steht = { trackKey, buehne };
      merkeBuehne();
    },
    leeren: () => {
      laufend = null;
      steht = null;
      set(leer);
    },
  };
});

export type ProgrammSicht = Omit<State, "spiele" | "lade" | "umgestellt" | "stilWeg" | "steht" | "leeren">;
type Sicht = Pick<State, "programm" | "gemischt" | "gehoert" | "platz" | "naechste">;

/** Stand für die Anzeige; null ohne Programm */
export const standAus = (s: Sicht): ProgrammStand | null =>
  s.programm ? standOf(s.programm, s.platz, s.gemischt, s.gehoert.length) : null;

/** die nächsten Songs: laut Warteschlange, sonst aus der Liste (gemischt weiß die Liste es nicht) */
export function danachAus(s: Sicht, max: number): Kurzsong[] {
  if (s.naechste.length) return s.naechste.slice(0, max);
  if (!s.programm || s.gemischt || s.platz < 0) return [];
  return s.programm.songs.slice(s.platz + 1, s.platz + 1 + max);
}

/** Ist dieser kommende Song der letzte des Programms? (Gemischt weiß das vorher niemand.) */
export function istLetzter(s: Sicht, next: { trackKey: string; title: string; artists: readonly string[] }): boolean {
  if (!s.programm || s.gemischt) return false;
  const platz = platzIn(s.programm, { trackKey: next.trackKey, title: next.title, artist: next.artists[0] ?? "" });
  return standOf(s.programm, platz, false, 0).letzter;
}

/** Phase für den laufenden Song, wenn das Programm eine vorgibt */
export function phaseAus(s: Sicht & Pick<State, "trackKey">, trackKey: string | undefined): Vorgabe | null {
  const stand = standAus(s);
  if (!s.programm || !stand || !trackKey || s.trackKey !== trackKey) return null;
  return programmPhase(s.programm, s.platz, stand);
}

export type { Programm, ProgrammSong };
