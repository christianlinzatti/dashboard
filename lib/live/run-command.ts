import { settingsPatchFor } from "./commands";
import { setLiked } from "@/lib/personal/like";
import { settings } from "@/lib/settings";
import type { Command } from "@/lib/song-context/snapshot";
import { songContext } from "@/lib/song-context/store";
import { offsetStore } from "@/lib/lyrics/offset-store";
import { manualCues } from "@/lib/stage/manual-cues";
import { screenStore } from "./screen";
import { photoStore } from "@/lib/photo/store";
import { creditsRequest } from "@/lib/show/credits";
import { setlistStore } from "@/lib/stage/setlist";
import { guestQr } from "./guest-qr";
import { wunschStore, zurueckgehalten } from "./wuensche";
import { guestLights } from "@/lib/show/gaeste-lichter";
import { notizStore } from "@/lib/show/regie-notiz";
import { geschmackStore, notiereEffekt } from "@/lib/show/geschmack";
import { recapStore } from "@/lib/show/recap";
import { zugabeVote } from "@/lib/show/zugabe-abstimmung";
import { api } from "@/lib/api/contracts";
import { frage } from "@/lib/playlists/client";
import { konzertStarten } from "@/lib/playlists/planen";
import { holen } from "@/lib/net/holen";
import { findeStelle, kannEinreihen, wartezeit } from "@/lib/playlists/einreihen";
import type { Richtung } from "@/lib/playlists/richtung";
import type { QuelleId } from "@/lib/playlists/schema";
import { programmStore } from "@/lib/playlists/programm";

/** Ergebnis eines Befehls – geht als Quittung an die Fernbedienung zurück */
type CommandResult = { ok: true; detail?: string } | { ok: false; detail: string };

const OK: CommandResult = { ok: true };

/** gleich neu abfragen, damit Anzeige und Lautstärke stimmen */
function gestartet(): CommandResult {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("ss:poll-now"));
  return OK;
}

/** Spotify-Steuerung über die eigene API (der Kiosk ist angemeldet – Gäste sind es nicht) */
async function spotify(
  path: string,
  body?: unknown,
  fetchImpl: typeof fetch = fetch,
  onOk?: (antwort: unknown) => void,
): Promise<CommandResult> {
  try {
    const res = await fetchImpl(path, {
      method: "POST",
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    if (res.ok) {
      onOk?.(await res.json().catch(() => null));
      return gestartet();
    }
    const b = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, detail: b.error ?? `Spotify-Fehler ${res.status}` };
  } catch {
    return { ok: false, detail: "Server nicht erreichbar" };
  }
}

const minuten = (ms: number) => {
  const n = Math.round(ms / 60_000);
  return n <= 1 ? "in etwa einer Minute" : `in etwa ${n} Minuten`;
};

/**
 * Songwunsch eines Gasts: hängt an der Warteschlange – im geplanten Konzert erst, wenn seine Stelle kommt
 * (lib/playlists/einreihen.ts). Klappt das Messen nicht, kommt er wie sonst gleich dran.
 */
async function wuenschen(c: Extract<Command, { type: "wunsch" }>, fetchImpl: typeof fetch): Promise<CommandResult> {
  const w = wunschStore.getState().eintragen(c);
  if ("grund" in w) return { ok: false, detail: w.grund };
  const song = { title: c.title, artist: c.artist, ...(c.isrc ? { isrc: c.isrc } : {}) };
  let uri: string | undefined;
  if (kannEinreihen(programmStore.getState())) {
    const r = await frage(api.playlistWunsch, song, { fetch: fetchImpl });
    if (!r.ok && r.status === 404) {
      w.zurueck();
      return { ok: false, detail: r.error };
    }
    if (r.ok) {
      uri = r.data.uri;
      // erst jetzt nachsehen: während der Suche kann der Song gewechselt haben
      const stand = programmStore.getState();
      const andere = zurueckgehalten(wunschStore.getState().liste).filter((x) => !x.stelle.selbst);
      const stelle = findeStelle(
        stand,
        { ...song, ...r.data },
        andere.map((x) => x.stelle.uri),
      );
      if (stelle) {
        w.fertig(uri, Date.now(), stelle);
        const { song: laufend, positionMs } = songContext.getState();
        const rest = Math.max(0, (laufend?.track.durationMs ?? 0) - positionMs);
        const davor = andere.filter((x) => x.stelle.platz <= stelle.platz).length;
        const wann = minuten(wartezeit(stand, stelle, rest, davor));
        return { ok: true, detail: stelle.selbst ? `steht schon im Programm, kommt ${wann}` : `kommt ${wann}` };
      }
    }
  }
  const fertig = (d: unknown) => w.fertig((d as { uri?: string } | null)?.uri);
  const track = { ...song, ...(uri ? { uri } : {}) };
  const r = await spotify("/api/playlists/abspielen", { track, queue: true }, fetchImpl, fertig);
  if (!r.ok) w.zurueck();
  return r;
}

/** aus einer ganzen Sammlung: ein Abend in dieser Länge (Minuten) */
const SAMMLUNG_MIN = 90;
/** Das Nachschlagen der Musikrichtungen dauert bis zu einer Minute – ein neuer Wunsch überholt den alten */
let planung: AbortController | undefined;

async function konzert(
  id: QuelleId,
  minuten: number,
  richtungen: readonly Richtung[] | undefined,
  fetchImpl: typeof fetch,
): Promise<CommandResult> {
  planung?.abort();
  planung = new AbortController();
  const r = await konzertStarten(id, { minuten, richtungen }, planung.signal, fetchImpl);
  return r.ok ? gestartet() : { ok: false, detail: r.text };
}

/**
 * Einen Befehl vom Server (Alexa, Fernbedienung) im Kiosk ausführen. Sofort wirksame Befehle sind synchron erledigt;
 * das Ergebnis (für Spotify-Befehle erst nach der Antwort) geht als Quittung zurück an die Fernbedienung.
 */
export function runCommand(c: Command, fetchImpl: typeof fetch = holen): Promise<CommandResult> {
  const patch = settingsPatchFor(c);
  if (patch) settings.getState().set(patch);
  const gast = c.from === "gast";
  // Gast schaltet weiter, zurück oder eine andere Playlist: das Ende des Songs sagt nichts über den Geschmack des Kontos
  if (
    c.type === "playlist" ||
    c.type === "konzert" ||
    (c.type === "wiedergabe" && (c.action === "previous" || (gast && c.action === "next")))
  )
    geschmackStore.getState().notiere(songContext.getState().song?.trackKey, () => ({ ohneSkip: true }));
  switch (c.type) {
    // „Alexa, merk dir den Song“ – gilt dem Song, der beim Sprechen lief (auch wenn er inzwischen gewechselt hat)
    case "merken":
      return setLiked(c.on, fetchImpl, c.trackKey).then((r) => (r.ok ? OK : { ok: false, detail: r.error }));
    case "versatz":
      offsetStore.getState().changeManual(c.deltaMs);
      break;
    case "effekt": {
      const s = songContext.getState();
      if (!s.song) return Promise.resolve({ ok: false, detail: "Gerade läuft kein Song." });
      manualCues.getState().fire(s.song.trackKey, c.kind, s.positionMs);
      if (!gast) notiereEffekt(s.song.trackKey, c.kind);
      break;
    }
    case "bildschirm":
      screenStore.getState().set(c.on);
      break;
    case "foto":
      photoStore.getState().request();
      break;
    case "abspann":
      creditsRequest.getState().request();
      break;
    case "zugabe":
      setlistStore.getState().askEncore();
      // … und die Gäste dürfen wählen, welcher Song es wird
      zugabeVote.getState().request();
      break;
    case "stimme":
      return Promise.resolve(
        zugabeVote.getState().cast(c.abstimmung, c.geraet, c.wahl)
          ? OK
          : ({ ok: false, detail: "Die Abstimmung ist schon vorbei" } as const),
      );
    case "wiedergabe":
      return spotify(`/api/player/${c.action}`, undefined, fetchImpl);
    case "lautstaerke":
      return spotify("/api/player/volume", { percent: c.percent }, fetchImpl);
    case "springen":
      return spotify("/api/player/seek", { positionMs: c.positionMs }, fetchImpl);
    case "warteschlange":
      return spotify("/api/player/queue", { uri: c.uri }, fetchImpl);
    case "wunsch":
      return wuenschen(c, fetchImpl);
    case "playlist":
      if (c.konzert) return konzert(c.playlistId, 0, c.richtungen, fetchImpl);
      planung?.abort();
      return spotify("/api/playlists/abspielen", { id: c.playlistId }, fetchImpl);
    case "konzert":
      return konzert(c.aus, SAMMLUNG_MIN, c.richtungen, fetchImpl);
    case "handylicht":
      guestLights.getState().update({ id: c.geraet, on: c.on, name: c.name, swing: c.swing });
      break;
    case "jubeln": {
      guestLights.getState().cheer(c.geraet);
      // … und die Stimmung des Abends steigt (je Song und Gerät einmal, lib/show/stimmung.ts)
      const key = songContext.getState().song?.trackKey;
      if (key) setlistStore.getState().cheer(key, c.geraet);
      break;
    }
    case "regie":
      // gilt dem Song, zu dem sie gehört – läuft schon der nächste, lädt der Kiosk sie beim nächsten Mal
      if (songContext.getState().song?.trackKey === c.trackKey) notizStore.getState().set(c.trackKey, c.notizen);
      break;
    case "moment": {
      const s = songContext.getState();
      if (!s.song) return Promise.resolve({ ok: false, detail: "Gerade läuft kein Song." });
      const ok = recapStore.getState().moment(s.song.trackKey, { art: "markiert", at: Date.now(), ms: Math.round(s.positionMs) });
      if (ok) geschmackStore.getState().notiere(s.song.trackKey, () => ({ markiert: true }));
      return Promise.resolve(ok ? OK : { ok: false, detail: "Dieser Song wird nicht aufgezeichnet." });
    }
    case "einstellungen":
      if (typeof window !== "undefined") window.dispatchEvent(new Event("ss:einstellungen"));
      break;
    case "gaeste-qr":
      guestQr.getState().set(c.on, c.stufe);
      break;
  }
  return Promise.resolve(OK);
}
