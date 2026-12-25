"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import type { CommandInput } from "@/lib/song-context/snapshot";
import { Karte } from "../ui/bausteine";
import { kachel } from "../ui/stil";

type Playlist = ResponseOf<typeof api.remotePlaylists>["playlists"][number];

/**
 * Gemerkte Playlists an der Fernbedienung: ein Tipp startet sie über den Bildschirm (dessen Spotify-Gerät) – auch für
 * Gäste. Merken und Ändern nur mit Konto auf /playlists.
 */
export function PlaylistSection({
  host,
  headers,
  send,
}: {
  host: boolean;
  headers: () => Record<string, string>;
  send: (c: CommandInput, label: string) => void;
}) {
  const [list, setList] = useState<Playlist[] | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    void callApi(api.remotePlaylists, {
      source: "fernbedienung",
      init: { signal: ctrl.signal, headers: headers(), cache: "no-store" },
    }).then((r) => !ctrl.signal.aborted && setList(r.ok ? r.data.playlists : []));
    return () => ctrl.abort();
  }, [headers]);
  // Gäste sehen den Abschnitt nur, wenn es etwas zu spielen gibt
  if (!list || (!list.length && !host)) return null;

  return (
    <Karte
      id="playlists"
      titel="Playlists"
      dicht
      testId="remote-playlists"
      rechts={
        host && (
          <Link href="/playlists" className="text-sm text-white/60 underline">
            verwalten
          </Link>
        )
      }
    >
      {!list.length && <p className="text-white/60">Noch keine Playlist gemerkt.</p>}
      <ul className="grid grid-cols-2 gap-2">
        {list.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className={`flex w-full items-center gap-2 p-2 text-left ${kachel()}`}
              onClick={() => send({ type: "playlist", playlistId: p.id }, `▶ ${p.name}`)}
              aria-label={`${p.name} abspielen`}
            >
              {p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Cover, klein
                <img
                  src={p.imageUrl}
                  alt=""
                  className="size-10 shrink-0 rounded-md object-cover"
                  loading="lazy"
                  onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-white/10" aria-hidden>
                  ▶
                </span>
              )}
              <span className="line-clamp-2 min-w-0 text-sm font-semibold">{p.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </Karte>
  );
}
