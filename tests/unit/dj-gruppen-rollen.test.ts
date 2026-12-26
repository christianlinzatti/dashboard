import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { positionsAt, shotAt } from "@/lib/dance/evaluate";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import { rolePosition } from "@/lib/stage/band";
import { crowdAt } from "@/lib/stage/crowd";
import { djModus, hoereKarussell, planKarussell, szeneAt } from "@/lib/stage/dj-modus";
import { GRUPPEN_BARS, gruppenAt, gruppenTurn, planGruppen } from "@/lib/stage/gruppen";
import { soloAt } from "@/lib/stage/musiker/schlagzeug";
import { CHOR_PLAETZE, imBereich, mitGesten } from "@/lib/stage/rollen";
import { planBuilds } from "@/lib/stage/staging";
import { roadieAt } from "@/lib/stage/vorspann-show";
import { SZENEN, type Choreography } from "@/lib/dance/typen";
import { moveClips } from "@/lib/dance/bewegung";

const plan = (id: keyof typeof fixtures, opts = {}, key?: string) =>
  planChoreography({ ...fixtures[id]!, ...(key && { trackKey: key }) }, fixtures[id]!.music.bpmHint ?? 120, opts);
const ohneFokus = { timeline: [], avatarOf: () => undefined };

describe("Zuschauergruppen", () => {
  const c = plan("neonlicht", { gruppen: true });
  const g = c.gruppen!;
  const bar = (n: number) => g.startMs + n * c.barMs;

  it("in der zweiten Strophe: erst links, dann rechts, dann schneller, zum Schluss alle", () => {
    expect(c.phrases.find((p) => p.startMs <= g.startMs && g.startMs < p.endMs)?.section).toBe("verse");
    expect(c.phrases.some((p) => p.section === "chorus" && p.endMs <= g.startMs)).toBe(true);
    expect(g.endMs - g.startMs).toBeCloseTo(GRUPPEN_BARS * c.barMs);
    const seiten = Array.from({ length: GRUPPEN_BARS }, (_, n) => {
      const s = gruppenAt(c, bar(n + 0.5))!;
      return `${s.links}${s.rechts}`;
    });
    expect(seiten).toEqual(["10", "10", "01", "01", "10", "01", "11", "11"]);
    expect(gruppenAt(c, g.startMs - 1)).toBeNull();
    expect(gruppenAt(c, g.endMs)).toBeNull();
  });

  it("die übrige Menge hält still, der Lead wendet sich zur Seite, die Kamera zeigt beide Hälften", () => {
    const f = crowdAt(c, bar(1));
    expect(f.hands).toBeCloseTo(0);
    expect(f.clap).toBeCloseTo(0);
    expect(gruppenTurn(c, bar(1))).toBeLessThan(0);
    expect(gruppenTurn(c, bar(3))).toBeGreaterThan(0);
    expect(gruppenTurn(c, bar(7))).toBeCloseTo(0);
    expect(shotAt(c, bar(1))).toBe("ueberkopf");
    expect(shotAt(c, bar(7))).toBe("ueberkopf");
  });

  it("nur an den Plan angehängt; nicht bei Balladen, nicht neben anderen Momenten", () => {
    const { gruppen: _a, ...mit } = c;
    const { gruppen: _b, ...ohne } = plan("neonlicht");
    void _a;
    void _b;
    expect(mit).toEqual(ohne);
    expect(plan("abendrot", { gruppen: true }).gruppen).toBeUndefined();
    expect(planGruppen(c.phrases, c.barMs, { style: null, roll: 0, busy: [g] })?.startMs).not.toBe(g.startMs);
    expect(planGruppen(c.phrases, c.barMs, { style: null, roll: 0.99 })).toBeNull();
  });
});

describe("DJ-Modus", () => {
  const songs = Array.from({ length: 12 }, (_, k) => plan("instrumental", {}, `dj-${k}`));

  it("nur elektronische Songs ohne Liedstruktur", () => {
    expect(djModus(fixtures.instrumental!)).toBe(true);
    for (const id of ["neonlicht", "funkenflug", "abendrot", "hoshizora"] as const)
      expect(plan(id).karussell, id).toBeUndefined();
  });

  it("Szenen lückenlos zwischen Intro und Outro, nie zweimal dieselbe hintereinander, alle kommen vor", () => {
    for (const c of songs) {
      const s = c.karussell!.szenen;
      for (let i = 1; i < s.length; i++) {
        expect(s[i]!.startMs).toBeCloseTo(s[i - 1]!.endMs);
        expect(s[i]!.art).not.toBe(s[i - 1]!.art);
      }
      expect(new Set(s.map((x) => x.art)).size).toBe(SZENEN.length);
    }
  });

  it("wilde Phrasen drehen schneller", () => {
    const p = (energy: number) => [{ section: "instrumental" as const, energy, startMs: 0, endMs: 32_000 }];
    const r = { next: () => 0.5 };
    expect(planKarussell(p(3), 2000, r)!.szenen).toHaveLength(4);
    expect(planKarussell(p(1), 2000, r)!.szenen).toHaveLength(2);
  });

  it("keine Einstellung steht länger als acht Takte; der DJ tritt nur in seinen Szenen vor", () => {
    for (const c of songs) {
      for (const s of c.karussell!.szenen) {
        const mid = (s.startMs + s.endMs) / 2;
        expect(soloAt(c, mid)?.role).toBe(s.art === "pult" ? "dj" : undefined);
      }
      let last = "";
      let seit = 0;
      const [von, bis] = [c.karussell!.szenen[0]!.startMs, c.karussell!.szenen.at(-1)!.endMs];
      for (let t = von; t < bis; t += c.beatMs) {
        const shot = shotAt(c, t);
        if (shot !== last) [last, seit] = [shot, t];
        expect(t - seit, `${c.trackKey} ${shot} ${t}`).toBeLessThanOrEqual(8 * c.barMs + 1);
      }
    }
  });

  it("die Aufstellung wechselt ohne Sprung", () => {
    for (const c of songs) {
      let prev = positionsAt(c, 30_000, ohneFokus);
      for (let t = 30_050; t < c.durationMs; t += 50) {
        const now = positionsAt(c, t, ohneFokus);
        for (const id of c.order)
          expect(Math.hypot(now[id]![0] - prev[id]![0], now[id]![1] - prev[id]![1]), `${c.trackKey} ${t}`).toBeLessThan(0.45);
        prev = now;
      }
    }
  });

  it("vor jedem Anstieg der Energie baut sich Spannung auf", () => {
    const c = songs[0]!;
    const rises = c.phrases.filter((p, i) => i > 1 && p.energy > c.phrases[i - 1]!.energy && p.section !== "outro");
    expect(rises.length).toBeGreaterThan(0);
    expect(rises.some((p) => planBuilds(c).some((b) => b.endMs === p.startMs))).toBe(true);
  });

  it("mit Mikrofon: laut wird wild gefilmt, leise ruhig; ein gehörter Drop geht auf die Menge", () => {
    const c = plan("instrumental", {}, "dj-hoeren");
    const k = c.karussell!;
    const [a, b] = [k.szenen[1]!, k.szenen[2]!];
    for (let t = k.szenen[0]!.startMs; t < b.startMs + 100; t += 16)
      hoereKarussell(k, t, t < a.startMs - 4000 ? 0.4 : t < a.startMs + 500 ? 0.8 : 0.1, null);
    expect(a.gehoert).toBe(true);
    expect(b.gehoert).toBe(false);
    hoereKarussell(k, b.startMs + 116, 0.9, b.startMs + 110);
    expect(k.ohr?.dropMs).toBe(b.startMs + 110);
    expect(szeneAt(c, b.startMs + 120)).toBe(b);
  });
});

describe("Rollen auf der Bühne", () => {
  /** Song mit Hintergrundstimmen und so vielen Background-Tänzern */
  const mitStimmen = (backups: number): SongStatic => {
    const s = fixtures.funkenflug!;
    const extra = ["neon-pulse", "luna-flow", "sol-groove", "velvet-jazz"].slice(0, backups);
    return {
      ...s,
      cast: [s.cast[0]!, ...extra.map((avatarId, i) => ({ avatarId, role: "backup" as const, position: i + 1 }))],
      lyrics: { ...s.lyrics!, lines: s.lyrics!.lines.map((l) => ({ ...l, background: { text: "oh oh" } })) },
    };
  };

  it("Hintergrundsänger stehen fest am Mikrofon, mindestens einer tanzt weiter, der Rest rückt zusammen", () => {
    expect(planChoreography(mitStimmen(1), 132).chor).toBeUndefined();
    for (const [backups, n] of [
      [2, 1],
      [3, 2],
      [4, 2],
    ] as const) {
      const c = planChoreography(mitStimmen(backups), 132);
      expect(c.chor!.ids).toHaveLength(n);
      for (const p of c.phrases) {
        c.chor!.ids.forEach((id, k) => {
          expect(p.positions[id]).toEqual(CHOR_PLAETZE[k]);
          expect(imBereich("hintergrund", p.positions[id]!)).toBe(true);
        });
        expect(p.positions[c.order[0]!]![0]).toBeCloseTo(0);
        // niemand steht im anderen
        const at = Object.values(p.positions);
        for (let i = 0; i < at.length; i++)
          for (let j = i + 1; j < at.length; j++)
            expect(Math.hypot(at[i]![0] - at[j]![0], at[i]![1] - at[j]![1])).toBeGreaterThan(0.6);
      }
      const sung = c.phrases.filter((p) => !c.vorspann || p.startMs >= c.vorspann.einsatzMs);
      for (const p of sung) for (const id of c.chor!.ids) expect(moveClips(p.moves[id]!)).toEqual([c.chor!.clip]);
      expect(mitGesten(c.order, c.chor)).toEqual(c.order.filter((id) => !c.chor!.ids.includes(id)));
    }
  });

  it("ohne (genug) Hintergrundstimmen tanzen alle", () => {
    for (const id of Object.keys(fixtures)) expect(plan(id as keyof typeof fixtures).chor).toBeUndefined();
  });

  it("Musiker, Tänzer und Roadie halten ihre Bereiche ein", () => {
    for (const [kind, roles] of [
      ["dj", ["dj"]],
      ["rock", ["schlagzeug", "gitarre", "bass"]],
      ["keys", ["keyboard"]],
    ] as const)
      for (const role of roles) expect(imBereich("musiker", rolePosition(kind, role)!), role).toBe(true);
    const demos: Choreography[] = Object.keys(fixtures).map((id) => plan(id as keyof typeof fixtures));
    for (const c of demos) {
      const start = (c.vorspann?.einsatzMs ?? 0) + 6 * c.barMs;
      for (let t = start; t < c.durationMs; t += 500) {
        const pos = positionsAt(c, t, ohneFokus);
        for (const id of c.order.slice(1)) expect(imBereich("taenzer", pos[id]!), `${c.trackKey} ${id} ${t}`).toBe(true);
      }
      // der Roadie ist fertig, bevor die Band kommt
      for (let t = 0; t < c.durationMs; t += 100) {
        const r = roadieAt(c, t);
        if (!r) continue;
        expect(imBereich("roadie", [r.x, r.z])).toBe(true);
        expect(t).toBeLessThan(c.vorspann!.einsatzMs);
      }
    }
  });
});
