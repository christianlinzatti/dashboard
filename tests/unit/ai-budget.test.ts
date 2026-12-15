import { describe, expect, it, vi } from "vitest";
import { memoryCache, upstashCache, type Cache } from "@/lib/lyrics/cache";
import { AI_DAILY_LIMIT, aiBudgetKey, takeAiBudget } from "@/lib/show/ai-budget";
import { createShowService } from "@/lib/show/service";
import { createLyricsTranslator } from "@/lib/lyrics/translate";
import { foundKey } from "@/lib/lyrics/service";

const DAY = Date.UTC(2026, 11, 15, 12);

describe("KI-Tagesbudget", () => {
  it("zählt je UTC-Tag bis zum Limit, am nächsten Tag geht es wieder", async () => {
    const cache = memoryCache();
    for (let i = 0; i < 3; i++) expect(await takeAiBudget(cache, DAY, 3)).toBe(true);
    expect(await takeAiBudget(cache, DAY, 3)).toBe(false);
    expect(await takeAiBudget(cache, DAY + 86_400_000, 3)).toBe(true);
    expect(aiBudgetKey(DAY)).toBe("ki-budget:v1:2026-12-15");
  });

  it("Cache ohne Zähler: zählt über get/set; Cache antwortet nicht: Aufruf geht durch", async () => {
    const store = new Map<string, unknown>();
    const plain: Cache = {
      get: async <T>(k: string) => (store.get(k) as T) ?? null,
      set: async (k, v) => void store.set(k, v),
    };
    expect(await takeAiBudget(plain, DAY, 1)).toBe(true);
    expect(await takeAiBudget(plain, DAY, 1)).toBe(false);
    const down: Cache = { ...plain, incr: async () => null };
    expect(await takeAiBudget(down, DAY, 0)).toBe(true);
  });

  it("Upstash: INCR, beim ersten Aufruf des Tages EXPIRE", async () => {
    const calls: unknown[] = [];
    let n = 0;
    const f = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
      const args = JSON.parse(String(init!.body)) as unknown[];
      calls.push(args);
      return Response.json({ result: args[0] === "INCR" ? ++n : 1 });
    });
    const cache = upstashCache("https://redis.example", "t", f as unknown as typeof fetch);
    expect(await cache.incr!("k", 60)).toBe(1);
    expect(await cache.incr!("k", 60)).toBe(2);
    expect(calls).toEqual([
      ["INCR", "k"],
      ["EXPIRE", "k", 60],
      ["INCR", "k"],
    ]);
  });

  it("aufgebraucht: keine KI-Regie und keine Übersetzung, nichts davon gecacht", async () => {
    const cache = memoryCache();
    for (let i = 0; i < AI_DAILY_LIMIT; i++) await takeAiBudget(cache);
    const direct = vi.fn();
    const show = createShowService({
      cache,
      http: async () => new Response("{}", { status: 404 }),
      audioDbKey: "2",
      direct,
      model: "m",
    });
    const r = await show({ trackKey: "t1", title: "T", artists: ["A"], durationMs: 180_000 });
    expect(r).toMatchObject({ brief: null, source: { reason: "vorübergehend" } });
    expect(direct).not.toHaveBeenCalled();
    expect(await cache.get("show:brief:v2:m:t1")).toBeNull();

    const en = [
      "I love you and you are the one",
      "you are the one for me tonight",
      "I don't want to be alone",
      "hold me in your arms",
      "I love you",
      "you are the one for me tonight",
    ];
    const lines = en.map((text, i) => ({ startMs: i * 1000, endMs: i * 1000 + 900, text }));
    await cache.set(foundKey("t2"), { lyrics: { provider: "test", quality: "line", sections: [], lines } }, 60);
    const translate = vi.fn();
    const de = await createLyricsTranslator({ cache, translate, model: "m" })("t2");
    expect(de).toMatchObject({ status: "fehler", reason: "vorübergehend" });
    expect(translate).not.toHaveBeenCalled();
  });
});
