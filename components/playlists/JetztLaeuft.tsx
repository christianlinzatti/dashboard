"use client";

import { useEffect, useState } from "react";
import { artText, platzIn, standOf, standText } from "@/lib/playlists/programm";
import { etikett } from "../ui/stil";
import { Cover, laenge } from "./teile";
import type { Laeuft } from "./useLaeuft";

/** Kopf der Playlist-Seite: was gerade läuft, wo wir in der Playlist stehen und was als Nächstes kommt */
export function JetztLaeuft({ laeuft: { jetzt, programm } }: { laeuft: Laeuft }) {
  const { track } = jetzt;
  const spielt = jetzt.state === "playing";
  const [now, setNow] = useState(jetzt.fetchedAt);
  useEffect(() => {
    if (!spielt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [spielt]);
  const ms = Math.min(track.duration_ms, jetzt.progressMs + (spielt ? Math.max(0, now - jetzt.fetchedAt) : 0));
  const cover = track.album.images[0]?.url;
  const artist = track.artists.map((a) => a.name).join(", ");
  const p = programm?.programm;
  const platz = p ? platzIn(p, { trackKey: track.id ?? "", title: track.name, artist: track.artists[0]?.name ?? "" }) : -1;
  const stand = p && platz >= 0 ? standText(standOf(p, platz, !!programm?.gemischt, 0)) : "";
  const danach = programm?.naechste.slice(0, 3) ?? [];

  return (
    <section
      className="relative overflow-hidden rounded-3xl bg-white/5 p-5 sm:p-6"
      aria-labelledby="laeuft-titel"
      data-testid="playlists-laeuft"
    >
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element -- unscharfer Hintergrund aus dem Cover
        <img src={cover} alt="" className="absolute inset-0 size-full scale-125 object-cover opacity-35 blur-3xl" aria-hidden />
      )}
      <div className="relative flex flex-wrap items-center gap-4 sm:flex-nowrap sm:gap-6">
        <Cover name={track.name} imageUrl={cover} size="size-24 sm:size-40 text-4xl shadow-2xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:gap-2">
          <span className={`self-start ${etikett(spielt ? "gut" : "neutral")}`}>{spielt ? "● Läuft gerade" : "⏸ Pause"}</span>
          <h2 id="laeuft-titel" className="truncate text-xl font-black sm:text-3xl">
            {track.name}
          </h2>
          <p className="truncate text-white/70">{artist}</p>
          {p && (
            <p className="truncate font-semibold" data-testid="playlists-laeuft-programm">
              {artText(p.art)} „{p.name}“{stand && <span className="font-normal text-white/70"> · {stand}</span>}
            </p>
          )}
          <div className="flex items-center gap-3 text-sm tabular-nums text-white/60">
            {laenge(ms)}
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
              <span
                className="block h-full rounded-full bg-white"
                style={{ width: `${track.duration_ms ? (100 * ms) / track.duration_ms : 0}%` }}
              />
            </span>
            {laenge(track.duration_ms)}
          </div>
        </div>
        {danach.length > 0 && (
          <div className="w-full min-w-0 sm:w-64">
            <h3 className="mb-2 text-sm font-semibold text-white/60">Als Nächstes</h3>
            <ol className="flex flex-col gap-2">
              {danach.map((s, i) => (
                <li key={`${i}-${s.title}`} className="flex items-center gap-2 text-sm">
                  <Cover name={s.title} imageUrl={s.imageUrl} size="size-9" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.title}</span>
                    <span className="block truncate text-white/60">{s.artist}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
