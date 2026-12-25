import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { FRIST_MS, FRIST_SCHLEIFE_MS, holen, mitFrist } from "@/lib/net/holen";
import { fetchValidated } from "@/lib/net/validated";
import { SPOTIFY_TIMEOUT_MS } from "@/lib/spotify/api";

/** Netz, das nie antwortet – nur der Abbruch beendet die Anfrage (wie `fetch` nach einem WLAN-Abriss) */
const stummesNetz = () =>
  vi.fn(
    (_url: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason as Error))),
  );

describe("Abfragen mit Frist", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("gibt nach der Frist auf statt ewig zu warten", async () => {
    vi.stubGlobal("fetch", stummesNetz());
    const ende = holen("/api/now-playing", { fristMs: 30_000 }).catch((e: Error) => e.name);
    await vi.advanceTimersByTimeAsync(29_000);
    expect(await Promise.race([ende, Promise.resolve("wartet")])).toBe("wartet");
    await vi.advanceTimersByTimeAsync(1_100);
    expect(await ende).toBe("TimeoutError");
  });

  it("bricht der Aufrufer ab, ist es ein Abbruch und kein Netzfehler", async () => {
    const netz = stummesNetz();
    const ctrl = new AbortController();
    const ende = fetchValidated("/x", z.object({}), {
      source: "t",
      init: { signal: mitFrist(ctrl.signal) },
      fetch: netz as never,
    });
    ctrl.abort();
    expect(await ende).toMatchObject({ ok: false, kind: "abgebrochen" });
    // schon vorher abgebrochen: gleich weitergeben
    expect(mitFrist(ctrl.signal).aborted).toBe(true);
  });

  it("reißt die Verbindung beim Lesen der Antwort ab, meldet die Prüfung einen Netzfehler", async () => {
    const res = { ok: true, status: 200, json: () => Promise.reject(new DOMException("zu spät", "TimeoutError")) };
    expect(await fetchValidated("/x", z.object({}), { source: "t", fetch: (async () => res) as never })).toMatchObject({
      kind: "netz",
      detail: "Zeitüberschreitung",
    });
  });

  it("reicht Methode, Körper und Kopfzeilen durch, aber nicht die eigene Angabe", async () => {
    const f = vi.fn<(u: unknown, i: RequestInit) => Promise<Response>>(async () => new Response("{}"));
    vi.stubGlobal("fetch", f);
    await holen("/api/log", { method: "POST", body: "x", headers: { a: "b" }, fristMs: 5 });
    expect(f.mock.calls[0]![1]).toMatchObject({ method: "POST", body: "x", headers: { a: "b" } });
    expect(f.mock.calls[0]![1]).not.toHaveProperty("fristMs");
  });

  it("die Fristen sind länger als der Server im schlimmsten Fall braucht", () => {
    // sonst ginge beim Erneuern der Anmeldung das neue Cookie verloren: Token holen, abfragen
    expect(FRIST_SCHLEIFE_MS).toBeGreaterThan(2 * SPOTIFY_TIMEOUT_MS);
    const routen = execFileSync("git", ["ls-files", "app/api"], { encoding: "utf8" }).split("\n").filter(Boolean);
    const laengste = Math.max(...routen.map((f) => Number(/maxDuration = (\d+)/.exec(readFileSync(f, "utf8"))?.[1] ?? 0)));
    expect(laengste).toBeGreaterThan(0);
    expect(FRIST_MS).toBeGreaterThan(laengste * 1000);
  });

  it("in components/ fragt niemand am Zeitlimit vorbei ab", () => {
    const dateien = execFileSync("git", ["ls-files", "components"], { encoding: "utf8" }).split("\n").filter(Boolean);
    const ohneFrist = dateien.filter((f) => /\.tsx?$/.test(f) && /(?<![\w.])fetch\(/.test(readFileSync(f, "utf8")));
    expect(ohneFrist, "holen() aus lib/net/holen.ts statt fetch() nehmen").toEqual([]);
  });
});
