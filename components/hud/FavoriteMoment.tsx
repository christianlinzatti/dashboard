"use client";

import { useEffect, useMemo, useState } from "react";
import { countdown, formatConcertDate, todayLocal } from "@/lib/concerts/display";
import { favoriteMomentFor } from "@/lib/favorites";
import { favoritesStore, useFavorites } from "@/lib/favorites-store";
import { useSongContext } from "@/lib/song-context/store";

/** Zeitfenster am Songanfang (nach dem Einlauf, vor der Ansage-Sprechblase rechts oben) */
export const FAVORITE_FROM_MS = 1500;
export const FAVORITE_UNTIL_MS = 12_000;

/**
 * Lieblingskünstler-Moment: Läuft ein Song eines Favoriten, zeigt die Bühne kurz „★ Lieblingskünstler“ – und, falls
 * er bald in der Nähe spielt, den nächsten Termin. Weicht, sobald gesungen wird.
 */
export function FavoriteMoment({ live }: { live: boolean }) {
  const song = useSongContext((s) => s.song);
  const visible = useSongContext(
    (s) => s.positionMs >= FAVORITE_FROM_MS && s.positionMs < FAVORITE_UNTIL_MS && !s.derived.lineActive,
  );
  const fav = useFavorites((s) => s.fav);
  const [today, setToday] = useState("");
  useEffect(() => {
    // live: vom Konto laden; in Demos (ohne Anmeldung) nur die Kopie im Browser – keine 401-Anfrage
    const store = favoritesStore.getState();
    if (live && store.status === "neu") void store.load();
    else store.loadLocal();
    const t = setTimeout(() => setToday(todayLocal()), 0);
    return () => clearTimeout(t);
  }, [live]);
  const moment = useMemo(() => (song && today ? favoriteMomentFor(song, fav, today) : null), [song, fav, today]);
  if (!moment) return null;
  return (
    <div
      className="pointer-events-none absolute right-[3vmin] top-[19vmin] max-w-[min(46vw,560px)] rounded-2xl bg-amber-300/90 px-[2vmin] py-[1vmin] text-black shadow-lg transition-all duration-(--dauer-lang)"
      style={{ opacity: visible ? 1 : 0, transform: visible ? "translateY(0)" : "translateY(-1vmin)" }}
      aria-hidden={!visible}
      data-testid="favorite-moment"
      data-visible={visible}
    >
      <p className="text-[clamp(14px,2.4vmin,26px)] font-bold">★ Lieblingskünstler · {moment.names.join(" & ")}</p>
      {moment.concert && (
        <p className="text-[clamp(12px,2vmin,20px)]">
          Live {formatConcertDate(moment.concert.date, today)} in {moment.concert.city} · {countdown(moment.concert.date, today)}
        </p>
      )}
    </div>
  );
}
