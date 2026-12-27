"use client";

import Image from "next/image";
import { energieAt, energieWort } from "@/lib/show/energie";
import { schildFrei } from "@/lib/stage/schild";
import { useSongContext } from "@/lib/song-context/store";
import { artistLine, lyricsLabel, sectionLabel } from "./labels";
import { LikeBadges } from "../personal/LikeBadges";
import { marke } from "../ui/buehne";

export function NowPlayingBar() {
  const song = useSongContext((s) => s.song);
  const energie = useSongContext((s) => (s.song ? energieAt(s.song, s.live, s.positionMs - s.playback.offsetMs) : 0));
  const micActive = useSongContext((s) => s.live.micActive);
  const section = useSongContext((s) => s.derived.section);
  if (!song) return null;

  return (
    <header
      className="burnin-drift absolute inset-x-0 top-0 flex items-center gap-[2vmin] px-[3vmin] pt-[2.5vmin]"
      data-testid="now-playing"
    >
      <Image
        src={song.album.coverUrl}
        alt={`Cover: ${song.album.name}`}
        width={96}
        height={96}
        unoptimized
        priority
        className="size-[clamp(48px,10vmin,112px)] rounded-xl shadow-lg shadow-black/50"
      />
      <div className="min-w-0 flex-1">
        <h1 ref={schildFrei} className="w-fit max-w-full truncate text-[clamp(18px,4.2vmin,48px)] font-bold leading-tight">
          {song.track.title}
        </h1>
        <p ref={schildFrei} className="w-fit max-w-full truncate text-b-titel text-white/70">
          {artistLine(song)}
          {song.artists.some((a) => song.user?.artists[a.spotifyId]?.following) && (
            <span
              className="ml-2 text-[0.85em]"
              style={{ color: "#ffd23f" }}
              title="Du folgst diesem Künstler"
              data-testid="badge-following"
            >
              ★
            </span>
          )}
        </p>
        <LikeBadges />
      </div>
      <div className="flex shrink-0 flex-col items-end gap-[0.8vmin] text-b-neben font-medium">
        <span className={`${marke} flex h-[1.95em] items-center gap-[0.8vmin] backdrop-blur`} data-testid="energie">
          {micActive && <MicDot />}
          <Pegel wert={energie} />
        </span>
        <span className={`${marke} backdrop-blur`} data-testid="lyrics-quality">
          {lyricsLabel(song)}
        </span>
        {section && (
          <span
            className="rounded-full px-[1.4vmin] py-[0.4vmin] text-black"
            style={{ background: "var(--c-accent)" }}
            data-testid="section"
          >
            {sectionLabel[section]}
          </span>
        )}
      </div>
    </header>
  );
}

/** Umriss der Schallwelle (Anteil der Höhe je Balken); aufsteigende Balken läsen sich wie Handy-Empfang */
const WELLE = [0.5, 0.8, 1, 0.7, 0.45];

/** Energie des Songs als Schallwelle – statt einer BPM-Zahl (die steht im Debug-Panel) */
function Pegel({ wert }: { wert: number }) {
  const text = `Energie: ${energieWort(wert)}`;
  return (
    <span className="flex h-[1.4em] items-center gap-[0.2em]" role="img" aria-label={text} title={text} data-energie={wert}>
      {WELLE.map((anteil, i) => (
        <span
          key={i}
          className="min-h-[0.24em] w-[0.24em] rounded-full transition-[height] duration-(--dauer-mittel) ease-out"
          style={{ height: `${Math.round(100 * anteil * wert)}%`, background: "var(--c-accent)" }}
        />
      ))}
    </span>
  );
}

/** Roter Punkt: Mikrofon ist aktiv (Audio wird nur lokal ausgewertet). */
function MicDot() {
  return (
    <span
      className="size-[1.1vmin] min-h-2 min-w-2 rounded-full bg-red-500"
      aria-label="Mikrofon aktiv"
      title="Mikrofon aktiv"
      data-testid="mic-indicator"
    />
  );
}
