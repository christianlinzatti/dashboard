import { describe, expect, it } from "vitest";
import {
  applauseFeel,
  shout,
  APPLAUSE_SWEEP_S,
  clapDepth,
  CLAP_SPOTS,
  COUNTDOWN_MIN_BEATS,
  countdownSchedule,
  countdownStarts,
  CROWD_PAN,
  crowdPan,
  CHANT_VOICES,
  chantVoices,
  surgeCheerEnvelope,
  SURGE_CHEER_S,
  applauseRoom,
  roomImpulse,
  eveningWarmth,
  chantSchedule,
  clapBpm,
  nextBeatS,
  ROAR_BASE,
  ROAR_CHEER,
  applauseSchedule,
  cheerAtS,
  encoreSchedule,
  FAREWELL_AFTER_S,
  FAREWELL_APPLAUSE_S,
  FAREWELL_RISE_S,
  farewellNames,
  NAME_VOICES,
  nameSyllables,
  ROAR_FAREWELL,
  roarEnvelope,
} from "@/lib/live/crowd-sound";

describe("Publikumsgeräusche", () => {
  it("Applaus: viele Klatscher, schwillt an und klingt aus, alles innerhalb der Dauer", () => {
    const claps = applauseSchedule(6, 42);
    expect(claps.length).toBeGreaterThan(150);
    expect(claps.every((c) => c.at >= 0 && c.at < 6 && c.gain >= 0 && c.gain <= 1)).toBe(true);
    const count = (from: number, to: number) => claps.filter((c) => c.at >= from && c.at < to).length;
    expect(count(1.5, 2.5)).toBeGreaterThan(count(0, 1)); // anschwellen
    expect(count(1.5, 2.5)).toBeGreaterThan(count(5, 6)); // ausklingen
    expect(applauseSchedule(6, 42)).toEqual(claps); // deterministisch
  });
  it("Zugabe-Klatschen: im Takt (zwei pro Sekunde), wird lauter", () => {
    const claps = encoreSchedule(4);
    const beats = new Set(claps.map((c) => Math.round(c.at * 2)));
    expect(beats.size).toBe(8);
    const avg = (b: number) => {
      const xs = claps.filter((c) => Math.round(c.at * 2) === b);
      return xs.reduce((s, c) => s + c.gain, 0) / xs.length;
    };
    expect(avg(7)).toBeGreaterThan(avg(0));
  });
  it("Zugabe-Klatschen im Tempo des Songs, auf seinen Schlag", () => {
    expect(clapBpm(120)).toBe(120);
    expect(clapBpm(70)).toBe(140); // langsame Ballade: doppelt so schnell geklatscht
    expect(clapBpm(174)).toBe(87); // Drum & Bass: halbes Tempo
    expect(clapBpm(0)).toBe(120);
    const claps = encoreSchedule(4, 7, 100, 0.2);
    const beats = [...new Set(claps.map((c) => Math.round((c.at - 0.2) / 0.6)))];
    expect(beats).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(claps.every((c) => c.at >= 0.2 && c.at < 4.05)).toBe(true);
    expect(claps.every((c) => Math.abs((c.at - 0.2) / 0.6 - Math.round((c.at - 0.2) / 0.6)) < 0.1)).toBe(true);
    // nächster Schlag: 120 bpm → alle 500 ms, Raster ab 100 ms
    expect(nextBeatS(1000, 120, 100)).toBeCloseTo(0.1);
    expect(nextBeatS(1100, 120, 100)).toBe(0);
    expect(nextBeatS(50, 120, 100)).toBeCloseTo(0.05);
  });
  it("Applaus über den Abend: je mehr Songs schon liefen, desto lauter, mehr Pfiffe und Rufe", () => {
    expect(eveningWarmth(0)).toBe(0);
    expect(eveningWarmth(2)).toBeCloseTo(0.4);
    expect(eveningWarmth(12)).toBe(1);
    expect(applauseFeel(null, 0)).toEqual(applauseFeel(null));
    const [early, late] = [applauseFeel(null, 0), applauseFeel(null, 1)];
    expect(late.volume).toBeCloseTo(early.volume * 1.3);
    expect(late.roar).toBeGreaterThan(early.roar);
    expect(late.whistles).toBe(early.whistles + 2);
    expect(late.shouts).toBe(early.shouts + 3);
    expect(late.tone).toBe(early.tone); // Klangfarbe bleibt die des Publikums
    // Ballade bleibt auch spät leiser als ein früher Rock-Abend
    expect(applauseFeel("ballade", 1).volume).toBeLessThan(applauseFeel("rock", 0).volume);
  });
  it("„Zu-ga-be!“: ab dem zweiten Takt auf 1, 2, 3 – Schlag 4 frei, wird lauter, bleibt in der Dauer", () => {
    const syl = chantSchedule(6, 120, 0.25);
    expect(syl.map((x) => x.text)).toEqual(["Zu", "ga", "be", "Zu", "ga", "be"]);
    expect(syl[0]!.at).toBeCloseTo(0.25 + 2); // Takt 2 (4 Schläge à 0,5 s)
    expect(syl[1]!.at - syl[0]!.at).toBeCloseTo(0.5);
    expect(syl[2]!.dur).toBeGreaterThan(syl[0]!.dur); // „be“ gedehnt
    expect(syl[3]!.gain).toBeGreaterThan(syl[0]!.gain);
    expect(syl.every((x) => x.at + x.dur <= 6 + 0.25)).toBe(true);
    expect(chantSchedule(2)).toEqual([]); // zu kurz: nur Klatschen
  });
  it("Jubel: das Rauschen brandet zum letzten Schlag auf und fällt dann auf den Applaus zurück", () => {
    const at = (env: Array<[number, number]>, s: number) => {
      const i = env.findIndex(([x]) => x >= s);
      if (i <= 0) return env[0]![1];
      const [x0, y0] = env[i - 1]!;
      const [x1, y1] = env[i]!;
      return y0 + ((y1 - y0) * (s - x0)) / (x1 - x0);
    };
    const plain = roarEnvelope(6);
    expect(plain).toEqual([
      [0, 0],
      [1.5, ROAR_BASE],
      [6, 0],
    ]);
    const cheer = roarEnvelope(6, 3.6);
    // Zeiten aufsteigend, alles innerhalb der Dauer, Anfang und Ende still
    expect(cheer.every(([s], i) => i === 0 || s > cheer[i - 1]![0])).toBe(true);
    expect(cheer.at(-1)).toEqual([6, 0]);
    expect(at(cheer, 3.85)).toBeCloseTo(ROAR_CHEER);
    expect(at(cheer, 3.85)).toBeGreaterThan(at(plain, 3.85) * 1.5);
    // vorher und danach wie ohne Jubel
    expect(at(cheer, 1.5)).toBeCloseTo(at(plain, 1.5));
    expect(at(cheer, 5.1)).toBeCloseTo(at(plain, 5.1));
    // Jubel schon im Anschwellen: Spitze bleibt bis zum Höhepunkt des Applauses
    const early = roarEnvelope(6, 0.8);
    expect(early.every(([s], i) => i === 0 || s > early[i - 1]![0])).toBe(true);
    expect(Math.max(...early.map(([, v]) => v))).toBeCloseTo(ROAR_CHEER);
    // unbrauchbare Zeiten: normaler Applaus
    expect(roarEnvelope(6, -1)).toEqual(plain);
    expect(roarEnvelope(6, 5.5)).toEqual(plain);
    expect(roarEnvelope(6, Number.NaN)).toEqual(plain);
  });
  it("Abschied: die Menge ruft die Namen der Sänger – Vorname in Silben, ein einzelner Name zweimal", () => {
    const syl = (n: string) => nameSyllables(n).map((x) => x.text);
    expect(syl("Mira Sol")).toEqual(["Mi", "ra"]);
    expect(syl("Kai Vento")).toEqual(["Kai"]);
    expect(syl("The Kooks")).toEqual(["Kooks"]);
    expect(syl("AnnenMayKantereit")).toEqual(["An", "nen"]);
    expect(syl("2Pac")).toEqual(["Pac"]);
    expect(nameSyllables("Mrs")).toEqual([]);
    expect(nameSyllables("Mira")[1]).toMatchObject({ vowel: "a" });
    const two = farewellNames(["Mira Sol", "Kai Vento", "Dritte"], 6, 8.2);
    expect(two.map((x) => x.text)).toEqual(["Mi", "ra", "Kai"]);
    expect(two.every((x, i) => i === 0 || x.at >= two[i - 1]!.at + two[i - 1]!.dur)).toBe(true);
    expect(two.every((x) => x.voices === NAME_VOICES && x.pan === undefined)).toBe(true);
    expect(two[0]!.at).toBe(6);
    // die letzte Silbe eines Namens wird gedehnt und lauter gerufen
    expect(two[1]!.dur).toBeGreaterThan(two[0]!.dur);
    expect(two[1]!.gain).toBeGreaterThan(two[0]!.gain);
    expect(farewellNames(["Mira Sol"], 6, 8.2).map((x) => x.text)).toEqual(["Mi", "ra", "Mi", "ra"]);
    // was nicht mehr in den Applaus passt, fällt weg
    const late = farewellNames(["Mira Sol", "Kai Vento"], 7.5, 8.2);
    expect(late.map((x) => x.text)).toEqual(["Mi", "ra"]);
    expect(late.every((x) => x.at + x.dur <= 8.2)).toBe(true);
    expect(farewellNames([], 6, 8.2)).toEqual([]);
  });
  it("Abschied: nach dem Jubel ebbt der Applaus ab und flammt beim winkenden Abgang noch einmal auf", () => {
    const at = (env: Array<[number, number]>, s: number) => {
      const i = env.findIndex(([x]) => x >= s);
      const [x0, y0] = env[i - 1]!;
      const [x1, y1] = env[i]!;
      return y0 + ((y1 - y0) * (s - x0)) / (x1 - x0);
    };
    const d = FAREWELL_APPLAUSE_S;
    const cheer = 4.1;
    const bye = cheer + FAREWELL_AFTER_S;
    const env = roarEnvelope(d, cheer, 1, bye);
    expect(env.every(([s], i) => i === 0 || s > env[i - 1]![0])).toBe(true);
    expect(env.at(-1)).toEqual([d, 0]);
    // abgeebbt: kurz vor dem Abschied leiser als ohne
    const without = roarEnvelope(d, cheer);
    expect(at(env, bye)).toBeLessThan(at(without, bye) * 0.75);
    expect(at(env, bye)).toBeLessThan(at(env, cheer + 0.25));
    // flammt auf: deutlich lauter als eben noch, aber unter dem Jubel
    expect(at(env, bye + FAREWELL_RISE_S)).toBeCloseTo(ROAR_FAREWELL);
    expect(ROAR_FAREWELL).toBeGreaterThan(at(env, bye) * 2);
    expect(ROAR_FAREWELL).toBeLessThan(ROAR_CHEER);
    // ohne Platz (zu spät, zu früh): wie ohne Abschied
    expect(roarEnvelope(d, cheer, 1, d - 0.5)).toEqual(without);
    expect(roarEnvelope(d, cheer, 1, cheer + 0.5)).toEqual(without);
    // die Klatscher flammen mit auf
    const claps = applauseSchedule(d, 42, bye);
    const plainClaps = applauseSchedule(d, 42);
    const count = (cs: typeof claps, from: number, to: number) => cs.filter((c) => c.at >= from && c.at < to).length;
    const loud = (cs: typeof claps, from: number, to: number) =>
      cs.filter((c) => c.at >= from && c.at < to).reduce((s, c) => s + c.gain, 0);
    expect(count(claps, bye + 0.2, bye + 1)).toBeGreaterThan(count(plainClaps, bye + 0.2, bye + 1) * 1.5);
    expect(loud(claps, bye + 0.2, bye + 1)).toBeGreaterThan(loud(plainClaps, bye + 0.2, bye + 1) * 2);
    expect(claps.every((c) => c.at >= 0 && c.at < d && c.gain <= 1)).toBe(true);
    // davor wie ohne Abschied
    expect(claps.filter((c) => c.at < bye)).toEqual(plainClaps.filter((c) => c.at < bye));
  });
  it("Jubel-Zeitpunkt: drei Viertel des letzten Schlags vor Songende", () => {
    // 4,5 s vor Ende, 120 bpm (500 ms je Schlag): Jubel nach 4,125 s
    expect(cheerAtS(4500, 500)).toBeCloseTo(4.125);
  });
  it("Applaus nach Publikum: Ballade leiser und wärmer, Rock lauter, heller, mehr Pfiffe", async () => {
    const { crowdStyleFor } = await import("@/lib/stage/band");
    const [ballade, neutral, rock] = [applauseFeel("ballade"), applauseFeel(null), applauseFeel("rock")];
    expect(neutral).toEqual({ volume: 1, roar: 1, tone: 900, whistles: 3, shouts: 0 });
    for (const k of ["volume", "roar", "tone", "whistles"] as const) {
      expect(ballade[k]).toBeLessThan(neutral[k]);
      expect(rock[k]).toBeGreaterThan(neutral[k]);
    }
    // die Hüllkurve wird nur skaliert
    const env = roarEnvelope(6, 3.6, rock.roar);
    expect(env.map(([s]) => s)).toEqual(roarEnvelope(6, 3.6).map(([s]) => s));
    expect(Math.max(...env.map(([, v]) => v))).toBeCloseTo(ROAR_CHEER * rock.roar);
    // Stil wie in der Choreografie
    const song = (genres: string[], mood?: "ruhig" | "mittel" | "energetisch") => ({
      music: { genres, mood },
      artists: [{ genres: ["pop"] }],
    });
    expect(crowdStyleFor(song(["rock"]) as never)).toBe("rock");
    expect(crowdStyleFor(song(["pop"], "ruhig") as never)).toBe("ballade");
    expect(crowdStyleFor(song([]) as never)).toBe(null);
  });
});

describe("Nachhall des Applauses", () => {
  it("Raum nach Bühne und Publikum: draußen kurz, in Hallen länger, in der Kathedrale lang", () => {
    const strand = applauseRoom("strand", 0.7);
    const halle = applauseRoom("lagerhalle", 0.85);
    const kirche = applauseRoom("kathedrale", 0.5);
    expect(strand.decayS).toBeLessThan(halle.decayS);
    expect(halle.decayS).toBeLessThan(kirche.decayS);
    expect(strand.wet).toBeLessThan(halle.wet);
    expect(halle.wet).toBeLessThan(kirche.wet);
    // je größer das Publikum, desto größer der Raum
    expect(applauseRoom("club", 1).decayS).toBeGreaterThan(applauseRoom("club", 0.3).decayS);
    expect(applauseRoom("stadion", 1).decayS).toBeGreaterThan(applauseRoom("festival", 0.3).decayS);
    // ohne Bühne: mittlerer Raum
    expect(applauseRoom(undefined).decayS).toBeGreaterThan(0.5);
  });

  it("Impulsantwort klingt in der Nachhallzeit um 60 dB ab", () => {
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const ir = roomImpulse(8000, 1.5, rnd);
    expect(ir.length).toBe(12000);
    const rms = (a: Float32Array) => Math.sqrt(a.reduce((x, v) => x + v * v, 0) / a.length);
    const head = rms(ir.subarray(0, 400));
    const tail = rms(ir.subarray(ir.length - 400));
    expect(head).toBeGreaterThan(0.3);
    expect(tail / head).toBeLessThan(0.002);
  });
});

describe("Sprechchor schwillt an", () => {
  it("erst rufen zwei, mit jedem Takt zwei mehr – bis der ganze Chor ruft", () => {
    expect(chantVoices(1)).toBe(2);
    expect(chantVoices(2)).toBe(4);
    expect(chantVoices(10)).toBe(CHANT_VOICES);
    const syl = chantSchedule(12, 120, 0);
    const counts = syl.map((x) => x.voices!);
    // nie weniger als davor, die drei Silben eines Takts gleich viele Stimmen
    counts.forEach((v, i) => i && expect(v).toBeGreaterThanOrEqual(counts[i - 1]!));
    expect(counts[0]).toBe(2);
    expect(counts[0]).toBe(counts[2]);
    expect(counts.at(-1)).toBe(CHANT_VOICES);
  });
});

describe("Jubel beim Wiedereinsatz", () => {
  it("brandet in einer Fünftelsekunde auf und klingt bis zum Ende ab", () => {
    const env = surgeCheerEnvelope();
    expect(env[0]).toEqual([0, 0]);
    const peak = Math.max(...env.map(([, v]) => v));
    expect(env.find(([, v]) => v === peak)![0]).toBeLessThanOrEqual(0.2);
    expect(peak).toBeGreaterThan(ROAR_BASE);
    expect(env.at(-1)).toEqual([SURGE_CHEER_S, 0]);
  });
});

describe("Rufer und Pfeifer im Stereobild", () => {
  it("stehen irgendwo links oder rechts in der Menge, nie ganz außen", () => {
    expect(crowdPan(() => 0)).toBeCloseTo(-CROWD_PAN);
    expect(crowdPan(() => 1)).toBeCloseTo(CROWD_PAN);
    expect(crowdPan(() => 0.5)).toBeCloseTo(0);
    expect(CROWD_PAN).toBeLessThan(1);
  });
});

describe("Countdown vor dem Wiedereinsatz", () => {
  it("nur in langen bekannten Breaks, „Eins“ auf dem letzten Schlag vor dem Einsatz", () => {
    const beat = 500;
    const long = { startMs: 10_000, endMs: 10_000 + COUNTDOWN_MIN_BEATS * beat };
    const short = { startMs: 20_000, endMs: 20_000 + 2 * beat };
    expect(countdownStarts([long, short], beat)).toEqual([long.endMs - 3 * beat]);
    const syl = countdownSchedule(0.5, 0.2);
    expect(syl.map((x) => x.text)).toEqual(["Drei", "Zwei", "Eins"]);
    expect(syl.map((x) => x.at)).toEqual([0.2, 0.7, 1.2]);
    // die „Eins“ endet vor dem Einsatz (drei Schläge nach dem Beginn)
    expect(syl[2]!.at + syl[2]!.dur).toBeLessThanOrEqual(0.2 + 3 * 0.5);
    // immer lauter, der ganze Chor (keine Stimmenzahl = alle)
    expect(syl[2]!.gain).toBeGreaterThan(syl[0]!.gain);
    expect(syl.every((x) => x.voices === undefined)).toBe(true);
  });
});

describe("Klatschen im Stereobild", () => {
  it("die Plätze der Klatscher reichen von links bis rechts, symmetrisch um die Mitte", () => {
    expect(Math.min(...CLAP_SPOTS)).toBe(-1);
    expect(Math.max(...CLAP_SPOTS)).toBe(1);
    expect(CLAP_SPOTS.reduce<number>((a, b) => a + b, 0)).toBe(0);
  });
});

describe("Applaus läuft von vorn nach hinten", () => {
  it("vorne lauter, heller und früher als hinten", () => {
    const front = clapDepth(0);
    const back = clapDepth(1);
    expect(front).toEqual({ gain: 1, freq: 1, delayS: 0 });
    expect(back.gain).toBeLessThan(front.gain);
    expect(back.freq).toBeLessThan(front.freq);
    expect(back.delayS).toBe(APPLAUSE_SWEEP_S);
    expect(clapDepth(0.5).delayS).toBeCloseTo(APPLAUSE_SWEEP_S / 2);
    expect(clapDepth(2)).toEqual(back);
  });
});

describe("Bravo bei Balladen", () => {
  it("Balladen-Publikum ruft „Bra-vo!“ (zwei Silben vom selben Platz), sonst „Wuh!“", () => {
    expect(shout("rock", 1, 0.5, 0.4, 0.3)).toEqual([{ at: 1, dur: 0.5, vowel: "u", text: "Wuh", gain: 0.4, pan: 0.3 }]);
    expect(shout(null, 1, 0.5, 0.4).map((x) => x.text)).toEqual(["Wuh"]);
    const bravo = shout("ballade", 1, 0.5, 0.4, -0.2);
    expect(bravo.map((x) => x.text)).toEqual(["Bra", "vo"]);
    expect(bravo.map((x) => x.vowel)).toEqual(["a", "o"]);
    // „vo“ direkt nach „Bra“, gedehnt und etwas leiser (Betonung auf der ersten Silbe), beide vom selben Platz
    expect(bravo[1]!.at).toBeCloseTo(bravo[0]!.at + bravo[0]!.dur);
    expect(bravo[1]!.dur).toBeGreaterThan(bravo[0]!.dur);
    expect(bravo[1]!.gain).toBeLessThan(bravo[0]!.gain);
    expect(bravo.every((x) => x.pan === -0.2)).toBe(true);
    // Balladen rufen schon zu Beginn des Abends ein „Bravo“
    expect(applauseFeel("ballade").shouts).toBeGreaterThan(0);
  });
});
