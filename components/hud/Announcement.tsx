"use client";

import { useMemo } from "react";
import { useStore } from "zustand";
import { stilAus } from "@/lib/playlists/stil";
import { programmStore, standAus } from "@/lib/playlists/programm";
import { useEroeffnungBis } from "../show/eroeffnung-anzeige";
import { announcementFor, wechselLine } from "@/lib/show/announce";
import { forcedWidmung, widmungFor, widmungLine } from "@/lib/show/widmung";
import { forcedLiveWissen, liveWissenFor, raritaetLine } from "@/lib/show/live-wissen";
import { useListenerName } from "@/lib/personal/listener-name";
import { before, setlistStore, useEveningPhase, useFanStoryKey, useRichtungswechsel } from "@/lib/stage/setlist";
import { FAN_LINE, forcedFanStory } from "@/lib/show/fan-geschichte";
import { tonOf } from "@/lib/show/ton";
import { magstDu } from "@/lib/song-context/schema";
import { useSongContext } from "@/lib/song-context/store";
import { Sprechblase } from "./Sprechblase";

/** nach dem Motto (bis 7 s), während die Band noch ihren Platz einnimmt */
const ANNOUNCE_FROM_MS = 7500;
const ANNOUNCE_UNTIL_MS = 14_500;

/**
 * Ansage des Sängers zum Songstart als Sprechblase oben links (unter Titel und Abzeichen). Weicht,
 * sobald gesungen wird – der Songtext hat Vorrang.
 */
export function Announcement() {
  const song = useSongContext((s) => s.song);
  // zur Eröffnung des Abends steht erst sein Name auf der Wand
  const spaeter = Math.max(0, useEroeffnungBis() - ANNOUNCE_FROM_MS);
  const visible = useSongContext(
    ({ positionMs, derived }) =>
      positionMs >= ANNOUNCE_FROM_MS + spaeter && positionMs < ANNOUNCE_UNTIL_MS + spaeter && !derived.lineActive,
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
  const ton = useMemo(() => (song ? tonOf(song) : null), [song]);
  // mitten im DJ-Set läuft die Musik durch: da greift niemand zum Mikrofon
  const imSet = useStore(
    setlistStore,
    (s) => ton === "techno" && before(s.played, song?.trackKey).at(-1)?.uebergabe?.raus === "mix",
  );
  // … nach einem Richtungswechsel sagt er an, was jetzt kommt
  const wechsel = useRichtungswechsel(song?.trackKey);
  const text = useMemo(
    () =>
      song && widmung
        ? widmungLine(widmung, song.track.title, song.artists[0]?.name ?? "", name)
        : song && rare
          ? raritaetLine(rare, song.track.title)
          : song && fanUp
            ? FAN_LINE
            : song && wechsel && !stelle
              ? wechselLine(wechsel, song.trackKey, song.track.title)
              : song && !imSet
                ? announcementFor({
                    trackKey: song.trackKey,
                    title: song.track.title,
                    phase,
                    liked: magstDu(song.user),
                    city: song.concertArea?.name,
                    ton,
                    ai: song.show?.announcements,
                    ...(programmName && stelle ? { programm: { name: programmName, stelle } } : {}),
                  })
                : "",
    [song, phase, widmung, name, rare, fanUp, programmName, stelle, ton, imSet, wechsel],
  );
  const singer = song?.artists[0]?.name;
  if (!song || !text || !singer) return null;
  return (
    <Sprechblase
      wer={`${ton === "techno" ? "🎧" : "🎤"} ${singer}`}
      sichtbar={visible}
      data-testid="announcement"
      data-phase={phase}
      data-widmung={widmung?.kind}
      data-live={live?.kind}
      data-fan={fanUp || undefined}
      data-ton={ton ?? undefined}
    >
      {text}
    </Sprechblase>
  );
}
