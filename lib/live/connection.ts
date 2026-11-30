import type { BridgeStatus } from "@/lib/bridge/client";

/**
 * Verbindungsprobleme auf einen Blick – rein und testbar. Daraus entstehen der Hinweis auf dem Bildschirm, der
 * Seitentitel und das Symbol im Browser-Tab (sichtbar, auch wenn das Dashboard im Hintergrund-Tab läuft) und eine
 * Benachrichtigung, wenn ein Problem länger anhält.
 */
export type ConnIssue = {
  id: "netz" | "server" | "spotify" | "bridge";
  level: "fehler" | "warnung";
  /** kurz, für Titel und Hinweis */
  text: string;
  /** nächster automatischer Versuch (ms, Date.now()-Basis) */
  retryAt?: number | null;
};

export type ConnInput = {
  /** navigator.onLine */
  online: boolean;
  /** Spotify-Abfrage: Fehlermeldung, wenn die letzte Abfrage scheiterte */
  spotifyError?: string | null;
  /** der eigene Server antwortet nicht (Netzfehler beim Abfragen) */
  serverDown?: boolean;
  bridge?: BridgeStatus;
};

/** Ab wann eine getrennte Bridge auffällt (kurze Aussetzer beim Neustart der Bridge nicht melden) */
export const BRIDGE_GRACE_MS = 8000;

export function connectionIssues(i: ConnInput, now = Date.now()): ConnIssue[] {
  const out: ConnIssue[] = [];
  if (!i.online) out.push({ id: "netz", level: "fehler", text: "Kein Netz" });
  else if (i.serverDown) out.push({ id: "server", level: "fehler", text: "Server nicht erreichbar" });
  else if (i.spotifyError) out.push({ id: "spotify", level: "warnung", text: "Spotify gestört" });
  const b = i.bridge;
  // nur wenn es hier eine Bridge gibt (schon einmal verbunden) und sie nicht nur kurz weg ist
  if (b?.everConnected && b.state !== "verbunden" && b.state !== "aus" && now - b.since >= BRIDGE_GRACE_MS)
    out.push({ id: "bridge", level: "warnung", text: "Lampen-Bridge getrennt", retryAt: b.retryAt });
  return out;
}

/** „in 8 s“ bzw. „jetzt“ */
export function retryText(retryAt: number | null | undefined, now = Date.now()): string | null {
  if (!retryAt) return null;
  const s = Math.ceil((retryAt - now) / 1000);
  return s <= 0 ? "verbinde …" : `neuer Versuch in ${s} s`;
}

const APP = "Sonic Stage";

/** Seitentitel: Song (▶ spielt, ❚❚ pausiert) – bei Problemen ⚠ und das wichtigste davon zuerst */
export function pageTitle(
  issues: readonly ConnIssue[],
  song?: { title: string; artist: string; playing: boolean } | null,
): string {
  const base = song ? `${song.playing ? "▶" : "❚❚"} ${song.title} – ${song.artist} · ${APP}` : APP;
  const top = issues.find((x) => x.level === "fehler") ?? issues[0];
  return top ? `⚠ ${top.text} · ${base}` : base;
}

/** Tab-Symbol: Note in der Akzentfarbe, bei Problemen mit rotem bzw. gelbem Punkt */
export function faviconHref(level: ConnIssue["level"] | null): string {
  const dot =
    level === null
      ? ""
      : `<circle cx="25" cy="7" r="6.5" fill="${level === "fehler" ? "#ef4444" : "#f59e0b"}" stroke="#05030a" stroke-width="2"/>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
    `<rect width="32" height="32" rx="7" fill="#1a0b2e"/>` +
    `<path d="M13 22.5V8.5l10-2.5v13.5" fill="none" stroke="#ff4fd8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="10.5" cy="22.5" r="3.3" fill="#ff4fd8"/><circle cx="20.5" cy="19.5" r="3.3" fill="#ff4fd8"/>` +
    dot +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** So lange muss ein Problem anhalten, bevor eine Benachrichtigung kommt */
export const NOTIFY_AFTER_MS = 30_000;

export type Notice = { title: string; body: string; tag: string };

/**
 * Benachrichtigungen: erst wenn ein Problem `NOTIFY_AFTER_MS` anhält und die Seite nicht sichtbar ist (sonst sieht
 * man den Hinweis ohnehin), je Problem nur einmal; „wieder verbunden“ nur nach einer Problem-Benachrichtigung.
 */
export function createConnectionNotifier(delayMs = NOTIFY_AFTER_MS) {
  const since = new Map<ConnIssue["id"], number>();
  const notified = new Set<ConnIssue["id"]>();
  return function update(issues: readonly ConnIssue[], hidden: boolean, now = Date.now()): Notice[] {
    const out: Notice[] = [];
    const ids = new Set(issues.map((i) => i.id));
    for (const id of [...since.keys()]) {
      if (ids.has(id)) continue;
      since.delete(id);
      if (notified.delete(id))
        out.push({
          title: APP,
          body: id === "bridge" ? "Lampen-Bridge wieder verbunden" : "Verbindung wieder da",
          tag: `ss-${id}`,
        });
    }
    for (const i of issues) {
      if (!since.has(i.id)) since.set(i.id, now);
      if (notified.has(i.id) || !hidden || now - since.get(i.id)! < delayMs) continue;
      notified.add(i.id);
      out.push({ title: `${APP}: ${i.text}`, body: NOTICE_BODY[i.id], tag: `ss-${i.id}` });
    }
    return out;
  };
}

const NOTICE_BODY: Record<ConnIssue["id"], string> = {
  netz: "Das Gerät hat keine Netzverbindung. Das Dashboard versucht es automatisch weiter.",
  server: "Der Server antwortet nicht. Das Dashboard versucht es automatisch weiter.",
  spotify: "Spotify antwortet gerade nicht richtig. Das Dashboard fragt weiter nach.",
  bridge: "Die Pi-Bridge für die Lampen ist nicht erreichbar. Sie wird automatisch neu verbunden.",
};
