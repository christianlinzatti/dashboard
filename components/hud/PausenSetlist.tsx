"use client";

import { useStore } from "zustand";
import { programmStore, standAus, standText, danachAus } from "@/lib/playlists/programm";
import { stilAus } from "@/lib/playlists/stil";
import { useSongContext } from "@/lib/song-context/store";
import { pauseStore } from "@/lib/show/pause";
import { artistLine } from "./labels";

/** so viele gespielte und kommende Songs stehen auf dem Zettel (kleine Bildschirme zeigen weniger, siehe Klassen) */
const VORHER = 2;
const DANACH = 5;

/**
 * Setlist in der Umbaupause (lib/show/pause.ts): der Zettel, der sonst am Bühnenrand klebt – was schon lief, wo wir
 * stehen und was noch kommt. Ohne Playlist steht dort, was in der Warteschlange wartet.
 */
export function PausenSetlist() {
  const aktiv = useStore(pauseStore, (s) => s.aktiv);
  const song = useSongContext((s) => s.song);
  const sicht = useStore(programmStore);
  if (!aktiv || !song) return null;
  const stand = standAus(sicht);
  const vorher =
    sicht.programm && !sicht.gemischt && sicht.platz > 0
      ? sicht.programm.songs.slice(Math.max(0, sicht.platz - VORHER), sicht.platz)
      : [];
  const danach = danachAus(sicht, DANACH);
  const rest = stand?.nr && stand.von ? Math.max(0, stand.von - stand.nr - danach.length) : 0;
  const zeile = "truncate leading-snug";
  return (
    <aside
      className="info-in pointer-events-none absolute right-[4vmin] top-[17vmin] w-[min(40vw,430px)]"
      data-testid="pausen-setlist"
      aria-label="Setlist"
    >
      <div className="relative -rotate-[1.5deg] bg-[#f4efe2] px-[2.6vmin] pb-[2.2vmin] pt-[2.6vmin] text-[#1a1a1f] shadow-2xl">
        {/* Klebeband oben und unten, wie am Bühnenboden */}
        <span
          aria-hidden
          className="absolute -top-[1.2vmin] left-1/2 h-[2.4vmin] w-[12vmin] -translate-x-1/2 -rotate-2 bg-black/80"
        />
        <h2 className="truncate text-[clamp(15px,2.9vmin,30px)] font-black uppercase leading-tight">
          {stilAus(sicht)?.motto ?? sicht.programm?.name ?? "Setlist"}
        </h2>
        <p
          className="mb-[1.2vmin] truncate text-[clamp(11px,1.7vmin,17px)] font-semibold text-black/55"
          data-testid="pausen-stand"
        >
          Kurze Pause{stand && standText(stand) ? ` · ${standText(stand)}` : ""}
        </p>
        <ol className="flex flex-col gap-[0.5vmin] text-[clamp(12px,2.1vmin,22px)] font-bold">
          {vorher.map((s, i) => (
            <li key={`v${i}`} className={`${zeile} text-black/35 line-through [@media(max-height:620px)]:hidden`}>
              {s.title}
            </li>
          ))}
          <li className={`${zeile} -mx-[1vmin] rounded bg-black px-[1vmin] py-[0.4vmin] text-white`} aria-current="true">
            <span aria-hidden>⏸ </span>
            {song.track.title}
            <span className="ml-[0.8vmin] text-[0.75em] font-semibold text-white/65">{artistLine(song)}</span>
          </li>
          {danach.map((s, i) => (
            <li key={`d${i}`} className={`${zeile} ${i > 2 ? "[@media(max-height:620px)]:hidden" : ""}`}>
              {s.title}
              <span className="ml-[0.8vmin] text-[0.75em] font-semibold text-black/50">{s.artist}</span>
            </li>
          ))}
        </ol>
        {rest > 0 && (
          <p className="mt-[0.8vmin] text-[clamp(11px,1.6vmin,16px)] font-semibold text-black/50">
            … und {rest} {rest === 1 ? "weiterer" : "weitere"}
          </p>
        )}
      </div>
    </aside>
  );
}
