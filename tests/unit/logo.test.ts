import { describe, expect, it } from "vitest";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { logoParam, wandFrei, wandLogo, zeilen } from "@/lib/stage/logo";

type Status = NonNullable<SongStatic["status"]["info"]>["state"];
const song = (name: string, state?: Status, logo?: string) => {
  const s = fixtures.neonlicht!;
  return {
    artists: [{ ...s.artists[0]!, spotifyId: "a1", name }],
    status: state ? { info: { state } } : {},
    info: {
      artists: { a1: { name, summary: "", wikiUrl: "", lang: "de" as const, facts: [], ...(logo ? { logo } : {}) } },
      photos: [],
    },
  } satisfies Pick<SongStatic, "artists" | "info" | "status">;
};

describe("Künstlerlogo auf der LED-Wand", () => {
  it("echtes Logo geht vor", () => {
    expect(wandLogo(song("Coldplay", "ok", "https://r2.theaudiodb.com/l.png"))).toEqual({
      url: "https://r2.theaudiodb.com/l.png",
    });
  });

  it("ohne Logo der Name als Schriftzug – je Künstler immer in derselben Machart", () => {
    const a = wandLogo(song("Nina Chuba", "ok"));
    expect(a).toMatchObject({ name: "Nina Chuba" });
    expect(wandLogo(song("Nina Chuba", "missing"))).toEqual(a);
    const stile = new Set(
      ["Nina Chuba", "Apache 207", "Pizzera & Jaus", "Wanda", "Falco", "Kraftklub"].map((n) => {
        const l = wandLogo(song(n, "ok"));
        return l && "stil" in l ? l.stil : null;
      }),
    );
    expect(stile.size).toBeGreaterThan(1);
  });

  it("wartet auf die Band-Infos, damit der Schriftzug nicht gleich ersetzt wird", () => {
    expect(wandLogo(song("Nina Chuba"))).toBeNull();
    expect(wandLogo(song("Nina Chuba", "loading"))).toBeNull();
    expect(wandLogo(song("Nina Chuba", "error"))).toMatchObject({ name: "Nina Chuba" });
  });

  it("sehr lange Namen bekommen keinen Schriftzug, Demos bleiben ohne", () => {
    expect(wandLogo(song("Orchester der Vereinigten Bühnen Wien", "ok"))).toBeNull();
    for (const s of Object.values(fixtures)) expect(wandLogo(s)).toBeNull();
    expect(wandLogo(fixtures.neonlicht!, "kontur")).toEqual({ name: "Mira Sol", stil: "kontur" });
    expect(wandLogo(fixtures.neonlicht!, "bild")).toEqual({ url: "/demo/test-logo.svg" });
  });

  it("bricht lange Namen in zwei ähnlich lange Zeilen", () => {
    expect(zeilen("Wanda")).toEqual(["Wanda"]);
    expect(zeilen("Apache 207")).toEqual(["Apache 207"]);
    expect(zeilen("Seiler und Speer")).toEqual(["Seiler", "und Speer"]);
    expect(zeilen("Die Fantastischen Vier")).toEqual(["Die Fantastischen", "Vier"]);
    expect(zeilen("Donaudampfschifffahrt")).toHaveLength(1);
  });

  it("tritt zurück, solange Laser oder Tafel dort schreiben", () => {
    const aus = { on: false, figure: null, title: { text: "lead" as const, draw: 1, level: 1 } };
    expect(wandFrei({ on: true, figure: null, title: null }, null)).toBe(true);
    expect(wandFrei(aus, null)).toBe(true);
    expect(wandFrei({ ...aus, on: true }, null)).toBe(false);
    const tafel = { kind: "zeile" as const, text: "x", amount: 0.4, pulse: 0 };
    expect(wandFrei(aus, tafel)).toBe(false);
    expect(wandFrei(aus, { ...tafel, amount: 0 })).toBe(true);
  });

  it("?logo= erzwingt Bild oder Schriftzug", () => {
    expect(logoParam("?logo=1")).toBe("bild");
    expect(logoParam("?logo=schwung")).toBe("schwung");
    expect(logoParam("?logo=quatsch")).toBeUndefined();
    expect(logoParam("")).toBeUndefined();
  });
});
