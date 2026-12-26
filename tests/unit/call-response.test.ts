import { describe, expect, it } from "vitest";
import { IDLE_CLIP } from "@/lib/dance/clips";
import { planChoreography } from "@/lib/dance/plan";
import { longestLoop } from "@/lib/dance/variety";
import { fixtures } from "@/lib/song-context/fixtures";
import type { Phrase } from "@/lib/dance/typen";
import { momentFor } from "@/lib/dance/plan-regeln";
import { moveParts } from "@/lib/dance/bewegung";
import { CALL_BARS } from "@/lib/dance/plan-phrase";

const c = planChoreography(fixtures.neonlicht!, 124);
const call = c.phrases.find((p) => p.moment === "frage")!;
const parts = (p: Phrase, id: string) => moveParts(p.moves[id]!, p.startMs, p.endMs);

describe("Frage–Antwort (KONZEPT Stufe 19, neue Gruppenmuster)", () => {
  it("nur aus den Regeln in Strophen – nicht im Refrain, nicht von der KI-Regie", () => {
    const r = (x: number) => ({ next: () => x });
    expect(momentFor("verse", 1, 1, r(0.8))).toBe("frage");
    expect(momentFor("verse", 1, 1, r(0.5))).toBe("frei");
    expect(momentFor("chorus", 2, 1, r(0.8))).not.toBe("frage");
    expect(momentFor("verse", 1, 1, r(0.8), "frei")).toBe("frei");
    // in Neonlicht tanzt die zweite Strophe Frage–Antwort
    expect(call.section).toBe("verse");
  });

  it("links fragt zwei Takte, rechts antwortet mit einer eigenen Figur – im Wechsel, die Mitte tanzt durch", () => {
    const span = CALL_BARS * c.barMs;
    const [lead, ...crew] = c.order;
    const left = crew.find((id) => call.positions[id]![0] < 0)!;
    const right = crew.find((id) => call.positions[id]![0] > 0)!;
    const ask = parts(call, left);
    const reply = parts(call, right);
    expect(ask.length).toBeGreaterThanOrEqual(3);
    ask.forEach(({ part, from }, k) => {
      expect(from).toBeCloseTo(call.startMs + k * span, 6);
      // links tanzt in den geraden Runden, rechts in den ungeraden; jede Runde beginnt die Figur von vorn
      expect(part.clip === IDLE_CLIP).toBe(k % 2 === 1);
      expect(reply[k]!.part.clip === IDLE_CLIP).toBe(k % 2 === 0);
      expect(part.offsetBeats).toBe(0);
      expect(part.clipStartMs).toBeCloseTo(from, 6);
    });
    const asked = ask[0]!.part.clip;
    const answered = reply[1]!.part.clip;
    expect(answered).not.toBe(asked);
    // dieselbe Frage, dieselbe Antwort in jeder Runde
    expect(new Set(ask.filter((x) => x.part.clip !== IDLE_CLIP).map((x) => x.part.clip))).toEqual(new Set([asked]));
    // die Mitte ruht nie
    expect(parts(call, lead!).some((x) => x.part.clip === IDLE_CLIP)).toBe(false);
    expect(call.positions[lead!]![0]).toBe(0);
  });

  it("über viele Songs: jede Frage–Antwort-Phrase hat beide Seiten, und keine Schleife läuft endlos", () => {
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      const s = planChoreography({ ...fixtures.neonlicht!, trackKey: `frage-${i}` }, 124);
      for (const p of s.phrases.filter((x) => x.moment === "frage")) {
        seen++;
        const rests = s.order.filter((id) => parts(p, id).some((x) => x.part.clip === IDLE_CLIP));
        expect(rests.length).toBeGreaterThanOrEqual(2);
      }
      expect(longestLoop(s).repeats).toBeLessThanOrEqual(6);
    }
    expect(seen).toBeGreaterThan(5);
  });
});
