"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { playPlaylist } from "@/lib/playlists/client";
import type { PlaylistRef } from "@/lib/playlists/schema";
import { buehnenZeile } from "../ui/buehne";
import { DRUCK } from "../ui/stil";

/** so viele gemerkte Playlists stehen auf dem Startbildschirm (die Reihenfolge legt /playlists fest) */
export const IDLE_TILES = 4;

/** Startbildschirm: die ersten gemerkten Playlists als Kacheln – ein Tipp startet die Musik. */
export function PlaylistTiles({ onLoaded }: { onLoaded?: (count: number) => void }) {
  const [list, setList] = useState<PlaylistRef[]>([]);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const ctrl = new AbortController();
    void callApi(api.playlists, { source: "playlists", init: { signal: ctrl.signal } }).then((r) => {
      if (!r.ok) return;
      setList(r.data.saved.slice(0, IDLE_TILES));
      onLoaded?.(r.data.saved.length);
    });
    return () => ctrl.abort();
  }, [onLoaded]);
  if (!list.length) return null;

  return (
    <section className="w-[min(92vw,720px)] text-left" data-testid="playlist-tiles">
      <h2 className="mb-[1vmin] flex items-baseline justify-between text-b-betont font-bold text-white/70">
        Playlists
        <Link href="/playlists" className="text-b-neben font-normal text-white/50 underline">
          alle
        </Link>
      </h2>
      <ul className="grid grid-cols-2 gap-[1vmin] sm:grid-cols-4">
        {list.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className={`${buehnenZeile} min-h-11 w-full text-left ${DRUCK}`}
              onClick={() => void playPlaylist(p.id).then((r) => setMessage(r.ok ? `„${p.name}“: ${r.text}` : r.text))}
              data-testid="playlist-tile"
            >
              {p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Cover, klein
                <img
                  src={p.imageUrl}
                  alt=""
                  className="size-[7vmin] shrink-0 rounded-lg object-cover"
                  loading="lazy"
                  onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                />
              ) : (
                <span className="grid size-[7vmin] shrink-0 place-items-center rounded-lg bg-white/10 font-bold" aria-hidden>
                  ▶
                </span>
              )}
              <span className="line-clamp-2 min-w-0 text-b-neben font-semibold">{p.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {message && (
        <p role="status" className="mt-[1vmin] text-b-neben text-white/70" data-testid="playlist-tiles-message">
          {message}
        </p>
      )}
    </section>
  );
}
