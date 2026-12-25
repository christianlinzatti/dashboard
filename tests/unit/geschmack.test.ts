import { afterEach, describe, expect, it, vi } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { runCommand } from "@/lib/live/run-command";
import { memoryCache } from "@/lib/lyrics/cache";
import { setLiked } from "@/lib/personal/like";
import { createGeschmackStore } from "@/lib/server/geschmack-store";
import {
  berichtAus,
  berichtSchema,
  DOPPELT_MS,
  forcedGeschmack,
  geschmackFuer,
  geschmackStore,
  geschmackWorte,
  leererGeschmack,
  lerne,
  mitLieblingen,
  neigungAus,
  notiereBuehne,
  type Bericht,
  type Geschmack,
} from "@/lib/show/geschmack";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { songContext } from "@/lib/song-context/store";
import type { Command, CommandInput } from "@/lib/song-context/snapshot";
import { planEffects } from "@/lib/stage/effects";
import { blocksOf } from "@/lib/stage/show-arc";
import { THEMES, themeFor, themeNachGeschmack } from "@/lib/stage/themes";

const viele = (n: number, b: (i: number) => Omit<Bericht, "trackKey">, g: Geschmack = leererGeschmack()) =>
  Array.from({ length: n }, (_, i) => i).reduce((alt, i) => lerne(alt, { trackKey: `s${i}`, ...b(i) }, i * 200_000), g);

describe("Regie lernt deinen Geschmack", () => {
  it("lernt langsam: ein Like bewegt wenig, viele deutlich – nie über 1", () => {
    const eins = neigungAus(viele(1, () => ({ buehne: "strand", gemocht: true }))).buehnen.strand!;
    const zehn = neigungAus(viele(10, () => ({ buehne: "strand", gemocht: true }))).buehnen.strand!;
    expect(eins).toBeLessThan(0.2);
    expect(zehn).toBeGreaterThan(0.5);
    expect(
      neigungAus(viele(200, () => ({ buehne: "strand", gemocht: true, markiert: true }))).buehnen.strand,
    ).toBeLessThanOrEqual(1);
  });

  it("Likes zählen je gezeigtem Song: die häufigste Bühne gewinnt nicht von allein", () => {
    // Club 30-mal, jeder fünfte gemocht (6 Likes); Strand 5-mal, vier gemocht
    const g = viele(35, (i) => (i % 7 === 0 ? { buehne: "strand", gemocht: i !== 0 } : { buehne: "club", gemocht: i % 5 === 0 }));
    expect(g.buehnen.club!).toBeGreaterThan(g.buehnen.strand!);
    expect(neigungAus(g).buehnen.strand!).toBeGreaterThan(neigungAus(g).buehnen.club!);
  });

  it("Überspringen zieht ab, Handwahl hebt die neue und senkt die ersetzte Bühne", () => {
    const g = lerne(leererGeschmack(), { trackKey: "a", buehne: "club", gewaehlt: "jazz", uebersprungen: true }, 0);
    expect(g.buehnen).toEqual({ club: -1.5, jazz: 2 });
  });

  it("Altes verblasst, und derselbe Song von zwei Bildschirmen zählt einmal", () => {
    const g = viele(5, () => ({ buehne: "club", gemocht: true }));
    expect(viele(200, () => ({ buehne: "jazz" }), g).buehnen.club ?? 0).toBeLessThan(0.1);
    const a = lerne(leererGeschmack(), { trackKey: "a", effekte: { co2: 1 } }, 1000);
    expect(lerne(a, { trackKey: "a", effekte: { co2: 1 } }, 1000 + DOPPELT_MS - 1)).toBe(a);
    expect(lerne(a, { trackKey: "a", effekte: { co2: 1 } }, 1000 + DOPPELT_MS).songs).toBe(2);
  });

  it("Bühne weicht nur auf Verwandte aus, das Genre bleibt zu erkennen; Jazz bleibt Jazz", () => {
    const n = { synthwave: 1, club: -1 };
    const songs = Array.from({ length: 400 }, (_, i) => themeNachGeschmack("club", `x${i}`, n));
    const anteil = songs.filter((t) => t === "synthwave").length / songs.length;
    expect(anteil).toBeGreaterThan(0.3);
    expect(songs.filter((t) => t === "club").length / songs.length).toBeGreaterThan(0.2);
    expect(songs.some((t) => t === "jazz")).toBe(false);
    expect(themeNachGeschmack("jazz", "x", { club: 1, jazz: -1 })).toBe("jazz");
    // nichts gelernt oder gefällt ohnehin besser: wie bisher
    expect(themeNachGeschmack("club", "x", {})).toBe("club");
    expect(themeNachGeschmack("club", "x", { club: 0.5, synthwave: 0.4 })).toBe("club");
    // fest gewählt geht vor
    expect(themeFor(neonlicht, "jazz", undefined, undefined, undefined, { club: 1 })).toBe("jazz");
  });

  it("Handschrift: was gefällt, wählt der Planer öfter – ohne Vorliebe derselbe Plan", () => {
    const plan = (i: number, w?: Record<"ruhig" | "dokumentarisch" | "wild", number>) =>
      planChoreography({ ...neonlicht, trackKey: `h${i}` }, 124, {
        phase: "hoehepunkt",
        avoidHandschriften: new Set(["dokumentarisch"]),
        handschriftGewicht: w,
      });
    const zahl = (w?: Record<"ruhig" | "dokumentarisch" | "wild", number>) =>
      Array.from({ length: 30 }, (_, i) => plan(i, w).handschrift).filter((h) => h === "ruhig").length;
    expect(zahl({ ruhig: 4, dokumentarisch: 1, wild: 0.25 })).toBeGreaterThan(zahl() + 5);
    expect(plan(1, { ruhig: 1, dokumentarisch: 1, wild: 1 })).toEqual(plan(1));
  });

  it("Lieblingseffekt kommt dazu, nie im letzten Refrain, nie doppelt, nur auf passenden Bühnen", () => {
    const c = planChoreography(neonlicht, 124);
    const effects = THEMES.festival.effects;
    const cues = planEffects(c, THEMES.festival).filter((q) => q.kind !== "co2");
    const refrains = blocksOf(c).filter((b) => b.section === "chorus");
    const n = { buehnen: {}, handschriften: {}, effekte: { co2: 1 } };
    const extra = mitLieblingen(cues, n, c, effects).filter((q) => !cues.includes(q));
    expect(extra.map((q) => [q.kind, q.startMs])).toEqual(refrains.slice(0, -1).map((b) => ["co2", b.startMs]));
    const mit = mitLieblingen(cues, n, c, effects);
    expect(mitLieblingen(mit, n, c, effects)).toBe(mit);
    expect(mitLieblingen(cues, n, c, ["konfetti"])).toBe(cues);
    expect(mitLieblingen(cues, null, c, effects)).toBe(cues);
    expect(mitLieblingen(cues, { ...n, effekte: { co2: 0.1 } }, c, effects)).toBe(cues);
    // die KI-Regie will im Abschnitt nichts
    const still = { ...c, phrases: c.phrases.map((p) => ({ ...p, effects: [] })) };
    expect(mitLieblingen(cues, n, still, effects)).toBe(cues);
  });

  it("in Worten: Vorlieben und Abneigungen", () => {
    const g = viele(10, () => ({ buehne: "strand", handschrift: "wild", gemocht: true, effekte: { feuerwerk: 2 } }));
    const w = geschmackWorte(lerne(lerne(g, { trackKey: "x", buehne: "club", gewaehlt: "jazz" }, 9e9), { trackKey: "y" }, 9e9));
    expect(w.oefter).toEqual(
      expect.arrayContaining([`Bühne ${THEMES.strand.label}`, "Wilde Kamera", "Feuerwerk", `Bühne ${THEMES.jazz.label}`]),
    );
    expect(w.seltener).toEqual([`Bühne ${THEMES.club.label}`]);
    expect(geschmackWorte(leererGeschmack())).toEqual({ oefter: [], seltener: [] });
  });

  it("Bericht: Durchblättern zählt nicht, Signale schon; Überspringen durch Gäste nicht", () => {
    const s = { trackKey: "a", buehne: "club" as const };
    expect(berichtAus(s, { uebersprungen: true, gehoertMs: 3000 })).toBeNull();
    expect(berichtAus({ ...s, gemocht: true }, { uebersprungen: true, gehoertMs: 3000 })).toEqual({ ...s, gemocht: true });
    expect(berichtAus(s, { uebersprungen: true, gehoertMs: 30_000 })).toEqual({ ...s, uebersprungen: true });
    const b = berichtAus({ ...s, ohneSkip: true }, { uebersprungen: true, gehoertMs: 30_000 });
    expect(b).toEqual(s);
    expect(berichtSchema.safeParse(b).success).toBe(true);
    expect(berichtSchema.safeParse({ ...s, effekte: { co2: 50 } }).success).toBe(false);
    expect(berichtSchema.safeParse({ ...s, buehne: "mond" }).success).toBe(false);
  });

  it("Konto: speichern, löschen, kaputter Stand", async () => {
    const cache = memoryCache();
    const store = createGeschmackStore(cache);
    await store.lerne("u", { trackKey: "a", buehne: "club", gemocht: true });
    expect((await store.get("u")).buehnen).toEqual({ club: 1 });
    expect(await store.get("anderes")).toEqual(leererGeschmack());
    await store.vergiss("u");
    expect(await store.get("u")).toEqual(leererGeschmack());
    await cache.set("geschmack:v1:u", { buehnen: { mond: 3 } }, 60);
    expect(await store.get("u")).toEqual(leererGeschmack());
  });
});

describe("Geschmack im Kiosk", () => {
  afterEach(() => {
    geschmackStore.setState({ stand: null, laufend: null });
    songContext.setState({ song: null });
  });
  const song = { ...neonlicht, trackKey: "live1", user: { trackSaved: false, artists: {} } };
  const schick = (c: CommandInput, from: "konto" | "gast") =>
    runCommand({ ...c, id: "1", createdAt: 0, from } as Command, vi.fn(async () => Response.json({})) as unknown as typeof fetch);
  const los = () => {
    songContext.setState({ song });
    geschmackStore.getState().beginne("live1");
  };

  it("Effekte zählen vom Konto, nicht von Gästen, höchstens zwei je Song", async () => {
    los();
    await schick({ type: "effekt", kind: "co2" }, "gast");
    expect(geschmackStore.getState().laufend?.effekte).toBeUndefined();
    for (let i = 0; i < 4; i++) await schick({ type: "effekt", kind: "co2" }, "konto");
    expect(geschmackStore.getState().laufend?.effekte).toEqual({ co2: 2 });
  });

  it("Weiter durch einen Gast gilt nicht als Überspringen, durch dich schon", async () => {
    los();
    await schick({ type: "wiedergabe", action: "next" }, "konto");
    expect(geschmackStore.getState().laufend?.ohneSkip).toBeUndefined();
    await schick({ type: "wiedergabe", action: "next" }, "gast");
    expect(geschmackStore.getState().laufend?.ohneSkip).toBe(true);
  });

  it("Like zählt, wieder entfernt hebt sich auf; schlägt das Speichern fehl, zählt nichts", async () => {
    los();
    const ok = (async () => Response.json({})) as unknown as typeof fetch;
    await setLiked(true, (async () => Response.json({}, { status: 500 })) as unknown as typeof fetch);
    expect(geschmackStore.getState().laufend?.gemocht).toBeUndefined();
    await setLiked(true, ok);
    expect(geschmackStore.getState().laufend).toMatchObject({ gemocht: true });
    await setLiked(false, ok);
    expect(geschmackStore.getState().laufend).toMatchObject({ gemocht: false, entliked: false });
  });

  it("ersetzte Bühne bleibt im Bericht, eine fest gewählte kommt nicht hinein", () => {
    los();
    notiereBuehne("live1", "club", true, "wild");
    notiereBuehne("live1", "jazz", false, "wild");
    expect(geschmackStore.getState().laufend).toMatchObject({ buehne: "club", handschrift: "wild" });
    notiereBuehne("anderer", "strand", true, undefined);
    expect(geschmackStore.getState().laufend?.buehne).toBe("club");
  });

  it("ein Song behält, womit er begann; Demos bleiben unberührt", () => {
    const stand = viele(10, () => ({ buehne: "strand", gemocht: true }));
    expect(geschmackFuer("ohne")).toBeNull();
    geschmackStore.getState().setStand(stand);
    expect(geschmackFuer("ohne")).toBeNull();
    const n = geschmackFuer("neu");
    expect(n?.buehnen.strand).toBeGreaterThan(0.5);
    geschmackStore.getState().setStand(leererGeschmack());
    expect(geschmackFuer("neu")).toBe(n);
    geschmackStore.getState().setStand(stand);
    expect(geschmackFuer("demo-neonlicht")).toBeNull();
    expect(forcedGeschmack("?geschmack=strand:1,wild:-3,feuerwerk,quatsch:1")).toEqual({
      buehnen: { strand: 1 },
      handschriften: { wild: -1 },
      effekte: { feuerwerk: 1 },
    });
    expect(forcedGeschmack("?t=1")).toBeNull();
  });
});
