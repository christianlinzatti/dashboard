import { z } from "zod";
import { effectKinds, themeIds } from "@/lib/show/auswahl";
import type { SongContextState } from "./store";
import type { LightFrame } from "@/lib/stage/typen";
import { topConcerts } from "@/lib/concerts/display";
import { mitOriginal } from "@/lib/info/display";
import type { SongStatic } from "./schema";
import { mottoFor } from "@/lib/show/motto";
import { gastStufen } from "@/lib/remote/stufen";
import { RICHTUNGEN } from "@/lib/playlists/richtung";
import { LIEBLINGE, MEISTGEHOERT } from "@/lib/playlists/schema";
import { notizenSchema, notizOrte } from "@/lib/show/regie-notiz";

const richtungenSchema = z.array(z.enum(RICHTUNGEN)).min(1).max(RICHTUNGEN.length).optional();

/** Songwünsche der Gäste (lib/live/wuensche.ts): so viele sieht der Gastgeber, in diesen Zuständen */
export const WUNSCH_LISTE_MAX = 20;
export const wunschStaende = ["laeuft", "wartet", "gespielt"] as const;

/**
 * Kompakter Stand des Song-Kontexts für den Server (Alexa, Pi-Bridge).
 * Bewusst klein und ohne Songtexte.
 */
export const snapshotSchema = z.object({
  trackKey: z.string().max(200),
  title: z.string().max(300),
  artists: z.array(z.object({ name: z.string().max(200), role: z.enum(["main", "feature"]) })).max(12),
  album: z.string().max(300),
  /** Erscheinungsjahr laut Spotify (Album-Veröffentlichung, bei Best-of/Remaster ggf. später) */
  releaseYear: z.number().int().min(1800).max(2200).nullable().optional(),
  isPlaying: z.boolean(),
  positionMs: z.number().nonnegative(),
  durationMs: z.number().positive(),
  section: z.string().max(20).nullable(),
  activeSinger: z.string().max(200).nullable(),
  bpm: z.number().positive().max(400),
  palette: z.object({ dominant: z.string().max(9), accent: z.string().max(9) }),
  light: z
    .object({
      scene: z.string().max(20),
      base: z.string().max(9),
      accent: z.string().max(9),
      brightness: z.number().min(0).max(2),
    })
    .nullable(),
  updatedAt: z.number(),
  /** kein Song, sondern eine Podcast-Folge oder ein Hörbuch (lib/gespraech/snapshot.ts) */
  gespraech: z
    .object({
      art: z.enum(["podcast", "hoerbuch"]),
      von: z.string().max(300).optional(),
      kapitel: z
        .array(z.object({ ab: z.number().nonnegative(), titel: z.string().max(120) }))
        .max(80)
        .optional(),
    })
    .optional(),
  // --- Stufe 4/5 für Alexa (optional, kompakt) ---
  /** Likes, Follows und Hörzahlen; unbekannte Werte fehlen */
  user: z
    .object({
      trackSaved: z.boolean().optional(),
      lovedOnLastfm: z.boolean().optional(),
      lovedOnListenbrainz: z.boolean().optional(),
      trackPlays: z.number().int().nonnegative().optional(),
      similar: z.array(z.string().max(200)).max(5).optional(),
      artists: z
        .array(
          z.object({
            name: z.string().max(200),
            following: z.boolean().optional(),
            plays: z.number().int().nonnegative().optional(),
          }),
        )
        .max(12),
    })
    .optional(),
  /** „Neu für dich“: verwandte Künstler (Deezer), die noch nicht gehört wurden */
  discover: z.array(z.string().max(200)).max(3).optional(),
  /** nächste Konzerte (Umkreis zuerst) */
  concerts: z
    .array(
      z.object({
        artistName: z.string().max(200),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        city: z.string().max(100),
        venue: z.string().max(200),
        distanceKm: z.number().nonnegative().optional(),
        soldOut: z.boolean().optional(),
      }),
    )
    .max(5)
    .optional(),
  /** Kurzinfos zu den Artists (erster Satz aus Wikipedia, Fakten) */
  /** Bereich für „in der Nähe“ (Heimatort, Umkreis) */
  concertArea: z.object({ name: z.string().max(100), radiusKm: z.number().positive() }).optional(),
  /** Motto der Show (KI-Regie oder Regel), wird zum Songstart eingeblendet */
  motto: z.string().max(200).optional(),
  /** Song-Hintergründe (Genius): Produzenten, Songwriter, Samples */
  trivia: z.array(z.string().max(200)).max(5).optional(),
  about: z
    .array(
      z.object({
        name: z.string().max(200),
        summary: z.string().max(400).optional(),
        facts: z.array(z.string().max(120)).max(4),
      }),
    )
    .max(6)
    .optional(),
  /** Spotify-Gerät und Lautstärke (0–100), wie der Kiosk sie zuletzt gesehen hat (Fernbedienung, auch für Gäste) */
  device: z.string().max(200).optional(),
  volume: z.number().int().min(0).max(100).optional(),
  /** nächster Titel der Spotify-Warteschlange (falls der Kiosk ihn schon kennt) */
  upNext: z.object({ title: z.string().max(300), artist: z.string().max(300) }).optional(),
  /** laufende Playlist, Album oder Konzert (lib/playlists/programm.ts): „Song 5 von 24“, danach */
  programm: z
    .object({
      id: z.string().max(100),
      art: z.enum(["playlist", "album", "konzert"]),
      name: z.string().max(200),
      nr: z.number().int().positive().nullable(),
      von: z.number().int().positive().nullable(),
      letzter: z.boolean().optional(),
    })
    .optional(),
  /** Quittungen für ausgeführte Befehle (Fernbedienung zeigt „angekommen“ bzw. den Fehler) */
  acks: z
    .array(z.object({ id: z.string().max(64), ok: z.boolean(), detail: z.string().max(200).optional() }))
    .max(20)
    .optional(),
  /** laufende Zugabe-Abstimmung (lib/show/zugabe-abstimmung.ts): Kandidaten, Stimmen, Ende (ms seit 1970), Sieger */
  vote: z
    .object({
      id: z.string().max(40),
      endsAt: z.number(),
      options: z.array(z.object({ title: z.string().max(200), artist: z.string().max(200) })).max(3),
      counts: z.array(z.number().int().nonnegative()).max(3),
      winner: z.number().int().min(0).max(2).optional(),
    })
    .optional(),
  /** Wünsche des Abends (lib/live/wuensche.ts) – nur für den Gastgeber, Gäste bekommen sie nicht (`forRole`) */
  wuensche: z
    .array(
      z.object({
        title: z.string().max(300),
        artist: z.string().max(300),
        name: z.string().max(40).optional(),
        at: z.number(),
        stand: z.enum(wunschStaende),
        /** wartet auf seine Stelle im Konzert: kommt nach diesem Song */
        nach: z.string().max(300).optional(),
      }),
    )
    .max(WUNSCH_LISTE_MAX)
    .optional(),
  /** Lichtwelle der Gäste-Handys (lib/show/gaeste-lichter.ts): Reihenfolge (Kennungen), Tanz-Schlag, Raster */
  wave: z
    .object({
      slots: z.array(z.string().regex(/^[a-z0-9]{1,12}$/)).max(4),
      beatMs: z.number().positive().max(5000),
      anchorMs: z.number().nullable(),
    })
    .optional(),
  /** aktuelle Bühne und ihre Effekte (Fernbedienung bietet nur an, was es gibt) */
  stage: z
    .object({
      id: z.enum(themeIds),
      effects: z.array(z.enum(effectKinds)).max(20),
      /** Stellen im Song für Regie-Notizen */
      orte: z
        .array(z.enum(notizOrte).exclude(["stelle"]))
        .max(10)
        .optional(),
    })
    .optional(),
  /** Rückblick auf den Abend (Alexa: „Wie war der Abend?“) */
  evening: z
    .object({
      songs: z.number().int().nonnegative(),
      minutes: z.number().int().nonnegative(),
      since: z.number(),
      highlights: z.array(z.string().max(300)).max(10),
      encores: z.array(z.string().max(300)).max(10),
      liked: z.number().int().nonnegative(),
      topArtist: z.object({ name: z.string().max(200), songs: z.number().int().positive() }).optional(),
      tips: z.array(z.string().max(200)).max(5).optional(),
      /** „Neu für dich“: heute entdeckt (gefolgt, angehört) und zuletzt auf der Karte gezeigt */
      discovered: z.array(z.string().max(200)).max(10).optional(),
      lastShown: z.array(z.string().max(200)).max(3).optional(),
    })
    .optional(),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

/** Befehle an das Dashboard (z. B. von Alexa), abgeholt mit der nächsten Meldung. */
export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("lampen"), on: z.boolean() }),
  z.object({ type: z.literal("strobo"), on: z.boolean() }),
  z.object({ type: z.literal("qualitaet"), value: z.enum(["auto", "niedrig", "mittel", "hoch"]) }),
  /** aktuellen Song in den Lieblingssongs speichern (true) oder entfernen (false) */
  z.object({ type: z.literal("merken"), on: z.boolean(), trackKey: z.string().max(200).optional() }),
  /** Bühnen-Thema wechseln (oder zurück auf automatisch) */
  z.object({ type: z.literal("buehne"), value: z.enum(["auto", ...themeIds]) }),
  /** Lyrics von Hand früher/später (ms, + = später) */
  z.object({ type: z.literal("versatz"), deltaMs: z.number().int().min(-2000).max(2000) }),
  /** Effekt jetzt zünden (Fernbedienung, Alexa) */
  z.object({ type: z.literal("effekt"), kind: z.enum(effectKinds) }),
  /** Bildschirm jetzt aus (bis zum Antippen oder „an“) bzw. wieder an */
  z.object({ type: z.literal("bildschirm"), on: z.boolean() }),
  /** Erinnerungsfoto der Bühne (mit QR-Code zum Handy) */
  z.object({ type: z.literal("foto") }),
  /** Abspann des Abends rollen lassen (sofort, wenn keine Musik läuft, sonst sobald sie aufhört) */
  z.object({ type: z.literal("abspann") }),
  /** Zugabe rufen: der nächste Song wird zur Zugabe */
  z.object({ type: z.literal("zugabe") }),
  /** Wiedergabe über den Kiosk (Gäste haben keinen eigenen Spotify-Zugang) */
  z.object({ type: z.literal("wiedergabe"), action: z.enum(["play", "pause", "next", "previous"]) }),
  /** Lautstärke des Spotify-Geräts (0–100) */
  z.object({ type: z.literal("lautstaerke"), percent: z.number().int().min(0).max(100) }),
  /** im Song oder in der Podcast-Folge springen (ms) */
  z.object({
    type: z.literal("springen"),
    positionMs: z
      .number()
      .int()
      .min(0)
      .max(24 * 3600_000),
  }),
  /** Titel hinten an die Spotify-Warteschlange hängen */
  z.object({ type: z.literal("warteschlange"), uri: z.string().regex(/^spotify:track:[A-Za-z0-9]{10,40}$/) }),
  /** QR-Code für Gäste auf dem Bildschirm zeigen bzw. ausblenden */
  z.object({ type: z.literal("gaeste-qr"), on: z.boolean(), stufe: z.enum(gastStufen).optional() }),
  /** Songwunsch eines Gasts: der Bildschirm sucht den Song bei Spotify und hängt ihn an (lib/live/wuensche.ts) */
  z.object({
    type: z.literal("wunsch"),
    title: z.string().trim().min(1).max(300),
    artist: z.string().trim().min(1).max(300),
    isrc: z
      .string()
      .regex(/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/)
      .optional(),
    /** Name für die Einblendung auf dem Bildschirm (freiwillig) */
    name: z.string().max(40).optional(),
    geraet: z.string().regex(/^[a-z0-9]{6,40}$/i),
  }),
  /**
   * Handylicht eines Gasts im Publikum (lib/show/gaeste-lichter.ts): an/aus, Name fürs Schild, Schwenk-Stufe 0..1.
   * `geraet`: Geräte-ID der Fernbedienung (nicht „id“, die trägt jeder Befehl selbst)
   */
  z.object({
    type: z.literal("handylicht"),
    geraet: z.string().regex(/^[a-z0-9]{6,40}$/i),
    on: z.boolean(),
    name: z.string().max(40).optional(),
    swing: z.number().min(0).max(1).optional(),
  }),
  /** Stimme in der Zugabe-Abstimmung (lib/show/zugabe-abstimmung.ts): `wahl` = Platz 0..2, je Gerät zählt die letzte */
  z.object({
    type: z.literal("stimme"),
    abstimmung: z.string().regex(/^[a-z0-9]{1,40}$/i),
    wahl: z.number().int().min(0).max(2),
    geraet: z.string().regex(/^[a-z0-9]{6,40}$/i),
  }),
  /** der Gast jubelt: seine Figur springt */
  z.object({ type: z.literal("jubeln"), geraet: z.string().regex(/^[a-z0-9]{6,40}$/i) }),
  /** Regie-Notizen eines Songs geändert (gespeichert sind sie schon, /api/regie-notizen): der Kiosk zeigt sie sofort */
  z.object({ type: z.literal("regie"), trackKey: z.string().min(1).max(200), notizen: notizenSchema }),
  /** auf /einstellungen geändert: der Kiosk holt den Stand aus dem Konto neu (schickt der Server, /api/prefs) */
  z.object({ type: z.literal("einstellungen") }),
  /** diesen Moment für den Rückblick markieren */
  z.object({ type: z.literal("moment") }),
  /** gemerkte Playlist abspielen (Alexa: „spiel meine Playlist …“) */
  z.object({
    type: z.literal("playlist"),
    /** nicht „id“: die trägt jeder Befehl selbst (Quittung) */
    playlistId: z.string().regex(/^(spotify:playlist:[A-Za-z0-9]{10,40}|deezer:playlist:\d{1,20})$/),
    /** als Konzert: Reihenfolge mit Spannungsbogen (lib/playlists/konzert.ts) statt wie in der Liste */
    konzert: z.boolean().optional(),
    /** nur mit `konzert`: Songs dieser Musikrichtungen */
    richtungen: richtungenSchema,
  }),
  /** Konzert aus einer Sammlung des Kontos (Lieblingssongs, Meistgehört), auf Wunsch nur bestimmte Musikrichtungen */
  z.object({ type: z.literal("konzert"), aus: z.enum([LIEBLINGE.id, MEISTGEHOERT.id]), richtungen: richtungenSchema }),
]);
export type CommandInput = z.infer<typeof commandSchema>;
export type Command = CommandInput & { id: string; createdAt: number; from?: "konto" | "gast" };

export function buildSnapshot(
  s: Pick<SongContextState, "song" | "playback" | "positionMs" | "derived" | "live">,
  light: LightFrame | null,
): Snapshot | null {
  const song = s.song;
  if (!song) return null;
  const year = Number(song.track.releaseDate?.slice(0, 4));
  const singer = song.artists.find((a) => a.spotifyId === s.derived.activeSingerId)?.name;
  return {
    trackKey: song.trackKey,
    title: song.track.title,
    artists: song.artists.map((a) => ({ name: a.name, role: a.role })),
    album: song.album.name,
    releaseYear: Number.isInteger(year) && year >= 1800 ? year : null,
    isPlaying: s.playback.isPlaying,
    positionMs: Math.round(s.positionMs),
    durationMs: song.track.durationMs,
    section: s.derived.section,
    activeSinger: singer ?? null,
    bpm: Math.round(s.live.bpm),
    palette: { dominant: song.album.palette.dominant, accent: song.album.palette.accent },
    light: light
      ? { scene: light.scene, base: light.signal.base, accent: light.signal.accent, brightness: light.signal.brightness }
      : null,
    updatedAt: Date.now(),
    motto: mottoFor(song).slice(0, 200),
    ...extras(song),
  };
}

/**
 * Erster Satz eines Textes (für gesprochene Antworten), höchstens 300 Zeichen.
 * Kein Satzende nach Zahlen („3. Generation“, „12. März“), kurzen Abkürzungen („St.“, „z. B.“)
 * oder innerhalb von Klammern („(* 12. März 1970 in Wien)“).
 */
export function firstSentence(text: string): string {
  const t = text.trim();
  let depth = 0;
  let cut = t.length;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]!;
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (".!?".includes(ch) && depth === 0 && /^(\s+[A-ZÄÖÜ„"]|\s*$)/.test(t.slice(i + 1))) {
      const word = /(\S+)$/.exec(t.slice(0, i))?.[1] ?? "";
      if (ch === "." && (/\d$/.test(word) || word.replace(/[^\p{L}]/gu, "").length < 3)) continue;
      cut = i + 1;
      break;
    }
  }
  const out = t.slice(0, cut).trim();
  return out.length > 300 ? `${out.slice(0, 297).trimEnd()}…` : out;
}

function extras(song: SongStatic): Pick<Snapshot, "user" | "discover" | "concerts" | "about" | "trivia" | "concertArea"> {
  const name = (id: string) => song.artists.find((a) => a.spotifyId === id)?.name;
  const out: Pick<Snapshot, "user" | "discover" | "concerts" | "about" | "trivia" | "concertArea"> = {};
  if (song.concertArea) out.concertArea = { name: song.concertArea.name.slice(0, 100), radiusKm: song.concertArea.radiusKm };
  const s = song.info?.song;
  const trivia = mitOriginal(song, s?.facts ?? (s?.trivia ?? []).map((text) => ({ kind: "trivia" as const, text })))
    .map((f) => f.text)
    .filter(Boolean)
    .slice(0, 5);
  if (trivia.length) out.trivia = trivia.map((t) => t.slice(0, 200));
  if (song.user) {
    const { trackSaved, lovedOnLastfm, lovedOnListenbrainz, trackPlays, similar, artists } = song.user;
    out.user = {
      ...(trackSaved !== undefined ? { trackSaved } : {}),
      ...(lovedOnLastfm !== undefined ? { lovedOnLastfm } : {}),
      ...(lovedOnListenbrainz !== undefined ? { lovedOnListenbrainz } : {}),
      ...(trackPlays !== undefined ? { trackPlays } : {}),
      ...(similar?.length ? { similar } : {}),
      artists: Object.entries(artists ?? {}).flatMap(([id, a]) => {
        const n = name(id);
        return n ? [{ name: n, ...a }] : [];
      }),
    };
  }
  if (song.discover?.length) out.discover = song.discover.map((a) => a.name.slice(0, 200));
  if (song.concerts?.length) {
    out.concerts = topConcerts(song)
      .all.slice(0, 5)
      .map((c) => ({
        artistName: c.artistName,
        date: c.date,
        city: c.city,
        venue: c.venue,
        ...(c.distanceKm !== undefined ? { distanceKm: c.distanceKm } : {}),
        ...(c.soldOut ? { soldOut: true } : {}),
      }));
  }
  if (song.info) {
    out.about = song.artists.flatMap((a) => {
      const i = song.info!.artists[a.spotifyId];
      if (!i) return [];
      return [
        { name: i.name ?? a.name, ...(i.summary ? { summary: firstSentence(i.summary) } : {}), facts: i.facts.slice(0, 4) },
      ];
    });
  }
  return out;
}
