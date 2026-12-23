"use client";

import { ScrollPage } from "../ScrollPage";
import { Fehler, Laedt } from "../Zustaende";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pendingText } from "@/lib/remote/pending";
import type { CommandInput } from "@/lib/song-context/snapshot";
import { THEMES, themeIds } from "@/lib/stage/themes";
import { GuestSection } from "./GuestSection";
import { HandylichtSection } from "./HandylichtSection";
import { VoteSection } from "./VoteSection";
import { NotizSection } from "./NotizSection";
import { WunschSection } from "./WunschSection";
import { WunschListe } from "./WunschListe";
import { InstallButton } from "./InstallButton";
import { QueueSection } from "./QueueSection";
import { PlaylistSection } from "./PlaylistSection";
import { allowed } from "@/lib/remote/permissions";
import { STUFEN } from "@/lib/remote/stufen";
import { EFFECT_LABEL } from "@/lib/stage/effect-labels";
import { useRemoteActions } from "./useRemoteActions";
import { useRemoteLive } from "./useRemoteLive";

/** Meldet der Bildschirm sich so lange nicht, gilt er als nicht verbunden */
const STALE_MS = 75_000;
/** mit Konto: so oft die Wiedergabe direkt bei Spotify lesen (genauer als der Stand des Bildschirms) */
const SPOTIFY_MS = 5000;
/** nach eigener Änderung so lange den eigenen Wert zeigen (bis Spotify/Bildschirm ihn kennen) */
const HOLD_MS = 4000;

const time = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;

type SpotifyState = { isPlaying: boolean; positionMs: number; at: number; volume?: number; device?: string; trackKey?: string };

/**
 * Fernbedienung fürs Handy. Live über Server-Sent Events; jede Aktion zeigt sofort eine Meldung und bestätigt sie,
 * sobald Spotify bzw. der Bildschirm sie ausgeführt hat. Mit Spotify-Konto alles (Wiedergabe direkt bei Spotify,
 * Warteschlange, Lieblingssong, Bühne, Licht, Gäste einladen); über einen Gäste-Link das, was seine Stufe erlaubt
 * (lib/remote/stufen.ts) – der Server prüft jeden Befehl noch einmal.
 */
export function RemotePage() {
  const { state, fehler, live, transport, headers, refresh, device: deviceId } = useRemoteLive();
  const snap = live?.snapshot ?? null;
  const host = (live?.role ?? "konto") === "konto";
  const stufe = live?.stufe ?? "mitfeiern";
  const darf = (type: CommandInput["type"]) => allowed(host ? "konto" : "gast", type, stufe);
  const steuert = darf("wiedergabe");
  const { pending, command, spotify } = useRemoteActions(headers, snap?.acks);
  const [now, setNow] = useState(() => Date.now());
  const [sp, setSp] = useState<SpotifyState | null>(null);
  const [volumeDrag, setVolumeDrag] = useState<{ value: number; until: number } | null>(null);
  const [seekDrag, setSeekDrag] = useState<{ value: number; until: number } | null>(null);
  const [liked, setLiked] = useState<{ value: boolean; until: number } | null>(null);
  const [playingHold, setPlayingHold] = useState<{ value: boolean; until: number } | null>(null);
  const volumeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  // mit Konto: Wiedergabe, Position und Lautstärke direkt von Spotify
  const readSpotify = useCallback(async () => {
    try {
      const r = await fetch("/api/now-playing", { cache: "no-store" });
      if (!r.ok) return;
      const b = (await r.json()) as {
        state: string;
        progressMs?: number;
        volume?: number;
        device?: string;
        track?: { id: string | null };
      };
      setSp({
        isPlaying: b.state === "playing",
        positionMs: b.progressMs ?? 0,
        at: Date.now(),
        volume: b.volume,
        device: b.device,
        trackKey: b.track?.id ?? undefined,
      });
    } catch {
      /* nächster Versuch */
    }
  }, []);
  useEffect(() => {
    if (state !== "bereit" || !host) return;
    const first = setTimeout(() => void readSpotify(), 0);
    const id = setInterval(() => document.visibilityState === "visible" && void readSpotify(), SPOTIFY_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [state, host, readSpotify]);

  // Songzeit für die Lichtwelle des Handylichts: nur mit jeder neuen Meldung neu (die Schleife zählt selbst weiter)
  const waveTiming = useMemo(
    () => (snap ? { positionMs: snap.positionMs, isPlaying: snap.isPlaying, updatedAt: snap.updatedAt } : null),
    [snap],
  );

  const held = <T,>(h: { value: T; until: number } | null) => (h && h.until > now ? h.value : undefined);
  const connected = !!snap && now - snap.updatedAt < STALE_MS;
  // Spotify (direkt) ist genauer als der Bildschirm, solange es denselben Song meint
  const fresh = sp && (!snap || sp.trackKey === snap.trackKey) ? sp : null;
  const isPlaying = held(playingHold) ?? fresh?.isPlaying ?? snap?.isPlaying ?? false;
  const basePos = fresh
    ? fresh.positionMs + (fresh.isPlaying ? now - fresh.at : 0)
    : snap
      ? snap.positionMs + (snap.isPlaying ? now - snap.updatedAt : 0)
      : 0;
  const position = held(seekDrag) ?? Math.min(snap?.durationMs ?? 0, Math.max(0, basePos));
  const volume = held(volumeDrag) ?? fresh?.volume ?? snap?.volume;
  const saved = held(liked) ?? snap?.user?.trackSaved;
  const device = fresh?.device ?? snap?.device;

  const afterSpotify = () => setTimeout(() => void readSpotify(), 700);

  const player = async (action: "play" | "pause" | "next" | "previous") => {
    const label = { play: "Abspielen", pause: "Pause", next: "Nächster Song", previous: "Vorheriger Song" }[action];
    if (action === "play" || action === "pause") setPlayingHold({ value: action === "play", until: Date.now() + HOLD_MS });
    if (!host) return command({ type: "wiedergabe", action }, label, "wiedergabe");
    const ok = await spotify(`/api/player/${action}`, undefined, label, "wiedergabe");
    if (!ok) setPlayingHold(null);
    afterSpotify();
    if (action === "next" || action === "previous") setTimeout(() => void refresh(), 1500);
  };

  const changeVolume = (percent: number) => {
    setVolumeDrag({ value: percent, until: Date.now() + HOLD_MS });
    clearTimeout(volumeTimer.current);
    volumeTimer.current = setTimeout(() => {
      const label = `Lautstärke ${percent} %`;
      if (host) void spotify("/api/player/volume", { percent }, label, "lautstaerke").then(afterSpotify);
      else void command({ type: "lautstaerke", percent }, label, "lautstaerke");
    }, 250);
  };

  const seek = (positionMs: number) => {
    setSeekDrag({ value: positionMs, until: Date.now() + HOLD_MS });
    const label = `Springe zu ${time(positionMs)}`;
    if (host) void spotify("/api/player/seek", { positionMs }, label, "springen").then(afterSpotify);
    else void command({ type: "springen", positionMs }, label, "springen");
  };

  const like = () => {
    if (!snap) return;
    const next = !saved;
    setLiked({ value: next, until: Date.now() + 8000 });
    void command(
      { type: "merken", on: next, trackKey: snap.trackKey },
      next ? "In den Lieblingssongs gespeichert" : "Aus den Lieblingssongs entfernt",
      "merken",
    );
  };

  const send = (c: CommandInput, label: string) => void command(c, label);

  const btn =
    "min-h-14 rounded-2xl bg-white/10 px-4 text-lg font-semibold text-white transition active:scale-95 active:bg-white/25 disabled:opacity-40";
  const chip = (active: boolean) =>
    `min-h-12 rounded-full px-4 text-base font-semibold transition active:scale-95 ${active ? "bg-white text-black" : "bg-white/10 text-white"}`;
  const devices = live?.remotes;

  return (
    <ScrollPage>
      <main
        className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-4 py-6 text-white"
        data-testid="remote"
        data-role={live?.role}
      >
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">
            Fernbedienung{" "}
            {!host && (
              <span className="ml-1 inline-block whitespace-nowrap rounded-full bg-sky-500/30 px-2 py-0.5 align-middle text-sm">
                Gast · {STUFEN[stufe].label}
              </span>
            )}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {state === "bereit" && (
              <span
                className={`rounded-full px-3 py-1 ${connected ? "bg-emerald-600/40" : "bg-white/10 text-white/60"}`}
                data-testid="remote-connected"
                data-connected={connected}
              >
                {connected ? "Bildschirm verbunden" : "Bildschirm nicht aktiv"}
              </span>
            )}
            {state === "bereit" && (
              <span
                className={`rounded-full px-3 py-1 ${transport === "live" ? "bg-white/10" : "bg-amber-500/30"}`}
                data-testid="remote-transport"
                data-transport={transport}
                title={transport === "live" ? "Live-Verbindung" : "Live-Verbindung gestört – Stand wird alle 4 s abgefragt"}
              >
                {transport === "live" ? "● live" : transport === "abfrage" ? "○ alle 4 s" : "○ verbindet …"}
              </span>
            )}
            {devices && devices.konto + devices.gast > 1 && (
              <span className="rounded-full bg-white/10 px-3 py-1" data-testid="remote-devices">
                {devices.konto + devices.gast} Fernbedienungen
                {devices.gast ? ` (${devices.gast} ${devices.gast === 1 ? "Gast" : "Gäste"})` : ""}
              </span>
            )}
          </div>
        </header>

        {pending.length > 0 && (
          <ul className="sticky top-2 z-10 flex flex-col gap-1.5" aria-live="polite">
            {pending.map((p, i) => (
              <li
                key={p.key}
                role="status"
                className={`rounded-xl p-3 shadow-lg transition ${
                  p.state === "fehler" ? "bg-red-700/95" : p.state === "ok" ? "bg-emerald-700/95" : "bg-slate-700/95"
                }`}
                data-testid={i === pending.length - 1 ? "remote-message" : undefined}
                data-state={p.state}
              >
                {pendingText(p)}
              </li>
            ))}
          </ul>
        )}

        {state === "laden" && <Laedt text="Verbindet mit dem Bildschirm …" zeilen={3} />}
        {state === "fehler" && (
          <Fehler text={`Keine Verbindung zum Bildschirm. ${fehler} Neuer Versuch läuft …`} erneut={() => void refresh()} />
        )}
        {state === "login" && (
          <p className="rounded-xl bg-white/10 p-4">
            Bitte zuerst{" "}
            <a href="/api/auth/login" className="font-bold text-[#1ed760] underline">
              mit Spotify anmelden
            </a>{" "}
            – mit demselben Konto wie der Bildschirm. Gäste scannen den QR-Code auf dem Bildschirm (Gastgeber: Fernbedienung →
            „Gäste einladen“).
          </p>
        )}

        {state === "bereit" && (
          <>
            <section className="rounded-2xl bg-white/5 p-4" data-testid="remote-song">
              {snap ? (
                <>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xl font-bold">{snap.title}</p>
                      <p className="truncate text-white/70">
                        {host
                          ? snap.artists.map((a, i) => (
                              <span key={a.name}>
                                {i > 0 && ", "}
                                <Link
                                  href={`/kuenstler?${new URLSearchParams({ name: a.name })}`}
                                  className="underline-offset-2 hover:underline"
                                  data-testid="remote-artist-link"
                                >
                                  {a.name}
                                </Link>
                              </span>
                            ))
                          : snap.artists.map((a) => a.name).join(", ")}
                      </p>
                    </div>
                    {host && (
                      <button
                        type="button"
                        className={`min-h-12 min-w-12 rounded-full text-2xl transition active:scale-90 ${saved ? "text-[#1ed760]" : "text-white/70"}`}
                        onClick={like}
                        aria-pressed={!!saved}
                        aria-label={saved ? "Aus den Lieblingssongs entfernen" : "In den Lieblingssongs speichern"}
                        data-testid="remote-like"
                      >
                        {saved ? "♥" : "♡"}
                      </button>
                    )}
                  </div>
                  <label className="mt-3 block">
                    <span className="sr-only">Position im Song</span>
                    <input
                      disabled={!steuert}
                      type="range"
                      min={0}
                      max={snap.durationMs}
                      step={1000}
                      value={Math.round(position)}
                      onChange={(e) => setSeekDrag({ value: Number(e.target.value), until: Date.now() + 60_000 })}
                      onPointerUp={(e) => seek(Number((e.target as HTMLInputElement).value))}
                      onKeyUp={(e) => seek(Number((e.target as HTMLInputElement).value))}
                      className="w-full accent-white"
                      data-testid="remote-seek"
                    />
                  </label>
                  <p className="flex justify-between text-sm tabular-nums text-white/50">
                    <span>{time(position)}</span>
                    <span>{time(snap.durationMs)}</span>
                  </p>
                </>
              ) : (
                <p className="text-white/70">Gerade läuft nichts.</p>
              )}
              {steuert && (
                <>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <button type="button" className={btn} onClick={() => void player("previous")} aria-label="Vorheriger Song">
                      ⏮
                    </button>
                    <button
                      type="button"
                      className={btn}
                      onClick={() => void player(isPlaying ? "pause" : "play")}
                      aria-label={isPlaying ? "Pause" : "Abspielen"}
                    >
                      {isPlaying ? "⏸" : "▶"}
                    </button>
                    <button type="button" className={btn} onClick={() => void player("next")} aria-label="Nächster Song">
                      ⏭
                    </button>
                  </div>
                  <label className="mt-4 flex items-center gap-3" title={device ? `Gerät: ${device}` : undefined}>
                    <span aria-hidden>🔈</span>
                    <span className="sr-only">Lautstärke</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={volume ?? 50}
                      onChange={(e) => changeVolume(Number(e.target.value))}
                      className={`flex-1 accent-white ${volume === undefined ? "opacity-50" : ""}`}
                      aria-valuetext={volume === undefined ? "unbekannt" : `${volume} %`}
                      data-testid="remote-volume"
                    />
                    <span aria-hidden>🔊</span>
                    <span className="w-12 text-right text-sm tabular-nums text-white/60">
                      {volume === undefined ? "–" : `${volume} %`}
                    </span>
                  </label>
                  {device && <p className="mt-1 text-xs text-white/40">Spotify-Gerät: {device}</p>}
                </>
              )}
            </section>

            {host ? (
              <QueueSection onChanged={() => setTimeout(() => void refresh(), 1500)} btn={btn} />
            ) : (
              snap?.upNext && (
                <p className="rounded-2xl bg-white/5 p-4 text-white/80" data-testid="remote-upnext">
                  Als Nächstes: <b>{snap.upNext.title}</b> – {snap.upNext.artist}
                </p>
              )
            )}

            {host && !!snap?.wuensche?.length && <WunschListe wuensche={snap.wuensche} />}

            {!host && darf("wunsch") && <WunschSection headers={headers} send={send} device={deviceId} />}

            {darf("playlist") && <PlaylistSection host={host} headers={headers} send={send} />}

            {darf("effekt") && (
              <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4" aria-labelledby="effekte">
                <h2 id="effekte" className="text-lg font-bold">
                  Effekt jetzt
                </h2>
                {snap?.stage && connected ? (
                  <div className="grid grid-cols-2 gap-2" data-testid="remote-effects">
                    {snap.stage.effects.map((k) => (
                      <button
                        key={k}
                        type="button"
                        className={btn}
                        onClick={() => send({ type: "effekt", kind: k }, `${EFFECT_LABEL[k]}!`)}
                      >
                        {EFFECT_LABEL[k]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-white/60">Erscheint, sobald auf dem Bildschirm ein Song läuft.</p>
                )}
              </section>
            )}

            {host && snap && connected && (
              <NotizSection
                key={snap.trackKey}
                snap={snap}
                position={position}
                effectLabel={EFFECT_LABEL}
                save={(body, label) => spotify("/api/regie-notizen", body, label, "notiz")}
                send={send}
                btn={btn}
                chip={chip}
              />
            )}

            {host && (
              <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4" aria-labelledby="buehne">
                <h2 id="buehne" className="text-lg font-bold">
                  Bühne {snap?.stage && <span className="font-normal text-white/60">· jetzt {THEMES[snap.stage.id].label}</span>}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={chip(false)}
                    onClick={() => send({ type: "buehne", value: "auto" }, "Bühne: automatisch")}
                  >
                    Automatisch
                  </button>
                  {themeIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={chip(snap?.stage?.id === id)}
                      onClick={() => send({ type: "buehne", value: id }, `Bühne: ${THEMES[id].label}`)}
                    >
                      {THEMES[id].label}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {darf("foto") && (
              <section className="grid grid-cols-2 gap-3 rounded-2xl bg-white/5 p-4" aria-label="Licht, Lyrics und Bildschirm">
                <h2 className="col-span-2 text-lg font-bold">{host ? "Licht · Lyrics · Bildschirm" : "Show"}</h2>
                {host && (
                  <>
                    <button type="button" className={btn} onClick={() => send({ type: "lampen", on: true }, "Lampen an")}>
                      Lampen an
                    </button>
                    <button type="button" className={btn} onClick={() => send({ type: "lampen", on: false }, "Lampen aus")}>
                      Lampen aus
                    </button>
                    <button
                      type="button"
                      className={btn}
                      onClick={() => send({ type: "strobo", on: true }, "Stroboskop erlaubt")}
                    >
                      Strobo an
                    </button>
                    <button type="button" className={btn} onClick={() => send({ type: "strobo", on: false }, "Stroboskop aus")}>
                      Strobo aus
                    </button>
                    <button
                      type="button"
                      className={btn}
                      onClick={() => send({ type: "versatz", deltaMs: -100 }, "Lyrics 0,1 s früher")}
                    >
                      Lyrics früher
                    </button>
                    <button
                      type="button"
                      className={btn}
                      onClick={() => send({ type: "versatz", deltaMs: 100 }, "Lyrics 0,1 s später")}
                    >
                      Lyrics später
                    </button>
                    <button
                      type="button"
                      className={btn}
                      onClick={() => send({ type: "bildschirm", on: false }, "Bildschirm aus")}
                    >
                      Bildschirm aus
                    </button>
                    <button type="button" className={btn} onClick={() => send({ type: "bildschirm", on: true }, "Bildschirm an")}>
                      Bildschirm an
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className={btn}
                  onClick={() => send({ type: "foto" }, "Foto! QR-Code erscheint auf dem Bildschirm")}
                >
                  📸 Foto
                </button>
                <button
                  type="button"
                  className={btn}
                  data-testid="remote-zugabe"
                  onClick={() => send({ type: "zugabe" }, "Zugabe! Der nächste Song wird die Zugabe")}
                >
                  Zugabe!
                </button>
                {host && (
                  <button
                    type="button"
                    className={btn}
                    data-testid="remote-moment"
                    onClick={() => send({ type: "moment" }, "Moment für den Rückblick markiert")}
                  >
                    ⭐ Moment markieren
                  </button>
                )}
                {host && (
                  <button
                    type="button"
                    className={btn}
                    onClick={() => send({ type: "abspann" }, "Der Abspann läuft, sobald die Musik aufhört")}
                  >
                    Abspann
                  </button>
                )}
              </section>
            )}

            {snap?.vote && <VoteSection vote={snap.vote} now={now} send={send} device={deviceId} />}

            <HandylichtSection
              btn={btn}
              send={send}
              device={deviceId}
              headers={headers}
              accent={snap?.palette?.accent}
              wave={snap?.wave}
              timing={waveTiming}
            />

            {host && (
              <GuestSection
                btn={btn}
                chip={chip}
                onShowOnScreen={(s) => send({ type: "gaeste-qr", on: true, stufe: s }, "Gäste-QR auf dem Bildschirm")}
              />
            )}

            <InstallButton btn={btn} />

            <p className="text-sm text-white/50">
              {host
                ? "Wiedergabe, Lautstärke und Warteschlange gehen direkt an Spotify. Alles andere erreicht den Bildschirm in ein bis zwei Sekunden, solange diese Seite offen ist – ✓ heißt: der Bildschirm hat es ausgeführt."
                : `${STUFEN[stufe].gast} Der Link gilt heute Abend.`}{" "}
              {host && (
                <>
                  <Link href="/einstellungen" className="underline">
                    Einstellungen
                  </Link>
                  {" · "}
                  <Link href="/konzerte" className="underline">
                    Konzerte
                  </Link>
                </>
              )}
            </p>
          </>
        )}
      </main>
    </ScrollPage>
  );
}
