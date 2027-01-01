import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { settingsPatchFor } from "@/lib/live/commands";
import { abendrot } from "@/lib/song-context/fixtures/abendrot";
import { instrumental } from "@/lib/song-context/fixtures/instrumental";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { commandSchema } from "@/lib/song-context/snapshot";
import { BREAK_KONFETTI_MS, dropCues, effectsAt, leadConfetti, LINGER_MS, planEffects } from "@/lib/stage/effects";
import { encoreCalls, nameCalls, singersOf } from "@/lib/stage/name-calls";
import { effectsThrough, transitionAt } from "@/lib/stage/transition";
import { lightsAt, type LightInput } from "@/lib/stage/lights";
import { handschriftPasst, lichtStilOf } from "@/lib/stage/licht-stil";
import { isThemeChoice, mixHex, THEMES, themedPalette, themeFor } from "@/lib/stage/themes";
import { themeIds } from "@/lib/show/auswahl";
import type { Cue } from "@/lib/stage/typen";

const song = (genres: string[], trackKey = "t1") => ({ ...neonlicht, trackKey, music: { ...neonlicht.music, genres } });

describe("Bühnen-Themen", () => {
  it("wählt nach Genre", () => {
    expect(themeFor(song(["smooth jazz"]))).toBe("jazz");
    expect(themeFor(song(["soul"]))).toBe("jazz");
    expect(themeFor(song(["j-pop"]))).toBe("synthwave");
    expect(themeFor(song(["synthwave"]))).toBe("synthwave");
    expect(themeFor(song(["ambient"]))).toBe("weltraum");
    expect(themeFor(song(["deep house"]))).toBe("club");
    expect(themeFor(song(["hard rock"]))).toBe("festival");
  });

  it("Rap spielt im Hinterhof: nach Songtyp oder erstem Genre, auch gegen ältere Anweisungen der Regie", () => {
    const typ = (genres: string[], t?: "hiphop" | "ballade", show?: "festival" | "club" | "weltraum") => ({
      ...song(genres),
      music: { ...neonlicht.music, genres, typ: t },
      ...(show && { show: { stage: show } as unknown as NonNullable<typeof neonlicht.show> }),
    });
    for (const g of ["german hip hop", "hip-hop", "trap", "drill", "deutschrap", "straßenrap"])
      expect(themeFor(song([g])), g).toBe("hinterhof");
    expect(themeFor(typ(["pop", "german hip hop"], "hiphop"))).toBe("hinterhof");
    // Pop mit Rap-Gast bleibt Pop (so auch der Demo-Song), harter Crossover in der Halle
    expect(themeFor(song(["dance pop", "german hip hop"]))).toBe("festival");
    expect(themeFor(typ(["hip hop"], "ballade"))).toBe("weltraum");
    // die Regie kannte die Bühne früher nicht; eine besondere Wahl von ihr gilt weiter
    expect(themeFor(typ(["hip hop"], "hiphop", "festival"))).toBe("hinterhof");
    expect(themeFor(typ(["hip hop"], "hiphop", "club"))).toBe("hinterhof");
    expect(themeFor(typ(["hip hop"], "hiphop", "weltraum"))).toBe("weltraum");
    // zwei Rap-Songs hintereinander: der zweite weicht aus, andere Musik weicht nie in den Hinterhof aus
    expect(["club", "lagerhalle"]).toContain(themeFor(song(["hip hop"]), "auto", "hinterhof"));
    for (let i = 0; i < 40; i++) expect(themeFor(song(["indie rock"], `r${i}`), "auto", "festival")).not.toBe("hinterhof");
    for (let i = 0; i < 40; i++) expect(themeFor(song([], `r${i}`))).not.toBe("hinterhof");
    // zu jeder Tageszeit
    for (const p of ["tag", "abend", "daemmerung", "nacht"] as const)
      expect(themeFor(song(["hip hop"]), "auto", undefined, undefined, p)).toBe("hinterhof");
  });

  it("Deutschrock spielt in der Zeche – Balladen, Rap und Songs von anderswo nicht", () => {
    const typ = (
      genres: string[],
      t?: "hiphop" | "ballade" | "metal" | "schlager",
      show?: "festival" | "stadion" | "lagerhalle" | "jazz",
    ) => ({
      ...song(genres),
      music: { ...neonlicht.music, genres, typ: t },
      ...(show && { show: { stage: show } as unknown as NonNullable<typeof neonlicht.show> }),
    });
    for (const g of ["deutschrock", "german rock", "deutschpunk", "neue deutsche härte"])
      expect(themeFor(song([g])), g).toBe("zeche");
    expect(themeFor(typ(["neue deutsche härte"], "metal"))).toBe("zeche");
    for (const s of ["festival", "stadion", "lagerhalle"] as const)
      expect(themeFor(typ(["deutschrock"], undefined, s)), s).toBe("zeche");
    // eine besondere Wahl der Regie, Balladen, Rap und Schlager gehen vor
    expect(themeFor(typ(["deutschrock"], undefined, "jazz"))).toBe("jazz");
    expect(themeFor(typ(["deutschrock"], "ballade"))).toBe("weltraum");
    expect(themeFor(typ(["deutschrock", "german hip hop"], "hiphop"))).toBe("hinterhof");
    expect(themeFor(typ(["deutschrock"], "schlager"))).toBe("stadion");
    // anderer Rock bleibt auf dem Festival, zwei Deutschrock-Songs hintereinander wechseln
    expect(themeFor(song(["rock"]))).toBe("festival");
    expect(["festival", "stadion"]).toContain(themeFor(song(["deutschrock"]), "auto", "zeche"));
    for (const p of ["tag", "abend", "daemmerung", "nacht"] as const)
      expect(themeFor(song(["deutschrock"]), "auto", undefined, undefined, p)).toBe("zeche");
  });

  it("gelernter Geschmack bringt andere Musik nie auf die Bühnen für Rap und Deutschrock", () => {
    const neigung = { hinterhof: 1, zeche: 1 };
    const wo = (g: string) =>
      new Set(
        Array.from({ length: 60 }, (_, i) => themeFor(song([g], `g${i}`), "auto", undefined, undefined, undefined, neigung)),
      );
    expect([...wo("house")]).toEqual(["club"]);
    expect([...wo("indie rock")]).toEqual(["festival"]);
  });

  it("neue Bühnen: Lagerhalle, Strand, Kathedrale, Stadion", () => {
    expect(themeFor(song(["minimal techno"]))).toBe("lagerhalle");
    expect(themeFor(song(["industrial"]))).toBe("lagerhalle");
    // zu jeder Uhrzeit, auch in der Dämmerung
    for (const p of ["tag", "abend", "daemmerung", "nacht"] as const)
      expect(themeFor(song(["techno"]), "auto", undefined, undefined, p), p).toBe("lagerhalle");
    expect(themeFor(song(["reggae"]))).toBe("strand");
    expect(themeFor(song(["reggaeton"]))).toBe("strand");
    expect(themeFor(song(["tropical house"]))).toBe("strand");
    expect(themeFor(song(["classical"]))).toBe("kathedrale");
    expect(themeFor(song(["gospel"]))).toBe("kathedrale");
    expect(themeFor(song(["symphonic metal"]))).toBe("kathedrale");
    expect(themeFor(song(["schlager"]))).toBe("stadion");
    expect(themeFor(song(["pop rock"]))).toBe("stadion");
    // Kathedrale bleibt wie Jazz unter sich (kein Wechsel zwischen zwei Klassik-Stücken)
    expect(themeFor(song(["classical"]), "auto", "kathedrale")).toBe("kathedrale");
    expect(themeFor(song(["industrial"]), "auto", "lagerhalle")).not.toBe("lagerhalle");
  });

  it("Genres der Künstler zählen mit, feste Wahl schlägt alles", () => {
    const s = { ...song([]), artists: neonlicht.artists.map((a) => ({ ...a, genres: ["blues"] })) };
    expect(themeFor(s)).toBe("jazz");
    expect(themeFor(s, "weltraum")).toBe("weltraum");
  });

  it("ohne Genre: wechselnd pro Song, aber stabil", () => {
    const keys = Array.from({ length: 24 }, (_, i) => `track-${i}`);
    const plain = (k: string) => ({ ...song([], k), artists: neonlicht.artists.map((a) => ({ ...a, genres: [] })) });
    const picked = keys.map((k) => themeFor(plain(k)));
    expect(new Set(picked).size).toBeGreaterThanOrEqual(3);
    expect(picked).toEqual(keys.map((k) => themeFor(plain(k))));
    expect(picked).not.toContain("jazz");
    expect(picked).not.toContain("kathedrale");
  });

  it("Themenfarben färben die Cover-Palette ein", () => {
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("#fff", "#000000", 0)).toBe("#ffffff");
    expect(mixHex("kaputt", "#ffffff", 1)).toBe("#ffffff");
    const p = neonlicht.album.palette;
    expect(themedPalette(p, THEMES.club)).toBe(p);
    const syn = themedPalette(p, THEMES.synthwave);
    expect(syn.accent).not.toBe(p.accent);
    expect(syn.light).toBe(p.light);
  });

  it("erkennt gültige Auswahl", () => {
    expect(themeIds.every(isThemeChoice)).toBe(true);
    expect(isThemeChoice("auto")).toBe(true);
    expect(isThemeChoice("disco")).toBe(false);
  });
});

describe("Effekt-Regie", () => {
  const plan = planChoreography(neonlicht, 124);
  const cues = planEffects(plan, THEMES.festival);
  const chorusStarts = plan.phrases.filter((p, i) => p.section === "chorus" && plan.phrases[i - 1]?.section !== "chorus");

  it("deterministisch und nur erlaubte Effekte", () => {
    expect(planEffects(plan, THEMES.festival)).toEqual(cues);
    for (const id of themeIds) {
      const allowed = new Set(THEMES[id].effects);
      expect(planEffects(plan, THEMES[id]).every((c) => allowed.has(c.kind))).toBe(true);
    }
  });

  it("jeder Refrain startet mit einem Knall", () => {
    for (const p of chorusStarts)
      expect(cues.some((c) => c.startMs === p.startMs && ["pyro", "co2", "funken"].includes(c.kind))).toBe(true);
  });

  it("Konfetti: kurzer Schuss beim ersten großen Einsatz, große Kanonen im Finale, dazu Feuerwerk", () => {
    const [first, last] = [chorusStarts[0]!, chorusStarts.at(-1)!];
    const konfetti = cues.filter((c) => c.kind === "konfetti" && !c.lastBeat);
    expect(konfetti.map((c) => c.startMs)).toEqual([first.startMs, last.startMs]);
    expect(konfetti[0]!.intensity).toBeLessThan(konfetti[1]!.intensity);
    expect(cues.find((c) => c.kind === "feuerwerk")!.startMs).toBeGreaterThan(last.startMs);
    // verschossenes Konfetti schwebt nach dem Ausstoß noch
    expect(effectsAt(konfetti.slice(0, 1), first.startMs + 5000).map((c) => c.kind)).toEqual(["konfetti"]);
  });

  it("letzter Schlag: die Konfetti-Kanonen schießen ein letztes Mal – auch im Abgang", () => {
    const shot = cues.filter((c) => c.lastBeat);
    expect(shot).toHaveLength(1);
    expect(shot[0]).toMatchObject({ kind: "konfetti", startMs: plan.durationMs - plan.beatMs, intensity: 1 });
    const t = plan.durationMs - plan.beatMs / 2;
    expect(effectsThrough(effectsAt(cues, t), transitionAt(plan, t)).some((c) => c.lastBeat)).toBe(true);
    // nur auf Bühnen mit Konfetti-Kanonen
    expect(planEffects(planChoreography(abendrot, 84), THEMES.jazz).some((c) => c.lastBeat)).toBe(false);
  });

  it("mit „Zugabe!“-Rufen regnet das letzte Konfetti schon zum gemeinsamen Sprung beim letzten „be!“", () => {
    const encore = encoreCalls(nameCalls(plan, singersOf(neonlicht)), plan);
    const be = encore.at(-1)!;
    const withEncore = planEffects(plan, THEMES.festival, { encore });
    const shot = withEncore.filter((c) => c.lastBeat);
    expect(shot).toHaveLength(1);
    expect(shot[0]).toMatchObject({ kind: "konfetti", startMs: be.atMs });
    // im Abgang darf es noch zünden, und es schwebt noch bis zum Songende
    expect(effectsThrough(effectsAt(withEncore, be.atMs + 100), transitionAt(plan, be.atMs + 100)).some((c) => c.lastBeat)).toBe(
      true,
    );
    expect(effectsAt(shot, plan.durationMs - 1)).toHaveLength(1);
    // ohne Rufe weiter zum letzten Schlag
    expect(planEffects(plan, THEMES.festival, { encore: [] }).find((c) => c.lastBeat)!.startMs).toBe(
      plan.durationMs - plan.beatMs,
    );
  });

  it("das Konfetti zum Sprung regnet in den Farben des Leads", () => {
    const encore = encoreCalls(nameCalls(plan, singersOf(neonlicht)), plan);
    const lead = singersOf(neonlicht)[0]!;
    expect(lead.color).toMatch(/^#/);
    const shot = planEffects(plan, THEMES.festival, { encore, leadColor: lead.color }).find((c) => c.lastBeat)!;
    expect(shot.colors).toEqual(leadConfetti(lead.color!));
    expect(shot.colors).toHaveLength(4);
    expect(shot.colors![0]).toBe(lead.color);
    // heller, dunkler, fast weiß – alles Töne der Lead-Farbe
    expect(new Set(shot.colors).size).toBe(4);
    // ohne Rufe (Schuss zum letzten Schlag) oder ohne Farbe: Bühnenpalette
    expect(planEffects(plan, THEMES.festival, { leadColor: lead.color }).find((c) => c.lastBeat)!.colors).toBeUndefined();
    expect(planEffects(plan, THEMES.festival, { encore }).find((c) => c.lastBeat)!.colors).toBeUndefined();
    // alle anderen Konfetti-Schüsse bleiben in den Bühnenfarben
    expect(planEffects(plan, THEMES.festival, { encore, leadColor: lead.color }).filter((c) => !c.lastBeat && c.colors)).toEqual(
      [],
    );
  });

  it("bekannter Break mit Countdown: Konfetti-Kanonen schießen genau auf den Einsatz", () => {
    const verse = plan.phrases.find((p) => p.section === "verse" && p.startMs > 0)!;
    const start = verse.startMs + 2 * plan.barMs;
    const long = { startMs: start, endMs: start + 6 * plan.beatMs };
    const short = { startMs: start + 4 * plan.barMs, endMs: start + 4 * plan.barMs + 2 * plan.beatMs };
    const shots = planEffects({ ...plan, knownPauses: [long, short] }, THEMES.festival).filter(
      (c) => c.kind === "konfetti" && !c.lastBeat,
    );
    expect(shots).toHaveLength(3); // erster Refrain, Finale, Einsatz nach dem Break
    expect(shots.map((c) => [c.startMs, c.durationMs])).toContainEqual([long.endMs, BREAK_KONFETTI_MS]);
    // zu kurz für einen Countdown: kein Schuss
    expect(shots.some((c) => c.startMs === short.endMs)).toBe(false);
    // nicht doppelt, wenn dort ohnehin Konfetti fliegt (Refrain-Einsatz)
    const chorus = chorusStarts.at(-1)!.startMs;
    const onChorus = planEffects(
      { ...plan, knownPauses: [{ startMs: chorus - 6 * plan.beatMs, endMs: chorus }] },
      THEMES.festival,
    );
    expect(onChorus.filter((c) => c.kind === "konfetti" && c.startMs === chorus)).toHaveLength(1);
    // nur auf Bühnen mit Konfetti-Kanonen – ohne sie ein CO2-Stoß, wenn die Bühne CO2 hat, sonst nichts
    const jazz = planChoreography(abendrot, 84);
    expect(planEffects({ ...jazz, knownPauses: [long] }, THEMES.jazz).some((c) => c.kind === "konfetti")).toBe(false);
    const co2Only = { ...THEMES.festival, effects: THEMES.festival.effects.filter((k) => k !== "konfetti") };
    const co2 = planEffects({ ...plan, knownPauses: [long, short] }, co2Only).filter((c) => c.kind === "co2");
    expect(co2.filter((c) => c.startMs === long.endMs)).toHaveLength(1);
    expect(co2.some((c) => c.startMs === short.endMs)).toBe(false);
    const none = { ...co2Only, effects: co2Only.effects.filter((k) => k !== "co2") };
    expect(planEffects({ ...plan, knownPauses: [long] }, none).some((c) => c.startMs === long.endMs && c.kind === "co2")).toBe(
      false,
    );
  });

  it("Schaumparty im vorletzten Refrain – nur auf Bühnen mit Schaumkanonen", () => {
    const foam = cues.filter((c) => c.kind === "schaum");
    expect(foam.map((c) => c.startMs)).toEqual([chorusStarts.at(-2)!.startMs]);
    expect(foam[0]!.durationMs).toBe(4 * plan.barMs);
    expect(planEffects(plan, THEMES.club).some((c) => c.kind === "schaum")).toBe(true);
    expect(planEffects(plan, THEMES.weltraum).some((c) => c.kind === "schaum")).toBe(false);
    // nicht zugleich mit dem Konfetti-Schuss
    expect(cues.some((c) => c.kind === "konfetti" && c.startMs === foam[0]!.startMs)).toBe(false);
  });

  it("Schaum auf Wunsch der Regie und nie bei nur einem Refrain von selbst", () => {
    const single = planChoreography(abendrot, 84);
    expect(planEffects(single, THEMES.club).some((c) => c.kind === "schaum")).toBe(false);
    const directed = {
      ...single,
      phrases: single.phrases.map((p) => (p.section === "chorus" ? { ...p, effects: ["schaum" as const] } : p)),
    };
    expect(planEffects(directed, THEMES.club).filter((c) => c.kind === "schaum")).toHaveLength(1);
  });

  it("ohne Refrain: Finale im letzten energiereichen Instrumentalteil", () => {
    const p = planChoreography(instrumental, 132);
    const club = planEffects(p, THEMES.club);
    expect(club.filter((c) => c.kind === "konfetti" && c.intensity === 1 && !c.lastBeat)).toHaveLength(1);
    expect(club.some((c) => c.kind === "ringe")).toBe(true);
  });

  it("Jazz bleibt ruhig: Spiegelkugel statt Pyro", () => {
    const jazz = planEffects(planChoreography(abendrot, 84), THEMES.jazz);
    expect(new Set(jazz.map((c) => c.kind))).toEqual(new Set(["glitzer", "funken"]));
  });

  it("aktive Effekte inkl. Nachflug, neueste zuerst", () => {
    const q: Cue[] = [
      { kind: "pyro", startMs: 1000, durationMs: 2000, intensity: 1, seed: 1 },
      { kind: "co2", startMs: 2000, durationMs: 1000, intensity: 1, seed: 2 },
    ];
    expect(effectsAt(q, 500)).toEqual([]);
    expect(effectsAt(q, 2500).map((c) => [c.kind, c.ageMs])).toEqual([
      ["co2", 500],
      ["pyro", 1500],
    ]);
    expect(effectsAt(q, 3000 + LINGER_MS.pyro - 1).map((c) => c.kind)).toContain("pyro");
    expect(effectsAt(q, 3000 + LINGER_MS.pyro + 1).map((c) => c.kind)).not.toContain("pyro");
    const extra = dropCues(2600, plan, THEMES.festival);
    expect(extra.map((c) => c.kind).sort()).toEqual(["co2", "flammen", "funken", "pyro"]);
    expect(dropCues(0, plan, THEMES.jazz).map((c) => c.kind)).toEqual(["funken"]);
    expect(effectsAt(q, 2700, 0, extra)[0]!.startMs).toBe(2600);
  });
});

describe("Thema im Licht und als Befehl", () => {
  const plan = planChoreography(neonlicht, 124);
  const base: LightInput = { t: 46_000, anchorMs: null, dropMs: null, energy: 0, micActive: false, strobeAllowed: true };

  it("Jazz dimmt die Moving Heads und schaltet Laser ab", () => {
    const full = lightsAt(neonlicht, plan, 4, base);
    const jazz = lightsAt(neonlicht, plan, 4, { ...base, headLevel: 0.5, lasers: false });
    expect(full.lasers.on).toBe(true);
    expect(jazz.lasers.on).toBe(false);
    expect(jazz.heads[1]!.intensity).toBeCloseTo(full.heads[1]!.intensity * 0.5);
  });

  it("Bühnen-Befehl (Alexa) ändert die Einstellung", () => {
    expect(settingsPatchFor({ type: "buehne", value: "weltraum" })).toEqual({ stage: "weltraum" });
    expect(settingsPatchFor({ type: "buehne", value: "disco" })).toBeNull();
    expect(commandSchema.safeParse({ type: "buehne", value: "jazz" }).success).toBe(true);
    expect(commandSchema.safeParse({ type: "buehne", value: "disco" }).success).toBe(false);
  });
});

describe("Remix: Bühne und Licht ziehen mit dem DJ um", () => {
  const song = (genres: string[], title: string, over: Partial<typeof neonlicht> = {}) => ({
    ...neonlicht,
    show: undefined,
    track: { ...neonlicht.track, title },
    artists: [{ ...neonlicht.artists[0]!, genres }],
    music: { ...neonlicht.music, genres: [] },
    ...over,
  });
  const REMIX = "X (Fedde Le Grand Remix)";

  it("Club statt Festival, Stadion oder Jazzkeller; Bühnen für DJs bleiben", () => {
    for (const g of ["hard rock", "pop rock", "soul", "classical", "irgendwas"])
      expect(themeFor(song([g], REMIX)), g).toBe("club");
    expect(themeFor(song(["hard rock"], "X"))).toBe("festival");
    expect(themeFor(song(["industrial"], REMIX))).toBe("lagerhalle");
    expect(themeFor(song(["tropical house"], REMIX))).toBe("strand");
    const ballade = { music: { ...neonlicht.music, genres: [], typ: "ballade" as const } };
    expect(themeFor(song(["soul"], REMIX, ballade))).toBe("club");
  });

  it("feste Wahl gilt, die Tour des Künstlers nicht; Regie nur, wenn ein DJ dorthin passt", () => {
    const remix = song(["hard rock"], REMIX);
    expect(themeFor(remix, "jazz")).toBe("jazz");
    expect(themeFor(remix, "auto", undefined, "stadion")).toBe("club");
    expect(themeFor(song(["hard rock"], "X"), "auto", undefined, "stadion")).toBe("stadion");
    const regie = (stage: "festival" | "jazz") => ({
      show: { stage, mood: "mittel" as const, genres: [], motto: "x", sections: [] },
    });
    expect(themeFor(song(["soul"], REMIX, regie("festival")))).toBe("festival");
    expect(themeFor(song(["soul"], REMIX, regie("jazz")))).toBe("club");
    // zwei Remixe hintereinander: verwandte Bühne wie bei jedem Song
    expect(themeFor(remix, "auto", "club")).not.toBe("club");
  });

  it("elektronisches Licht statt dem des Originals, Schnitt eher wild", () => {
    const ballade = { music: { ...neonlicht.music, genres: [], typ: "ballade" as const } };
    expect(lichtStilOf(song(["hard rock"], "X")).familie).toBe("rock");
    expect(lichtStilOf(song(["hard rock"], REMIX)).familie).toBe("elektronik");
    expect(lichtStilOf(song(["soul"], REMIX, ballade)).familie).toBe("elektronik");
    expect(handschriftPasst(song(["hard rock"], REMIX)).wild).toBeGreaterThan(1);
  });
});
