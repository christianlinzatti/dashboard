import { normalizeLine } from "@/lib/lyrics/text";
import { platzIn, type Programm, type ProgrammSicht } from "./programm";
import { FREMD_MAX } from "./stil";

/**
 * Songwunsch im geplanten Konzert (KONZEPT Stufe 22): er kommt nicht sofort, sondern in die Lücke, in die seine Energie
 * passt – eine Ballade ins Durchatmen, ein Kracher kurz vor den Höhepunkt. Das Konzert läuft dafür ohne Unterbrechung
 * weiter: Was bei Spotify in der Warteschlange steht, kommt immer gleich nach dem laufenden Song und danach geht die
 * Liste weiter. Der Bildschirm hält den Wunsch also zurück und hängt ihn erst an, wenn der Song vor der Lücke läuft
 * (`components/live/useWunschliste.ts`). Rein.
 */
type Stand = Pick<ProgrammSicht, "programm" | "gemischt" | "platz" | "gehoert" | "fremd">;
type WunschSongInfo = { uri: string; title: string; artist: string; energie: number | null };

/** Wo der Wunsch wartet */
export type Stelle = {
  /** der Song, nach dem er angehängt wird – bei `selbst` der gewünschte, der ohnehin im Programm steht */
  uri: string;
  selbst?: true;
  /** Platz dieses Songs beim Einreihen (Reihenfolge der Wünsche in der Liste) */
  platz: number;
  /** Titel des Songs davor (Anzeige „nach …“) */
  nach: string;
};

/** so viele Songs weit voraus darf ein Wunsch höchstens kommen – länger mag kein Gast warten */
export const VORAUS_MAX = 6;
/** jeder Song Wartezeit wiegt so viel wie dieser Abstand in der Energie */
const WARTEN = 0.03;
/** derselbe Künstler gleich daneben */
const GLEICHER_DANEBEN = 0.3;
/** ein anderer Wunsch wartet schon in derselben Lücke */
const BELEGT = 0.15;
/** Song ohne bekannte Dauer (ms) */
const DAUER_UNBEKANNT = 210_000;

const kuenstler = (artist: string) => normalizeLine(artist.split(",")[0]!);

/** Stelle im laufenden Konzert (Platz des laufenden bzw. zuletzt gespielten Songs); null: es läuft keins */
function stelleIm(s: Stand): { programm: Programm; jetzt: number } | null {
  if (s.programm?.art !== "konzert" || s.gemischt || s.fremd > FREMD_MAX) return null;
  const jetzt = s.platz >= 0 ? s.platz : (s.gehoert.at(-1) ?? -1);
  return jetzt >= 0 ? { programm: s.programm, jetzt } : null;
}

/** Läuft ein Konzert mit bekannter Energie, in dem noch etwas kommt? Nur dann lohnt es, den Wunsch zu messen */
export function kannEinreihen(s: Stand): boolean {
  const k = stelleIm(s);
  return !!k && k.jetzt < k.programm.songs.length - 1 && k.programm.songs.some((x) => x.energie !== undefined);
}

/** Wie schlecht der Wunsch zwischen zwei Songs passt: im Anstieg dazwischen gut, darüber oder darunter schlecht */
function abstand(e: number, a: number, b: number): number {
  const [tief, hoch] = a < b ? [a, b] : [b, a];
  return Math.max(0, tief - e, e - hoch) + 0.25 * Math.abs(e - (a + b) / 2);
}

/**
 * Die passende Stelle für einen Wunsch; null: gleich anhängen (die Lücke nach dem laufenden Song passt am besten, die
 * Energie ist unbekannt oder es läuft kein Konzert). `belegt`: Lücken, in denen schon Wünsche warten (Adressen der Songs davor).
 */
export function findeStelle(s: Stand, w: WunschSongInfo, belegt: readonly string[] = []): Stelle | null {
  const k = stelleIm(s);
  if (!k) return null;
  const { jetzt } = k;
  const { songs } = k.programm;
  // steht er ohnehin noch im Programm, käme er sonst zweimal
  const eigener = platzIn(
    { songs: songs.slice(jetzt + 1) },
    { trackKey: w.uri.slice("spotify:track:".length), title: w.title, artist: w.artist },
  );
  if (eigener >= 0) {
    const platz = jetzt + 1 + eigener;
    return { uri: songs[platz]!.uri, selbst: true, platz, nach: songs[platz - 1]!.title };
  }
  if (w.energie === null) return null;
  let best = jetzt;
  let kosten = Infinity;
  for (let i = jetzt; i <= jetzt + VORAUS_MAX && i < songs.length - 1; i++) {
    const [a, b] = [songs[i]!, songs[i + 1]!];
    if (a.energie === undefined || b.energie === undefined) continue;
    const wer = kuenstler(w.artist);
    const summe =
      abstand(w.energie, a.energie, b.energie) +
      WARTEN * (i - jetzt) +
      (kuenstler(a.artist) === wer || kuenstler(b.artist) === wer ? GLEICHER_DANEBEN : 0) +
      BELEGT * belegt.filter((uri) => uri === a.uri).length;
    if (summe < kosten) [best, kosten] = [i, summe];
  }
  return best === jetzt ? null : { uri: songs[best]!.uri, platz: best, nach: songs[best]!.title };
}

/**
 * Jetzt anhängen? Sobald der Song vor der Lücke läuft (oder übersprungen ist); steht der gewünschte Song selbst im
 * Programm, erst wenn er übersprungen wurde. null: das Konzert läuft nicht (mehr) oder ist noch nicht geladen.
 */
export function istFaellig(stelle: Pick<Stelle, "uri" | "selbst">, s: Stand): boolean | null {
  const k = stelleIm(s);
  const i = k ? k.programm.songs.findIndex((x) => x.uri === stelle.uri) : -1;
  if (!k || i < 0) return null;
  return stelle.selbst ? k.jetzt > i : k.jetzt >= i;
}

/** Wartezeit bis zum Wunsch: der Rest des laufenden Songs und die Songs davor (mit den Wünschen dazwischen) */
export function wartezeit(s: Stand, stelle: Stelle, restMs: number, wuenscheDavor = 0): number {
  const k = stelleIm(s);
  if (!k) return restMs;
  const davor = k.programm.songs.slice(k.jetzt + 1, stelle.platz + (stelle.selbst ? 0 : 1));
  return restMs + davor.reduce((sum, x) => sum + (x.durationMs || DAUER_UNBEKANNT), 0) + wuenscheDavor * DAUER_UNBEKANNT;
}
