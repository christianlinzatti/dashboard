import { describe, expect, it } from "vitest";
import { mixamoById } from "@/lib/dance/mixamo";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { funkenflug } from "@/lib/song-context/fixtures/funkenflug";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import type { Choreography, Phrase } from "@/lib/dance/typen";
import { moveParts } from "@/lib/dance/bewegung";

/**
 * Schleifen brechen (KONZEPT Stufe 19): nach LOOP_MAX_REPEATS Wiederholungen eines Clips tanzt die Figur eine Weile einen
 * verwandten und kehrt zurück (A-A-B-A), beim nächsten Mal tanzt sie dieselbe Figur seitenverkehrt (A-A-Ā-A); im
 * Gleichtakt alle zugleich, im Refrain bei jeder Wiederkehr gleich.
 */
const plans = [neonlicht, funkenflug].map((song) => planChoreography(song, song.music.bpmHint ?? 120));
const breaks = (p: Phrase, id: string) => (p.moves[id]!.then ?? []).filter((s) => s.why === "schleife");
const each = plans.map((c) => [c.trackKey, c] as const);

describe("Schleifen brechen", () => {
  it.each(each)("%s: Brüche auf ganzen Takten, nur bei Clips mit gemessener Länge", (_, c: Choreography) => {
    let n = 0;
    for (const p of c.phrases)
      for (const id of c.order) {
        const parts = moveParts(p.moves[id]!, p.startMs, p.endMs);
        parts.forEach(({ part, from }, k) => {
          if (!k || p.moves[id]!.then![k - 1]!.why !== "schleife") return;
          n++;
          const bars = (from - p.startMs) / c.barMs;
          expect(bars).toBeCloseTo(Math.round(bars), 6);
          // gebrochen wurde ein Clip mit Länge (Mixamo); jeder Teil mindestens einen Takt
          const broken = parts[k - 1]!.part.clip;
          if (part.clip !== broken) expect(mixamoById.get(broken)?.beats ?? mixamoById.get(part.clip)?.beats).toBeTruthy();
        });
        for (const { from, to } of parts) expect(to - from).toBeGreaterThanOrEqual(c.barMs - 1e-6);
      }
    expect(n).toBeGreaterThan(0);
  });

  // über mehrere Fassungen: ob ein einzelner Song dieses Muster hat, hängt am Zufall und am Vorrat der Clips
  it.each([neonlicht, funkenflug].map((s) => [s.trackKey, s] as const))(
    "%s: nach dem Partner zurück zum Clip (A-A-B-A)",
    (_, song) => {
      let back = 0;
      for (let i = 0; i < 8; i++) {
        const c = planChoreography({ ...song, trackKey: `zurueck-${i}` }, song.music.bpmHint ?? 120);
        for (const p of c.phrases)
          for (const id of c.order) {
            const parts = moveParts(p.moves[id]!, p.startMs, p.endMs).map((x) => x.part.clip);
            for (let k = 2; k < parts.length; k++) if (parts[k] === parts[k - 2] && parts[k] !== parts[k - 1]) back++;
          }
      }
      expect(back).toBeGreaterThan(0);
    },
  );

  it.each(each)("%s: im Gleichtakt und Kanon wechseln alle zugleich in denselben Clip", (_, c: Choreography) => {
    for (const p of c.phrases) {
      if (p.moment !== "synchron" && p.moment !== "kanon") continue;
      const lead = breaks(p, c.order[0]!).map((s) => [s.atMs, s.clip]);
      for (const id of c.order) expect(breaks(p, id).map((s) => [s.atMs, s.clip])).toEqual(lead);
    }
  });

  it("Refrains sehen bei jeder Wiederkehr gleich aus (ohne den Schlussrefrain)", () => {
    for (const c of plans) {
      const lead = c.order[0]!;
      const choruses = c.phrases.filter((p) => p.section === "chorus" && p.sync);
      const shape = (p: Phrase) =>
        moveParts(p.moves[lead]!, p.startMs, p.endMs).map(({ part, from }) => [
          part.clip,
          Math.round((from - p.startMs) / c.barMs),
        ]);
      for (const p of choruses.slice(1, -1)) expect(shape(p)).toEqual(shape(choruses[0]!));
    }
  });

  const variants = Object.values(fixtures).flatMap((song) =>
    Array.from({ length: 8 }, (_, k) => planChoreography({ ...song, trackKey: `andere-seite-${k}` }, 124)),
  );

  it("Wiederholung auf der anderen Seite: derselbe Clip seitenverkehrt, danach wieder wie vorher (A-A-Ā-A)", () => {
    let flips = 0;
    let partners = 0;
    for (const c of variants)
      for (const p of c.phrases)
        for (const id of c.order) {
          const parts = moveParts(p.moves[id]!, p.startMs, p.endMs);
          parts.forEach(({ part }, k) => {
            if (!k || p.moves[id]!.then![k - 1]!.why !== "schleife") return;
            const before = parts[k - 1]!.part;
            if (part.clip !== before.clip) return void partners++;
            flips++;
            // dieselbe Figur, andere Seite; zurück (falls noch Platz) wieder auf der alten
            expect(!!part.mirror).not.toBe(!!before.mirror);
            const next = parts[k + 1]?.part;
            if (next && p.moves[id]!.then![k]!.why === "schleife" && next.clip === before.clip)
              expect(!!next.mirror).toBe(!!before.mirror);
          });
        }
    // beides kommt vor: verwandte Clips und die andere Seite
    expect(flips).toBeGreaterThan(10);
    expect(partners).toBeGreaterThan(10);
  });

  it("Paare bleiben beim Seitenwechsel Spiegelbilder, im Gleichtakt wechseln alle zugleich die Seite", () => {
    let seen = 0;
    for (const c of variants)
      for (const p of c.phrases) {
        const ids = p.moment === "paare" ? c.order.filter((id) => p.moves[id]!.mirror) : [];
        for (const right of ids) {
          // Partner: gleicher Clip und Start, ungespiegelt
          const left = c.order.find(
            (id) =>
              id !== right &&
              !p.moves[id]!.mirror &&
              p.moves[id]!.clip === p.moves[right]!.clip &&
              p.moves[id]!.clipStartMs === p.moves[right]!.clipStartMs,
          );
          if (!left) continue;
          const [l, r] = [moveParts(p.moves[left]!, p.startMs, p.endMs), moveParts(p.moves[right]!, p.startMs, p.endMs)];
          expect(r.map((x) => x.part.clip)).toEqual(l.map((x) => x.part.clip));
          r.forEach((x, k) => expect(!!x.part.mirror).not.toBe(!!l[k]!.part.mirror));
          seen++;
        }
        if (p.moment === "synchron" || p.moment === "kanon") {
          const sides = c.order.map((id) => breaks(p, id).map((x) => !!x.mirror === !!p.moves[id]!.mirror));
          for (const s of sides) expect(s).toEqual(sides[0]);
        }
      }
    expect(seen).toBeGreaterThan(0);
  });
});
