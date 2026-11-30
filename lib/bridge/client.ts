import type { LightFrame } from "@/lib/stage/lights";

export type BridgeState = "aus" | "verbindet" | "verbunden" | "getrennt";

/** Was die Oberfläche über die Verbindung wissen muss (Anzeige „neuer Versuch in 8 s“, „Jetzt verbinden“) */
export type BridgeStatus = {
  state: BridgeState;
  /** Fehlversuche seit der letzten bestehenden Verbindung */
  attempt: number;
  /** wann der nächste Versuch startet (ms, Date.now()-Basis) – nur im Zustand „getrennt“ */
  retryAt: number | null;
  /** in dieser Sitzung schon einmal verbunden (sonst gibt es vermutlich gar keine Bridge, z. B. am Laptop) */
  everConnected: boolean;
  /** seit wann die Verbindung steht bzw. weg ist */
  since: number;
};

export const initialBridgeStatus: BridgeStatus = { state: "aus", attempt: 0, retryAt: null, everConnected: false, since: 0 };

type WsLike = {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
};

export type BridgeClientOptions = {
  url: string;
  /** für Tests ersetzbar */
  createSocket?: (url: string) => WsLike;
  minIntervalMs?: number;
  onState?: (s: BridgeState) => void;
  /** ausführlicher Zustand (Anzeige) */
  onStatus?: (s: BridgeStatus) => void;
  /** für Tests ersetzbar: Zufall für die Streuung der Wartezeit, Uhr */
  random?: () => number;
  now?: () => number;
};

const OPEN = 1;
export const BACKOFF_MS = [2000, 5000, 10_000, 30_000, 60_000];

/**
 * Wartezeit vor dem n-ten Neuversuch: wachsender Abstand, um bis zu 20 % verkürzt gestreut (startet die Bridge neu,
 * versuchen es nicht alle Geräte im selben Moment).
 */
export const backoffMs = (attempt: number, random = Math.random) =>
  Math.round(BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]! * (0.8 + 0.2 * random()));

/** Lichtsignal fürs Senden; `chase` (Lauflicht) ist optional – ältere Bridges ignorieren es. */
export type SignalFrame = { signal: Omit<LightFrame["signal"], "chase"> & { chase?: number } };

/** Nachricht an die Pi-Bridge (Format: bridge/server.ts → lightMessage). */
export function lightMessage(f: SignalFrame, lamps: boolean) {
  const r = (v: number) => Math.round(v * 100) / 100;
  const chase = f.signal.chase ?? -1;
  return JSON.stringify({
    type: "light",
    lamps,
    signal: {
      base: f.signal.base,
      accent: f.signal.accent,
      brightness: r(f.signal.brightness),
      pulse: r(f.signal.pulse),
      // Lauflicht in Sechsteln (weniger Nachrichten, die Bridge schaltet ohnehin je Lampe)
      ...(chase >= 0 ? { chase: Math.floor(chase * 6) / 6 } : {}),
    },
  });
}

/**
 * Verbindung zur Pi-Bridge: sendet das Lichtsignal höchstens alle `minIntervalMs` und nur bei Änderung,
 * verbindet sich nach Abbrüchen mit wachsendem Abstand neu. Ohne Bridge (z. B. am Laptop) passiert nichts.
 */
export function createBridgeClient(opts: BridgeClientOptions) {
  const create = opts.createSocket ?? ((url: string) => new WebSocket(url) as unknown as WsLike);
  const minInterval = opts.minIntervalMs ?? 50;
  let ws: WsLike | null = null;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let lastSent = "";
  let lastSentAt = 0;
  let pending: string | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  /** gewünschter Bildschirm-Zustand – nach jedem (Neu-)Verbinden erneut gemeldet */
  let displayOn: boolean | null = null;
  const sendDisplay = () => {
    if (displayOn !== null && ws && ws.readyState === OPEN) ws.send(JSON.stringify({ type: "display", on: displayOn }));
  };

  const now = opts.now ?? Date.now;
  let status: BridgeStatus = { ...initialBridgeStatus };
  const setState = (s: BridgeState, retryAt: number | null = null) => {
    const changed = s !== status.state;
    status = {
      state: s,
      attempt,
      retryAt,
      everConnected: status.everConnected || s === "verbunden",
      since: changed ? now() : status.since,
    };
    if (changed) opts.onState?.(s);
    opts.onStatus?.(status);
  };

  const connect = () => {
    if (stopped) return;
    clearTimeout(timer);
    setState("verbindet");
    const sock = create(opts.url);
    ws = sock;
    sock.onopen = () => {
      if (ws !== sock) return;
      attempt = 0;
      lastSent = "";
      setState("verbunden");
      sendDisplay();
    };
    sock.onerror = () => sock.close();
    sock.onclose = () => {
      if (ws !== sock) return; // veraltete Verbindung (nach „Jetzt verbinden“ ersetzt)
      ws = null;
      if (stopped) return;
      const wait = backoffMs(attempt++, opts.random);
      setState("getrennt", now() + wait);
      timer = setTimeout(connect, wait);
    };
  };

  const flush = () => {
    flushTimer = undefined;
    if (!pending || !ws || ws.readyState !== OPEN) return;
    if (pending !== lastSent) {
      ws.send(pending);
      lastSent = pending;
      lastSentAt = Date.now();
    }
    pending = null;
  };

  return {
    start() {
      stopped = false;
      connect();
    },
    /** Lebenszeichen für den Watchdog der Bridge (nur bei offener Verbindung). */
    heartbeat(frameAgeMs: number, visible: boolean) {
      if (ws && ws.readyState === OPEN)
        ws.send(JSON.stringify({ type: "heartbeat", frameAgeMs: Math.round(frameAgeMs), visible }));
    },
    /** Bildschirm ein/aus (Ruhezeit) – die Bridge schaltet per HDMI, wenn sie dafür eingerichtet ist */
    display(on: boolean) {
      if (displayOn === on) return;
      displayOn = on;
      sendDisplay();
    },
    /** Neues Lichtsignal (pro Frame aufrufbar – wird gedrosselt). */
    update(f: SignalFrame, lamps: boolean, now = Date.now()) {
      pending = lightMessage(f, lamps);
      const wait = minInterval - (now - lastSentAt);
      if (wait <= 0) flush();
      else flushTimer ??= setTimeout(flush, wait);
    },
    /**
     * Sofort neu verbinden (Netz wieder da, Seite wieder sichtbar, „Jetzt verbinden“ angetippt) – nur wenn gerade
     * keine Verbindung steht oder aufgebaut wird.
     */
    reconnectNow() {
      if (stopped || status.state === "verbunden" || status.state === "verbindet") return;
      connect();
    },
    status: () => status,
    stop() {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(flushTimer);
      ws?.close();
      ws = null;
      setState("aus");
    },
  };
}
