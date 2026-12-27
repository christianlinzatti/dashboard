"use client";

import { useEffect } from "react";
import { runCommand } from "@/lib/live/run-command";
import { buildSnapshot, type Command } from "@/lib/song-context/snapshot";
import { taktOf } from "@/lib/song-context/takt";
import { gespraechSnapshot } from "@/lib/gespraech/snapshot";
import { gespraechLaeuft, gespraechStore, stelleVon } from "@/lib/gespraech/store";
import { stageInfo } from "@/lib/stage/stage-info";
import { recapStore, summarize } from "@/lib/show/recap";
import { songContext } from "@/lib/song-context/store";
import { lightBus } from "@/lib/stage/light-bus";
import { REPORT_INTERVAL_MS } from "@/lib/cache-policy";
import { upNextStore } from "@/lib/show/up-next";
import { danachAus, programmStore, standAus } from "@/lib/playlists/programm";
import { voteSnapshot, zugabeVote } from "@/lib/show/zugabe-abstimmung";
import { wunschListe, wunschStore } from "@/lib/live/wuensche";
import { guestLights, waveSnapshot, type GuestLight } from "@/lib/show/gaeste-lichter";
import { FRIST_SCHLEIFE_MS, holen } from "@/lib/net/holen";

/** Reihenfolge der Gäste (für die Lichtwelle): nur sie zählt, nicht die Schwenk-Stufen */
const order = (guests: readonly GuestLight[]) => guests.map((g) => g.id).join(",");

/** Ist eine Fernbedienung (oder die Einstellungsseite) offen, holt der Kiosk Befehle so oft ab */
const FAST_POLL_MS = 1500;
/** Podcast: ab diesem Sprung gilt die Stelle als gespult */
const GESPULT_MS = 3000;
/** so viele Quittungen gehen mit jeder Meldung mit (die Fernbedienung wartet höchstens ein paar Sekunden darauf) */
const MAX_ACKS = 20;

type Ack = { id: string; ok: boolean; detail?: string };

/**
 * Meldet den Song-Kontext regelmäßig (15 s beim Abspielen, sonst 60 s; bei Songwechsel,
 * Abschnittswechsel, Pause sofort) an den Server
 * und führt die Befehle aus, die dort warten (z. B. „Alexa, Lichter aus“).
 */
export function useSnapshotReporter(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let debounce: ReturnType<typeof setTimeout> | undefined;

    // Quittungen der zuletzt ausgeführten Befehle (gehen mit den nächsten Meldungen an die Fernbedienung)
    let acks: Ack[] = [];
    const ack = (a: Ack) => {
      acks = [...acks.filter((x) => x.id !== a.id), a].slice(-MAX_ACKS);
      soon(150);
    };

    // Fernbedienung offen: Befehle alle 1,5 s abholen, bis der Server meldet, dass sie zu ist
    let fast: ReturnType<typeof setInterval> | undefined;
    const handle = (d: { commands?: Command[]; remote?: boolean; schnell?: boolean }) => {
      // Zugabe-Abstimmung startet von selbst nur, wenn jemand mit der Fernbedienung abstimmen kann
      if (typeof d.remote === "boolean") zugabeVote.getState().setRemote(d.remote);
      for (const c of d.commands ?? [])
        void runCommand(c).then(
          (r) => ack({ id: c.id, ok: r.ok, ...(r.detail ? { detail: r.detail.slice(0, 200) } : {}) }),
          () => ack({ id: c.id, ok: false, detail: "Fehler beim Ausführen" }),
        );
      const schnell = d.schnell ?? d.remote;
      if (schnell && !fast && !stopped) fast = setInterval(() => void poll(), FAST_POLL_MS);
      if (!schnell && fast) {
        clearInterval(fast);
        fast = undefined;
      }
    };
    // höchstens eine Abfrage gleichzeitig: bei schlechtem Netz stapelten sich sonst alle 1,5 s neue
    let polling = false;
    const poll = async () => {
      if (polling) return;
      polling = true;
      try {
        const res = await holen("/api/commands", { cache: "no-store", fristMs: FRIST_SCHLEIFE_MS });
        if (res.ok) handle(await res.json());
      } catch {
        /* nächster Versuch */
      } finally {
        polling = false;
      }
    };

    const report = async () => {
      if (stopped) return;
      const { jetzt } = gespraechStore.getState();
      const song = buildSnapshot(songContext.getState(), lightBus.latest());
      // Podcast oder Hörbuch: Bühne, Programm und nächster Titel gehören dann noch zur Musik davor
      const snap = song ?? (jetzt && !jetzt.fest ? gespraechSnapshot(jetzt, performance.now()) : null);
      lastReport = Date.now();
      // ohne Song nichts zu melden – Befehle (z. B. „Bildschirm an“) trotzdem abholen
      if (!snap) return void poll();
      const stage = song ? stageInfo.getState().current : null;
      const evening = summarize(recapStore.getState().log, Date.now());
      const playback: { device?: string; volume?: number } = song ? songContext.getState().playback : (jetzt ?? {});
      const pr = programmStore.getState();
      const stand = song ? standAus(pr) : null;
      const danach = song ? danachAus(pr, 1)[0] : undefined;
      const next = upNextStore.getState().forTrack === snap.trackKey ? upNextStore.getState().next : null;
      const upNext = next ? { title: next.title, artist: next.artists.join(", ") } : danach;
      const vote = voteSnapshot(zugabeVote.getState().vote, Date.now());
      const { live, song: laeuft } = songContext.getState();
      const wave = waveSnapshot(
        guestLights.getState().guests,
        Date.now(),
        live.bpm,
        live.micActive ? live.gridAnchorMs : null,
        laeuft ? taktOf(laeuft) : 4,
      );
      const wuensche = wunschListe(wunschStore.getState().liste, snap.trackKey, Date.now());
      try {
        const res = await holen("/api/song-context", {
          fristMs: FRIST_SCHLEIFE_MS,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...snap,
            ...(stage ? { stage } : {}),
            ...(playback.device ? { device: playback.device.slice(0, 200) } : {}),
            ...(typeof playback.volume === "number" ? { volume: Math.round(playback.volume) } : {}),
            ...(upNext ? { upNext: { title: upNext.title.slice(0, 300), artist: upNext.artist.slice(0, 300) } } : {}),
            ...(pr.programm && stand
              ? {
                  programm: {
                    id: pr.programm.id,
                    art: pr.programm.art,
                    name: pr.programm.name,
                    nr: stand.nr,
                    von: stand.von,
                    ...(stand.letzter ? { letzter: true } : {}),
                  },
                }
              : {}),
            ...(acks.length ? { acks } : {}),
            ...(vote ? { vote } : {}),
            ...(wave ? { wave } : {}),
            ...(wuensche.length ? { wuensche } : {}),
            ...(evening
              ? {
                  evening: {
                    songs: evening.songs,
                    minutes: evening.minutes,
                    since: evening.since,
                    highlights: evening.highlights.slice(0, 10),
                    encores: evening.encores.slice(0, 10),
                    liked: evening.liked,
                    ...(evening.topArtist ? { topArtist: evening.topArtist } : {}),
                    ...(evening.tips.length ? { tips: evening.tips } : {}),
                    ...(evening.discovered.length ? { discovered: evening.discovered.slice(-10) } : {}),
                    ...(evening.lastShown.length ? { lastShown: evening.lastShown.slice(0, 3) } : {}),
                  },
                }
              : {}),
          }),
        });
        if (res.ok) handle(await res.json());
      } catch {
        /* nächster Versuch beim nächsten Intervall */
      }
    };
    const soon = (ms = 400) => {
      clearTimeout(debounce);
      debounce = setTimeout(() => void report(), ms);
    };

    // sparsam melden (Upstash-Kontingent): beim Abspielen alle 15 s, sonst jede Minute
    let lastReport = 0;
    const timer = setInterval(() => {
      const every =
        songContext.getState().playback.isPlaying || gespraechLaeuft() ? REPORT_INTERVAL_MS.playing : REPORT_INTERVAL_MS.idle;
      if (Date.now() - lastReport >= every) void report();
    }, 5000);
    const offs = (["trackChanged", "sectionChanged", "paused", "resumed"] as const).map((e) =>
      songContext.events.on(e, () => soon()),
    );
    // Likes, Konzerte und Band-Infos kommen nach dem Songwechsel – dann gleich nachmelden (für Alexa)
    offs.push(
      songContext.subscribe(
        (s) => `${!!s.song?.user}${s.song?.user?.trackSaved}${!!s.song?.concerts}${!!s.song?.info}${s.playback.volume}`,
        () => soon(),
      ),
    );
    // Podcast: neue Folge, Pause, Lautstärke oder gespult
    offs.push(
      gespraechStore.subscribe(({ jetzt: neu }, { jetzt: alt }) => {
        if (!neu) return;
        const gespult = !!alt && Math.abs(stelleVon(alt, neu.am) - neu.positionMs) > GESPULT_MS;
        if (neu.folge !== alt?.folge || neu.laeuft !== alt.laeuft || neu.volume !== alt.volume || gespult) soon();
      }),
    );
    // Zugabe-Abstimmung: Start, Stimmen und Sieger gleich an die Fernbedienungen
    offs.push(zugabeVote.subscribe((s, prev) => s.vote !== prev.vote && soon(150)));
    // Gäste-Handys: wer in der Lichtwelle steht, gleich an die Handys (Schwenk-Stufen ändern daran nichts)
    offs.push(guestLights.subscribe((s, prev) => order(s.guests) !== order(prev.guests) && soon(150)));
    // Wunschliste: neue und gestartete Wünsche gleich an den Gastgeber
    offs.push(wunschStore.subscribe((s, prev) => s.liste !== prev.liste && soon(150)));
    // Programm geladen oder gewechselt: „Song 5 von 24“ gleich zeigen
    offs.push(programmStore.subscribe((s, prev) => (s.programm !== prev.programm || s.naechste !== prev.naechste) && soon()));
    // Bühne gewechselt: der Fernbedienung zeigen, welche Effekte es jetzt gibt
    offs.push(stageInfo.subscribe(() => soon()));
    return () => {
      stopped = true;
      clearInterval(fast);
      clearInterval(timer);
      clearTimeout(debounce);
      offs.forEach((off) => off());
    };
  }, [enabled]);
}
