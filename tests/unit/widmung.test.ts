import { describe, expect, it } from "vitest";
import { fixtures } from "@/lib/song-context/fixtures";
import { signTexts } from "@/lib/stage/fan-signs";
import { firstName, forcedWidmung, widmungFor, widmungLine, widmungSign } from "@/lib/show/widmung";

const lead = { spotifyId: "a1", name: "Mira Sol" } as const;
const song = (trackPlays?: number, artistPlays?: number) => {
  const artists: Record<string, { plays?: number }> = {};
  if (artistPlays !== undefined) artists.a1 = { plays: artistPlays };
  return { artists: [lead as never], user: { ...(trackPlays !== undefined && { trackPlays }), artists } };
};

describe("Widmung bei persönlichen Meilensteinen", () => {
  it("das (Zahl + 1). Abspielen zählt – Song vor Künstler, ohne Last.fm keine", () => {
    expect(widmungFor(song(99))).toEqual({ kind: "song", nth: 100 });
    expect(widmungFor(song(9))).toEqual({ kind: "song", nth: 10 });
    expect(widmungFor(song(100))).toBeNull();
    expect(widmungFor(song(36, 499))).toEqual({ kind: "kuenstler", nth: 500 });
    expect(widmungFor(song(24, 499))).toEqual({ kind: "song", nth: 25 });
    expect(widmungFor({ artists: [lead as never] })).toBeNull();
  });

  it("ohne Meilenstein: dein meistgehörter Song (nur Platz 1)", () => {
    const top = (topRank: number, trackPlays = 300) => ({ artists: [lead as never], user: { trackPlays, topRank, artists: {} } });
    expect(widmungFor(top(1))).toEqual({ kind: "top", nth: 1 });
    expect(widmungFor(top(2))).toBeNull();
    // ein Meilenstein geht vor
    expect(widmungFor(top(1, 499))).toEqual({ kind: "song", nth: 500 });
    expect(widmungLine({ kind: "top", nth: 1 }, "Neonlicht", "Mira Sol", "Alex")).toBe(
      "Der hier geht raus an Alex – dein meistgehörter Song überhaupt: „Neonlicht“!",
    );
    expect(widmungSign({ kind: "top", nth: 1 }, "Alex")).toBe("Für Alex ♥");
    expect(widmungSign({ kind: "top", nth: 1 })).toBe("Deine Nr. 1 ♥");
  });

  it("Demos ohne Meilenstein: Ansage und Schilder bleiben wie bisher", () => {
    for (const s of Object.values(fixtures)) expect(widmungFor(s)).toBeNull();
  });

  it("Vorname aus dem Spotify-Anzeigenamen, keine Konto-IDs", () => {
    expect(firstName("Alex Muster")).toBe("Alex");
    expect(firstName("jana.k")).toBe("Jana");
    expect(firstName("Zoë")).toBe("Zoë");
    expect(firstName("31abcxyz7q2")).toBeUndefined();
    expect(firstName("")).toBeUndefined();
    expect(firstName(undefined)).toBeUndefined();
  });

  it("Ansage und Schild mit und ohne Namen", () => {
    expect(widmungLine({ kind: "song", nth: 100 }, "Neonlicht (Radio Edit)", "Mira Sol", "Alex")).toBe(
      "Der hier geht raus an Alex – zum 100. Mal „Neonlicht“!",
    );
    expect(widmungLine({ kind: "song", nth: 25 }, "Neonlicht", "Mira Sol")).toBe(
      "Der hier geht raus an dich da draußen – zum 25. Mal „Neonlicht“!",
    );
    expect(widmungLine({ kind: "kuenstler", nth: 10_000 }, "Neonlicht", "Mira Sol", "Alex")).toBe(
      "Alex, das ist dein 10.000. Song von Mira Sol – „Neonlicht“ ist für dich!",
    );
    expect(widmungSign({ kind: "song", nth: 100 }, "Alex")).toBe("Für Alex ♥");
    expect(widmungSign({ kind: "song", nth: 100 })).toBe("100. Mal ♥");
  });

  it("das Widmungs-Schild steht vorn, sonst bleiben die Schilder gleich", () => {
    const s = fixtures.neonlicht!;
    const plain = signTexts(s);
    const withSign = signTexts(s, "Für Alex ♥");
    expect(withSign[0]).toBe("Für Alex ♥");
    expect(withSign.slice(1)).toEqual(plain.slice(0, withSign.length - 1));
  });

  it("per Adresse erzwingbar", () => {
    expect(forcedWidmung("?widmung=song")).toEqual({ kind: "song", nth: 100 });
    expect(forcedWidmung("?widmung=kuenstler")).toEqual({ kind: "kuenstler", nth: 500 });
    expect(forcedWidmung("?widmung=top")).toEqual({ kind: "top", nth: 1 });
    expect(forcedWidmung("?widmung=x")).toBeNull();
  });
});
