import type { NextRequest } from "next/server";
import type { z } from "zod";
import { api } from "@/lib/api/contracts";
import { readBody, readQuery, respond } from "@/lib/api/server";
import { json, withSpotify } from "@/lib/server/spotify-route";
import {
  gemeinsamerName,
  isSpotifyPlaylist,
  KONZERT_MIN,
  LIEBLINGE,
  MEISTGEHOERT,
  playlistKey,
  type QuelleId,
} from "@/lib/playlists/schema";
import { mitRichtung, RICHTUNG_NAME, type Richtung } from "@/lib/playlists/richtung";
import { playlistService } from "@/lib/playlists/service";

export const dynamic = "force-dynamic";
/** Deezer-Songs werden einzeln bei Spotify gesucht */
export const maxDuration = 60;

type Wunsch = Omit<z.output<typeof api.playlistKonzertMeistgehoert.body>, "meistgehoert"> & {
  meistgehoert?: { title: string; artist: string }[];
};

/** Playlist oder Lieblingssongs (oder mehrere zusammen) als Konzert planen – die Setlist zum Ansehen; gespielt wird sie mit /api/playlists/abspielen */
export async function GET(req: NextRequest) {
  const q = readQuery(api.playlistKonzert, req);
  if (!q.ok) return q.response;
  const { id, mit = [], ...rest } = q.data;
  return planen({ ids: [id, ...mit], ...rest });
}

/** dasselbe mit den meistgehörten Songs, die der Browser von ListenBrainz kennt */
export async function POST(req: Request) {
  const b = await readBody(api.playlistKonzertMeistgehoert, req);
  return b.ok ? planen(b.data) : b.response;
}

/** warum von keiner Quelle Songs da sind */
const gesperrt = (id: QuelleId) =>
  id === LIEBLINGE.id
    ? "Dafür fehlt die Spotify-Berechtigung – einmal abmelden und neu anmelden."
    : "Spotify gibt Apps die Songs dieser Playlist nicht heraus – planen geht nur mit eigenen.";

/** „Nur 2 Songs aus Techno gefunden. “ */
const wenig = (richtungen: readonly Richtung[], n: number) =>
  `${n ? `Nur ${n === 1 ? "ein Song" : `${n} Songs`}` : "Kein Song"} aus ${richtungen.map((r) => RICHTUNG_NAME[r]).join(" und ")} gefunden. `;

function planen(wunsch: Wunsch) {
  return withSpotify(async (call, session) => {
    const svc = playlistService();
    const ids = [...new Set(wunsch.ids)];
    let plan, infos;
    try {
      const info = async (id: (typeof ids)[number]): Promise<{ name: string; imageUrl?: string } | null> =>
        id === LIEBLINGE.id
          ? LIEBLINGE
          : id === MEISTGEHOERT.id
            ? MEISTGEHOERT
            : isSpotifyPlaylist(id)
              ? svc.programmOf(id, session.uid, call)
              : svc.deezerInfo(Number(playlistKey(id)));
      plan = await svc.konzertOf(ids, session.uid, call, wunsch);
      // eine einzelne Störung beim Namen verdirbt ein gemeinsames Konzert nicht
      infos = await Promise.all(ids.map((id) => (ids.length > 1 ? info(id).catch(() => null) : info(id))));
    } catch {
      return json({ error: "Die Songs lassen sich gerade nicht abrufen." }, 502);
    }
    if (!plan) return json({ error: gesperrt(ids[0]!) }, 403);
    const { richtungen = [] } = wunsch;
    if (plan.songs.length < KONZERT_MIN && !plan.offen)
      return json(
        {
          error: `${richtungen.length ? wenig(richtungen, plan.songs.length) : ""}Für ein Konzert braucht es mindestens drei Songs.`,
        },
        404,
      );
    const quellen = ids.map((id, i) => ({
      id,
      songs: ids.length > 1 ? plan.songs.filter((s) => s.quelle === i).length : plan.songs.length,
    }));
    const dabei = infos.filter((x, i) => x && quellen[i]!.songs > 0);
    return respond(api.playlistKonzert, {
      name: mitRichtung(gemeinsamerName(dabei.map((x) => x!.name)), richtungen),
      imageUrl: dabei.find((x) => x?.imageUrl)?.imageUrl,
      quellen,
      dauerMs: plan.dauerMs,
      gemessen: plan.gemessen,
      ...(plan.offen ? { offen: plan.offen } : {}),
      songs: plan.songs.flatMap(({ uri, title, artist, imageUrl, durationMs, phase, energie, gemessen }) =>
        uri ? [{ uri, title, artist, imageUrl, durationMs, phase, energie, gemessen }] : [],
      ),
    });
  });
}
