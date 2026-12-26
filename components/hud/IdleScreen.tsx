import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { idleBrightness } from "@/lib/live/idle-dim";
import type { SpotifyStatus } from "../spotify/useSpotifySync";
import { RecentList } from "../personal/RecentList";
import { ConcertReminder } from "@/components/concerts/ConcertReminder";
import { SoundcheckHalle } from "./SoundcheckHalle";
import { EveningRecap, useEveningRecap } from "./EveningRecap";
import { WeekStats } from "../personal/WeekStats";
import { Credits } from "./Credits";
import { PlaylistTiles } from "../playlists/PlaylistTiles";
import { soundcheckStore } from "@/lib/show/soundcheck";
import { creditsRequest, shouldRollCredits } from "@/lib/show/credits";
import { videoStore } from "@/lib/video/store";
import { useStore } from "zustand";
import { useSettings } from "@/lib/settings";

const CREDITS_KEY = "ss_abspann";
function creditsShownFor(): number | null {
  try {
    const v = Number(localStorage.getItem(CREDITS_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

const loginErrors: Record<string, string> = {
  abgebrochen: "Die Anmeldung wurde abgebrochen.",
  ungueltig: "Die Anmeldung ist abgelaufen oder ungültig. Bitte noch einmal versuchen.",
  profil: "Das Spotify-Profil konnte nicht gelesen werden.",
  "nicht-freigegeben": "Dieses Spotify-Konto ist für das Dashboard nicht freigegeben.",
  "keine-freigabe":
    "Anmeldung gesperrt: Auf dem Server fehlt ALLOWED_SPOTIFY_USERS (deine Spotify-User-ID). Ohne diese Liste könnte sich jedes Konto anmelden.",
  token: "Spotify hat die Anmeldung abgelehnt.",
};

type Props = { status: SpotifyStatus; unknownDemo?: string; loginError?: string };

function texts(status: SpotifyStatus, unknownDemo?: string): { title: string; text: string } {
  if (unknownDemo) return { title: "Demo nicht gefunden", text: `Die Demo „${unknownDemo}“ gibt es nicht.` };
  switch (status.kind) {
    case "login":
      return { title: "Mit Spotify verbinden", text: "Melde dich einmal an – danach bleibt das Dashboard dauerhaft verbunden." };
    case "unconfigured":
      return {
        title: "Spotify ist noch nicht eingerichtet",
        text: "Auf dem Server fehlen SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET oder SESSION_SECRET.",
      };
    case "unsupported":
      return {
        title: "Wird nicht unterstützt",
        text: "Damit kann die Bühne nichts anfangen – starte einen Song oder einen Podcast.",
      };
    case "error":
      return { title: "Spotify nicht erreichbar", text: `${status.message} Neuer Versuch läuft …` };
    case "loading":
      return { title: "Verbinde …", text: "" };
    default:
      return {
        title: "Die Bühne ist bereit",
        text:
          status.kind === "idle" && status.user
            ? `Hallo ${status.user}, starte einen Song auf Spotify.`
            : "Starte einen Song auf Spotify.",
      };
  }
}

/** Leerlauf-Helligkeit: misst ab dem Erscheinen des Startbildschirms, Antippen setzt zurück. */
function useIdleBrightness() {
  const [since, setSince] = useState(() => Date.now());
  const [level, setLevel] = useState(1);
  useEffect(() => {
    const id = setInterval(() => setLevel(idleBrightness(Date.now() - since)), 15_000);
    return () => clearInterval(id);
  }, [since]);
  const wake = () => {
    setSince(Date.now());
    setLevel(1);
    // eine Berührung belebt auch die leere Halle für ein paar Minuten
    soundcheckStore.getState().beginne(performance.now());
  };
  return { level, wake };
}

export function IdleScreen({ status, unknownDemo, loginError }: Props) {
  const { title, text } = texts(status, unknownDemo);
  const { level, wake } = useIdleBrightness();
  const recap = useEveningRecap();
  const [hasPlaylists, setHasPlaylists] = useState(false);
  const notePlaylists = useCallback((n: number) => setHasPlaylists(n > 0), []);
  const lamps = useSettings((s) => s.lamps);
  // Abspann: einmal je Abend, kurz nachdem die Musik aufgehört hat (entschieden nach dem Laden, nicht beim Rendern)
  const [rollFor, setRollFor] = useState<number | null>(null);
  const idle = status.kind === "idle";
  // das Kurzvideo braucht die Grafik für sich
  const filmt = useStore(videoStore, (s) => s.phase === "zeichnen");
  // auf Wunsch („Alexa, starte den Abspann“): sobald keine Musik läuft, auch wenn er heute schon lief
  const asked = useStore(creditsRequest, (s) => s.at);
  useEffect(() => {
    if (!idle || !recap) return;
    const id = setTimeout(() => {
      if (asked !== null || shouldRollCredits(recap, Date.now(), creditsShownFor())) setRollFor(recap.since);
    }, 0);
    return () => clearTimeout(id);
  }, [idle, recap, asked]);
  const rollCredits = idle && !!recap && rollFor === recap.since;
  const endCredits = () => {
    if (recap)
      try {
        localStorage.setItem(CREDITS_KEY, String(recap.since));
      } catch {
        /* privater Modus: dann ggf. noch einmal */
      }
    setRollFor(null);
    creditsRequest.getState().clear();
    // nach dem Abspann räumt die Crew auf und richtet für den nächsten Abend ein
    soundcheckStore.getState().beginne(performance.now());
  };
  return (
    <div
      className="burnin-drift relative isolate flex h-full flex-col items-center justify-center gap-[3vmin] px-6 text-center transition-opacity duration-[3000ms]"
      style={{ opacity: level }}
      onPointerDown={wake}
      data-testid="idle"
      data-status={status.kind}
      data-dim={level}
    >
      <SoundcheckHalle erlaubt={idle && !rollCredits && !filmt} ruhig={level < 1} />
      <h1 className="text-[clamp(24px,6vmin,64px)] font-bold">{title}</h1>
      {text && <p className="max-w-[60ch] text-[clamp(14px,2.6vmin,28px)] text-white/70">{text}</p>}
      {loginError && status.kind === "login" && (
        <p className="rounded-lg bg-red-500/20 px-4 py-2 text-[clamp(13px,2.2vmin,22px)] text-red-200" role="alert">
          {loginErrors[loginError] ?? "Die Anmeldung ist fehlgeschlagen."}
        </p>
      )}
      {status.kind === "login" && (
        // Normale Navigation (kein Link-Prefetch): der Server leitet zu Spotify weiter
        <a
          href="/api/auth/login"
          className="rounded-full bg-spotify px-8 py-4 text-[clamp(16px,3vmin,30px)] font-bold text-black active:scale-95"
          data-testid="login"
        >
          Mit Spotify anmelden
        </a>
      )}
      {rollCredits && recap && <Credits recap={recap} lamps={lamps} onDone={endCredits} />}
      {status.kind === "idle" && <ConcertReminder />}
      {/* nach einem Abend mit Musik: der Rückblick statt „Zuletzt gehört“ (beides passt nicht ohne Scrollen) */}
      {status.kind === "idle" && !recap && <WeekStats />}
      {status.kind === "idle" && (recap ? <EveningRecap recap={recap} /> : <RecentList max={hasPlaylists ? 4 : 6} />)}
      {status.kind === "idle" && <PlaylistTiles onLoaded={notePlaylists} />}
      {status.kind === "idle" && (
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[clamp(12px,1.9vmin,20px)] text-white/60">
          <Link href="/einstellungen" className="underline" data-testid="settings-link">
            Einstellungen (Heimatort für Konzerte)
          </Link>
          <Link href="/fernbedienung" className="underline" data-testid="remote-link">
            Fernbedienung fürs Handy
          </Link>
          <Link href="/playlists" className="underline" data-testid="playlists-link">
            Playlists
          </Link>
        </div>
      )}
      <nav className="mt-[2vmin] flex flex-wrap justify-center gap-3 text-[clamp(12px,1.9vmin,20px)] text-white/70">
        <span className="self-center">Demos:</span>
        <Link className="rounded-full bg-white/10 px-4 py-2 hover:bg-white/20" href="/?demo=neonlicht">
          Feature-Song
        </Link>
        <Link className="rounded-full bg-white/10 px-4 py-2 hover:bg-white/20" href="/?demo=abendrot">
          Zeilen-Sync
        </Link>
        <Link className="rounded-full bg-white/10 px-4 py-2 hover:bg-white/20" href="/?demo=instrumental">
          Instrumental
        </Link>
        <Link className="rounded-full bg-white/10 px-4 py-2 hover:bg-white/20" href="/?demo=funkenflug">
          Rock-Band
        </Link>
      </nav>
    </div>
  );
}
