import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyFavorites, type Favorites } from "@/lib/favorites";
import { favoritesStore, localFavoriteEvents } from "@/lib/favorites-store";

const KEY = "ss_favoriten";
const mira = { id: "1gR0gsQYfi6joyO1dlp76N", name: "Mira Sol" };
const konzert = { artistName: "Mira Sol", date: "2099-05-01", venue: "Gasometer", city: "Wien" };
const favs = (f: Partial<Favorites>): Favorites => ({ ...emptyFavorites(), ...f });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const speicher = new Map<string, string>();
const abfrage = vi.fn<typeof fetch>();
const s = () => favoritesStore.getState();
const gespeichert = () => JSON.parse(speicher.get(KEY) ?? "null") as Favorites | null;

beforeEach(() => {
  speicher.clear();
  abfrage.mockReset();
  vi.stubGlobal("fetch", abfrage);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => speicher.get(k) ?? null,
    setItem: (k: string, v: string) => void speicher.set(k, v),
  });
  favoritesStore.setState(favoritesStore.getInitialState(), true);
});
afterEach(() => vi.unstubAllGlobals());

describe("Favoriten im Browser: laden", () => {
  it("zeigt sofort die gemerkte Kopie, danach den Stand vom Konto – und merkt sich diesen", async () => {
    speicher.set(KEY, JSON.stringify(favs({ genres: ["indie"] })));
    let antworte!: (r: Response) => void;
    abfrage.mockReturnValue(new Promise((r) => (antworte = r)));
    const fertig = s().load();
    expect(s()).toMatchObject({ status: "laedt", fav: { genres: ["indie"] } });
    antworte(json({ favorites: favs({ artists: [mira] }), calendarToken: "abo" }));
    await fertig;
    expect(s()).toMatchObject({ status: "ok", error: null, calendarToken: "abo", area: null });
    expect(s().fav).toEqual(favs({ artists: [mira] }));
    expect(gespeichert()).toEqual(favs({ artists: [mira] }));
  });

  it("abgemeldet und Fehler: die gemerkte Kopie bleibt stehen", async () => {
    speicher.set(KEY, JSON.stringify(favs({ events: [konzert] })));
    abfrage.mockResolvedValueOnce(json({ error: "nein" }, 401));
    await s().load();
    expect(s().status).toBe("abgemeldet");
    abfrage.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await s().load();
    expect(s().status).toBe("fehler");
    expect(s().error).toBeTruthy();
    expect(s().error).not.toContain("Failed to fetch");
    expect(s().fav.events).toEqual([konzert]);
    expect(localFavoriteEvents()).toEqual([konzert]);
  });

  it("kaputte Kopie im Browser zählt als leer; ohne Netz genügt loadLocal", () => {
    speicher.set(KEY, "{kaputt");
    expect(localFavoriteEvents()).toEqual([]);
    speicher.set(KEY, JSON.stringify(favs({ genres: ["jazz"] })));
    s().loadLocal();
    expect(s().fav.genres).toEqual(["jazz"]);
    expect(abfrage).not.toHaveBeenCalled();
  });
});

describe("Favoriten im Browser: ändern", () => {
  it("sofort sichtbar, danach gilt der Stand vom Server", async () => {
    let antworte!: (r: Response) => void;
    abfrage.mockReturnValue(new Promise((r) => (antworte = r)));
    const fertig = s().change({ kind: "genre", item: "indie", on: true });
    expect(s().fav.genres).toEqual(["indie"]);
    antworte(json({ favorites: favs({ genres: ["indie", "jazz"] }) }));
    expect(await fertig).toBe(true);
    expect(s().fav.genres).toEqual(["indie", "jazz"]);
    expect(gespeichert()?.genres).toEqual(["indie", "jazz"]);
    const [url, init] = abfrage.mock.calls[0]!;
    expect([url, init?.method]).toEqual(["/api/prefs", "PUT"]);
    expect(JSON.parse(init?.body as string)).toEqual({ favorite: { kind: "genre", item: "indie", on: true } });
  });

  it("scheitert das Speichern, gilt wieder der vorige Stand – mit dem Grund", async () => {
    favoritesStore.setState({ fav: favs({ artists: [mira] }) });
    abfrage.mockResolvedValue(json({ error: "Speicher voll" }, 500));
    expect(await s().change({ kind: "artist", item: mira, on: false })).toBe(false);
    expect(s().fav.artists).toEqual([mira]);
    expect(s().error).toBe("Nicht gespeichert: Speicher voll");
    expect(gespeichert()).toBeNull();
  });

  it("volle Sammlung: Meldung ohne Abfrage", async () => {
    const genres = Array.from({ length: 30 }, (_, i) => `genre ${i}`);
    favoritesStore.setState({ fav: favs({ genres }) });
    expect(await s().change({ kind: "genre", item: "noch eins", on: true })).toBe(false);
    expect(s().error).toContain("Höchstens 30 Genres");
    expect(s().fav.genres).toEqual(genres);
    expect(abfrage).not.toHaveBeenCalled();
  });

  it("Kalender-Abo: einschalten, ausschalten, Fehler lässt den Link stehen", async () => {
    abfrage.mockResolvedValueOnce(json({ calendarToken: "abo" }));
    await s().setFeed("an");
    expect(s().calendarToken).toBe("abo");
    abfrage.mockResolvedValueOnce(json({ error: "gerade nicht" }, 503));
    await s().setFeed("neu");
    expect(s()).toMatchObject({ calendarToken: "abo", error: "Kalender-Abo: gerade nicht" });
    abfrage.mockResolvedValueOnce(json({ calendarToken: null }));
    await s().setFeed("aus");
    expect(s()).toMatchObject({ calendarToken: null, error: null });
  });
});
