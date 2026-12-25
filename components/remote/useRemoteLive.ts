"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Snapshot } from "@/lib/song-context/snapshot";
import type { RemoteRole } from "@/lib/remote/permissions";
import type { GastStufe } from "@/lib/remote/stufen";
import { fehlerText, statusText } from "@/lib/net/fehlertext";
import { FRIST_SCHLEIFE_MS, holen } from "@/lib/net/holen";

/** Teilansicht des Stands (Gäste bekommen nur Song und Bühne) */
export type RemoteSnapshot = Partial<Snapshot> &
  Pick<Snapshot, "trackKey" | "title" | "artists" | "isPlaying" | "positionMs" | "durationMs" | "updatedAt">;
export type Remotes = { konto: number; gast: number };
type Live = { snapshot: RemoteSnapshot | null; role: RemoteRole; stufe?: GastStufe; remotes: Remotes };

const GUEST_KEY = "ss_gast";
const DEVICE_KEY = "ss_geraet";
/** ohne Live-Strom (Proxy, alter Browser): so oft abfragen */
const POLL_MS = 4000;
/** Lebenszeichen beim Abfragen (der Live-Strom meldet sich selbst) */
const ALIVE_MS = 30_000;

const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* privater Modus: nur für diese Seite */
    }
  },
};

/**
 * Gäste-Link: `?gast=…` beim ersten Öffnen merken und aus der Adresszeile nehmen (so landet er nicht in Lesezeichen
 * oder Screenshots, und die installierte App startet ohne ihn); später aus dem Speicher.
 */
function guestToken(): string | null {
  const url = new URL(location.href);
  const fromUrl = url.searchParams.get("gast");
  if (fromUrl) {
    store.set(GUEST_KEY, fromUrl);
    url.searchParams.delete("gast");
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    return fromUrl;
  }
  return store.get(GUEST_KEY);
}

function deviceId() {
  let id = store.get(DEVICE_KEY);
  if (!id) {
    id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    store.set(DEVICE_KEY, id);
  }
  return id;
}

/**
 * Live-Stand des Bildschirms für die Fernbedienung: Server-Sent Events (/api/remote/stream), bei Problemen mit dem
 * Strom ersatzweise Abfragen alle 4 s. Liefert außerdem Gäste-Token und Geräte-ID für Befehle.
 */
export function useRemoteLive() {
  const [state, setState] = useState<"laden" | "login" | "bereit" | "fehler">("laden");
  const [fehler, setFehler] = useState("");
  const [live, setLive] = useState<Live | null>(null);
  const [transport, setTransport] = useState<"live" | "abfrage" | "getrennt">("getrennt");
  const auth = useRef<{ gast: string | null; device: string }>({ gast: null, device: "" });

  const qs = useCallback((extra: Record<string, string> = {}) => {
    const p = new URLSearchParams({ geraet: auth.current.device, ...extra });
    if (auth.current.gast) p.set("gast", auth.current.gast);
    return p.toString();
  }, []);

  const headers = useCallback((): Record<string, string> => (auth.current.gast ? { "x-ss-gast": auth.current.gast } : {}), []);

  const read = useCallback(
    async (alive = false) => {
      // nur vor dem ersten Stand: danach bleibt der letzte stehen (Anzeige „○ alle 4 s“ bzw. offline)
      const gescheitert = (text: string) => {
        setFehler(text);
        setState((s) => (s === "laden" ? "fehler" : s));
      };
      try {
        const r = await holen(`/api/remote?${qs(alive ? { alive: "1" } : {})}`, {
          cache: "no-store",
          fristMs: FRIST_SCHLEIFE_MS,
        });
        if (r.status === 401) {
          // abgelaufener oder zurückgesetzter Gäste-Link: vergessen
          if (auth.current.gast) store.set(GUEST_KEY, null);
          auth.current.gast = null;
          return setState("login");
        }
        if (!r.ok) return gescheitert(statusText(r.status));
        setLive((await r.json()) as Live);
        setState("bereit");
      } catch (e) {
        gescheitert(fehlerText(e)); // die Abfrage alle 4 s versucht es weiter
      }
    },
    [qs],
  );

  useEffect(() => {
    auth.current = { gast: guestToken(), device: deviceId() };
    let es: EventSource | null = null;
    let poll: ReturnType<typeof setInterval> | undefined;
    let lastAlive = 0;
    let fallback: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let everLive = false;

    const startPolling = () => {
      if (poll || stopped) return;
      setTransport("abfrage");
      poll = setInterval(() => {
        const alive = Date.now() - lastAlive >= ALIVE_MS;
        if (alive) lastAlive = Date.now();
        void read(alive);
      }, POLL_MS);
    };
    const stopPolling = () => {
      clearInterval(poll);
      poll = undefined;
    };

    const connect = () => {
      if (stopped || typeof EventSource === "undefined") return startPolling();
      es?.close();
      es = new EventSource(`/api/remote/stream?${qs()}`);
      es.addEventListener("stand", (e) => {
        everLive = true;
        clearTimeout(fallback);
        stopPolling();
        setTransport("live");
        setLive(JSON.parse((e as MessageEvent<string>).data) as Live);
        setState("bereit");
      });
      // Strom bricht ab (Netz, Ende nach 50 s): EventSource verbindet sich selbst neu; klappt das 8 s lang nicht,
      // ersatzweise abfragen (und weiter auf den Strom hoffen)
      es.onerror = () => {
        setTransport((t) => (t === "live" ? "getrennt" : t));
        clearTimeout(fallback);
        // kam nie ein Ereignis (Proxy blockiert den Strom): gleich abfragen; sonst kurz auf das Neuverbinden warten
        if (!everLive) startPolling();
        else fallback = setTimeout(startPolling, 8000);
      };
    };

    // erst nach dem Rendern lesen (nicht synchron im Effekt), dann den Live-Strom öffnen
    const first = setTimeout(
      () =>
        void read(true).then(() => {
          lastAlive = Date.now();
          connect();
        }),
      0,
    );
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void read();
      if (!es || es.readyState === EventSource.CLOSED) connect();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(first);
      es?.close();
      stopPolling();
      clearTimeout(fallback);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [qs, read]);

  /** Geräte-ID dieses Handys (für das eigene Handylicht im Publikum) */
  const device = useCallback(() => auth.current.device, []);

  return { state, fehler, live, transport, headers, refresh: read, device };
}
