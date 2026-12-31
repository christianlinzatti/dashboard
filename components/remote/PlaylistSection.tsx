"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type ResponseOf } from "@/lib/api/contracts";
import { callApi } from "@/lib/api/client";
import { mitRichtung, type Richtung } from "@/lib/playlists/richtung";
import { LIEBLINGE, MEISTGEHOERT } from "@/lib/playlists/schema";
import type { CommandInput } from "@/lib/song-context/snapshot";
import { RichtungWahl } from "../playlists/RichtungWahl";
import { Karte } from "../ui/bausteine";
import { kachel } from "../ui/stil";

type Antwort = ResponseOf<typeof api.remotePlaylists>;

/**
 * Gemerkte Playlists an der Fernbedienung: ein Tipp startet sie über den Bildschirm (dessen Spotify-Gerät), das
 * Mikrofon daneben spielt sie als Konzert mit Spannungsbogen (lib/playlists/konzert.ts) – auch für Gäste, auf Wunsch nur
 * bestimmte Musikrichtungen. Mit Konto auch aus den Lieblingssongs und den meistgehörten Songs. Merken und Ändern nur mit Konto auf /playlists.
 */
export function PlaylistSection({
  host,
  laufend,
  headers,
  send,
}: {
  host: boolean;
  /** Playlist, die gerade läuft (laut Bildschirm) */
  laufend?: string;
  headers: () => Record<string, string>;
  send: (c: CommandInput, label: string) => void;
}) {
  const [antwort, setAntwort] = useState<Antwort | null>(null);
  const [richtungen, setRichtungen] = useState<readonly Richtung[]>([]);
  useEffect(() => {
    const ctrl = new AbortController();
    void callApi(api.remotePlaylists, {
      source: "fernbedienung",
      init: { signal: ctrl.signal, headers: headers(), cache: "no-store" },
    }).then((r) => !ctrl.signal.aborted && setAntwort(r.ok ? r.data : { playlists: [] }));
    return () => ctrl.abort();
  }, [headers]);
  // Gäste sehen den Abschnitt nur, wenn es etwas zu spielen gibt
  const list = antwort?.playlists;
  if (!list || (!list.length && !host)) return null;
  const nur = richtungen.length ? { richtungen: [...richtungen] } : {};
  const sammlungen = host
    ? [{ ...LIEBLINGE, zeichen: "♥" }, ...(antwort.meistgehoert ? [{ ...MEISTGEHOERT, zeichen: "♫" }] : [])]
    : [];
  const konzertMoeglich = sammlungen.length > 0 || list.some((p) => p.readable !== false);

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
      {konzertMoeglich && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-white/60">🎤 Als Konzert mit diesen Musikrichtungen:</p>
          <RichtungWahl gewaehlt={richtungen} waehle={setRichtungen} />
        </div>
      )}
      {sammlungen.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {sammlungen.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className={`flex w-full items-center gap-2 p-2 text-left ${kachel()} ${s.id === laufend ? "ring-2 ring-spotify" : ""}`}
                aria-current={s.id === laufend || undefined}
                onClick={() => send({ type: "konzert", aus: s.id, ...nur }, `🎤 ${mitRichtung(s.name, richtungen)}`)}
                aria-label={`${s.name} als Konzert spielen`}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-white/10 text-spotify" aria-hidden>
                  {s.zeichen}
                </span>
                <span className="min-w-0 flex-1 text-sm font-semibold">{s.name}</span>
                <span className="w-9 text-center" aria-hidden>
                  🎤
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!list.length && <p className="text-white/60">Noch keine Playlist gemerkt.</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {list.map((p) => (
          <li key={p.id} className="flex items-stretch gap-1">
            <button
              type="button"
              className={`flex min-w-0 flex-1 items-center gap-2 p-2 text-left ${kachel()} ${p.id === laufend ? "ring-2 ring-spotify" : ""}`}
              aria-current={p.id === laufend || undefined}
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
            {p.readable !== false && (
              <button
                type="button"
                className={`w-11 shrink-0 ${kachel()}`}
                onClick={() =>
                  send(
                    { type: "playlist", playlistId: p.id, konzert: true, ...nur },
                    `🎤 ${mitRichtung(p.name, richtungen)} als Konzert`,
                  )
                }
                aria-label={`${p.name} als Konzert spielen`}
                data-testid="remote-playlist-konzert"
              >
                🎤
              </button>
            )}
          </li>
        ))}
      </ul>
    </Karte>
  );
}
