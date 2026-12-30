"use client";

import { useState } from "react";
import { KONZERT_QUELLEN, LIEBLINGE, MEISTGEHOERT, type PlaylistRef } from "@/lib/playlists/schema";
import { stilText } from "@/lib/playlists/stil";
import { wahl } from "../ui/stil";
import { KonzertPlaner, type Quelle } from "./KonzertPlaner";

/** Ein Konzert aus mehreren gemerkten Playlists, auf Wunsch mit Lieblingssongs und Meistgehörtem: antippen, was dabei sein soll – ab zwei erscheint die Setlist */
export function GemeinsamesKonzert({
  saved,
  sammlungen,
  say,
}: {
  saved: readonly PlaylistRef[];
  /** Lieblingssongs und, mit ListenBrainz, Meistgehörtes */
  sammlungen: readonly Quelle[];
  say: (r: { ok: boolean; text: string }, titel: string) => void;
}) {
  const [ids, setIds] = useState<readonly string[]>([]);
  const lesbar: (Quelle & Pick<PlaylistRef, "stil">)[] = [...saved.filter((p) => p.readable !== false), ...sammlungen];
  const listen = ids.flatMap((id) => lesbar.find((p) => p.id === id) ?? []);
  const voll = listen.length >= KONZERT_QUELLEN;
  const mitStil = listen.find((p) => stilText(p.stil));

  return (
    <div className="flex flex-col gap-4" data-testid="gemeinsames-konzert">
      <p className="text-white/70">
        Wähl 2 bis {KONZERT_QUELLEN} Playlists, auch deine Lieblingssongs{sammlungen.length > 1 && " und Meistgehörtes"}. Jede
        steuert etwa gleich viele Songs bei, doppelte laufen nur einmal.
        {saved.some((p) => p.readable === false) &&
          " Spotify-eigene Playlists fehlen hier: Ihre Songs gibt Spotify nicht heraus."}
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Playlists für das Konzert">
        {lesbar.map((p) => {
          const an = listen.includes(p);
          return (
            <button
              key={p.id}
              type="button"
              className={`${wahl(an, "s")} max-w-full truncate`}
              aria-pressed={an}
              disabled={!an && voll}
              onClick={() => setIds(an ? listen.filter((x) => x !== p).map((x) => x.id) : [...listen.map((x) => x.id), p.id])}
              data-testid="gemeinsam-wahl"
            >
              {p.id === LIEBLINGE.id && "♥ "}
              {p.id === MEISTGEHOERT.id && "♫ "}
              {p.name}
            </button>
          );
        })}
      </div>
      {mitStil && (
        <p className="text-sm text-white/70" data-testid="gemeinsam-stil">
          🎨 Es gilt die Handschrift von „{mitStil.name}“: {stilText(mitStil.stil)}
        </p>
      )}
      {listen.length > 1 && <KonzertPlaner listen={listen} say={say} />}
    </div>
  );
}
