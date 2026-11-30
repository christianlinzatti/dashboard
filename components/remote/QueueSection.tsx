"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchValidated } from "@/lib/net/validated";
import { remoteQueueSchema, type RemoteTrack } from "@/lib/remote/tracks";
import { z } from "zod";

const searchSchema = z.object({ tracks: remoteQueueSchema.shape.queue });

/**
 * Warteschlange (nur mit Konto): die nächsten Titel mit „bis hierher springen“, zuletzt gehört mit „noch mal“ und eine
 * Suche zum Anhängen. Entfernen oder umsortieren erlaubt die Spotify-API nicht – das sagt die Seite auch.
 */
export function QueueSection({ onChanged, btn }: { onChanged: () => void; btn: string }) {
  const [queue, setQueue] = useState<RemoteTrack[] | null>(null);
  const [recent, setRecent] = useState<RemoteTrack[]>([]);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<RemoteTrack[]>([]);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const load = useCallback(async () => {
    const r = await fetchValidated("/api/player/queue", remoteQueueSchema, {
      source: "warteschlange",
      init: { cache: "no-store" },
    });
    if (r.ok) {
      setQueue(r.data.queue);
      setRecent(r.data.recent);
    } else setNote({ text: `Warteschlange nicht lesbar (${r.detail})`, error: true });
  }, []);

  useEffect(() => {
    if (!open) return;
    const first = setTimeout(() => void load(), 0);
    const id = setInterval(() => document.visibilityState === "visible" && void load(), 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [open, load]);

  const flash = (text: string, error = false) => {
    setNote({ text, error });
    setTimeout(() => setNote(null), 3500);
  };

  const act = async (path: string, body: unknown, done: string) => {
    flash(`${done} …`);
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const b = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return flash(b.error ?? `Fehler ${r.status}`, true);
      flash(`✓ ${done}`);
      onChanged();
      setTimeout(() => void load(), 1200);
    } catch {
      flash("Keine Verbindung", true);
    }
  };

  const search = (text: string) => {
    setQ(text);
    clearTimeout(searchTimer.current);
    if (text.trim().length < 2) return setHits([]);
    searchTimer.current = setTimeout(async () => {
      const r = await fetchValidated(`/api/player/search?q=${encodeURIComponent(text)}`, searchSchema, { source: "suche" });
      setHits(r.ok ? r.data.tracks : []);
    }, 350);
  };

  const row = (t: RemoteTrack, action: React.ReactNode, i: number) => (
    <li key={`${t.uri}-${i}`} className="flex items-center gap-3 py-1.5">
      {t.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- kleine Spotify-Cover direkt (CSP erlaubt i.scdn.co)
        <img src={t.imageUrl} alt="" className="h-10 w-10 rounded" loading="lazy" />
      ) : (
        <span className="h-10 w-10 rounded bg-white/10" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{t.title}</span>
        <span className="block truncate text-sm text-white/60">{t.artist}</span>
      </span>
      {action}
    </li>
  );
  const small = "min-h-10 shrink-0 rounded-full bg-white/10 px-3 text-sm font-semibold active:scale-95 active:bg-white/25";

  return (
    <section
      className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4"
      aria-labelledby="warteschlange"
      data-testid="remote-queue"
    >
      <button
        type="button"
        className="flex items-center justify-between text-left"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <h2 id="warteschlange" className="text-lg font-bold">
          Warteschlange
        </h2>
        <span className="text-white/60">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <>
          {note && (
            <p
              role="status"
              className={`rounded-lg p-2 text-sm ${note.error ? "bg-red-700/80" : "bg-white/10"}`}
              data-testid="queue-note"
            >
              {note.text}
            </p>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-sm text-white/60">Titel suchen und anhängen</span>
            <input
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
              placeholder="z. B. Bohemian Rhapsody"
              className="min-h-12 rounded-xl bg-white/10 px-3 text-lg"
              data-testid="queue-search"
            />
          </label>
          {hits.length > 0 && (
            <ul data-testid="queue-hits">
              {hits.map((t, i) =>
                row(
                  t,
                  <button
                    type="button"
                    className={small}
                    onClick={() => void act("/api/player/queue", { uri: t.uri }, `„${t.title}“ angehängt`)}
                  >
                    + anhängen
                  </button>,
                  i,
                ),
              )}
            </ul>
          )}
          <h3 className="mt-1 font-semibold text-white/80">Als Nächstes</h3>
          {queue === null ? (
            <p className="text-white/50">lädt …</p>
          ) : queue.length === 0 ? (
            <p className="text-white/50">Die Warteschlange ist leer (oder kein Spotify-Gerät aktiv).</p>
          ) : (
            <ol data-testid="queue-list">
              {queue.map((t, i) =>
                row(
                  t,
                  <button
                    type="button"
                    className={small}
                    onClick={() =>
                      void act(
                        "/api/player/skip",
                        { count: i + 1 },
                        i === 0 ? "Weiter zum nächsten Song" : `${i + 1} Songs übersprungen`,
                      )
                    }
                    aria-label={`Bis „${t.title}“ springen`}
                  >
                    ⏭ hierher
                  </button>,
                  i,
                ),
              )}
            </ol>
          )}
          {recent.length > 0 && (
            <>
              <h3 className="mt-1 font-semibold text-white/80">Zuletzt gelaufen</h3>
              <ul>
                {recent.map((t, i) =>
                  row(
                    t,
                    <button
                      type="button"
                      className={small}
                      onClick={() => void act("/api/player/queue", { uri: t.uri }, `„${t.title}“ noch mal angehängt`)}
                    >
                      ↻ noch mal
                    </button>,
                    i,
                  ),
                )}
              </ul>
            </>
          )}
          <p className="text-xs text-white/40">
            Spotify erlaubt Apps nur das Anhängen – Titel aus der Warteschlange entfernen oder umsortieren geht in der
            Spotify-App.
          </p>
          <button type="button" className={btn} onClick={() => void load()}>
            Aktualisieren
          </button>
        </>
      )}
    </section>
  );
}
