import { beforeEach, describe, expect, it } from "vitest";
import { derive } from "@/lib/song-context/derive";
import { factAt } from "@/lib/info/display";
import { discoverCardAt } from "@/lib/discover/display";
import { fixtures } from "@/lib/song-context/fixtures";
import { tickerKinds } from "@/lib/info/ticker";
import {
  faktFuer,
  VORSCHAU_DEMO,
  VORSCHAU_MOMENTE,
  vorschauMomente,
  vorschauSong,
  vorschauStandSchema,
  vorschauStore,
} from "@/lib/vorschau";

const demo = fixtures[VORSCHAU_DEMO]!;
const song = (k: (typeof tickerKinds)[number]) => ({ ...demo, ...vorschauSong(demo, k) });

describe("Vorschau in den Einstellungen", () => {
  it("jede Stelle liegt im passenden Teil der Demo", () => {
    const mitte = (m: keyof typeof VORSCHAU_MOMENTE) => (VORSCHAU_MOMENTE[m].von + VORSCHAU_MOMENTE[m].bis) / 2;
    expect(derive(demo, mitte("strophe")).section).toBe("verse");
    expect(derive(demo, mitte("refrain")).section).toBe("chorus");
    expect(derive(demo, mitte("ende")).section).toBe("outro");
    for (const m of vorschauMomente) expect(VORSCHAU_MOMENTE[m].bis).toBeLessThan(demo.track.durationMs);
  });

  it("„Fakten“ zeigt die gewünschte Kategorie, ausgeschaltet keine", () => {
    const t = 25_000;
    const texte = tickerKinds.map((k) => factAt(song(k), derive(demo, t), t, tickerKinds));
    expect(new Set(texte).size).toBe(tickerKinds.length);
    expect(texte.every(Boolean)).toBe(true);
    expect(factAt(song("charts"), derive(demo, t), t, [])).toBeNull();
  });

  it("reihum nur eingeschaltete Kategorien, ab der gerade eingeschalteten", () => {
    const an = ["trivia", "samples", "charts"] as const;
    expect([0, 1, 2, 3].map((r) => faktFuer(an, "samples", r))).toEqual(["samples", "charts", "trivia", "samples"]);
    expect(faktFuer(an, "songwriting", 0)).toBe("trivia");
    expect(faktFuer([], undefined, 5)).toBe("trivia");
  });

  it("„Songende“ zeigt „Neu für dich“", () => {
    const t = VORSCHAU_MOMENTE.ende.von + 2000;
    expect(discoverCardAt(song("trivia"), derive(demo, t), t)).toHaveLength(3);
  });

  describe("Steuerung", () => {
    beforeEach(() => vorschauStore.setState({ an: false, moment: "refrain", fakt: undefined, nr: 0 }));
    it("springt nur bei offener Vorschau, auch noch mal zur selben Stelle", () => {
      const s = vorschauStore.getState();
      s.zeige("ende");
      expect(vorschauStore.getState()).toMatchObject({ moment: "refrain", nr: 0 });
      s.umschalten(true);
      s.zeige("fakten", "charts");
      s.zeige("fakten", "charts");
      expect(vorschauStore.getState()).toMatchObject({ moment: "fakten", fakt: "charts", nr: 2 });
    });
    it("Nachricht: nur bekannte Stellen", () => {
      const ok = { vorschau: "stand", moment: "ende", stil: "chibi", nr: 1 };
      expect(vorschauStandSchema.safeParse(ok).success).toBe(true);
      for (const m of vorschauMomente) expect(vorschauStandSchema.safeParse({ ...ok, moment: m }).success).toBe(true);
      expect(vorschauStandSchema.safeParse({ ...ok, moment: "x" }).success).toBe(false);
      expect(vorschauStandSchema.safeParse("bereit").success).toBe(false);
    });
  });
});
