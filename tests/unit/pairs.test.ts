import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { blendBeats, layersAt } from "@/lib/dance/evaluate";
import { fixtures } from "@/lib/song-context/fixtures";
import type { Phrase } from "@/lib/dance/typen";
import { momentFor } from "@/lib/dance/plan-regeln";
import { moveParts } from "@/lib/dance/bewegung";

const r = (v: number) => ({ next: () => v });
// die Instrumental-Demo hat keine Sänger; in Neonlicht singt ein Gast am Rand (kein Paar)
const c = planChoreography(fixtures.instrumental!, 124);
const i = c.phrases.findIndex((p) => p.moment === "paare");
const pairs = c.phrases[i]!;
const byX = (p: Phrase) => Object.keys(p.positions).sort((a, b) => p.positions[a]![0] - p.positions[b]![0]);
const parts = (p: Phrase, id: string) => moveParts(p.moves[id]!, p.startMs, p.endMs);
const variants = Object.values(fixtures).flatMap((song) =>
  Array.from({ length: 12 }, (_, k) => planChoreography({ ...song, trackKey: `paare-${k}` }, 124)),
);

describe("Paare: zwei Figuren tanzen spiegelbildlich (KONZEPT Stufe 19, neue Gruppenmuster)", () => {
  it("kommt in Strophe, Vorrefrain und ruhigem Instrumental vor – nie im Refrain", () => {
    expect(momentFor("verse", 1, 1, r(0.6))).toBe("paare");
    expect(momentFor("prechorus", 2, 0, r(0.7))).toBe("paare");
    expect(momentFor("instrumental", 2, 1, r(0.7))).toBe("paare");
    expect(momentFor("instrumental", 3, 1, r(0.7))).not.toBe("paare");
    expect(momentFor("chorus", 2, 1, r(0.6))).not.toBe("paare");
    expect(pairs).toBeDefined();
    expect(pairs.section).toBe("verse");
  });

  it("außen links und außen rechts: dieselbe Figur auf denselben Schlag, die rechte gespiegelt; die Mitte tanzt ihre", () => {
    const [left, centre, right] = byX(pairs);
    const l = pairs.moves[left!]!;
    const rm = pairs.moves[right!]!;
    expect(rm.clip).toBe(l.clip);
    expect(rm.offsetBeats).toBe(l.offsetBeats);
    expect(rm.clipStartMs).toBe(l.clipStartMs);
    expect(rm.mirror).toBe(true);
    expect(l.mirror).toBeUndefined();
    expect(pairs.moves[centre!]!.mirror).toBeUndefined();
    // abgespielt: die rechte Figur bekommt die gespiegelte Ebene, auf demselben Clip-Zeitpunkt wie links
    const t = pairs.startMs + 6 * c.beatMs;
    const [a] = layersAt(c, left!, t);
    const [b] = layersAt(c, right!, t);
    expect(b).toEqual({ ...a, mirror: true });
  });

  it("Paare wechseln gemeinsam (Schleifen-Brüche), die gespiegelte Figur bleibt durchgehend gespiegelt", () => {
    let seen = 0;
    let switches = 0;
    for (const s of variants)
      for (const p of s.phrases.filter((x) => x.moment === "paare")) {
        const ids = byX(p);
        for (let k = 0; k < Math.floor(ids.length / 2); k++) {
          const [l, rt] = [ids[k]!, ids[ids.length - 1 - k]!];
          if (!p.moves[rt]!.mirror) continue; // die rechte Figur kann den Clip nicht – dann tanzen beide frei
          seen++;
          const a = parts(p, l);
          const b = parts(p, rt);
          expect(b.map((x) => [x.from, x.part.clip, x.part.offsetBeats])).toEqual(
            a.map((x) => [x.from, x.part.clip, x.part.offsetBeats]),
          );
          for (const x of b) expect(x.part.mirror).toBe(true);
          if (b.length > 1) switches++;
        }
      }
    expect(seen).toBeGreaterThan(10);
    expect(switches).toBeGreaterThan(0);
  });

  it("außerhalb der Paare (und des gespiegelten zweiten Refrains) tanzt niemand gespiegelt – auch nicht danach", () => {
    for (const s of variants)
      for (const p of s.phrases.filter((x) => x.moment !== "paare" && x.section !== "chorus"))
        for (const id of s.order) {
          expect(p.moves[id]!.mirror).toBeUndefined();
          // nur als Wiederholung auf der anderen Seite (Schleifen-Bruch A-A-Ā-A)
          for (const x of p.moves[id]!.then ?? []) if (x.mirror) expect(x.why).toBe("schleife");
        }
  });

  it("singende Gäste tanzen nicht im Paar (sie tauschen beim Singen den Platz mit dem Lead); ohne Paar heißt die Phrase frei", () => {
    for (let k = 0; k < 40; k++) {
      const s = planChoreography({ ...fixtures.neonlicht!, trackKey: `gast-${k}` }, 124);
      expect(s.phrases.some((p) => p.moment === "paare")).toBe(false);
    }
    expect(momentFor("verse", 1, 1, r(0.6))).toBe("paare"); // geplant war es
  });

  it("ins Spiegelbild und zurück wird weich über zwei Schläge übergeblendet", () => {
    const m = { clip: "Dance_HipHop", clipStartMs: 0, offsetBeats: 0 };
    expect(blendBeats(c, m, { ...m, mirror: true }, 2000)).toBe(2);
    expect(blendBeats(c, { ...m, mirror: true }, m, 2000)).toBe(2);
    const [, centre, right] = byX(pairs);
    void centre;
    // am Phrasenbeginn: erst noch die alte Bewegung, dann das Spiegelbild
    const start = layersAt(c, right!, pairs.startMs + 1);
    expect(start.some((l) => l.mirror)).toBe(true);
    expect(start.some((l) => !l.mirror)).toBe(true);
  });
});
