"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { discoverCardAt, formatFans } from "@/lib/discover/display";
import { followDiscovered, hideDiscovered, queueDiscovered, type ActionResult } from "@/lib/discover/actions";
import { loadDiscoverMemory, noteShown, saveDiscoverMemory } from "@/lib/discover/memory";
import { recapStore } from "@/lib/show/recap";
import { useSettings } from "@/lib/settings";
import { songContext, useSongContext } from "@/lib/song-context/store";
import { glas, marke, tippflaeche } from "../ui/buehne";
import { DRUCK } from "../ui/stil";

/**
 * „Neu für dich“ gegen Songende: bis zu drei verwandte Künstler (Deezer), die du noch nicht hörst und denen du nicht
 * folgst – mit Bild und Genres (Spotify), Fans, Folgen, Anhören (Warteschlange), „kein Interesse“ und Link zum Profil.
 */
export function DiscoverOverlay() {
  const song = useSongContext((s) => s.song);
  const derived = useSongContext((s) => s.derived);
  const second = useSongContext((s) => Math.floor(s.positionMs / 1000));
  const enabled = useSettings((s) => s.discover);
  const list = useMemo(
    () => (song && enabled ? discoverCardAt(song, derived, second * 1000) : null),
    [song, derived, second, enabled],
  );
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ key?: string; text: string; error: boolean } | null>(null);
  const shownKey = list ? `${song?.trackKey}|${list.map((a) => a.name).join("|")}` : null;

  // gezeigt: rutscht für ein paar Stunden nach hinten (Abwechslung) und steht im Rückblick
  useEffect(() => {
    if (!shownKey) return;
    const s = songContext.getState();
    const names = s.song?.discover?.map((a) => a.name) ?? [];
    if (!names.length || s.frozen || !s.song || s.song.trackKey.startsWith("demo-")) return;
    saveDiscoverMemory(noteShown(loadDiscoverMemory(), names, Date.now()));
    recapStore.getState().update(s.song.trackKey, { shown: names });
  }, [shownKey]);

  if (!song || !list) return null;
  const lead = song.artists[0]?.name;
  const message = note && note.key === song.trackKey ? note : null;

  const run =
    (action: () => Promise<ActionResult>, done?: (r: Extract<ActionResult, { ok: true }>) => string) =>
    async (e: React.MouseEvent) => {
      e.stopPropagation();
      if (busy) return;
      setBusy(true);
      const r = await action();
      setBusy(false);
      if (!r.ok) setNote({ key: song.trackKey, text: r.error, error: true });
      else if (done) setNote({ key: song.trackKey, text: done(r), error: false });
      else setNote(null);
    };
  const chip = `${marke} relative min-h-[28px] text-b-klein font-semibold ${DRUCK} ${tippflaeche}`;

  return (
    <aside
      className={`${glas} info-in absolute inset-x-0 bottom-[10vmin] mx-auto flex w-[min(90vw,max(980px,100vmin))] flex-col gap-[1.2vmin] p-[2vmin]`}
      data-testid="discover-card"
      // eigener Tipp-Bereich: die Steuerleiste (blendet bei pointerdown ein) läge sonst über den Knöpfen
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <h2 className="text-b-titel font-extrabold">
        Neu für dich
        {lead && <span className="ml-2 text-[0.6em] font-semibold text-white/55">klingt ähnlich wie {lead}</span>}
      </h2>
      <ul className="grid grid-cols-3 gap-[1.5vmin]">
        {list.map((a) => {
          const following = a.spotifyId ? song.user?.artists[a.spotifyId]?.following === true : false;
          return (
            <li key={a.name} className="relative flex min-w-0 items-start gap-[1.2vmin]" data-testid="discover-artist">
              {a.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Spotify-Bild, klein, ohne Bildoptimierung
                <img
                  src={a.imageUrl}
                  alt=""
                  className="size-[clamp(40px,8vmin,80px)] shrink-0 rounded-full object-cover"
                  loading="lazy"
                />
              ) : (
                <span
                  className="grid size-[clamp(40px,8vmin,80px)] shrink-0 place-items-center rounded-full bg-white/10 text-b-gross font-bold"
                  aria-hidden
                >
                  {a.name.slice(0, 1)}
                </span>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-[0.4vmin]">
                <Link
                  href={`/kuenstler?${new URLSearchParams({ name: a.name, ...(a.spotifyId ? { id: a.spotifyId } : {}) })}`}
                  className="truncate pr-[3.5vmin] text-b-text font-bold hover:underline"
                  data-testid="discover-profile"
                >
                  {a.name}
                </Link>
                <span className="truncate text-b-fuss text-white/60" data-testid="discover-meta">
                  {[a.genres?.join(" · "), a.fans !== undefined ? formatFans(a.fans) : undefined].filter(Boolean).join(" · ")}
                </span>
                {a.spotifyId && (
                  <div className="flex flex-wrap gap-[0.6vmin]">
                    <button
                      type="button"
                      className={chip}
                      aria-pressed={following}
                      disabled={busy}
                      onClick={run(() => followDiscovered(a, !following))}
                      data-testid="discover-follow"
                    >
                      {following ? (
                        <>
                          <span style={{ color: "var(--c-accent)" }}>★</span> Gefolgt
                        </>
                      ) : (
                        "☆ Folgen"
                      )}
                    </button>
                    <button
                      type="button"
                      className={chip}
                      title="Bekanntesten Song hinten an die Spotify-Warteschlange hängen"
                      disabled={busy}
                      onClick={run(
                        () => queueDiscovered(a),
                        (r) => `„${r.title ?? a.name}“ kommt gleich – in der Warteschlange.`,
                      )}
                      data-testid="discover-queue"
                    >
                      ▶ Anhören
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                className={`absolute right-0 top-0 grid size-[clamp(28px,3.4vmin,34px)] place-items-center rounded-full bg-white/10 text-b-klein text-white/70 ${DRUCK} ${tippflaeche} after:-inset-x-2`}
                aria-label={`${a.name}: kein Interesse`}
                title="Kein Interesse – nie wieder vorschlagen"
                disabled={busy}
                onClick={run(() => hideDiscovered(a))}
                data-testid="discover-hide"
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-b-fuss text-white/40" data-testid="discover-credit">
        Vorschläge:{" "}
        <a href="https://www.deezer.com" target="_blank" rel="noopener noreferrer" className="underline">
          Deezer
        </a>
        {message && (
          <span className={`ml-2 ${message.error ? "text-red-300" : "text-white/80"}`} data-testid="discover-note">
            {message.text}
          </span>
        )}
      </p>
    </aside>
  );
}
