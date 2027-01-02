import type { Choreography, Doubletime } from "@/lib/dance/typen";
import { PASSAGE_MIN_MS, schnellePassagen } from "@/lib/lyrics/silbentempo";
import type { Ton } from "@/lib/show/ton";
import type { SongStatic } from "@/lib/song-context/schema";
import { belegt } from "@/lib/stage/bild-crew";

/**
 * Doubletime planen (KONZEPT Stufe 26): Rappt jemand deutlich schneller als sonst im Song (lib/lyrics/silbentempo.ts), gehört ihm die
 * Bühne. Was Kamera, Crew und Menge dann tun, steht in lib/stage/doubletime.ts. Kommt zum fertigen Tanzplan nur dazu.
 *
 * Andere Momente gehen vor: Reicht die Passage hinein (oft in den Refrain-Einsatz), wird sie gekürzt, bleibt zu wenig übrig, entfällt sie.
 */
export function planDoubletime(
  c: Choreography,
  song: Pick<SongStatic, "lyrics" | "cast">,
  ton: Ton | null,
  offsetMs = 0,
): Doubletime[] {
  if (ton !== "rap") return [];
  const busy = belegt(c);
  return schnellePassagen(song.lyrics).flatMap((p) => {
    const von = p.startMs + offsetMs;
    const bis = p.endMs + offsetMs;
    let [startMs, endMs] = [von, bis];
    for (const b of busy) {
      if (!b || b.endMs <= startMs || b.startMs >= endMs) continue;
      // die längere Seite bleibt
      if (b.startMs - startMs >= endMs - b.endMs) endMs = b.startMs;
      else startMs = b.endMs;
    }
    if (endMs - startMs < PASSAGE_MIN_MS) return [];
    const agent = song.lyrics!.lines[p.vonZeile]!.agent;
    const artistId = agent ? song.lyrics!.singers?.[agent] : undefined;
    const wer = (artistId && song.cast.find((m) => m.artistId === artistId)?.avatarId) || c.order[0];
    return [{ startMs, endMs, ...(wer ? { wer } : {}), ...(endMs === bis ? { ohhMs: p.endMs } : {}) }];
  });
}
