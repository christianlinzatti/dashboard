import { describe, expect, it } from "vitest";
import { handleAlexa, type AlexaRequest } from "@/lib/alexa/handler";
import type { Folge } from "@/lib/gespraech/folge";
import { zeitText } from "@/lib/gespraech/folge";
import { folgeKey, gespraechSnapshot } from "@/lib/gespraech/snapshot";
import { forRole } from "@/lib/remote/permissions";
import { commandSchema, snapshotSchema, type Snapshot } from "@/lib/song-context/snapshot";

const MIN = 60_000;
const folge: Folge = {
  id: "f1",
  art: "podcast",
  titel: "Folge 42",
  sendung: "Hinter der Bühne",
  coverUrl: "",
  dauerMs: 60 * MIN,
  kapitel: [
    { ab: 0, titel: "Anfang" },
    { ab: 10 * MIN, titel: "Mitte" },
    { ab: 50 * MIN, titel: "Schluss" },
  ],
};
const stand = (positionMs: number, laeuft = true, f = folge) => gespraechSnapshot({ folge: f, laeuft, positionMs, am: 0 }, 0);

async function frage(name: string, snap: Snapshot, slots: Record<string, { name: string; value: string }> = {}) {
  const befehle: unknown[] = [];
  const req = {
    version: "1.0",
    request: {
      type: "IntentRequest",
      requestId: "r",
      timestamp: "2026-01-01T00:00:00Z",
      locale: "de-DE",
      intent: { name, slots },
    },
  } as unknown as AlexaRequest;
  const r = await handleAlexa(req, {
    getSnapshot: async () => snap,
    pushCommand: async (c) => befehle.push(c),
    now: () => snap.updatedAt,
  });
  return { text: JSON.stringify(r), befehle };
}

describe("Podcast als Stand", () => {
  it("passt ins Schema, auch bei langen Namen und ohne Kapitel; Gäste sehen ihn", () => {
    const s = stand(12 * MIN);
    expect(s).toMatchObject({ trackKey: folgeKey("f1"), title: "Folge 42", positionMs: 12 * MIN, isPlaying: true });
    expect(snapshotSchema.parse(s).gespraech?.kapitel).toHaveLength(3);
    const lang = { ...folge, id: "x".repeat(200), sendung: "s".repeat(300), titel: "t".repeat(300), kapitel: [], dauerMs: 0 };
    expect(snapshotSchema.safeParse(stand(0, true, lang)).success).toBe(true);
    expect(forRole(s, "gast")).toMatchObject({ gespraech: { art: "podcast" } });
  });
  it("springen geht auch in langen Hörbüchern", () => {
    expect(commandSchema.safeParse({ type: "springen", positionMs: 9 * 3600_000 }).success).toBe(true);
  });
  it("Zeiten mit und ohne Stunden", () => {
    expect([0, 65_000, 3723_000].map(zeitText)).toEqual(["0:00", "1:05", "1:02:03"]);
  });
});

describe("Alexa beim Podcast", () => {
  it("nennt Folge, Sendung, Kapitel und Rest", async () => {
    expect((await frage("WelcherSongIntent", stand(12 * MIN))).text).toContain(
      "Gerade läuft Folge 42 aus dem Podcast Hinter der Bühne. Kapitel 2: Mitte. 48 Minuten sind noch übrig.",
    );
    expect((await frage("WelcherSongIntent", stand(59 * MIN, false))).text).toContain("Pausiert: Folge 42");
    expect((await frage("WelcherSongIntent", stand(59 * MIN))).text).toContain("Eine Minute ist noch übrig.");
    const buch: Folge = { ...folge, art: "hoerbuch", titel: "Kapitel 7", sendung: "Laternen", kapitel: [], dauerMs: 61 * MIN };
    expect((await frage("WelcherSongIntent", stand(0, true, buch))).text).toContain(
      "Gerade läuft das Hörbuch Laternen, Kapitel 7. Eine Stunde und eine Minute sind noch übrig.",
    );
  });
  it("Songfragen bekommen eine ehrliche Antwort und lösen nichts aus", async () => {
    for (const name of ["WerSingtIntent", "MerkenIntent", "ErscheinungsjahrIntent", "KonzertIntent", "FotoIntent"]) {
      const { text, befehle } = await frage(name, stand(0));
      expect(text).toContain("ein Podcast – das geht nur bei Musik");
      expect(befehle).toEqual([]);
    }
  });
  it("was keinen Song braucht, geht weiter", async () => {
    const { befehle } = await frage("BildschirmIntent", stand(0), { zustand: { name: "zustand", value: "aus" } });
    expect(befehle).toEqual([{ type: "bildschirm", on: false }]);
  });
});
