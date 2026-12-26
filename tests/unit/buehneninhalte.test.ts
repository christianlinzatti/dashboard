import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { RITUAL_BOWS, ritualFor, ritualOf } from "@/lib/show/ritual";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { identitaetOf, initialen, motiveFor, MUSTER, VERTRAUT_PLAYS } from "@/lib/stage/identitaet";
import { forcedSaison, ostern, saisonAt, saisonFor } from "@/lib/stage/saison";
import { forcedWerbung, WERBUNG_AB_MS, WERBUNG_ANZAHL, WERBUNG_MS, werbungAt } from "@/lib/stage/werbung";
import { BOW_STYLES } from "@/lib/dance/typen";

const demo = fixtures.neonlicht!;
const lead = demo.artists[0]!.spotifyId;
const echt = (plays?: number, following?: boolean): SongStatic => ({
  ...demo,
  trackKey: "spotify:echt",
  user: { artists: { [lead]: { plays, following } } },
});

describe("Saison", () => {
  it("Ostern und die Karnevalstage", () => {
    for (const [y, d] of [
      [2024, "2024-03-31"],
      [2025, "2025-04-20"],
      [2026, "2026-04-05"],
      [2027, "2027-03-28"],
      [2038, "2038-04-25"],
    ] as const)
      expect(new Date(ostern(y)).toISOString().slice(0, 10)).toBe(d);
    // 2027: Weiberfastnacht 4. Februar, Rosenmontag 8., Faschingsdienstag 9., Aschermittwoch 10.
    expect(saisonAt("2027-02-03", "club")).toBeNull();
    for (const d of ["04", "08", "09"]) expect(saisonAt(`2027-02-${d}`, "club")).toBe("karneval");
    expect(saisonAt("2027-02-10", "club")).toBeNull();
  });

  it("Advent bis zweiter Feiertag, Jahreswechsel, Sommer nur draußen", () => {
    expect(saisonAt("2026-11-30", "club")).toBeNull();
    expect(saisonAt("2026-12-01", "club")).toBe("weihnachten");
    expect(saisonAt("2026-12-26", "jazz")).toBe("weihnachten");
    expect(saisonAt("2026-12-28", "club")).toBeNull();
    expect(saisonAt("2026-12-31", "club")).toBe("silvester");
    expect(saisonAt("2027-01-01", "club")).toBe("silvester");
    expect(saisonAt("2027-01-02", "club")).toBeNull();
    expect(saisonAt("2027-07-10", "festival")).toBe("sommerfestival");
    expect(saisonAt("2027-07-10", "club")).toBeNull();
  });

  it("Demos bleiben ohne Saison, außer man fragt danach", () => {
    expect(saisonFor(demo, "club", "2026-12-24")).toBeNull();
    expect(saisonFor(echt(), "club", "2026-12-24")).toBe("weihnachten");
    expect(forcedSaison("?saison=karneval")).toBe("karneval");
    expect(forcedSaison("?saison=ostern")).toBeNull();
  });
});

describe("Motive des Künstlers", () => {
  it("fest je Künstler, verschieden zwischen Künstlern", () => {
    expect(identitaetOf("a1")).toEqual(identitaetOf("a1"));
    const viele = Array.from({ length: 60 }, (_, i) => identitaetOf(`artist-${i}`));
    expect(new Set(viele.map((v) => v.farbe)).size).toBeGreaterThan(40);
    expect(new Set(viele.map((v) => v.muster)).size).toBe(MUSTER.length);
    expect(new Set(viele.map((v) => v.objekt)).size).toBe(2);
    for (const v of viele) for (const c of [v.farbe, v.zweit]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("Fahne oder Tuch erst bei vertrauten Künstlern; Demos nur auf Wunsch", () => {
    const objekt = (s: SongStatic) => {
      const m = motiveFor(s, "")!;
      return Number(m.fahne) + Number(m.tuch);
    };
    expect(motiveFor(demo, "")).toBeNull();
    expect(objekt(echt())).toBe(0);
    expect(objekt(echt(VERTRAUT_PLAYS - 1))).toBe(0);
    expect(objekt(echt(VERTRAUT_PLAYS))).toBe(1);
    expect(objekt(echt(0, true))).toBe(1);
    expect(motiveFor(demo, "?motive=fahne")).toMatchObject({ fahne: true, tuch: false });
    expect(motiveFor(demo, "?motive=tuch")).toMatchObject({ fahne: false, tuch: true });
  });

  it("Initialen", () => {
    expect(["Mira Sol", "The Beatles", "ABBA", "Die Ärzte", "88rising", "The The", "!!!"].map(initialen)).toEqual([
      "MS",
      "B",
      "A",
      "Ä",
      "8",
      "TT",
      "",
    ]);
  });
});

describe("Tour-Rituale", () => {
  it("dieselben Gesten jeden Abend, auch gegen das Abend-Gedächtnis", () => {
    const ritual = ritualFor(echt(80), "")!;
    expect(ritual).toEqual(ritualOf(lead));
    for (const phase of ["auftakt", "steigerung", "zugabe"] as const) {
      const c = planChoreography(echt(80), 124, {
        ritual,
        phase,
        avoidEntrances: new Set([ritual.entrance]),
        avoidFarewells: new Set([ritual.farewell]),
        avoidBows: new Set([ritual.bow]),
      });
      expect([c.entrance, c.farewell, c.bow]).toEqual([ritual.entrance, ritual.farewell, ritual.bow]);
    }
  });

  it("nur vertraute Künstler, Demos nur auf Wunsch; nie dieselbe Geste zu Beginn und Schluss", () => {
    expect(ritualFor(demo, "")).toBeNull();
    expect(ritualFor(echt(3), "")).toBeNull();
    expect(ritualFor(demo, "?ritual=1")).not.toBeNull();
    for (let i = 0; i < 80; i++) {
      const r = ritualOf(`artist-${i}`);
      expect(r.entrance).not.toBe(r.farewell);
    }
    expect(RITUAL_BOWS).toEqual(BOW_STYLES);
  });

  it("das erste Solo der Rock-Band gehört dem Musiker des Rituals", () => {
    const solos = (solo: number) =>
      planChoreography(fixtures.funkenflug!, 132, { ritual: { ...ritualOf("x"), solo } })
        .phrases.map((p) => p.solo)
        .filter(Boolean);
    expect(solos(0)[0]).toBe("gitarre");
    expect(solos(1)[0]).toBe("schlagzeug");
  });
});

describe("Werbetafeln", () => {
  it("erst nach langer Pause, eine Runde, dann wieder Ruhe", () => {
    expect(werbungAt(WERBUNG_AB_MS - 1, 0)).toBeNull();
    const texte = Array.from({ length: WERBUNG_ANZAHL }, (_, i) => werbungAt(WERBUNG_AB_MS + (i + 0.5) * WERBUNG_MS, 5)!);
    expect(new Set(texte.map((t) => t.text)).size).toBe(WERBUNG_ANZAHL);
    for (const t of texte) expect(t.amount).toBe(1);
    expect(werbungAt(WERBUNG_AB_MS + WERBUNG_ANZAHL * WERBUNG_MS, 0)).toBeNull();
    expect(forcedWerbung("?werbung=2")?.amount).toBe(1);
    expect(forcedWerbung("?werbung=99")).toBeNull();
    expect(forcedWerbung("")).toBeNull();
  });
});
