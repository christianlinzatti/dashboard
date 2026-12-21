import { beforeEach, describe, expect, it } from "vitest";
import { EXIT_BARS, exitAt } from "@/lib/dance/evaluate";
import { curtainRaiseAt } from "@/lib/dance/gestures";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { forcedNachspiel, nachspiel, nachspielAt, NACHSPIEL_HOLD_BEATS, replayAt, replayLength } from "@/lib/stage/nachspiel";

const c = { trackKey: "song", durationMs: 100_000, barMs: 2000, beatMs: 500 };

describe("Nachspiel: Applaus des Raums auf der Bühne", () => {
  beforeEach(() => nachspiel.getState().reset());

  it("eine Runde wiederholt den letzten Takt und bleibt danach kurz auf dem letzten Bild", () => {
    expect(replayAt(c, false, 0)).toBe(98_000);
    expect(replayAt(c, false, 1000)).toBe(99_000);
    // nach dem Takt: auf dem letzten Bild (vor dem Songende, sonst gilt der Abgang als vorbei)
    expect(replayAt(c, false, 2500)).toBe(99_999);
    expect(replayLength(c, false)).toBe(2000 + NACHSPIEL_HOLD_BEATS * 500);
    expect(replayAt(c, false, replayLength(c, false))).toBeNull();
    expect(replayAt(c, false, -1)).toBeNull();
  });

  it("die Zugabe-Runde wiederholt den ganzen Abgang ab dem eingeblendeten Winken", () => {
    const from = replayAt(c, true, 0)!;
    expect(from).toBeGreaterThan(c.durationMs - EXIT_BARS * c.barMs);
    expect(from).toBeLessThan(c.durationMs - c.barMs);
    expect(replayLength(c, true)).toBeGreaterThan(replayLength(c, false));
  });

  it("Runden spielen nacheinander, eine neue wartet auf das Ende der vorigen", () => {
    const len = replayLength(c, false);
    const s = {
      trackKey: "song",
      rounds: [
        { atMs: 10_000, encore: false },
        { atMs: 10_500, encore: false },
      ],
    };
    expect(nachspielAt(c, s, 9_999)).toBeNull();
    expect(nachspielAt(c, s, 10_600)).toBe(98_600);
    // die zweite beginnt erst nach der ersten
    expect(nachspielAt(c, s, 10_000 + len + 100)).toBe(98_100);
    expect(nachspielAt(c, s, 10_000 + 2 * len)).toBeNull();
    // anderer Song: nichts
    expect(nachspielAt({ ...c, trackKey: "anderer" }, s, 10_600)).toBeNull();
  });

  it("der Store sammelt Runden je Song und vergisst sie beim nächsten Song", () => {
    const st = () => nachspiel.getState();
    st().round("a", false, 1);
    st().round("a", true, 2);
    expect(st().rounds).toEqual([
      { atMs: 1, encore: false },
      { atMs: 2, encore: true },
    ]);
    st().round("b", false, 3);
    expect(st()).toMatchObject({ trackKey: "b", rounds: [{ atMs: 3, encore: false }] });
    st().reset();
    expect(st()).toMatchObject({ trackKey: null, rounds: [] });
  });

  it("im Demo: die Runde zeigt die Verbeugung, die Zugabe das Winken, am Schluss sind die Hände oben", () => {
    const ch = planChoreography(fixtures.funkenflug!, 132);
    expect(exitAt(ch, replayAt(ch, false, ch.barMs / 2)!)?.phase).toBe("verbeugen");
    expect(exitAt(ch, replayAt(ch, true, ch.barMs / 2)!)?.phase).toBe("winken");
    expect(curtainRaiseAt(ch, replayAt(ch, false, ch.barMs + 1)!)).toBeGreaterThan(0.99);
  });

  it("zum Ansehen per Adresse", () => {
    expect(forcedNachspiel("?nachspiel=1200")).toEqual({ encore: false, sinceMs: 1200 });
    expect(forcedNachspiel("?nachspiel=zugabe:300")).toEqual({ encore: true, sinceMs: 300 });
    expect(forcedNachspiel("?nachspiel=ja")).toBeNull();
    expect(forcedNachspiel("")).toBeNull();
  });
});
