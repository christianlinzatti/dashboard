import type { NextRequest } from "next/server";
import { api } from "@/lib/api/contracts";
import { readQuery, respond } from "@/lib/api/server";
import { prefsStore } from "@/lib/server/prefs-store";
import { withSpotify } from "@/lib/server/spotify-route";
import { parsePlaylistLink, quellenOf, type Programm } from "@/lib/playlists/schema";
import { mischenAn, warteschlange } from "@/lib/playlists/spotify";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";

/** so viele nächste Songs zeigt die Bühne in der Pause */
const NAECHSTE = 5;

/**
 * Programm zum laufenden Song (Bühne: „Song 5 von 24“, letzter Song, Setlist in der Pause). Jede Quelle darf fehlen –
 * ohne Playlist bleibt, was die Warteschlange weiß.
 */
export async function GET(req: NextRequest) {
  const q = readQuery(api.playlistProgramm, req);
  if (!q.ok) return q.response;
  return withSpotify(async (call, session) => {
    const roh = q.data.kontext;
    // alte Schreibweise mit Nutzer („spotify:user:…:playlist:…“) vereinheitlichen
    const kontext = roh && (/^spotify:album:[A-Za-z0-9]{10,40}$/.test(roh) ? roh : parsePlaylistLink(roh));
    const svc = playlistService();
    const still = <T>(p: Promise<T>, ersatz: T) => p.catch(() => ersatz);
    const [gefunden, gemischt, naechste, prefs] = await Promise.all([
      // ein anderer Kontext (Künstler, Lieblingssongs) hat keine Liste; ohne Kontext spielen einzelne Songs
      kontext
        ? still(svc.programmOf(kontext, session.uid, call), null)
        : roh
          ? null
          : still(svc.gemerktesProgramm(session.uid), null),
      kontext ? still(mischenAn(call), null) : null,
      still(warteschlange(call, NAECHSTE), []),
      still(prefsStore().get(session.uid), null),
    ]);
    // Spotify-eigene Playlists (Discover Weekly …) gibt Spotify nicht heraus – gemerkt ist wenigstens der Name bekannt
    const eintrag = (id: string) => prefs?.playlists?.find((p) => p.id === id);
    const gemerkt = !gefunden && kontext ? eintrag(kontext) : undefined;
    const programm: Programm | null = gemerkt
      ? { id: gemerkt.id, art: "playlist", name: gemerkt.name, imageUrl: gemerkt.imageUrl, total: gemerkt.tracks, songs: [] }
      : gefunden;
    return respond(api.playlistProgramm, {
      programm,
      // Konzert aus mehreren Playlists: die erste mit eigener Handschrift
      stil: programm ? (quellenOf(programm).flatMap((id) => eintrag(id)?.stil ?? [])[0] ?? null) : null,
      gemischt,
      naechste: naechste.map(({ title, artist, uri, imageUrl, durationMs }) => ({ title, artist, uri, imageUrl, durationMs })),
    });
  });
}
