import { wetterParam } from "@/lib/stage/weather";
import { transitionKinds } from "@/lib/show/transition";
import { dayPhases } from "@/lib/stage/daylight";
import { Dashboard } from "@/components/Dashboard";
import { lyricsModes, type LyricsMode } from "@/lib/lyrics/director";
import { dprParam } from "@/lib/stage/resolution";
import { qualities, type Quality } from "@/lib/stage/quality";
import { themeIds, lyricsEffects, type ThemeId, type LyricsEffect } from "@/lib/show/auswahl";
import { quietHoursFromParam } from "@/lib/live/quiet-hours";
import { eveningPhases } from "@/lib/show/evening";
import { HANDSCHRIFTEN } from "@/lib/dance/typen";
import { RICHTUNGEN } from "@/lib/playlists/richtung";
import { bpmParam, DEMO_REMIXE } from "@/lib/song-context/demo-song";
import { stimmungParam } from "@/lib/show/stimmung";

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const t = one(sp.t);
  return (
    <Dashboard
      demo={one(sp.demo)}
      t={t !== undefined && /^\d+$/.test(t) ? Number(t) : undefined}
      debug={one(sp.debug) === "1"}
      loginError={one(sp.fehler)}
      mic={one(sp.mic) === "1"}
      quality={qualities.includes(one(sp.qualitaet) as Quality) ? (one(sp.qualitaet) as Quality) : undefined}
      dpr={dprParam(one(sp.dpr))}
      theme={themeIds.includes(one(sp.buehne) as ThemeId) ? (one(sp.buehne) as ThemeId) : undefined}
      lyricsEffect={lyricsEffects.includes(one(sp.effekt) as LyricsEffect) ? (one(sp.effekt) as LyricsEffect) : undefined}
      weather={wetterParam(one(sp.wetter))}
      daylight={dayPhases.find((d) => d === one(sp.tageszeit))}
      transition={transitionKinds.find((w) => w === one(sp.uebergang))}
      quietHours={quietHoursFromParam(one(sp.ruhe))}
      avatars={one(sp.avatare)?.split(",").slice(0, 7)}
      avatarStyle={one(sp.stil) === "chibi" ? "chibi" : undefined}
      bpm={bpmParam(one(sp.bpm))}
      richtung={RICHTUNGEN.find((r) => r === one(sp.richtung))}
      remix={DEMO_REMIXE.find((r) => r.toLowerCase() === one(sp.remix))}
      doubletime={one(sp.doubletime) === "1"}
      canvasDemo={one(sp.canvas)}
      canvasDemoOnStage={one(sp.canvasort) === "buehne"}
      evening={eveningPhases.find((p) => p === one(sp.abend))}
      handschrift={HANDSCHRIFTEN.find((h) => h === one(sp.handschrift))}
      stimmung={stimmungParam(one(sp.stimmung))}
      stromausfall={one(sp.stromausfall) === "1"}
      kostuem={one(sp.kostuem) === "1"}
      gast={one(sp.gast) === "1"}
      publikumsbad={one(sp.publikumsbad) === "1"}
      akustik={one(sp.akustik) === "1"}
      lyricsMode={lyricsModes.includes(one(sp.lyrics) as LyricsMode) ? (one(sp.lyrics) as LyricsMode) : undefined}
    />
  );
}
