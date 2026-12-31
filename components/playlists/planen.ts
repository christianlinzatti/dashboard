import { api } from "@/lib/api/contracts";
import { listenbrainzKonto, meistgehoert } from "@/lib/personal/listenbrainz-konto";
import { frage, send } from "@/lib/playlists/client";
import { KONZERT_MIN, MEISTGEHOERT, MEISTGEHOERT_MAX, type QuelleId } from "@/lib/playlists/schema";
import type { Richtung } from "@/lib/playlists/richtung";
import { settings } from "@/lib/settings";

/**
 * Setlist planen lassen. Sind deine meistgehörten Songs dabei, holt sie der Browser bei ListenBrainz und schickt Titel und
 * Künstler mit (nicht den Benutzernamen). Fehlen sie, entsteht ein gemeinsames Konzert aus den übrigen Quellen.
 */
export async function planen(
  ids: readonly QuelleId[],
  opts: { minuten: number; seed: string; richtungen: readonly Richtung[] },
  signal: AbortSignal,
) {
  const { richtungen, ...rest } = opts;

  const nurLesen = ([id, ...mit]: readonly QuelleId[]) =>
    frage(
      api.playlistKonzert,
      {
        id: id!,
        ...(mit.length ? { mit: mit.join(",") } : {}),
        ...(richtungen.length ? { richtungen: richtungen.join(",") } : {}),
        ...rest,
      },
      { signal },
    );
  if (!ids.includes(MEISTGEHOERT.id)) return nurLesen(ids);

  const konto = await listenbrainzKonto(settings.getState().listenbrainz);
  const songs = konto ? meistgehoert(konto, MEISTGEHOERT_MAX) : [];
  const andere = ids.filter((id) => id !== MEISTGEHOERT.id);
  if (songs.length >= KONZERT_MIN)
    return send(api.playlistKonzertMeistgehoert, { ids: [...ids], ...rest, richtungen: [...richtungen], meistgehoert: songs });
  if (!andere.length)
    return {
      ok: false as const,
      error: konto
        ? "ListenBrainz kennt noch zu wenige Songs, die du mehrmals gehört hast."
        : "ListenBrainz antwortet gerade nicht – versuch es in ein paar Minuten noch einmal.",
    };
  const r = await nurLesen(andere);
  return r.ok ? { ...r, data: { ...r.data, quellen: [...r.data.quellen, { id: MEISTGEHOERT.id, songs: 0 }] } } : r;
}
