import { normalizeLine } from "@/lib/lyrics/text";
import { setFollowing } from "@/lib/personal/follow";
import { recapStore } from "@/lib/show/recap";
import { songContext } from "@/lib/song-context/store";
import type { DiscoverArtist } from "@/lib/song-context/schema";

/**
 * Aktionen der Karte „Neu für dich“: folgen, bekanntesten Song in die Warteschlange, „kein Interesse“. Gefolgte und
 * angehörte Künstler landen im Rückblick des Abends und im Konto (Wochenseite).
 */
export type ActionResult = { ok: true; title?: string } | { ok: false; error: string };

const post = async (body: Record<string, string>, fetchImpl: typeof fetch): Promise<ActionResult> => {
  try {
    const res = await fetchImpl("/api/neu-fuer-dich", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const b = (await res.json().catch(() => ({}))) as { error?: string; title?: string };
    return res.ok
      ? { ok: true, ...(b.title ? { title: b.title } : {}) }
      : { ok: false, error: b.error ?? `Fehler ${res.status}` };
  } catch {
    return { ok: false, error: "Server nicht erreichbar." };
  }
};

/** Im Rückblick als entdeckt vermerken (Song, bei dem die Karte stand) */
function noteDiscovered(name: string) {
  const key = songContext.getState().song?.trackKey;
  if (!key) return;
  const entry = recapStore.getState().log.findLast((e) => e.trackKey === key);
  const list = entry?.discovered ?? [];
  if (!list.some((n) => normalizeLine(n) === normalizeLine(name)))
    recapStore.getState().update(key, { discovered: [...list, name] });
}

export async function followDiscovered(a: DiscoverArtist, on: boolean, fetchImpl: typeof fetch = fetch): Promise<ActionResult> {
  if (!a.spotifyId) return { ok: false, error: "Nicht bei Spotify gefunden." };
  const r = await setFollowing(a.spotifyId, on, fetchImpl);
  if (!r.ok) return { ok: false, error: r.error };
  if (on) {
    noteDiscovered(a.name);
    // nur merken – schlägt das fehl, bleibt das Folgen trotzdem
    void post({ action: "gefolgt", name: a.name, spotifyId: a.spotifyId }, fetchImpl);
  }
  return { ok: true };
}

export async function queueDiscovered(a: DiscoverArtist, fetchImpl: typeof fetch = fetch): Promise<ActionResult> {
  if (!a.spotifyId) return { ok: false, error: "Nicht bei Spotify gefunden." };
  const r = await post({ action: "anhoeren", name: a.name, spotifyId: a.spotifyId }, fetchImpl);
  if (r.ok) noteDiscovered(a.name);
  return r;
}

/** Nie wieder vorschlagen: sofort von der Karte nehmen, im Konto merken (bei Fehler zurück auf die Karte) */
export async function hideDiscovered(a: DiscoverArtist, fetchImpl: typeof fetch = fetch): Promise<ActionResult> {
  const { song, mergeSong } = songContext.getState();
  const before = song?.discover;
  const key = song?.trackKey;
  if (before) mergeSong({ discover: before.filter((x) => x.name !== a.name) });
  const r = await post({ action: "ausblenden", name: a.name }, fetchImpl);
  if (!r.ok && before && songContext.getState().song?.trackKey === key) songContext.getState().mergeSong({ discover: before });
  return r;
}
