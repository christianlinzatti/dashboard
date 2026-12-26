"use client";

import { Fehler, Laedt } from "../Zustaende";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pendingText } from "@/lib/remote/pending";
import type { CommandInput } from "@/lib/song-context/snapshot";
import { THEMES } from "@/lib/stage/themes";
import { GuestSection } from "./GuestSection";
import { HandylichtSection } from "./HandylichtSection";
import { VoteSection } from "./VoteSection";
import { NotizSection } from "./NotizSection";
import { WunschSection } from "./WunschSection";
import { WunschListe } from "./WunschListe";
import { KapitelSection } from "./KapitelSection";
import { InstallButton } from "./InstallButton";
import { QueueSection } from "./QueueSection";
import { PlaylistSection } from "./PlaylistSection";
import { zeitText as time } from "@/lib/gespraech/folge";
import { folgeKey } from "@/lib/gespraech/snapshot";
import { artText } from "@/lib/playlists/programm";
import { allowed } from "@/lib/remote/permissions";
import { STUFEN } from "@/lib/remote/stufen";
import { EFFECT_LABEL } from "@/lib/stage/effect-labels";
import { useRemoteActions } from "./useRemoteActions";
import { useRemoteLive } from "./useRemoteLive";
import { Seite, Karte, Meldung, Anmelden } from "../ui/bausteine";
import { knopf, wahl, karte, etikett } from "../ui/stil";
import { FRIST_SCHLEIFE_MS, holen } from "@/lib/net/holen";
import { themeIds } from "@/lib/show/auswahl";

/** Meldet der Bildschirm sich so lange nicht, gilt er als nicht verbunden */
const STALE_MS = 75_000;
/** mit Konto: so oft die Wiedergabe direkt bei Spotify lesen (genauer als der Stand des Bildschirms) */
const SPOTIFY_MS = 5000;
/** nach eigener Änderung so lange den eigenen Wert zeigen (bis Spotify/Bildschirm ihn kennen) */
const HOLD_MS = 4000;

type SpotifyState = { isPlaying: boolean; positionMs: number; at: number; volume?: number; device?: string; trackKey?: string };

/**
 * Fernbedienung fürs Handy. Live über Server-Sent Events; jede Aktion zeigt sofort eine Meldung und bestätigt sie,
 * sobald Spotify bzw. der Bildschirm sie ausgeführt hat. Mit Spotify-Konto alles (Wiedergabe direkt bei Spotify,
 * Warteschlange, Lieblingssong, Bühne, Licht, Gäste einladen); über einen Gäste-Link das, was seine Stufe erlaubt
 * (lib/remote/stufen.ts) – der Server prüft jeden Befehl noch einmal.
 */
/** große Taste */
const taste = knopf("neben", "gross");

export function RemotePage() {
  const { state, fehler, live, transport, headers, refresh, device: deviceId } = useRemoteLive();
  const snap = live?.snapshot ?? null;
  // Podcast oder Hörbuch: alles, was einen Song braucht, ist dann weg
  const gespraech = snap?.gespraech;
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
      const r = await holen("/api/now-playing", { cache: "no-store", fristMs: FRIST_SCHLEIFE_MS });
      if (!r.ok) return;
      const b = (await r.json()) as {
        state: string;
        progressMs?: number;
        volume?: number;
        device?: string;
        track?: { id: string | null };
        laeuft?: boolean;
        folge?: { id: string };
      };
      setSp({
        isPlaying: b.state === "playing" || (b.state === "gespraech" && !!b.laeuft),
        positionMs: b.progressMs ?? 0,
        at: Date.now(),
        volume: b.volume,
        device: b.device,
        trackKey: b.folge ? folgeKey(b.folge.id) : (b.track?.id ?? undefined),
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

  const spule = (um: number) => {
    if (snap) seek(Math.round(Math.min(snap.durationMs - 1000, Math.max(0, position + um))));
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

  const devices = live?.remotes;

  return (
    <Seite
      titel={
        <>
          Fernbedienung{" "}
          {!host && <span className={`${etikett("info")} align-middle font-normal`}>Gast · {STUFEN[stufe].label}</span>}
        </>
      }
      schmal
      testId="remote"
      data-role={live?.role}
      kopf={
        <div className="flex flex-wrap items-center gap-2">
          {state === "bereit" && (
            <span className={etikett(connected ? "gut" : "neutral")} data-testid="remote-connected" data-connected={connected}>
              {connected ? "Bildschirm verbunden" : "Bildschirm nicht aktiv"}
            </span>
          )}
          {state === "bereit" && (
            <span
              className={etikett(transport === "live" ? "neutral" : "warnung")}
              data-testid="remote-transport"
              data-transport={transport}
              title={transport === "live" ? "Live-Verbindung" : "Live-Verbindung gestört – Stand wird alle 4 s abgefragt"}
            >
              {transport === "live" ? "● live" : transport === "abfrage" ? "○ alle 4 s" : "○ verbindet …"}
            </span>
          )}
          {devices && devices.konto + devices.gast > 1 && (
            <span className={etikett()} data-testid="remote-devices">
              {devices.konto + devices.gast} Fernbedienungen
              {devices.gast ? ` (${devices.gast} ${devices.gast === 1 ? "Gast" : "Gäste"})` : ""}
            </span>
          )}
        </div>
      }
    >
      {pending.length > 0 && (
        <ul className="sticky top-2 z-10 flex flex-col gap-1.5" aria-live="polite">
          {pending.map((p, i) => (
            <Meldung
              als="li"
              key={p.key}
              art={p.state === "fehler" ? "fehler" : p.state === "ok" ? "gut" : "info"}
              testId={i === pending.length - 1 ? "remote-message" : undefined}
              data-state={p.state}
            >
              {pendingText(p)}
            </Meldung>
          ))}
        </ul>
      )}

      {state === "laden" && <Laedt text="Verbindet mit dem Bildschirm …" zeilen={3} />}
      {state === "fehler" && (
        <Fehler text={`Keine Verbindung zum Bildschirm. ${fehler} Neuer Versuch läuft …`} erneut={() => void refresh()} />
      )}
      {state === "login" && (
        <Anmelden>
          {" "}
          – mit demselben Konto wie der Bildschirm. Gäste scannen den QR-Code auf dem Bildschirm (Gastgeber: Fernbedienung →
          „Gäste einladen“).
        </Anmelden>
      )}

      {state === "bereit" && (
        <>
          <section className={karte(true)} data-testid="remote-song">
            {snap ? (
              <>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xl font-bold">{snap.title}</p>
                    <p className="truncate text-white/70">
                      {host && !gespraech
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
                  {host && !gespraech && (
                    <button
                      type="button"
                      className={`${knopf("neben", "rund")} ${saved ? "text-spotify!" : ""}`}
                      onClick={like}
                      aria-pressed={!!saved}
                      aria-label={saved ? "Aus den Lieblingssongs entfernen" : "In den Lieblingssongs speichern"}
                      data-testid="remote-like"
                    >
                      {saved ? "♥" : "♡"}
                    </button>
                  )}
                </div>
                <label className="block">
                  <span className="sr-only">{gespraech ? "Position in der Folge" : "Position im Song"}</span>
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
                <div className="grid grid-cols-3 gap-2">
                  {gespraech ? (
                    <button type="button" className={taste} onClick={() => spule(-15_000)} aria-label="15 Sekunden zurück">
                      −15 s
                    </button>
                  ) : (
                    <button type="button" className={taste} onClick={() => void player("previous")} aria-label="Vorheriger Song">
                      ⏮
                    </button>
                  )}
                  <button
                    type="button"
                    className={taste}
                    onClick={() => void player(isPlaying ? "pause" : "play")}
                    aria-label={isPlaying ? "Pause" : "Abspielen"}
                  >
                    {isPlaying ? "⏸" : "▶"}
                  </button>
                  {gespraech ? (
                    <button type="button" className={taste} onClick={() => spule(30_000)} aria-label="30 Sekunden vor">
                      +30 s
                    </button>
                  ) : (
                    <button type="button" className={taste} onClick={() => void player("next")} aria-label="Nächster Song">
                      ⏭
                    </button>
                  )}
                </div>
                <label className="flex items-center gap-3" title={device ? `Gerät: ${device}` : undefined}>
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
                {device && <p className="text-xs text-white/40">Spotify-Gerät: {device}</p>}
              </>
            )}
          </section>

          {!!gespraech?.kapitel?.length && (
            <KapitelSection kapitel={gespraech.kapitel} stelle={position} springe={steuert ? seek : undefined} />
          )}

          {snap?.programm && (
            <p className={`${karte(true)} text-white/80`} data-testid="remote-programm">
              <span>
                {artText(snap.programm.art)} <b>„{snap.programm.name}“</b>
                {snap.programm.nr && snap.programm.von
                  ? snap.programm.letzter
                    ? " · letzter Song"
                    : ` · Song ${snap.programm.nr} von ${snap.programm.von}`
                  : ""}
              </span>
            </p>
          )}

          {host ? (
            <QueueSection onChanged={() => setTimeout(() => void refresh(), 1500)} />
          ) : (
            snap?.upNext && (
              <p className={`${karte(true)} text-white/80`} data-testid="remote-upnext">
                Als Nächstes: <b>{snap.upNext.title}</b> – {snap.upNext.artist}
              </p>
            )
          )}

          {host && !!snap?.wuensche?.length && <WunschListe wuensche={snap.wuensche} />}

          {!host && darf("wunsch") && <WunschSection headers={headers} send={send} device={deviceId} />}

          {darf("playlist") && <PlaylistSection host={host} laufend={snap?.programm?.id} headers={headers} send={send} />}

          {darf("effekt") && !gespraech && (
            <Karte id="effekte" titel="Effekt jetzt" dicht>
              {snap?.stage && connected ? (
                <div className="grid grid-cols-2 gap-2" data-testid="remote-effects">
                  {snap.stage.effects.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={taste}
                      onClick={() => send({ type: "effekt", kind: k }, `${EFFECT_LABEL[k]}!`)}
                    >
                      {EFFECT_LABEL[k]}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-white/60">Erscheint, sobald auf dem Bildschirm ein Song läuft.</p>
              )}
            </Karte>
          )}

          {host && snap && connected && !gespraech && (
            <NotizSection
              key={snap.trackKey}
              snap={snap}
              position={position}
              effectLabel={EFFECT_LABEL}
              save={(body, label) => spotify("/api/regie-notizen", body, label, "notiz")}
              send={send}
            />
          )}

          {host && (
            <Karte
              id="buehne"
              titel={
                <>
                  Bühne {snap?.stage && <span className="font-normal text-white/60">· jetzt {THEMES[snap.stage.id].label}</span>}
                </>
              }
              dicht
            >
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={knopf("neben", "s")}
                  onClick={() => send({ type: "buehne", value: "auto" }, "Bühne: automatisch")}
                >
                  Automatisch
                </button>
                {themeIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={wahl(snap?.stage?.id === id, "s")}
                    onClick={() => send({ type: "buehne", value: id }, `Bühne: ${THEMES[id].label}`)}
                  >
                    {THEMES[id].label}
                  </button>
                ))}
              </div>
            </Karte>
          )}

          {darf("foto") && (
            <Karte id="show" titel={host ? "Licht · Lyrics · Bildschirm" : "Show"} dicht>
              <div className="grid grid-cols-2 gap-3">
                {host && (
                  <>
                    <button type="button" className={taste} onClick={() => send({ type: "lampen", on: true }, "Lampen an")}>
                      Lampen an
                    </button>
                    <button type="button" className={taste} onClick={() => send({ type: "lampen", on: false }, "Lampen aus")}>
                      Lampen aus
                    </button>
                    <button
                      type="button"
                      className={taste}
                      onClick={() => send({ type: "strobo", on: true }, "Stroboskop erlaubt")}
                    >
                      Strobo an
                    </button>
                    <button type="button" className={taste} onClick={() => send({ type: "strobo", on: false }, "Stroboskop aus")}>
                      Strobo aus
                    </button>
                    {!gespraech && (
                      <>
                        <button
                          type="button"
                          className={taste}
                          onClick={() => send({ type: "versatz", deltaMs: -100 }, "Lyrics 0,1 s früher")}
                        >
                          Lyrics früher
                        </button>
                        <button
                          type="button"
                          className={taste}
                          onClick={() => send({ type: "versatz", deltaMs: 100 }, "Lyrics 0,1 s später")}
                        >
                          Lyrics später
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className={taste}
                      onClick={() => send({ type: "bildschirm", on: false }, "Bildschirm aus")}
                    >
                      Bildschirm aus
                    </button>
                    <button
                      type="button"
                      className={taste}
                      onClick={() => send({ type: "bildschirm", on: true }, "Bildschirm an")}
                    >
                      Bildschirm an
                    </button>
                  </>
                )}
                {!gespraech && (
                  <button
                    type="button"
                    className={taste}
                    onClick={() => send({ type: "foto" }, "Foto! QR-Code erscheint auf dem Bildschirm")}
                  >
                    📸 Foto
                  </button>
                )}
                <button
                  type="button"
                  className={taste}
                  data-testid="remote-zugabe"
                  onClick={() => send({ type: "zugabe" }, "Zugabe! Der nächste Song wird die Zugabe")}
                >
                  Zugabe!
                </button>
                {host && !gespraech && (
                  <button
                    type="button"
                    className={taste}
                    data-testid="remote-moment"
                    onClick={() => send({ type: "moment" }, "Moment für den Rückblick markiert")}
                  >
                    ⭐ Moment markieren
                  </button>
                )}
                {host && (
                  <button
                    type="button"
                    className={taste}
                    onClick={() => send({ type: "abspann" }, "Der Abspann läuft, sobald die Musik aufhört")}
                  >
                    Abspann
                  </button>
                )}
              </div>
            </Karte>
          )}

          {snap?.vote && <VoteSection vote={snap.vote} now={now} send={send} device={deviceId} />}

          {/* ausblenden statt entfernen: das eigene Licht bleibt für die Musik danach an */}
          <div hidden={!!gespraech}>
            <HandylichtSection
              send={send}
              device={deviceId}
              headers={headers}
              accent={snap?.palette?.accent}
              wave={snap?.wave}
              timing={waveTiming}
            />
          </div>

          {host && (
            <GuestSection
              onShowOnScreen={(s) => send({ type: "gaeste-qr", on: true, stufe: s }, "Gäste-QR auf dem Bildschirm")}
            />
          )}

          <InstallButton />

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
    </Seite>
  );
}
