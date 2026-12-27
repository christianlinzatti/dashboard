import { create } from "zustand";
import { WUNSCH_LISTE_MAX, wunschStaende, type CommandInput, type Snapshot } from "@/lib/song-context/snapshot";
import { normalizeLine } from "@/lib/lyrics/text";
import { cleanGuestName } from "@/lib/show/gaeste-lichter";
import type { Stelle } from "@/lib/playlists/einreihen";

/**
 * Songwünsche der Gäste (Befehl „wunsch“): Spotify lässt Apps nichts aus der Warteschlange entfernen, darum begrenzt
 * der Bildschirm, wie viel hineinkommt – je Handy, insgesamt, und denselben Song nicht gleich noch mal. Die Liste lebt
 * nur im Browser des Bildschirms: alle Gäste-Befehle laufen über ihn, und nur er weiß, ob ein Wunsch geklappt hat. Er
 * blendet angenommene Wünsche ein und meldet dem Gastgeber die Wünsche des Abends (`wuensche` im Schnappschuss). Läuft
 * ein geplantes Konzert, warten sie auf die Stelle, an die sie passen (`stelle`, lib/playlists/einreihen.ts).
 */
export const WUNSCH_FENSTER_MS = 10 * 60_000;
export const WUNSCH_JE_HANDY = 3;
/** Geräte-IDs kommen vom Handy und lassen sich neu würfeln – diese Grenze gilt für alle zusammen */
export const WUNSCH_GESAMT = 15;
export const WUNSCH_GLEICH_MS = 60 * 60_000;

export type Wunsch = Omit<Extract<CommandInput, { type: "wunsch" }>, "type">;
type WunschZaehler = { geraet: string; song: string; at: number };
type WunschEintrag = WunschZaehler & {
  title: string;
  artist: string;
  name?: string;
  /** angenommen: hängt an der Warteschlange oder wartet auf seine Stelle im Konzert */
  ok?: boolean;
  /** wartet, bis der Song vor seiner Stelle läuft (lib/playlists/einreihen.ts) */
  stelle?: Stelle;
  /** bei Spotify gefunden als … (zum Wiedererkennen, wenn der Song läuft) */
  uri?: string;
  /** Beginn der Einblendung auf dem Bildschirm */
  karteAt?: number;
  /** als er lief: Song und Uhrzeit */
  trackKey?: string;
  gespieltAt?: number;
};

const songKey = (w: Pick<Wunsch, "title" | "artist">) => `${normalizeLine(w.title)}|${normalizeLine(w.artist)}`;

const minuten = (ms: number) => {
  const n = Math.max(1, Math.ceil(ms / 60_000));
  return n === 1 ? "einer Minute" : `${n} Minuten`;
};

/** Warum der Wunsch gerade nicht geht (null = geht) */
export function wunschGrund(liste: readonly WunschZaehler[], w: Wunsch, now: number): string | null {
  const song = songKey(w);
  if (liste.some((e) => e.song === song && now - e.at < WUNSCH_GLEICH_MS)) return "Der Song ist schon gewünscht.";
  const neu = liste.filter((e) => now - e.at < WUNSCH_FENSTER_MS);
  const frei = (l: readonly WunschZaehler[], max: number) => minuten(l[l.length - max]!.at + WUNSCH_FENSTER_MS - now);
  const eigene = neu.filter((e) => e.geraet === w.geraet);
  if (eigene.length >= WUNSCH_JE_HANDY) return `Der nächste Wunsch geht in ${frei(eigene, WUNSCH_JE_HANDY)}.`;
  if (neu.length >= WUNSCH_GESAMT) return `Gerade gibt es sehr viele Wünsche – versuch es in ${frei(neu, WUNSCH_GESAMT)}.`;
  return null;
}

/** Ein Wunsch steht so lange in der Liste (so lange gilt auch ein Gäste-Link) */
export const WUNSCH_ABEND_MS = 12 * 60 * 60_000;
/** … und höchstens so viele (die ältesten fallen heraus) */
const WUNSCH_MAX = 60;
/** Einblendung „Anna wünscht sich …“: so lange, mehrere nacheinander */
export const WUNSCH_KARTE_MS = 7000;
/** wer länger warten müsste, wird nicht mehr eingeblendet (steht aber in der Liste) */
const WUNSCH_KARTE_WARTEN_MS = 4 * WUNSCH_KARTE_MS;
/** … und „Wunsch von Anna“, wenn der Song läuft (Songzeit, nach dem Übergang) */
export const WUNSCH_LAEUFT_MS = [4000, 13_000] as const;

type WunschStore = {
  liste: WunschEintrag[];
  /** nach einem Neustart des Bildschirms: der Abend geht weiter */
  hydrate: (now?: number) => void;
  /**
   * Wunsch eintragen, bevor er zu Spotify geht (zwei schnelle Tipps zählen sonst nicht mit). Schlägt er fehl, nimmt
   * `zurueck` ihn wieder heraus; hängt er in der Warteschlange, kommt er mit `fertig` auf den Bildschirm.
   */
  eintragen: (
    w: Wunsch,
    now?: number,
  ) => { grund: string } | { zurueck: () => void; fertig: (uri?: string, now?: number, stelle?: Stelle) => void };
  /** der zurückgehaltene Wunsch hängt jetzt an der Warteschlange */
  angehaengt: (e: WunschEintrag) => void;
  /** Ein Song beginnt: war er gewünscht? */
  gestartet: (song: WunschSong, now?: number) => void;
};
type WunschSong = {
  trackKey: string;
  track: { title: string; spotifyId: string };
  artists: ReadonlyArray<{ name: string }>;
};

const STORAGE_KEY = "ss_wuensche";
const frisch = (l: readonly WunschEintrag[], now: number) => l.filter((e) => now - e.at < WUNSCH_ABEND_MS).slice(-WUNSCH_MAX);

function load(): WunschEintrag[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    return Array.isArray(raw)
      ? (raw as WunschEintrag[]).filter((e) => e && [e.geraet, e.song, e.title, e.artist].every((x) => typeof x === "string"))
      : [];
  } catch {
    return [];
  }
}

/** „Glut - Remastered 2011“ (Spotify) und „Glut (Remastered)“ (Deezer) sind derselbe Song */
const titelKern = (t: string) => normalizeLine(t.split(" - ")[0]!);

/** Ist das der gewünschte Song? Spotify spielt manchmal eine andere Ausgabe mit eigener Kennung – dann zählt der Name */
export function wunschPasst(e: Pick<WunschEintrag, "uri" | "title" | "artist">, s: WunschSong): boolean {
  if (e.uri === `spotify:track:${s.track.spotifyId}`) return true;
  const titel = titelKern(e.title);
  const wer = normalizeLine(e.artist.split(",")[0]!);
  return !!titel && titel === titelKern(s.track.title) && s.artists.some((a) => normalizeLine(a.name) === wer);
}

export const wunschStore = create<WunschStore>()((set, get) => {
  const setze = (liste: WunschEintrag[]) => {
    set({ liste });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(liste));
    } catch {
      /* privater Modus: dann nur im Speicher */
    }
  };
  const aendern = (e: WunschEintrag, patch: Partial<WunschEintrag>) =>
    setze(get().liste.map((x) => (x.at === e.at && x.song === e.song ? { ...x, ...patch } : x)));
  return {
    liste: [],
    hydrate: (now = Date.now()) => set({ liste: frisch(load(), now) }),
    eintragen: (w, now = Date.now()) => {
      const grund = wunschGrund(get().liste, w, now);
      if (grund) return { grund };
      const name = cleanGuestName(w.name);
      const e: WunschEintrag = {
        geraet: w.geraet,
        song: songKey(w),
        at: now,
        title: w.title,
        artist: w.artist,
        ...(name ? { name } : {}),
      };
      setze(frisch([...get().liste, e], now));
      return {
        zurueck: () => setze(get().liste.filter((x) => !(x.at === e.at && x.song === e.song))),
        fertig: (uri, jetzt = Date.now(), stelle) => {
          // die nächste freie Zeit nach den schon eingeplanten Einblendungen
          const frei = Math.max(jetzt, ...get().liste.map((x) => (x.karteAt ?? 0) + WUNSCH_KARTE_MS));
          aendern(e, {
            ok: true,
            ...(uri ? { uri } : {}),
            ...(stelle ? { stelle } : {}),
            ...(frei - jetzt < WUNSCH_KARTE_WARTEN_MS ? { karteAt: frei } : {}),
          });
        },
      };
    },
    angehaengt: (e) => aendern(e, { stelle: undefined }),
    gestartet: (song, now = Date.now()) => {
      const e = get().liste.find((x) => x.ok && !x.trackKey && wunschPasst(x, song));
      if (e) aendern(e, { trackKey: song.trackKey, gespieltAt: now });
    },
  };
});

/** Wünsche, die noch auf ihre Stelle im Konzert warten (in der Reihenfolge, in der sie kommen) */
export const zurueckgehalten = (liste: readonly WunschEintrag[]) =>
  liste
    .flatMap((e) => (e.ok && !e.trackKey && e.uri && e.stelle ? [{ e, uri: e.uri, stelle: e.stelle }] : []))
    .sort((a, b) => a.stelle.platz - b.stelle.platz || a.e.at - b.e.at);

/** Wunsch, der gerade eingeblendet wird */
export const karteBei = (liste: readonly WunschEintrag[], now: number) =>
  liste.find((e) => e.karteAt !== undefined && now >= e.karteAt && now < e.karteAt + WUNSCH_KARTE_MS);

/** Der Wunsch, der gerade läuft (derselbe Song kann am selben Abend zweimal gewünscht sein) */
export const laufenderWunsch = (liste: readonly WunschEintrag[], trackKey: string | undefined) =>
  trackKey === undefined ? undefined : liste.findLast((e) => e.trackKey === trackKey);

type WunschZeile = NonNullable<Snapshot["wuensche"]>[number];

/**
 * Wünsche des Abends für den Gastgeber: der laufende, dann die wartenden in der Reihenfolge der Warteschlange, dann die
 * gespielten (zuletzt gespielte zuerst). Ohne Geräte-IDs – die bleiben auf dem Bildschirm.
 */
export function wunschListe(liste: readonly WunschEintrag[], trackKey: string | undefined, now: number): WunschZeile[] {
  const jetzt = laufenderWunsch(liste, trackKey);
  const standVon = (e: WunschEintrag): WunschZeile["stand"] => (!e.trackKey ? "wartet" : e === jetzt ? "laeuft" : "gespielt");
  return frisch(liste, now)
    .filter((e) => e.ok)
    .map((e) => ({ e, stand: standVon(e) }))
    .sort(
      (a, b) =>
        wunschStaende.indexOf(a.stand) - wunschStaende.indexOf(b.stand) ||
        (a.stand === "gespielt"
          ? (b.e.gespieltAt ?? 0) - (a.e.gespieltAt ?? 0)
          : (a.e.stelle?.platz ?? -1) - (b.e.stelle?.platz ?? -1) || a.e.at - b.e.at),
    )
    .slice(0, WUNSCH_LISTE_MAX)
    .map(({ e, stand }) => ({
      title: e.title,
      artist: e.artist,
      ...(e.name ? { name: e.name } : {}),
      at: e.at,
      stand,
      ...(stand === "wartet" && e.stelle ? { nach: e.stelle.nach } : {}),
    }));
}

/** Zum Ansehen in Demos: `?wunsch=Anna` (gerade gewünscht) bzw. `?wunsch=laeuft:Anna` (der Song läuft) */
export function forcedWunsch(
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): { name?: string; laeuft: boolean } | null {
  const raw = search ? new URLSearchParams(search).get("wunsch") : null;
  if (raw === null) return null;
  const laeuft = /^laeuft(:|$)/.test(raw);
  return { name: cleanGuestName(raw.replace(/^laeuft:?/, "")), laeuft };
}
