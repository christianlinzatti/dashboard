/** So lange bleibt ein Live-Strom offen (unter Vercels maxDuration von 60 s); danach verbindet der Browser neu */
export const STREAM_MS = 50_000;
/** so oft schaut der Server nach Änderungen (ein Redis-Lesezugriff je Abfrage) */
export const STREAM_TICK_MS = 1000;
/** Lebenszeichen der Fernbedienung (hält den schnellen Befehlsabruf des Kiosks an) */
export const ALIVE_EVERY_MS = 30_000;
/** Kommentarzeile gegen Zeitüberschreitungen von Proxys */
const PING_EVERY_MS = 15_000;

/**
 * Ereignisse eines Live-Stroms (Server-Sent Events) als Text: zuerst `retry`, dann `stand` bei jeder Änderung, ab und
 * zu ein Kommentar als Lebenszeichen, am Ende `ende` (der Browser verbindet sich neu). Rein bis auf `read`/`alive`
 * und die Uhr – testbar ohne Server.
 */
export async function* streamFrames(opts: {
  read: () => Promise<unknown>;
  alive?: () => Promise<unknown>;
  signal?: AbortSignal;
  durationMs?: number;
  tickMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}): AsyncGenerator<string, void, undefined> {
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const start = now();
  const end = start + (opts.durationMs ?? STREAM_MS);
  let last = "";
  let lastPing = start;
  let lastAlive = -Infinity;
  yield "retry: 1000\n\n";
  while (!opts.signal?.aborted && now() < end) {
    if (opts.alive && now() - lastAlive >= ALIVE_EVERY_MS) {
      lastAlive = now();
      await opts.alive().catch(() => undefined);
    }
    const data = JSON.stringify(await opts.read().catch(() => null));
    if (data !== "null" && data !== last) {
      last = data;
      lastPing = now();
      yield `event: stand\ndata: ${data}\n\n`;
    } else if (now() - lastPing >= PING_EVERY_MS) {
      lastPing = now();
      yield ": ping\n\n";
    }
    await sleep(opts.tickMs ?? STREAM_TICK_MS);
  }
  if (!opts.signal?.aborted) yield "event: ende\ndata: {}\n\n";
}
