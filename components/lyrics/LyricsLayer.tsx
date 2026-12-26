"use client";

import { useMemo } from "react";
import { cardShownAt } from "@/lib/info/display";
import { BEKANNT_LABEL, bekanntFor, forcedBekannt } from "@/lib/show/bekannt";
import { rufeOf, wortRollen, zeilenFarben } from "@/lib/lyrics/rollen";
import { planLyricsEffects, planLyricsModes, type LyricsMode } from "@/lib/lyrics/director";
import { usePreviousTheme, useTourTheme } from "@/lib/stage/setlist";
import { themeFor } from "@/lib/stage/themes";
import { secondLineFor } from "@/lib/lyrics/second-line";
import { geschmackFuer } from "@/lib/show/geschmack";
import { useBuehnenWahl } from "@/lib/playlists/stil";
import { useSettings } from "@/lib/settings";
import type { SongStatic } from "@/lib/song-context/schema";
import { useSongContext } from "@/lib/song-context/store";
import { Duet } from "./modes/Duet";
import { Karaoke } from "./modes/Karaoke";
import { SecondLineView } from "./modes/SecondLineView";
import { Stack } from "./modes/Stack";
import { Typewriter } from "./modes/Typewriter";
import { WordPop } from "./modes/WordPop";
import { OhneLyrics, PauseView } from "./PauseView";
import { Context, type ModeProps } from "./shared";
import type { ThemeId, LyricsEffect } from "@/lib/show/auswahl";

/**
 * Lyrics-Anzeige. Der LyricsDirector wählt pro Abschnitt eine Darstellung
 * (Karaoke, Wort-Pop, Stapel, Schreibmaschine, Duett); mit `forceMode` fest (Tests/Screenshots).
 */
export function LyricsLayer({
  forceMode,
  forceEffect,
  forceTheme,
}: {
  forceMode?: LyricsMode;
  forceEffect?: LyricsEffect;
  forceTheme?: ThemeId;
}) {
  const song = useSongContext((s) => s.song);
  const lineIdx = useSongContext((s) => s.derived.lineIdx);
  const lineActive = useSongContext((s) => s.derived.lineActive);
  const wordIdx = useSongContext((s) => s.derived.wordIdx);
  const longGap = useSongContext((s) => (s.derived.secondsToNextLyric ?? 0) > 3);
  const beforeFirst = useSongContext((s) => s.derived.lineIdx < 0);
  const isChorus = useSongContext((s) => s.derived.isChorus);
  const secondMode = useSettings((s) => s.secondLine);

  const sectionsKey = song?.lyrics?.sections.map((s) => s.startMs).join() ?? "";
  const modes = useMemo(
    () => (song ? planLyricsModes(song) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei inhaltlicher Änderung neu planen
    [song?.trackKey, song?.lyrics?.provider, sectionsKey],
  );

  // Schrift-Effekt je Abschnitt; die Bühne gibt die Richtung vor (Jazz ruhig, Synthwave Neon)
  const stageChoice = useBuehnenWahl();
  const prevTheme = usePreviousTheme(song?.trackKey);
  const tour = useTourTheme(song?.artists[0]?.spotifyId, song?.trackKey);
  const neigung = useMemo(() => geschmackFuer(song?.trackKey), [song?.trackKey]);
  const themeId = forceTheme ?? (song ? themeFor(song, stageChoice, prevTheme, tour, undefined, neigung?.buehnen) : "club");
  const effects = useMemo(
    () => (song ? planLyricsEffects(song, themeId === "jazz" ? "warm" : themeId === "synthwave" ? "neon" : "normal") : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei inhaltlicher Änderung neu planen
    [song?.trackKey, song?.lyrics?.provider, sectionsKey, themeId, song?.show],
  );

  // Antworten der Menge (Call-and-Response) – dieselben wie in Leuchtschrift und Stadion-Tafel
  const rufe = useMemo(() => rufeOf(song), [song]);

  // Während Info- oder Konzertkarte den unteren Bereich nutzt, macht die Lyrics-Anzeige Platz
  const cardShown = useSongContext((s) =>
    s.song ? cardShownAt(s.song, s.derived, Math.floor(s.positionMs / 1000) * 1000) : false,
  );

  // bekannter Song (Fan-Liebling oder sehr oft gehört): der ganze Song ist zum Mitsingen da
  const forced = useMemo(() => forcedBekannt(), []);
  const bekannt = forced ?? (song ? bekanntFor(song) : null);

  const lines = song?.lyrics?.quality !== "plain" ? song?.lyrics?.lines : undefined;
  if (cardShown) return null;
  if (!song || !lines?.length) return <NoLyrics song={song} />;

  const current = lineActive ? lines[lineIdx] : undefined;
  const second = current && song.lyrics ? secondLineFor(song.lyrics, current, secondMode) : null;
  const chorusSections =
    song.lyrics?.sections.filter(
      (section) =>
        section.kind === "chorus" && lines.some((line) => line.startMs >= section.startMs && line.startMs < section.endMs),
    ) ?? [];
  const finalChorus = chorusSections.at(-1);
  const finalChorusActive =
    isChorus &&
    !!finalChorus &&
    [lines[lineIdx], lines[lineIdx + 1]].some(
      (line) => line && line.startMs >= finalChorus.startMs && line.startMs < finalChorus.endMs,
    );
  const planned: LyricsMode = forceMode ?? modes[lineActive ? lineIdx : lineIdx + 1] ?? "karaoke";
  // Im letzten Refrain (und bei bekannten Songs überall) soll die ganze Zeile mitsingbar bleiben; erzwungene Modi
  // dienen Tests und Demos.
  const mode: LyricsMode =
    !forceMode &&
    (finalChorusActive ||
      (!!bekannt && planned !== "duett") ||
      (second && (planned === "wortpop" || planned === "schreibmaschine")))
      ? "karaoke"
      : planned;
  const prev = lineActive ? lines[lineIdx - 1] : lines[lineIdx];
  const next = lines[lineIdx + 1];
  const view: ModeProps | null = current
    ? { line: current, wordIdx, farben: zeilenFarben(song, current), rollen: wortRollen(current, lineIdx, rufe) }
    : null;
  // gerade ist die Menge dran (nur im Refrain)
  const mengeDran = view?.rollen?.[wordIdx] === "menge";

  const gap = (
    <div
      className="flex min-h-[1.3em] flex-col items-center justify-center gap-[1vmin] text-[clamp(30px,7.5vmin,96px)]"
      data-testid="lyrics-gap"
    >
      {(longGap || beforeFirst) && <PauseView song={song} lines={lines} lineIdx={lineIdx} />}
    </div>
  );

  return (
    <section
      key={mode}
      className="lyrics-mode pointer-events-none absolute inset-x-0 bottom-[12vmin] flex flex-col items-center gap-[2vmin] px-[4vmin] text-center"
      data-testid="lyrics"
      data-mode={mode}
      data-effect={forceEffect ?? effects[lineActive ? lineIdx : lineIdx + 1] ?? "gluehen"}
      data-chorus={isChorus ? "true" : "false"}
      data-final-chorus={finalChorusActive ? "true" : "false"}
      {...(bekannt && { "data-bekannt": bekannt })}
      aria-live="off"
    >
      {(isChorus || (bekannt && current)) && (
        <div
          className="lyric-singalong rounded-full border border-white/20 bg-black/25 px-[1.2vmin] py-[0.35vmin] text-[clamp(11px,1.8vmin,18px)] font-black uppercase tracking-[0.18em] text-white"
          data-finale={finalChorusActive ? "true" : "false"}
          data-menge={mengeDran ? "true" : undefined}
          data-testid="lyrics-singalong"
        >
          {mengeDran
            ? "Jetzt ihr!"
            : finalChorusActive
              ? "Finaler Refrain"
              : isChorus || !bekannt
                ? "Mitsingen"
                : BEKANNT_LABEL[bekannt]}
        </div>
      )}
      {mode === "duett" ? (
        <Duet song={song} lines={lines} lineIdx={lineIdx} view={view} gap={gap} second={second} />
      ) : (
        <>
          {mode === "karaoke" || mode === "schreibmaschine" ? (
            <Context text={prev?.text} dim />
          ) : (
            <Context text={undefined} dim />
          )}
          {!view ? (
            gap
          ) : mode === "wortpop" ? (
            <WordPop key={lineIdx} {...view} />
          ) : mode === "stapel" ? (
            <Stack key={lineIdx} {...view} />
          ) : mode === "schreibmaschine" ? (
            <Typewriter key={lineIdx} {...view} />
          ) : (
            <Karaoke key={lineIdx} {...view} />
          )}
          {/* Umschrift/Übersetzung ersetzt die Vorschau der nächsten Zeile (Platz auf 10 Zoll) */}
          {view && second && (mode === "karaoke" || mode === "stapel") ? (
            <SecondLineView key={`2-${lineIdx}`} line={view.line} second={second} color={view.farben[0]!} />
          ) : (
            // in langen Pausen steht die nächste Zeile schon im Countdown
            <Context text={!view && (longGap || beforeFirst) ? undefined : next?.text} />
          )}
        </>
      )}
    </section>
  );
}

function NoLyrics({ song }: { song: SongStatic | null }) {
  const state = song?.status.lyrics?.state;
  // „idle“: Lyrics-Suche noch nicht gestartet – dann nichts anzeigen
  if (!song || state === "idle") return null;
  return (
    <section className="pointer-events-none absolute inset-x-0 bottom-[12vmin] text-center" data-testid="lyrics-none">
      <div className="text-[clamp(16px,3.4vmin,36px)] font-semibold text-white/50">
        {state === "loading" ? (
          "Lyrics werden gesucht …"
        ) : state === "error" ? (
          "Lyrics-Dienst gerade nicht erreichbar"
        ) : (
          <OhneLyrics song={song} />
        )}
      </div>
    </section>
  );
}
