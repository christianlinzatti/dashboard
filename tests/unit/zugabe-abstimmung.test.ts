import { beforeEach, describe, expect, it } from "vitest";
import { runCommand } from "@/lib/live/run-command";
import { forRole } from "@/lib/remote/permissions";
import {
  encoreFollows,
  forcedVote,
  sameSong,
  tally,
  VOTE_LEAD_MS,
  VOTE_MIN_LEFT_MS,
  VOTE_MS,
  VOTE_RESULT_MS,
  voteCandidates,
  voteDue,
  voteSnapshot,
  voteWinner,
  winnerTitle,
  zugabeVote,
  type Vote,
} from "@/lib/show/zugabe-abstimmung";
import { EXIT_BARS } from "@/lib/dance/zeit";
import { laserLeadAt } from "@/lib/stage/laser-name";
import { VOTE_LASER_DRAW_BARS, VOTE_LASER_FADE_BEATS, VOTE_LASER_HOLD_BARS, voteLaserAt } from "@/lib/stage/sieger-laser";
import { commandSchema, snapshotSchema } from "@/lib/song-context/snapshot";
import { setlistStore } from "@/lib/stage/setlist";

const top = [
  "Lichterkette",
  "Neonlicht",
  "Lichterkette - Live",
  "Sommer in der Stadt (Remastered 2020)",
  "Nachtfalter",
  "Echo",
].map((title) => ({ title, artist: "Mira Sol" }));

beforeEach(() => {
  zugabeVote.getState().reset();
  setlistStore.getState().reset();
});

describe("Zugabe-Abstimmung", () => {
  it("gleiche Songs erkennen: Fassungen und Zusätze zählen nicht", () => {
    expect(sameSong("Lichterkette - Live", "lichterkette")).toBe(true);
    expect(sameSong("Sommer in der Stadt (Remastered 2020)", "Sommer in der Stadt")).toBe(true);
    expect(sameSong("Nachtfalter", "Nachtfalter II")).toBe(false);
  });

  it("drei Kandidaten: populärste zuerst, ohne den laufenden, heute gespielte und doppelte Fassungen", () => {
    expect(voteCandidates(top, ["Neonlicht"]).map((o) => o.title)).toEqual([
      "Lichterkette",
      "Sommer in der Stadt (Remastered 2020)",
      "Nachtfalter",
    ]);
    expect(voteCandidates(top, ["Neonlicht", "Nachtfalter", "Sommer in der Stadt"]).map((o) => o.title)).toEqual([
      "Lichterkette",
      "Echo",
    ]);
  });

  it("die meisten Stimmen gewinnen, bei Gleichstand (auch ganz ohne) der populärere Song", () => {
    const options = voteCandidates(top, []);
    expect(tally({ options, ballots: { a: 1, b: 1, c: 2, d: 7 } })).toEqual([0, 2, 1]);
    expect(voteWinner([0, 2, 1])).toBe(1);
    expect(voteWinner([2, 2, 1])).toBe(0);
    expect(voteWinner([0, 0, 0])).toBe(0);
  });

  it("je Gerät eine Stimme (die letzte zählt), nur für die laufende Abstimmung und nur bis zum Ende", () => {
    zugabeVote.getState().start("song-a", voteCandidates(top, []), 1000);
    const v = zugabeVote.getState().vote!;
    expect(v.endsAt).toBe(1000 + VOTE_MS);
    expect(zugabeVote.getState().cast(v.id, "handy1", 0, 2000)).toBe(true);
    expect(zugabeVote.getState().cast(v.id, "handy1", 2, 3000)).toBe(true);
    expect(zugabeVote.getState().cast(v.id, "handy2", 2, 3000)).toBe(true);
    expect(zugabeVote.getState().cast("alt", "handy3", 1, 3000)).toBe(false);
    expect(zugabeVote.getState().cast(v.id, "handy3", 5, 3000)).toBe(false);
    expect(zugabeVote.getState().cast(v.id, "handy3", 1, v.endsAt + 1)).toBe(false);
    expect(tally(zugabeVote.getState().vote!)).toEqual([0, 0, 2]);
    zugabeVote.getState().decide(2);
    expect(zugabeVote.getState().cast(v.id, "handy4", 1, 4000)).toBe(false);
    expect(zugabeVote.getState().done).toEqual(["song-a"]);
  });

  it("von selbst nur kurz vor dem Ende eines Songs, nach dem die Zugabe kommt – mit offener Fernbedienung", () => {
    const base = { leftMs: VOTE_LEAD_MS - 1000, encore: true, remoteOpen: true, already: false };
    expect(voteDue(base)).toBe(true);
    expect(voteDue({ ...base, leftMs: VOTE_LEAD_MS + 1000 })).toBe(false);
    expect(voteDue({ ...base, leftMs: VOTE_MIN_LEFT_MS - 1 })).toBe(false);
    expect(voteDue({ ...base, encore: false })).toBe(false);
    expect(voteDue({ ...base, remoteOpen: false })).toBe(false);
    expect(voteDue({ ...base, already: true })).toBe(false);
    // es bleibt genug Zeit, den Sieger vor dem Songende einzureihen
    expect(VOTE_LEAD_MS - VOTE_MS).toBeGreaterThan(VOTE_MIN_LEFT_MS - VOTE_MS);
  });

  it("Zugabe folgt nach einem Lieblingssong oder Höhepunkt – nicht nach der Zugabe selbst", () => {
    expect(encoreFollows([{ phase: "steigerung", liked: true }])).toBe(true);
    expect(encoreFollows([{ phase: "hoehepunkt" }])).toBe(true);
    expect(encoreFollows([{ phase: "steigerung" }])).toBe(false);
    expect(encoreFollows([{ phase: "zugabe", liked: true }])).toBe(false);
    expect(encoreFollows([])).toBe(false);
  });

  it("Stand für die Fernbedienung: nur Zahlen (keine Geräte), Gäste sehen ihn, nach dem Ergebnis nichts mehr", () => {
    zugabeVote.getState().start("song-a", voteCandidates(top, []), 1000);
    const v = zugabeVote.getState().vote!;
    zugabeVote.getState().cast(v.id, "handy1", 1, 2000);
    const snap = voteSnapshot(zugabeVote.getState().vote, 2000)!;
    expect(snap.counts).toEqual([0, 1, 0]);
    expect(JSON.stringify(snap)).not.toContain("handy1");
    expect(snapshotSchema.shape.vote.safeParse(snap).success).toBe(true);
    expect(forRole({ trackKey: "t", vote: snap, user: {} }, "gast")).toEqual({ trackKey: "t", vote: snap });
    expect(voteSnapshot(v, v.endsAt + VOTE_RESULT_MS + 1)).toBeUndefined();
  });

  it("Befehle: „Zugabe!“ fordert eine Abstimmung an, Stimmen kommen an oder bekommen eine Absage", async () => {
    setlistStore.getState().record({ trackKey: "song-a", phase: "steigerung" });
    await runCommand({ id: "1", createdAt: 0, type: "zugabe" });
    expect(zugabeVote.getState().requested).toBe(true);
    zugabeVote.getState().start("song-a", voteCandidates(top, []));
    const v = zugabeVote.getState().vote!;
    expect(await runCommand({ id: "2", createdAt: 0, type: "stimme", abstimmung: v.id, wahl: 2, geraet: "handy123" })).toEqual({
      ok: true,
    });
    expect((await runCommand({ id: "3", createdAt: 0, type: "stimme", abstimmung: "alt", wahl: 0, geraet: "handy123" })).ok).toBe(
      false,
    );
    expect(commandSchema.safeParse({ type: "stimme", abstimmung: v.id, wahl: 3, geraet: "handy123" }).success).toBe(false);
  });

  it("zum Ansehen: ?abstimmung=1 läuft, =sieger zeigt das Ergebnis", () => {
    expect(forcedVote("?abstimmung=1", 0)!.winner).toBeUndefined();
    expect(forcedVote("?abstimmung=sieger", 0)!.winner).toBe(1);
    expect(forcedVote("", 0)).toBeNull();
  });
});

describe("Laser schreiben den Titel des Siegers", () => {
  const c = { durationMs: 200_000, barMs: 2000, beatMs: 500 };
  const options = [
    { title: "Lichterkette", artist: "Mira Sol" },
    { title: "Sommer in der Stadt", artist: "Mira Sol" },
  ];
  const v: Vote = { id: "v1", trackKey: "t1", endsAt: 0, options, ballots: {}, winner: 1, winnerAtMs: 150_000 };

  it("der Store merkt sich, wann der Sieger feststand", () => {
    zugabeVote.getState().start("t1", options);
    zugabeVote.getState().decide(0, 123_456);
    expect(zugabeVote.getState().vote).toMatchObject({ winner: 0, winnerAtMs: 123_456 });
    expect(winnerTitle(zugabeVote.getState().vote)).toBe("Lichterkette");
    expect(winnerTitle(null)).toBe("");
  });

  it("ein Takt schreiben, zwei stehen, zwei Schläge ausblenden – nur im Song der Abstimmung", () => {
    const at = (ms: number) => voteLaserAt(v, "t1", c, v.winnerAtMs! + ms);
    expect(at(-1)).toBeNull();
    expect(at(0)).toEqual({ text: "sieger", draw: 0, level: 1 });
    expect(at(c.barMs / 2)!.draw).toBeCloseTo(0.5);
    const hold = (VOTE_LASER_DRAW_BARS + VOTE_LASER_HOLD_BARS) * c.barMs;
    expect(at(hold - 1)).toMatchObject({ draw: 1, level: 1 });
    expect(at(hold + c.beatMs)!.level).toBeCloseTo(1 - 1 / VOTE_LASER_FADE_BEATS);
    expect(at(hold + VOTE_LASER_FADE_BEATS * c.beatMs)).toBeNull();
    // anderer Song, noch kein Sieger, keine Songzeit: nichts
    expect(voteLaserAt(v, "t2", c, v.winnerAtMs! + 100)).toBeNull();
    expect(voteLaserAt({ ...v, winner: undefined }, "t1", c, v.winnerAtMs! + 100)).toBeNull();
    expect(voteLaserAt({ ...v, winnerAtMs: undefined }, "t1", c, v.winnerAtMs! + 100)).toBeNull();
  });

  it("nie in den Namen des Leads zum Schluss hinein", () => {
    const leadAt = c.durationMs - EXIT_BARS * c.barMs;
    // Sieger kurz vor dem Schluss: blendet bis zum Namen des Leads aus, danach schreibt nur noch der
    const late = { ...v, winnerAtMs: leadAt - c.barMs };
    const fadeStart = leadAt - VOTE_LASER_FADE_BEATS * c.beatMs;
    expect(voteLaserAt(late, "t1", c, fadeStart)!.level).toBeCloseTo(1);
    expect(voteLaserAt(late, "t1", c, leadAt - 1)!.level).toBeLessThan(0.01);
    expect(voteLaserAt(late, "t1", c, leadAt)).toBeNull();
    expect(laserLeadAt(c, leadAt)).not.toBeNull();
  });

  it("Demo (?abstimmung=sieger): der Titel steht", () => {
    const demo = forcedVote("?abstimmung=sieger")!;
    expect(winnerTitle(demo)).toBe("Sommer in der Stadt");
    expect(voteLaserAt(demo, "egal", c, 30_000)).toEqual({ text: "sieger", draw: 1, level: 1 });
    expect(voteLaserAt(forcedVote("?abstimmung=1"), "egal", c, 30_000)).toBeNull();
  });
});
