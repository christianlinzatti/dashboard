import { afterEach, describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { songContext } from "@/lib/song-context/store";
import {
  buehneAus,
  buehneJetzt,
  buehnenBus,
  buehneSchema,
  KOMMT_MAX,
  tempoQuelle,
  type BuehnenStand,
} from "@/lib/stage/buehnendaten";
import { effectsAt, planEffects } from "@/lib/stage/effects";
import { lightsAt } from "@/lib/stage/lights";
import { THEMES } from "@/lib/stage/themes";

const choreo = planChoreography(neonlicht, 124);
const cues = planEffects(choreo, THEMES.club);
const { live, derived } = songContext.getState();
const ctx = { song: neonlicht, live, derived };
const stand = (t: number, extra: Partial<BuehnenStand> = {}): BuehnenStand => ({
  t,
  thema: "club",
  choreo,
  cues,
  licht: lightsAt(neonlicht, choreo, 8, {
    t,
    anchorMs: null,
    dropMs: null,
    energy: 0.5,
    micActive: false,
    strobeAllowed: true,
  }),
  ruhe: 0,
  marken: { camera: "totale", zone: "alle" },
  ...extra,
});

afterEach(() => buehnenBus.weg());

describe("Bühnendaten fürs Debug-Panel", () => {
  it("Abschnitt, Aufbau und Restzeit passen zur Songzeit", () => {
    const d = buehneAus(stand(46_000), [], ctx);
    expect(d.abschnitt?.art).toBe("chorus");
    const jetzt = d.aufbau.find((a) => a.vonMs <= 46_000 && a.bisMs > 46_000)!;
    expect(d.abschnitt?.restMs).toBe(Math.round(jetzt.bisMs - 46_000));
    // zusammengefasst: nie zweimal derselbe Abschnitt hintereinander, lückenlos
    d.aufbau.slice(1).forEach((a, i) => {
      expect(a.art).not.toBe(d.aufbau[i]!.art);
      expect(a.vonMs).toBeCloseTo(d.aufbau[i]!.bisMs);
    });
    expect(d.kamera).toBe("totale");
    expect(d.licht.szene).toBe("refrain");
  });

  it("Als Nächstes: nur Kommendes, nach Zeit, ohne Doppeltes", () => {
    for (let t = 0; t < choreo.durationMs; t += 5000) {
      const { kommt } = buehneAus(stand(t), [], ctx);
      expect(kommt.length).toBeLessThanOrEqual(KOMMT_MAX);
      expect(kommt.every((k) => k.ms > t)).toBe(true);
      expect(kommt.map((k) => k.ms)).toEqual(kommt.map((k) => k.ms).sort((a, b) => a - b));
      expect(new Set(kommt.map((k) => `${k.name}-${k.ms}`)).size).toBe(kommt.length);
      const effekte = kommt.filter((k) => k.was === "effekt").map((k) => k.name);
      expect(new Set(effekte).size).toBe(effekte.length);
    }
    expect(buehneAus(stand(choreo.durationMs), [], ctx).kommt).toEqual([]);
  });

  it("gemerkter Schlag: sagt, ob er gilt und wie gut er getroffen hat", () => {
    const text = (gemerkterSchlag: typeof live.gemerkterSchlag) =>
      buehneAus(stand(1000), [], { ...ctx, live: { ...live, gemerkterSchlag } }).besonderes.find((b) =>
        b.startsWith("Gemerkter Schlag"),
      );
    expect(text(null)).toBeUndefined();
    expect(text({ sicher: false, danebenMs: null })).toContain("gilt noch nicht");
    expect(text({ sicher: true, danebenMs: -32 })).toContain("bestätigt · 32 ms neben dem gehörten");
  });

  it("Eins im Takt: gerade gehört oder aus dem Song-Gedächtnis", () => {
    const text = (abMs?: number) => {
      const eins = { stellen: [1000], bpm: 124, seen: 2, ...(abMs !== undefined && { abMs }) };
      const song = { ...ctx.song, memory: { drops: [], plays: 2, eins } };
      return buehneAus(stand(1000), [], { ...ctx, song }).besonderes.find((b) => b.startsWith("Eins im Takt"));
    };
    expect(text()).toContain("aus dem Song-Gedächtnis (2× gehört)");
    expect(text(42_000)).toContain("gehört, gilt ab 42 s");
  });

  it("bekannte Drops, Breaks und seltene Momente stehen in der Vorschau", () => {
    const c = { ...choreo, knownDrops: [1200], knownPauses: [{ startMs: 1100, endMs: 1300 }] };
    const namen = buehneAus(stand(1000, { choreo: c }), [], ctx).kommt.map((k) => k.name);
    expect(namen.slice(0, 2)).toEqual(["Break", "Drop"]);
    const selten = planChoreography(neonlicht, 124, { kostuem: true });
    const vorher = selten.kostuem!.startMs - 100;
    expect(buehneAus(stand(vorher, { choreo: selten }), [], ctx).kommt.map((k) => k.name)).toContain("Kostümwechsel");
  });

  it("laufende Effekte je Art einmal; nach der Auslösung klingen sie aus", () => {
    const q = cues[0]!;
    const at = (t: number) => buehneAus(stand(t), effectsAt([q, { ...q, seed: 2 }], t), ctx).effekte.laufend;
    expect(at(q.startMs)).toEqual([{ art: q.kind, nachklang: false }]);
    expect(at(q.startMs + q.durationMs + 1)).toEqual([{ art: q.kind, nachklang: true }]);
  });

  it("Tempo nennt seine Quelle", () => {
    const aus = { micActive: false, tempoLocked: false };
    const song = (bpmHint?: number, extra = {}) => ({ music: { genres: [], bpmHint }, status: {}, ...extra });
    expect(tempoQuelle(song(), aus)).toBe("geschätzt");
    expect(tempoQuelle(song(120), aus)).toBe("Songdaten");
    expect(tempoQuelle(song(120, { status: { tempo: { state: "ok", provider: "deezer" } } }), aus)).toBe("deezer");
    expect(tempoQuelle(song(120, { memory: { drops: [], plays: 1, bpm: 120 } }), aus)).toBe("Song-Gedächtnis");
    expect(tempoQuelle(song(undefined, { memory: { drops: [], plays: 1, bpm: 120 } }), aus)).toBe(
      "Song-Gedächtnis, einmal gemessen",
    );
    expect(tempoQuelle(song(120), { micActive: true, tempoLocked: true })).toBe("Mikrofon");
  });

  it("Abfrage: nur solange die Bühne diesen Song zeigt; das Ergebnis übersteht den Versand an /debug", () => {
    expect(buehneJetzt(ctx)).toBeNull();
    buehnenBus.melde(stand(46_000));
    const d = buehneJetzt(ctx)!;
    expect(buehneSchema.parse(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(buehneJetzt({ ...ctx, song: { ...neonlicht, trackKey: "anderer" } })).toBeNull();
    expect(buehneJetzt({ ...ctx, song: null })).toBeNull();
    buehnenBus.weg();
    expect(buehneJetzt(ctx)).toBeNull();
  });
});
