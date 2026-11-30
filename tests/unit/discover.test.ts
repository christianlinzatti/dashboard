import { describe, expect, it, vi } from "vitest";
import { discoverByGenre } from "@/lib/concerts/discover";
import { memoryCache } from "@/lib/lyrics/cache";

const ev = (name: string, date: string, attractions: string[], extra: Record<string, unknown> = {}) => ({
  name,
  url: "https://tm.example/e",
  dates: { start: { localDate: date, localTime: "20:00:00" }, ...extra },
  _embedded: {
    venues: [{ name: "Arena", city: { name: "Wien" }, location: { latitude: "48.2", longitude: "16.4" } }],
    attractions: attractions.map((n) => ({ name: n })),
  },
});
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("Entdecken nach Genre (Ticketmaster, Format laut Discovery-API)", () => {
  const area = { lat: 48.21, lon: 16.37, radiusKm: 200 };
  it("Konzerte zum Genre im Umkreis, ohne bekannte Künstler und Abgesagtes, je Künstler einmal", async () => {
    const http = vi.fn(async (url: string) =>
      ok({
        _embedded: {
          events: url.includes("classificationName=indie")
            ? [
                ev("Wanda Live", "2099-01-01", ["Wanda"]),
                ev("Neu", "2099-01-02", ["Neue Band", "Vorband"]),
                ev("Neu 2", "2099-01-05", ["Neue Band"]),
                ev("Alt", "2020-01-01", ["Altband"]),
                ev("Abgesagt", "2099-01-03", ["Weg"], { status: { code: "cancelled" } }),
              ]
            : [ev("Neu", "2099-01-02", ["Neue Band"]), ev("Jazz", "2099-02-01", ["Jazztrio"])],
        },
      }),
    );
    const cache = memoryCache();
    const r = await discoverByGenre(["indie", "jazz"], area, [{ name: "wanda" }], {
      apiKey: "K",
      cache,
      today: "2026-11-30",
      http,
    });
    expect(r.groups.map((g) => [g.genre, g.concerts.map((c) => c.artistName)])).toEqual([
      ["indie", ["Neue Band"]],
      ["jazz", ["Jazztrio"]],
    ]);
    const c = r.groups[0]!.concerts[0]!;
    expect(c).toMatchObject({ date: "2099-01-02", time: "20:00", city: "Wien", lat: 48.2, lon: 16.4 });
    expect(c.distanceKm).toBeLessThan(5);
    const url = String(http.mock.calls[0]![0]);
    expect(url).toContain("latlong=48.2100%2C16.3700");
    expect(url).toContain("radius=200");
    expect(url).toContain("segmentName=Music");
    // zweiter Aufruf aus dem Cache
    await discoverByGenre(["indie", "jazz"], area, [], { apiKey: "K", cache, today: "2026-11-30", http });
    expect(http).toHaveBeenCalledTimes(2);
  });
  it("Ausfall eines Genres wird gemeldet, die anderen kommen trotzdem", async () => {
    const http = vi.fn(async (url: string) =>
      url.includes("classificationName=rock")
        ? new Response("", { status: 500 })
        : ok({ _embedded: { events: [ev("x", "2099-01-01", ["Band"])] } }),
    );
    const r = await discoverByGenre(["rock", "pop"], area, [], { apiKey: "K", cache: memoryCache(), today: "2026-11-30", http });
    expect(r.failed).toEqual(["rock"]);
    expect(r.groups.map((g) => g.genre)).toEqual(["pop"]);
  });
});
