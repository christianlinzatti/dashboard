"use client";

import { useEffect, useRef, useState } from "react";
import { callApi } from "@/lib/api/client";
import { api, type ResponseOf } from "@/lib/api/contracts";
import type { CommandInput } from "@/lib/song-context/snapshot";
import { cleanGuestName, GUEST_NAME_MAX } from "@/lib/show/gaeste-lichter";
import { useGastName } from "./useGastName";

type Treffer = ResponseOf<typeof api.remoteSearch>["tracks"][number];

/**
 * Songwünsche der Gäste (ab Stufe „Songs wünschen“): Titel suchen, mit einem Tipp wünschen – der Bildschirm hängt den
 * Song an die Warteschlange. Ob es geklappt hat (oder die Grenze erreicht ist), sagt die Quittung oben auf der Seite.
 */
export function WunschSection({
  headers,
  send,
  device,
}: {
  headers: () => Record<string, string>;
  send: (c: CommandInput, label: string) => void;
  device: () => string;
}) {
  const [q, setQ] = useState("");
  const [name, setName] = useGastName();
  /** Treffer zum Suchtext `zu` – passt er nicht mehr zur Eingabe, läuft die Suche noch */
  const [suche, setSuche] = useState<{ zu: string; tracks: Treffer[]; fehler?: boolean } | null>(null);
  const ctrl = useRef<AbortController>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      ctrl.current?.abort();
    },
    [],
  );

  const tippen = (text: string) => {
    setQ(text);
    clearTimeout(timer.current);
    ctrl.current?.abort();
    const zu = text.trim();
    if (zu.length < 2) return setSuche(null);
    timer.current = setTimeout(async () => {
      const c = (ctrl.current = new AbortController());
      const r = await callApi(api.remoteSearch, {
        source: "wunsch",
        query: { q: zu },
        init: { headers: headers(), signal: c.signal },
      });
      if (c.signal.aborted) return;
      setSuche({ zu, tracks: r.ok ? r.data.tracks : [], fehler: !r.ok });
    }, 400);
  };

  const wuenschen = (t: Treffer) => {
    const wer = cleanGuestName(name);
    send(
      {
        type: "wunsch",
        title: t.title,
        artist: t.artist,
        ...(t.isrc ? { isrc: t.isrc } : {}),
        ...(wer ? { name: wer } : {}),
        geraet: device(),
      },
      `Wunsch „${t.title}“`,
    );
    setQ("");
    setSuche(null);
  };

  const zu = q.trim();
  return (
    <section
      className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4"
      aria-labelledby="wunsch-titel"
      data-testid="remote-wunsch"
    >
      <h2 id="wunsch-titel" className="text-lg font-bold">
        Song wünschen
      </h2>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-white/60">Dein Name (freiwillig, erscheint mit dem Wunsch auf dem Bildschirm)</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={GUEST_NAME_MAX}
          autoComplete="given-name"
          className="min-h-12 rounded-xl bg-white/10 px-3 text-lg"
          data-testid="wunsch-name"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-white/60">Titel oder Künstler suchen</span>
        <input
          type="search"
          value={q}
          onChange={(e) => tippen(e.target.value)}
          maxLength={100}
          placeholder="z. B. Bohemian Rhapsody"
          className="min-h-12 rounded-xl bg-white/10 px-3 text-lg"
          data-testid="wunsch-suche"
        />
      </label>
      {zu.length >= 2 && (
        <div aria-live="polite">
          {suche?.zu !== zu ? (
            <p className="text-white/50">sucht …</p>
          ) : suche.fehler ? (
            <p className="text-red-300">Die Suche ist gerade nicht erreichbar.</p>
          ) : !suche.tracks.length ? (
            <p className="text-white/50">Nichts gefunden.</p>
          ) : (
            <ul data-testid="wunsch-treffer">
              {suche.tracks.map((t, i) => (
                <li key={`${t.isrc ?? t.title}-${i}`} className="flex items-center gap-3 py-1.5">
                  {t.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- kleines Deezer-Cover direkt (CSP erlaubt es)
                    <img
                      src={t.imageUrl}
                      alt=""
                      className="size-10 shrink-0 rounded"
                      loading="lazy"
                      onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                    />
                  ) : (
                    <span className="size-10 shrink-0 rounded bg-white/10" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{t.title}</span>
                    <span className="block truncate text-sm text-white/60">{t.artist}</span>
                  </span>
                  <button
                    type="button"
                    className="min-h-11 shrink-0 rounded-full bg-white/10 px-4 text-sm font-semibold active:scale-95 active:bg-white/25"
                    onClick={() => wuenschen(t)}
                    aria-label={`„${t.title}“ von ${t.artist} wünschen`}
                  >
                    Wünschen
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
