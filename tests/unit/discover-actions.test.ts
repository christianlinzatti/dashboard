import { beforeEach, describe, expect, it, vi } from "vitest";
import { followDiscovered, hideDiscovered, queueDiscovered } from "@/lib/discover/actions";
import { recapStore } from "@/lib/show/recap";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";

const justice = { name: "Justice", spotifyId: "1gR0gsQYfi6joyO1dlp76N" };
const cassius = { name: "Cassius" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const song: SongStatic = { ...neonlicht, discover: [justice, cassius] };
const abfrage = vi.fn<typeof fetch>();
const gesendet = () => abfrage.mock.calls.map(([url, init]) => [url, JSON.parse(init?.body as string) as unknown]);
const karte = () => songContext.getState().song?.discover?.map((a) => a.name);
const entdeckt = () => recapStore.getState().log[0]?.discovered;

beforeEach(() => {
  abfrage.mockReset().mockImplementation(async () => json({}));
  songContext.setState({ song });
  recapStore.setState({
    log: [{ trackKey: song.trackKey, title: song.track.title, artist: "Mira Sol", at: 1, durationMs: 200_000 }],
  });
});

describe("Karte „Neu für dich“: Aktionen", () => {
  it("folgen: bei Spotify, im Konto und im Rückblick – jeder Künstler nur einmal", async () => {
    expect(await followDiscovered(justice, true, abfrage)).toEqual({ ok: true });
    expect(gesendet()).toEqual([
      ["/api/follow", { artistId: justice.spotifyId, follow: true }],
      ["/api/neu-fuer-dich", { action: "gefolgt", ...justice }],
    ]);
    await followDiscovered(justice, true, abfrage);
    expect(entdeckt()).toEqual(["Justice"]);
  });

  it("entfolgen vermerkt nichts; ohne Spotify-ID gibt es keine Abfrage", async () => {
    expect(await followDiscovered(justice, false, abfrage)).toEqual({ ok: true });
    expect(abfrage).toHaveBeenCalledTimes(1);
    expect(entdeckt()).toBeUndefined();
    expect((await followDiscovered(cassius, true, abfrage)).ok).toBe(false);
    expect((await queueDiscovered(cassius, abfrage)).ok).toBe(false);
    expect(abfrage).toHaveBeenCalledTimes(1);
  });

  it("folgen scheitert: Grund weitergeben, nichts vermerken", async () => {
    abfrage.mockResolvedValue(json({ error: "Bitte neu anmelden" }, 403));
    expect(await followDiscovered(justice, true, abfrage)).toEqual({ ok: false, error: "Bitte neu anmelden" });
    expect(abfrage).toHaveBeenCalledTimes(1);
    expect(entdeckt()).toBeUndefined();
  });

  it("anhören: nennt den Song; ohne Netz eine verständliche Meldung", async () => {
    abfrage.mockResolvedValueOnce(json({ title: "Genesis" }));
    expect(await queueDiscovered(justice, abfrage)).toEqual({ ok: true, title: "Genesis" });
    expect(entdeckt()).toEqual(["Justice"]);
    abfrage.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await queueDiscovered(justice, abfrage)).toEqual({ ok: false, error: "Server nicht erreichbar." });
  });

  it("kein Interesse: sofort von der Karte, bei einem Fehler zurück", async () => {
    const weg = hideDiscovered(justice, abfrage);
    expect(karte()).toEqual(["Cassius"]);
    expect(await weg).toEqual({ ok: true });
    expect(karte()).toEqual(["Cassius"]);
    songContext.setState({ song });
    abfrage.mockResolvedValue(json({}, 500));
    expect(await hideDiscovered(justice, abfrage)).toEqual({ ok: false, error: "Fehler 500" });
    expect(karte()).toEqual(["Justice", "Cassius"]);
  });

  it("läuft inzwischen ein anderer Song, bleibt dessen Karte unberührt", async () => {
    abfrage.mockImplementation(async () => {
      songContext.setState({ song: { ...song, trackKey: "anderer", discover: [cassius] } });
      return json({}, 500);
    });
    await hideDiscovered(justice, abfrage);
    expect(karte()).toEqual(["Cassius"]);
  });
});
