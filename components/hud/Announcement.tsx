"use client";

import { useMemo } from "react";
import { useStore } from "zustand";
import { stilAus } from "@/lib/playlists/stil";
import { programmStore, standAus } from "@/lib/playlists/programm";
import { announcementFor } from "@/lib/show/announce";
import { forcedWidmung, widmungFor, widmungLine } from "@/lib/show/widmung";
import { forcedLiveWissen, liveWissenFor, raritaetLine } from "@/lib/show/live-wissen";
import { useListenerName } from "@/lib/personal/listener-name";
import { useEveningPhase, useFanStoryKey } from "@/lib/stage/setlist";
import { FAN_LINE, forcedFanStory } from "@/lib/show/fan-geschichte";
import { useSongContext } from "@/lib/song-context/store";

/** nach dem Motto (bis 7 s), während die Band noch ihren Platz einnimmt */
export const ANNOUNCE_FROM_MS = 7500;
export const ANNOUNCE_UNTIL_MS = 14_500;

/**
 * Ansage des Sängers zum Songstart als Sprechblase oben links (unter Titel und Abzeichen). Weicht,
 * sobald gesungen wird – der Songtext hat Vorrang.
 */
export function Announcement() {
  const song = useSongContext((s) => s.song);
  const visible = useSongContext(
    (s) => s.positionMs >= ANNOUNCE_FROM_MS && s.positionMs < ANNOUNCE_UNTIL_MS && !s.derived.lineActive,
  );
  const phase = useEveningPhase(song?.trackKey, song?.music.mood);
  const name = useListenerName();
  // persönlicher Meilenstein (lib/show/widmung.ts): der Sänger widmet dir den Song – der Name bleibt im Browser
  const widmung = useMemo(() => (song ? (forcedWidmung() ?? widmungFor(song)) : null), [song]);
  // Rarität laut setlist.fm (lib/show/live-wissen.ts): der Sänger kündigt sie an
  const live = useMemo(() => (song ? (forcedLiveWissen() ?? liveWissenFor(song)) : null), [song]);
  const rare = live?.kind === "raritaet" ? live : null;
  // Geschichte im Publikum (lib/show/fan-geschichte.ts): zur Zugabe holt der Sänger den Fan mit dem Schild auf die Bühne
  const fanKey = useFanStoryKey(song?.trackKey, phase);
  const fanUp = useMemo(() => forcedFanStory()?.buehne ?? fanKey.endsWith(":1"), [fanKey]);
  // Playlist, Album oder Konzert: der Sänger eröffnet das Programm und sagt den letzten Song an
  const programmName = useStore(programmStore, (s) =>
    s.trackKey === song?.trackKey ? (stilAus(s)?.motto ?? s.programm?.name) : undefined,
  );
  const stelle = useStore(programmStore, (s) => {
    const stand = standAus(s);
    return stand?.letzter ? "letzter" : stand?.erster ? "erster" : undefined;
  });
  const text = useMemo(
    () =>
      song && widmung
        ? widmungLine(widmung, song.track.title, song.artists[0]?.name ?? "", name)
        : song && rare
          ? raritaetLine(rare, song.track.title)
          : song && fanUp
            ? FAN_LINE
            : song
              ? announcementFor({
                  trackKey: song.trackKey,
                  title: song.track.title,
                  phase,
                  liked: !!(song.user?.trackSaved || song.user?.lovedOnLastfm),
                  city: song.concertArea?.name,
                  ai: song.show?.announcements,
                  ...(programmName && stelle ? { programm: { name: programmName, stelle } } : {}),
                })
              : "",
    [song, phase, widmung, name, rare, fanUp, programmName, stelle],
  );
  const singer = song?.artists[0]?.name;
  if (!song || !text || !singer) return null;
  return (
    <div
      className="pointer-events-none absolute left-[3vmin] top-[19vmin] max-w-[min(62vw,720px)] rounded-2xl rounded-tl-sm bg-black/60 px-[2vmin] py-[1vmin] backdrop-blur transition-opacity duration-(--dauer-lang)"
      style={{ opacity: visible ? 1 : 0 }}
      data-testid="announcement"
      data-visible={visible}
      data-phase={phase}
      data-widmung={widmung?.kind}
      data-live={live?.kind}
      data-fan={fanUp || undefined}
      aria-live="polite"
    >
      <div
        className="text-[clamp(10px,1.5vmin,15px)] font-semibold uppercase tracking-[0.2em]"
        style={{ color: "var(--c-accent, #ff4fd8)" }}
      >
        🎤 {singer}
      </div>
      <div className="mt-[0.3vmin] text-[clamp(13px,2.3vmin,24px)] font-semibold leading-snug">{text}</div>
    </div>
  );
}
