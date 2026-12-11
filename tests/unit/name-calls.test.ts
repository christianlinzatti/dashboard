import { describe, expect, it } from "vitest";
import { EXIT_BARS } from "@/lib/dance/evaluate";
import {
  ENCORE_CALL_VOICES,
  FINAL_CALL_VOICES,
  LEAD_CHEER_TAIL_S,
  leadCheerEnvelope,
  NAME_VOICES,
  nameCallSyllables,
  ROAR_CHEER,
} from "@/lib/live/crowd-sound";
import { curtainCallAt } from "@/lib/dance/gestures";
import { planChoreography } from "@/lib/dance/plan";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import {
  cheerClapAt,
  cheerFor,
  cheerTurn,
  callerTurn,
  encoreCalls,
  BANDS_FADE_MS,
  BANDS_RISE_MS,
  BLINK_RISE_MS,
  encoreBandsAt,
  encoreBlinkAt,
  encoreFistAt,
  encoreLeapAt,
  LEAD_SIGN_RISE_MS,
  leadSignAt,
  SIGN_TOSS_BEATS,
  signTossAt,
  SIGN_RAISE_BEATS,
  SIGN_RAISE_HEIGHT,
  signRaiseAt,
  finalNameCall,
  frontRowLeapAt,
  frontHandsAt,
  FRONT_HOLD_BEATS,
  FRONT_UP_BEATS,
  FRONT_LEAP_BEATS,
  FRONT_ROW_RADIUS,
  LEAP_MS,
  FIST_FADE_MS,
  heartAt,
  NAME_BOW,
  NAME_BOW_MS,
  nameBowAt,
  leadCheerWindow,
  NAME_LAST_MS,
  nameCalls,
  nameSyllables,
  SIGN_SPIN_BEATS,
  SIGN_CHAIN_BEATS,
  SIGN_SPIN_HOLD,
  SIGN_SPIN_TURN,
  signBowAt,
  signWiggleAt,
  thumbsUpAt,
  signThanksAt,
  shoulderPatAt,
  patBackAt,
  signLaughAt,
  neighborLaughAt,
  LAUGH_REPLY,
  LAUGH_BACK,
  PAT_SHRUG,
  PAT_TAPS,
  PAT_DIP,
  signSpinAt,
  singersOf,
  waveBackAt,
} from "@/lib/stage/name-calls";

const c = { durationMs: 200_000, beatMs: 500, barMs: 2000 };
const wave = c.durationMs - EXIT_BARS * c.barMs;
const bow = c.durationMs - c.barMs;

describe("Namensrufe beim Abschied", () => {
  it("Vorname in Silben – Artikel übersprungen, Binnenmajuskeln und Konsonanten getrennt", () => {
    const syl = (n: string) => nameSyllables(n).map((x) => x.text);
    expect(syl("Mira Sol")).toEqual(["Mi", "ra"]);
    expect(syl("Kai Vento")).toEqual(["Kai"]);
    expect(syl("The Kooks")).toEqual(["Kooks"]);
    expect(syl("AnnenMayKantereit")).toEqual(["An", "nen"]);
    expect(syl("2Pac")).toEqual(["Pac"]);
    expect(nameSyllables("Mrs")).toEqual([]);
    expect(nameSyllables("Mira")[1]).toMatchObject({ vowel: "a" });
  });

  it("Sänger: Lead vor Feature, Backup-Tänzer nicht, Namen aus den Künstlern", () => {
    const song = {
      cast: [
        { avatarId: "b", artistId: "2", role: "feature" },
        { avatarId: "x", role: "backup" },
        { avatarId: "a", artistId: "1", role: "lead" },
      ],
      artists: [
        { spotifyId: "1", name: "Mira Sol" },
        { spotifyId: "2", name: "Kai Vento" },
      ],
    };
    expect(singersOf(song)).toEqual([
      { id: "a", name: "Mira Sol" },
      { id: "b", name: "Kai Vento" },
    ]);
    expect(singersOf(neonlicht).length).toBeGreaterThan(0);
  });

  it("im Winken des Abgangs, nacheinander, fertig einen Schlag vor der Verbeugung", () => {
    const calls = nameCalls(c, [
      { id: "a", name: "Mira Sol" },
      { id: "b", name: "Kai Vento" },
      { id: "c", name: "Dritte" },
    ]);
    expect(calls.map((x) => x.id)).toEqual(["a", "b"]);
    expect(calls[0]!.atMs).toBe(wave - c.beatMs);
    expect(calls[1]!.atMs).toBeGreaterThan(calls[0]!.endMs);
    expect(calls.every((x) => x.endMs <= bow - c.beatMs && x.waveUntilMs <= bow - c.beatMs)).toBe(true);
    expect(calls[0]!.syllables.map((s) => s.text)).toEqual(["Mi", "ra"]);
    // letzte Silbe gedehnt
    expect(calls[0]!.syllables[1]).toMatchObject({ last: true, durMs: NAME_LAST_MS });
    // ein einzelner Sänger wird zweimal gerufen
    expect(nameCalls(c, [{ id: "a", name: "Mira" }]).map((x) => x.id)).toEqual(["a", "a"]);
    // schnelles Tempo: nur, was passt
    const fast = { durationMs: 200_000, beatMs: 300, barMs: 1200 };
    const short = nameCalls(fast, [
      { id: "a", name: "Mira Sol" },
      { id: "b", name: "Kai Vento" },
    ]);
    expect(short.length).toBeLessThan(2);
    expect(short.every((x) => x.endMs <= fast.durationMs - fast.barMs - fast.beatMs)).toBe(true);
    expect(nameCalls({ ...c, durationMs: 0 }, [{ id: "a", name: "Mira" }])).toEqual([]);
    expect(nameCalls(c, [])).toEqual([]);
  });

  it("wer gerufen wird, winkt zurück – ab der zweiten Silbe, vor dem Händefassen wieder unten", () => {
    const calls = nameCalls(c, [
      { id: "a", name: "Mira Sol" },
      { id: "b", name: "Kai Vento" },
    ]);
    const [a, b] = calls;
    expect(waveBackAt(calls, "a", a!.atMs)).toBe(0);
    expect(waveBackAt(calls, "a", a!.endMs)).toBeCloseTo(1);
    expect(waveBackAt(calls, "b", a!.endMs)).toBe(0);
    expect(waveBackAt(calls, "b", b!.endMs)).toBeCloseTo(1);
    expect(waveBackAt(calls, "x", b!.endMs)).toBe(0);
    for (const id of ["a", "b"]) expect(waveBackAt(calls, id, bow - c.beatMs)).toBe(0);
    // die Reihe fasst erst danach die Hände
    const plan = planChoreography(neonlicht, 124);
    const ids = plan.order;
    const pos = () => Object.fromEntries(ids.map((id, i) => [id, [i - 1, 0] as [number, number]]));
    const real = nameCalls(plan, singersOf(neonlicht));
    expect(real.length).toBeGreaterThan(0);
    for (const call of real) {
      const s = curtainCallAt(plan, call.waveUntilMs - 1, ids, pos);
      expect(Object.values(s.hands).every((h) => h.amount === 0)).toBe(true);
    }
  });

  it("Ton: Silben des Chors ab der Songzeit, letzte Silbe lauter, Vergangenes fällt weg", () => {
    const calls = nameCalls(c, [{ id: "a", name: "Mira Sol" }]);
    const from = calls[0]!.atMs - 400;
    const syl = nameCallSyllables(calls, from);
    expect(syl.map((s) => s.text)).toEqual(["Mi", "ra", "Mi", "ra"]);
    expect(syl[0]!.at).toBeCloseTo(0.4);
    expect(syl.every((s) => s.voices === NAME_VOICES && s.pan === undefined)).toBe(true);
    expect(syl[1]!.gain).toBeGreaterThan(syl[0]!.gain);
    expect(nameCallSyllables(calls, calls[1]!.atMs + 1).map((s) => s.text)).toEqual(["ra"]);
  });

  it("winkt der Lead zurück, johlt die Menge lauter – genau so lange, wie er winkt", () => {
    const calls = nameCalls(c, [
      { id: "a", name: "Mira Sol" },
      { id: "b", name: "Kai Vento" },
    ]);
    const win = leadCheerWindow(calls, "a")!;
    expect(waveBackAt(calls, "a", win.fromMs - 1)).toBe(0);
    expect(waveBackAt(calls, "a", win.fromMs + 200)).toBeGreaterThan(0.9);
    expect(win.untilMs).toBe(calls[0]!.waveUntilMs);
    expect(leadCheerWindow(calls, "x")).toBeNull();
    expect(leadCheerWindow(calls, undefined)).toBeNull();
    const env = leadCheerEnvelope((win.untilMs - win.fromMs) / 1000);
    expect(env[0]).toEqual([0, 0]);
    expect(Math.max(...env.map(([, v]) => v))).toBeCloseTo(ROAR_CHEER);
    expect(env.at(-1)![1]).toBe(0);
    expect(env.at(-1)![0]).toBeCloseTo((win.untilMs - win.fromMs) / 1000 + LEAD_CHEER_TAIL_S);
    expect(env.every(([s], i) => i === 0 || s > env[i - 1]![0])).toBe(true);
    // sehr kurzes Winken: trotzdem ein hörbares Johlen
    expect(leadCheerEnvelope(0.05).every(([s], i, e) => i === 0 || s > e[i - 1]![0])).toBe(true);
  });
});

describe("Crew feiert den Gerufenen", () => {
  const calls = [
    { id: "a", atMs: 10_000, waveUntilMs: 12_000 },
    { id: "b", atMs: 12_000, waveUntilMs: 14_000 },
  ] as unknown as Parameters<typeof cheerFor>[0];
  it("dreht sich zum Gerufenen – nie zu sich selbst – und blendet ein und aus", () => {
    expect(cheerFor(calls, "x", 9_000)).toBeNull();
    expect(cheerFor(calls, "x", 11_000)).toEqual({ to: "a", w: 1 });
    expect(cheerFor(calls, "x", 10_010)!.w).toBeLessThan(1);
    expect(cheerFor(calls, "a", 11_000)).toBeNull();
    expect(cheerFor(calls, "a", 13_000)).toMatchObject({ to: "b" });
    const pos = { a: [-2, 0], b: [2, 0], x: [0, 0] } as const;
    expect(cheerTurn(calls, "x", pos, 11_000)).toBeLessThan(0);
    expect(cheerTurn(calls, "x", pos, 13_000)).toBeGreaterThan(0);
    expect(Math.abs(cheerTurn(calls, "x", pos, 13_000))).toBeLessThanOrEqual(Math.PI / 2);
    expect(cheerTurn(calls, "x", pos, 20_000)).toBe(0);
    expect(cheerTurn(calls, "fehlt", pos, 11_000)).toBe(0);
  });
  it("klatscht zwei Mal je Schlag", () => {
    expect(cheerClapAt(0, 500)).toBeCloseTo(0);
    expect(cheerClapAt(125, 500)).toBeCloseTo(1);
    expect(cheerClapAt(250, 500)).toBeCloseTo(0);
    expect(cheerClapAt(375, 500)).toBeCloseTo(1);
  });
});

describe("Hand aufs Herz beim eigenen Namen", () => {
  const calls = [{ id: "a", atMs: 10_000, waveUntilMs: 12_000 }] as unknown as Parameters<typeof heartAt>[0];
  it("ab der ersten Silbe bis zum Ende des Winkens – nur der Gerufene", () => {
    expect(heartAt(calls, "a", 9_999)).toBe(0);
    expect(heartAt(calls, "a", 10_050)).toBeGreaterThan(0);
    expect(heartAt(calls, "a", 10_050)).toBeLessThan(1);
    expect(heartAt(calls, "a", 11_000)).toBe(1);
    expect(heartAt(calls, "a", 12_000)).toBe(0);
    expect(heartAt(calls, "b", 11_000)).toBe(0);
  });
});

describe("Verbeugung zu den Rufern", () => {
  const calls = [{ id: "a", atMs: 10_000, endMs: 11_000, waveUntilMs: 12_000 }] as unknown as Parameters<typeof nameBowAt>[0];
  const from = 11_000 - NAME_LAST_MS;
  it("kurz zur gedehnten letzten Silbe, hin und zurück – nur der Gerufene", () => {
    expect(nameBowAt(calls, "a", from)).toBe(0);
    expect(nameBowAt(calls, "a", from + NAME_BOW_MS / 2)).toBeCloseTo(NAME_BOW);
    expect(nameBowAt(calls, "a", from + NAME_BOW_MS)).toBe(0);
    expect(nameBowAt(calls, "b", from + NAME_BOW_MS / 2)).toBe(0);
  });
  it("dreht sich zur Mitte des Publikums: von links nach rechts, von rechts nach links", () => {
    const pos = { a: [-2, 0], b: [2, 0] } as const;
    expect(callerTurn(calls, "a", pos, 11_000)).toBeGreaterThan(0);
    expect(callerTurn(calls, "a", { a: [2, 0] }, 11_000)).toBeLessThan(0);
    expect(callerTurn(calls, "a", { a: [0, 0] }, 11_000)).toBe(0);
    expect(callerTurn(calls, "b", pos, 11_000)).toBe(0);
    expect(callerTurn(calls, "a", pos, 13_000)).toBe(0);
  });
});

describe("„Zugabe!“ nach dem letzten Namen", () => {
  it("auf den Schlägen nach dem letzten Ruf, ganze „Zu-ga-be!“ bis zum Songende", () => {
    for (const bpm of [90, 124, 160]) {
      const song = planChoreography(neonlicht, bpm);
      const calls = nameCalls(song, singersOf(neonlicht));
      const enc = encoreCalls(calls, song);
      expect(enc.length).toBeGreaterThanOrEqual(3);
      expect(enc.length % 3).toBe(0);
      expect(enc.map((s) => s.text).slice(0, 3)).toEqual(["Zu", "ga", "be"]);
      // nach dem letzten Namen, auf dem Schlagraster vom Songende aus, vor dem Ende fertig
      expect(enc[0]!.atMs).toBeGreaterThan(calls.at(-1)!.endMs);
      for (const syl of enc) {
        const beatsToEnd = (song.durationMs! - syl.atMs) / song.beatMs;
        expect(beatsToEnd - Math.round(beatsToEnd)).toBeCloseTo(0);
        expect(syl.atMs + syl.durMs).toBeLessThanOrEqual(song.durationMs! + 1e-6);
      }
      expect(enc.filter((s) => s.last).map((s) => s.text)).toEqual(Array(enc.length / 3).fill("be"));
    }
    expect(encoreCalls([], { durationMs: 200_000, beatMs: 500 })).toEqual([]);
  });
  it("Fäuste: oben während der Rufe, Stoß zu jeder Silbe, abklingend", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const first = enc[0]!;
    const end = enc.at(-1)!.atMs + enc.at(-1)!.durMs;
    expect(encoreFistAt(enc, first.atMs - FIST_FADE_MS - 1)).toEqual({ weight: 0, punch: 0 });
    expect(encoreFistAt(enc, first.atMs).weight).toBe(1);
    expect(encoreFistAt(enc, first.atMs).punch).toBeCloseTo(1);
    expect(encoreFistAt(enc, first.atMs + 300).punch).toBeLessThan(0.3);
    expect(encoreFistAt(enc, enc[1]!.atMs).punch).toBeCloseTo(1);
    expect(encoreFistAt(enc, end + 1).weight).toBe(0);
    expect(encoreFistAt([], 1000)).toEqual({ weight: 0, punch: 0 });
  });
  it("zum letzten „be!“ springen alle einmal gemeinsam", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const last = enc.at(-1)!;
    expect(last.text).toBe("be");
    expect(encoreLeapAt(enc, last.atMs)).toBe(0);
    expect(encoreLeapAt(enc, last.atMs + LEAP_MS / 2)).toBeCloseTo(1);
    expect(encoreLeapAt(enc, last.atMs + LEAP_MS / 4)).toBeCloseTo(0.75);
    expect(encoreLeapAt(enc, last.atMs + LEAP_MS)).toBe(0);
    // nicht zu früheren „be!“
    for (const s of enc.slice(0, -1)) expect(encoreLeapAt(enc, s.atMs + LEAP_MS / 2)).toBe(0);
    // vor dem Songende wieder gelandet
    expect(last.atMs + LEAP_MS).toBeLessThanOrEqual(song.durationMs!);
    expect(encoreLeapAt([], 1000)).toBe(0);
  });
  it("zum Sprung recken alle ihr Armband hoch – kurz davor hinauf, nach der Landung klingt es aus", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const last = enc.at(-1)!;
    expect(encoreBandsAt(enc, last.atMs - BANDS_RISE_MS)).toBe(0);
    expect(encoreBandsAt(enc, last.atMs - BANDS_RISE_MS / 2)).toBeCloseTo(0.5);
    // während des ganzen Sprungs oben
    for (const k of [0, 0.5, 1]) expect(encoreBandsAt(enc, last.atMs + k * LEAP_MS)).toBe(1);
    expect(encoreBandsAt(enc, last.atMs + LEAP_MS + BANDS_FADE_MS / 2)).toBeCloseTo(0.5);
    expect(encoreBandsAt(enc, last.atMs + LEAP_MS + BANDS_FADE_MS)).toBe(0);
    // nicht zu früheren Silben
    for (const s of enc.slice(0, -1)) expect(encoreBandsAt(enc, s.atMs)).toBe(0);
    expect(encoreBandsAt([], 1000)).toBe(0);
    // der Lead hat eine Farbe für die Bänder
    expect(singersOf(neonlicht)[0]?.color).toMatch(/^#[0-9a-f]{6}$/i);
  });
  it("nach der Landung blinken die Armbänder im Applaus weiter – bis zum Songende", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const land = enc.at(-1)!.atMs + LEAP_MS;
    const end = song.durationMs!;
    expect(encoreBlinkAt(enc, land, end)).toBe(0);
    expect(encoreBlinkAt(enc, land + BLINK_RISE_MS / 2, end)).toBeCloseTo(0.5);
    expect(encoreBlinkAt(enc, end - 1, end)).toBe(1);
    expect(encoreBlinkAt(enc, end, end)).toBe(0);
    // genug Zeit für ein paar Klatscher
    expect(end - land).toBeGreaterThan(1.5 * song.beatMs);
    // die Arme sind dann unten, die Hände frei zum Klatschen
    expect(encoreBandsAt(enc, land + BANDS_FADE_MS)).toBe(0);
    expect(encoreBlinkAt([], 1000, end)).toBe(0);
  });
  it("zum Sprung recken die Schilderträger das Schild mit dem Namen des Leads hoch – bis zum Songende", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const last = enc.at(-1)!;
    const end = song.durationMs!;
    expect(leadSignAt(enc, last.atMs, end)).toBe(0);
    expect(leadSignAt(enc, last.atMs + LEAD_SIGN_RISE_MS / 2, end)).toBeCloseTo(0.5);
    expect(leadSignAt(enc, last.atMs + LEAD_SIGN_RISE_MS, end)).toBe(1);
    expect(leadSignAt(enc, end - 1, end)).toBe(1);
    expect(leadSignAt(enc, end, end)).toBe(0);
    for (const s of enc.slice(0, -1)) expect(leadSignAt(enc, s.atMs + 10, end)).toBe(0);
    expect(leadSignAt([], 1000, end)).toBe(0);
  });
  it("Schilder fliegen zum vorletzten Klatscher und werden zum letzten alle gleichzeitig hochgereckt", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    const from = end - 2 * b;
    expect(signTossAt(enc, from, end, b)).toBe(0);
    expect(signTossAt(enc, from + 0.5 * SIGN_TOSS_BEATS * b, end, b)).toBeCloseTo(0.5);
    expect(signTossAt(enc, from + SIGN_TOSS_BEATS * b + 1, end, b)).toBe(0);
    expect(signTossAt([], from + 0.5 * b, end, b)).toBe(0);
    // dann zeigen alle schon den Namen des Leads
    expect(leadSignAt(enc, from, end)).toBe(1);
    // gefangen, bevor sie zum letzten Klatscher hochgereckt werden
    expect(from + SIGN_TOSS_BEATS * b).toBeLessThan(end - b);
    expect(signRaiseAt(enc, end - b - 1, end, b)).toBe(0);
    expect(signRaiseAt(enc, end - b + 0.5 * SIGN_RAISE_BEATS * b, end, b)).toBeCloseTo(0.5);
    expect(signRaiseAt(enc, end - b + SIGN_RAISE_BEATS * b, end, b)).toBe(1);
    expect(signRaiseAt(enc, end - 1, end, b)).toBe(1);
    expect(signRaiseAt(enc, end, end, b)).toBe(0);
    expect(signRaiseAt([], end - 1, end, b)).toBe(0);
    expect(SIGN_RAISE_HEIGHT).toBeGreaterThan(0.2);
  });
  it("zum letzten Namensruf springt die vorderste Reihe einmal gemeinsam hoch", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    const fin = finalNameCall(enc, singersOf(neonlicht)[0]!.name, song);
    // abgesprungen auf die erste Silbe, Scheitel in der Mitte, gelandet vor dem Songende
    expect(frontRowLeapAt(enc, fin[0]!.atMs, end, b)).toBe(0);
    expect(frontRowLeapAt(enc, fin[0]!.atMs + 0.5 * FRONT_LEAP_BEATS * b, end, b)).toBeCloseTo(1);
    expect(frontRowLeapAt(enc, end - b + FRONT_LEAP_BEATS * b + 1, end, b)).toBe(0);
    expect(FRONT_LEAP_BEATS).toBeLessThan(1);
    expect(frontRowLeapAt(enc, end - 1, end, b)).toBe(0);
    // nicht schon beim Sprung zum letzten „be!“, ohne Zugabe-Rufe gar nicht
    expect(frontRowLeapAt(enc, enc.at(-1)!.atMs + 100, end, b)).toBe(0);
    expect(frontRowLeapAt([], end - 0.5 * b, end, b)).toBe(0);
    // vorderste Reihe: die Menge beginnt bei 4,9 m
    expect(FRONT_ROW_RADIUS).toBeGreaterThan(5.3);
    expect(FRONT_ROW_RADIUS).toBeLessThan(7);
  });
  it("nach der Landung fasst sich die vorderste Reihe an den Händen und reißt sie zum Songende hoch", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    const land = end - b + FRONT_LEAP_BEATS * b;
    // erst nach der Landung, mit genug Zeit bis zum Songende
    expect(frontRowLeapAt(enc, land - 1, end, b)).toBeGreaterThan(0);
    expect(frontHandsAt(enc, land, end, b)).toEqual({ hold: 0, up: 0 });
    expect(land + (FRONT_HOLD_BEATS + FRONT_UP_BEATS) * b).toBeLessThan(end - 0.05 * b);
    const held = frontHandsAt(enc, land + FRONT_HOLD_BEATS * b, end, b);
    expect(held.hold).toBe(1);
    expect(held.up).toBe(0);
    expect(frontHandsAt(enc, land + (FRONT_HOLD_BEATS + 0.5 * FRONT_UP_BEATS) * b, end, b).up).toBeCloseTo(0.5);
    // oben bis zum Schluss, danach und ohne Zugabe nichts
    expect(frontHandsAt(enc, end - 1, end, b)).toEqual({ hold: 1, up: 1 });
    expect(frontHandsAt(enc, end, end, b)).toEqual({ hold: 0, up: 0 });
    expect(frontHandsAt([], end - 1, end, b)).toEqual({ hold: 0, up: 0 });
  });
  it("im letzten Takt dreht die vorderste Reihe ihr Schild einmal zur Band um, bevor sie springt", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    expect(signSpinAt(enc, end - SIGN_CHAIN_BEATS * b, end, b)).toBe(0);
    // halb herum zur Band, dort gehalten …
    expect(signSpinAt(enc, end - SIGN_CHAIN_BEATS * b + SIGN_SPIN_TURN * SIGN_SPIN_BEATS * b, end, b)).toBeCloseTo(0.5);
    expect(signSpinAt(enc, end - SIGN_CHAIN_BEATS * b + 0.5 * SIGN_SPIN_BEATS * b, end, b)).toBeCloseTo(0.5);
    // … dann weiter herum
    expect(signSpinAt(enc, end - SIGN_CHAIN_BEATS * b + 0.9 * SIGN_SPIN_BEATS * b, end, b)).toBeGreaterThan(0.75);
    // ganz herum, bevor die Reihe springt – und das Schild steht wieder wie vorher
    expect(signSpinAt(enc, end - SIGN_CHAIN_BEATS * b + SIGN_SPIN_BEATS * b + 1, end, b)).toBe(0);
    expect(SIGN_CHAIN_BEATS - SIGN_SPIN_BEATS).toBeGreaterThanOrEqual(1);
    // lang genug zum Hinsehen: das Dank-Nicken danach dauert gut einen Schlag
    expect(0.55 * SIGN_SPIN_BEATS).toBeGreaterThan(1.3);
    expect(signSpinAt([], end - SIGN_CHAIN_BEATS * b + 0.5 * SIGN_SPIN_BEATS * b, end, b)).toBe(0);
  });
  it("mit der Schrift zur Band neigen die Schilderträger ihr Schild kurz nach vorn, wie eine Verbeugung", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    const at = (u: number) => end - SIGN_CHAIN_BEATS * b + u * SIGN_SPIN_BEATS * b;
    // nur während das Schild zur Band zeigt (halb herum gehalten)
    expect(signBowAt(enc, at(SIGN_SPIN_TURN), end, b)).toBeCloseTo(0, 10);
    expect(signBowAt(enc, at(SIGN_SPIN_TURN + SIGN_SPIN_HOLD / 2), end, b)).toBeCloseTo(1);
    expect(signSpinAt(enc, at(SIGN_SPIN_TURN + SIGN_SPIN_HOLD / 2), end, b)).toBeCloseTo(0.5);
    expect(signBowAt(enc, at(SIGN_SPIN_TURN + SIGN_SPIN_HOLD) + 1, end, b)).toBe(0);
    expect(signBowAt([], at(SIGN_SPIN_TURN + SIGN_SPIN_HOLD / 2), end, b)).toBe(0);
  });
  it("auf das Klatschen der Nachbarn wippt das Schild kurz zu beiden Seiten", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    let first = 0;
    let min = 0;
    let max = 0;
    let bowAtFirst = 0;
    for (let t = end - SIGN_CHAIN_BEATS * b; t < end; t += 1) {
      const v = signWiggleAt(enc, t, end, b);
      if (v !== 0 && !first) [first, bowAtFirst] = [t, signBowAt(enc, t, end, b)];
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    // nach dem Klatschen (das trifft, wenn die Verbeugung am tiefsten ist) – zu beiden Seiten ganz
    expect(bowAtFirst).toBeGreaterThan(0.95);
    expect(max).toBeGreaterThan(0.99);
    expect(min).toBeLessThan(-0.99);
    // vorbei, bevor die Reihe landet und sich an den Händen fasst
    expect(signWiggleAt(enc, end - b + FRONT_LEAP_BEATS * b, end, b)).toBe(0);
    expect(signWiggleAt([], first + 10, end, b)).toBe(0);
  });
  it("nach dem Wippen heben die Nachbarn kurz den Daumen, bevor sie landen und sich an den Händen fassen", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    let first = 0;
    let max = 0;
    let wiggleAtMax = 1;
    for (let t = end - SIGN_CHAIN_BEATS * b; t < end; t += 1) {
      const v = thumbsUpAt(enc, t, end, b);
      if (v > 0 && !first) first = t;
      if (v > max) [max, wiggleAtMax] = [v, Math.abs(signWiggleAt(enc, t, end, b))];
    }
    expect(max).toBeGreaterThan(0.99);
    // nach dem Wippen zu beiden Seiten (das ist dann fast vorbei)
    expect(signWiggleAt(enc, first, end, b)).toBeLessThan(0);
    expect(wiggleAtMax).toBeLessThan(0.5);
    // vor der Landung (dann fasst die Reihe sich an den Händen) wieder unten
    expect(thumbsUpAt(enc, end - b + FRONT_LEAP_BEATS * b, end, b)).toBeCloseTo(0);
    expect(thumbsUpAt([], first + 10, end, b)).toBe(0);
  });
  it("nach dem Daumen hoch nicken die Schilderträger den Nachbarn zum Dank zu – erst links, dann rechts", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    let lastThumb = 0;
    let first = 0;
    let lastThanks = 0;
    let leftAt = 0;
    let rightAt = 0;
    let nodMax = 0;
    for (let t = end - SIGN_CHAIN_BEATS * b; t < end; t += 1) {
      if (thumbsUpAt(enc, t, end, b) > 0) lastThumb = t;
      const { look, nod } = signThanksAt(enc, t, end, b);
      if (nod > 0 && !first) first = t;
      if (nod > 0) lastThanks = t;
      if (look < -0.99 && !leftAt) leftAt = t;
      if (look > 0.99 && !rightAt) rightAt = t;
      nodMax = Math.max(nodMax, nod);
      expect(Math.abs(look)).toBeLessThanOrEqual(1);
    }
    expect(nodMax).toBeGreaterThan(0.99);
    // erst, wenn der Daumen wieder unten ist; vorbei vor dem Songende
    expect(first).toBeGreaterThan(lastThumb);
    expect(lastThanks).toBeLessThan(end - 1);
    expect(leftAt).toBeGreaterThan(0);
    expect(rightAt).toBeGreaterThan(leftAt);
    // zwischen den beiden Seiten kurz geradeaus
    let straight = 1;
    for (let t = leftAt; t < rightAt; t += 1) straight = Math.min(straight, Math.abs(signThanksAt(enc, t, end, b).look));
    expect(straight).toBeLessThan(0.05);
    expect(signThanksAt([], leftAt, end, b)).toEqual({ look: 0, nod: 0 });
  });
  it("zum Dank-Nicken klopft der Nachbar, dem zugenickt wird, dem Schilderträger zweimal auf die Schulter", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    const taps = { 1: 0, [-1]: 0 } as Record<number, number>;
    const wasDown = { 1: false, [-1]: false } as Record<number, boolean>;
    let reachMax = 0;
    for (let t = end - SIGN_CHAIN_BEATS * b; t < end; t += 0.5) {
      const pat = shoulderPatAt(enc, t, end, b);
      const { look, nod } = signThanksAt(enc, t, end, b);
      if (!pat) continue;
      // nur während des Nickens, und es klopft der Nachbar auf der Seite, zu der der Schilderträger schaut
      expect(nod).toBeGreaterThan(0);
      if (Math.abs(look) > 0.05) expect(pat.side).toBe(-Math.sign(look));
      reachMax = Math.max(reachMax, pat.reach);
      expect(pat.tap).toBeGreaterThanOrEqual(0);
      expect(pat.tap).toBeLessThanOrEqual(1);
      // Klopfer zählen: Hand unten auf der Schulter
      const down = pat.tap > 0.99;
      if (down && !wasDown[pat.side]) taps[pat.side]! += 1;
      wasDown[pat.side] = down;
    }
    expect(reachMax).toBeGreaterThan(0.99);
    // der Schilderträger federt dabei ein: höchstens PAT_DIP, nur solange geklopft wird (Shader: PAT_DIP · reach · tap)
    expect(PAT_DIP).toBeGreaterThan(0.03);
    expect(PAT_DIP).toBeLessThan(0.15);
    expect(taps[1]).toBe(PAT_TAPS);
    expect(taps[-1]).toBe(PAT_TAPS);
    expect(shoulderPatAt([], end - 0.2 * b, end, b)).toBeNull();
    expect(shoulderPatAt(enc, end - 0.8 * b, end, b)).toBeNull();
  });
  it("nach dem Schulterklopfen klopft der Schilderträger dem Nachbarn einmal zurück", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    const taps = { 1: 0, [-1]: 0 } as Record<number, number>;
    const wasDown = { 1: false, [-1]: false } as Record<number, boolean>;
    const lastPat = { 1: 0, [-1]: 0 } as Record<number, number>;
    for (let t = end - SIGN_CHAIN_BEATS * b; t < end; t += 0.25) {
      const pat = shoulderPatAt(enc, t, end, b);
      if (pat) lastPat[pat.side] = t;
      const back = patBackAt(enc, t, end, b);
      if (!back) continue;
      // derselbe Nachbar, dem gerade geklopft wurde, und erst wenn dessen Arm fast unten ist
      expect(lastPat[back.side]).toBeGreaterThan(0);
      if (pat) expect(pat.reach).toBeLessThan(0.5);
      expect(back.tap).toBeLessThanOrEqual(1);
      const down = back.tap > 0.99;
      if (down && !wasDown[back.side]) taps[back.side]! += 1;
      wasDown[back.side] = down;
    }
    expect(taps[1]).toBe(1);
    expect(taps[-1]).toBe(1);
    expect(patBackAt([], end - 0.2 * b, end, b)).toBeNull();
    // der Nachbar zuckt dabei mit der Schulter (Shader: PAT_SHRUG · tap) – sichtbar, aber nur ein Zucken
    expect(PAT_SHRUG).toBeGreaterThan(0.03);
    expect(PAT_SHRUG).toBeLessThan(0.12);
  });
  it("beim Zurückklopfen lacht der Schilderträger dem Nachbarn zu (Kopf zurück, mit kleinen Glucksern)", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    let top = 0;
    let dips = 0;
    let prev = 0;
    let rising = true;
    for (let t = end - SIGN_CHAIN_BEATS * b; t < end; t += 0.1) {
      const v = signLaughAt(enc, t, end, b);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      // nur, solange er zurückklopft
      if (v > 0) expect(patBackAt(enc, t, end, b)).not.toBeNull();
      top = Math.max(top, v);
      if (rising && v < prev - 1e-6 && prev > 0.2) {
        dips += 1;
        rising = false;
      } else if (v > prev + 1e-6) rising = true;
      prev = v;
    }
    expect(top).toBeGreaterThan(0.6);
    // gluckst: mehrmals kurz vor und zurück, je Nachbar
    expect(dips).toBeGreaterThanOrEqual(4);
    expect(LAUGH_BACK).toBeGreaterThan(0.15);
    expect(LAUGH_BACK).toBeLessThan(0.6);
    expect(signLaughAt([], end - 0.2 * b, end, b)).toBe(0);
  });
  it("der Nachbar lacht zurück – kurz nach dem Schilderträger, etwas verhaltener", () => {
    const song = planChoreography(neonlicht, 124);
    const enc = encoreCalls(nameCalls(song, singersOf(neonlicht)), song);
    const end = song.durationMs!;
    const b = song.beatMs;
    let top = 0;
    let firstSign = 0;
    let firstReply = 0;
    for (let t = end - SIGN_CHAIN_BEATS * b; t < end; t += 0.1) {
      const v = neighborLaughAt(enc, t, end, b);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(LAUGH_REPLY);
      // nur, solange zurückgeklopft wird (der Nachbar ist im Shader dann gefunden)
      if (v > 0) expect(patBackAt(enc, t, end, b)!.reach).toBeGreaterThan(0);
      if (!firstSign && signLaughAt(enc, t, end, b) > 0) firstSign = t;
      if (!firstReply && v > 0) firstReply = t;
      top = Math.max(top, v);
    }
    expect(top).toBeGreaterThan(0.5);
    expect(firstReply).toBeGreaterThan(firstSign + 1);
    expect(neighborLaughAt([], end - 0.2 * b, end, b)).toBe(0);
  });
  it("zum Hochrecken der Schilder ruft die Menge den Namen des Leads ein letztes Mal, laut im Chor", () => {
    const song = planChoreography(neonlicht, 124);
    const calls = nameCalls(song, singersOf(neonlicht));
    const enc = encoreCalls(calls, song);
    const end = song.durationMs!;
    const b = song.beatMs;
    const lead = singersOf(neonlicht)[0]!.name;
    const fin = finalNameCall(enc, lead, song);
    expect(fin.map((s) => s.text)).toEqual(nameSyllables(lead).map((s) => s.text));
    // im letzten Schlag, zusammen mit dem Hochrecken; die letzte Silbe hält bis zum Songende
    expect(fin[0]!.atMs).toBeCloseTo(end - b);
    expect(signRaiseAt(enc, fin[0]!.atMs + 0.3 * b, end, b)).toBe(1);
    expect(fin.at(-1)!.last).toBe(true);
    expect(fin.at(-1)!.atMs + fin.at(-1)!.durMs).toBeCloseTo(end);
    expect(fin.at(-1)!.durMs).toBeGreaterThan(0.2 * b);
    // lange Namen passen auch hinein
    const long = finalNameCall(enc, "Kalimbarinoleta", song);
    expect(long.length).toBe(3);
    expect(long.at(-1)!.durMs).toBeGreaterThanOrEqual(0.25 * b - 1e-6);
    // ohne Zugabe-Rufe oder Namen nichts
    expect(finalNameCall([], lead, song)).toEqual([]);
    expect(finalNameCall(enc, undefined, song)).toEqual([]);
    // im Chor: lauter und mit mehr Stimmen als „Zu-ga-be!“
    const syl = nameCallSyllables(calls, calls[0]!.atMs, enc, fin);
    const last = syl.filter((s) => s.voices === FINAL_CALL_VOICES);
    expect(last.map((s) => s.text)).toEqual(fin.map((s) => s.text));
    expect(FINAL_CALL_VOICES).toBeGreaterThan(ENCORE_CALL_VOICES);
    expect(Math.min(...last.map((s) => s.gain))).toBeGreaterThan(
      Math.max(...syl.filter((s) => s.voices === ENCORE_CALL_VOICES).map((s) => s.gain)),
    );
  });
  it("im Chor mit mehr Stimmen als die Namen, nach den Namen", () => {
    const song = planChoreography(neonlicht, 124);
    const calls = nameCalls(song, singersOf(neonlicht));
    const enc = encoreCalls(calls, song);
    const from = calls[0]!.atMs;
    const syl = nameCallSyllables(calls, from, enc);
    const chant = syl.filter((s) => s.voices === ENCORE_CALL_VOICES);
    expect(chant.map((s) => s.text)).toEqual(enc.map((s) => s.text));
    expect(ENCORE_CALL_VOICES).toBeGreaterThan(NAME_VOICES);
    expect(Math.min(...chant.map((s) => s.at))).toBeGreaterThan(
      Math.max(...syl.filter((s) => s.voices === NAME_VOICES).map((s) => s.at)),
    );
  });
});
