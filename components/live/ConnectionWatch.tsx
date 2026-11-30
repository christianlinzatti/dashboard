"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { useBridgeState } from "@/components/bridge/useBridge";
import type { SpotifyStatus } from "@/components/spotify/useSpotifySync";
import {
  connectionIssues,
  createConnectionNotifier,
  faviconHref,
  pageTitle,
  retryText,
  type ConnIssue,
} from "@/lib/live/connection";
import { netHealth } from "@/lib/net/validated";
import { useSongContext } from "@/lib/song-context/store";

/** navigator.onLine als Zustand (reagiert auf online/offline) */
function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const read = () => setOnline(navigator.onLine);
    read();
    window.addEventListener("online", read);
    window.addEventListener("offline", read);
    return () => {
      window.removeEventListener("online", read);
      window.removeEventListener("offline", read);
    };
  }, []);
  return online;
}

/** Tab-Symbol setzen (eigenes <link>, damit Next.js' Metadaten unberührt bleiben) */
function setFavicon(href: string) {
  let link = document.querySelector<HTMLLinkElement>("link[data-ss-icon]");
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/svg+xml";
    link.dataset.ssIcon = "1";
    document.head.appendChild(link);
  }
  if (link.href !== href) link.href = href;
}

/**
 * Wacht über die Verbindungen (Netz, Server, Spotify, Pi-Bridge): Hinweis oben auf dem Bildschirm, Seitentitel und
 * Tab-Symbol als Rückfall (sichtbar auch im Hintergrund-Tab) und – wenn erlaubt – eine Benachrichtigung, wenn ein
 * Problem länger anhält. Seitentitel mit dem laufenden Song gibt es immer, die Überwachung nur im Live-Betrieb.
 */
export function ConnectionWatch({ live, spotify }: { live: boolean; spotify: SpotifyStatus }) {
  const online = useOnline();
  const bridge = useBridgeState((s) => s.status);
  const reconnectBridge = useBridgeState((s) => s.reconnect);
  const serverDown = useStore(netHealth, (s) => s.sources.server?.error?.kind === "netz");
  const title = useSongContext((s) => s.song?.track.title);
  const artist = useSongContext((s) => s.song?.artists.map((a) => a.name).join(", "));
  const playing = useSongContext((s) => s.playback.isPlaying);
  const [now, setNow] = useState(() => Date.now());

  const issues: ConnIssue[] = useMemo(
    () =>
      live
        ? connectionIssues(
            { online, serverDown, spotifyError: spotify.kind === "error" && !serverDown ? spotify.message : null, bridge },
            now,
          )
        : [],
    [live, online, serverDown, spotify, bridge, now],
  );

  // Countdown und Schonfrist der Bridge: im Sekundentakt neu bewerten, solange etwas nicht stimmt
  const watching = live && (issues.length > 0 || (bridge.everConnected && bridge.state !== "verbunden"));
  useEffect(() => {
    if (!watching) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [watching]);

  // Titel und Tab-Symbol
  const worst = issues.some((i) => i.level === "fehler") ? "fehler" : issues.length ? "warnung" : null;
  const wanted = pageTitle(issues, title ? { title, artist: artist ?? "", playing } : null);
  useEffect(() => {
    // Next.js setzt den Titel aus den Metadaten nachträglich (gestreamt) – darum dranbleiben, statt nur einmal setzen
    const apply = () => {
      if (document.title !== wanted) document.title = wanted;
    };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => watch.disconnect();
  }, [wanted]);
  useEffect(() => setFavicon(faviconHref(worst)), [worst]);

  // Benachrichtigungen (nur wenn der Browser sie erlaubt hat – Einstellungen → Benachrichtigungen)
  const notifier = useRef(createConnectionNotifier());
  useEffect(() => {
    if (!live || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    for (const n of notifier.current(issues, document.visibilityState !== "visible")) {
      try {
        new Notification(n.title, { body: n.body, tag: n.tag });
      } catch {
        /* manche Browser erlauben Benachrichtigungen nur über einen Service Worker */
        void navigator.serviceWorker?.ready.then((r) => r.showNotification(n.title, { body: n.body, tag: n.tag }));
      }
    }
  }, [live, issues]);

  if (!issues.length) return null;
  return (
    <div
      className="pointer-events-auto absolute left-1/2 top-3 z-40 flex max-w-[90%] -translate-x-1/2 flex-col items-center gap-1"
      role="status"
      aria-live="polite"
      data-testid="connection-badge"
      data-issues={issues.map((i) => i.id).join(",")}
      onClick={(e) => e.stopPropagation()}
    >
      {issues.map((i) => (
        <p
          key={i.id}
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold shadow-lg backdrop-blur ${
            i.level === "fehler" ? "bg-red-600/85 text-white" : "bg-amber-400/90 text-black"
          }`}
        >
          <span aria-hidden>⚠</span>
          <span>
            {i.text}
            {i.id === "spotify" && spotify.kind === "error" ? ` – ${spotify.message}` : ""}
            {retryText(i.retryAt, now)
              ? ` · ${retryText(i.retryAt, now)}`
              : i.level === "fehler"
                ? " · versuche es weiter …"
                : ""}
          </span>
          {i.id === "bridge" && (
            <button
              type="button"
              className="rounded-full bg-black/25 px-2 py-0.5 text-xs font-bold hover:bg-black/40"
              onClick={reconnectBridge}
              data-testid="bridge-reconnect"
            >
              Jetzt verbinden
            </button>
          )}
        </p>
      ))}
    </div>
  );
}
