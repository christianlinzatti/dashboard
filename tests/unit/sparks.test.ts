import { describe, expect, it } from "vitest";
import { EMITTERS } from "@/components/stage/effects/emitters";
import { LINGER_MS, sparkStartsFor } from "@/lib/stage/effects";
import {
  SPARK_BOUNCE,
  SPARK_EMBER_SECOND,
  sparkAt,
  sparkEmber,
  sparkHeight,
  sparkImpact,
  sparkRestGlow,
  FOUNTAIN_FLINCH_RADIUS,
  FOUNTAIN_FLINCH_STEP,
  fountainFlinchAt,
  fountainShakeAt,
  fountainWipeAt,
  fountainPatAt,
  fountainThanksAt,
  fountainFiveAt,
  fountainFistAt,
  FIST_PUMP_LEN,
  THANK_FIVE_LEN,
  THANK_NOD_LEN,
  patPairs,
  fountainChainFlinchMs,
  fountainChainStarts,
  fountainHeartReply,
  FOUNTAIN_HEART_REPLY_SHARE,
  FOUNTAIN_CHAIN_LEN,
  PAT_LEN,
  PAT_REACH,
  FOUNTAIN_WIPE_LEN,
  FOUNTAIN_FLINCH_LEN,
  FOUNTAIN_FLINCH_LEAD,
  FOUNTAIN_SHAKE_LEN,
  fountainPush,
  fountainShield,
  SHIELD_SQUINT,
  FOUNTAIN_CHEER_RADIUS,
  FOUNTAIN_CHEER_X,
  fountainClapAt,
  fountainBowAt,
  fountainKissAt,
  fountainHeartAt,
  FOUNTAIN_HEART_LEN,
  FOUNTAIN_HEART_HANDS,
  FOUNTAIN_KISS_LEN,
  FOUNTAIN_KISS_MOUTH,
  FOUNTAIN_KISS_THROWN,
  FOUNTAIN_CATCH_SHARE,
  FOUNTAIN_CATCH_ANGLE,
  FOUNTAIN_WHISTLE_ANGLE,
  FOUNTAIN_BOW_LEN,
  FOUNTAIN_BOW_ANGLE,
  FOUNTAIN_WHISTLE_SHARE,
  FOUNTAIN_WAVE_HAND,
  FIST_HAND,
  FOUNTAIN_CLAP_LEN,
} from "@/lib/stage/sparks";
import type { Cue } from "@/lib/stage/typen";

const { speed, drag: k, gravity: g, life, spread } = EMITTERS.funken;

describe("Funken prallen am Boden ab (lib/stage/sparks.ts)", () => {
  it("Aufprallzeit: Höhe dort null, früher als ohne Luftwiderstand", () => {
    for (const vy of [3, 4.5, 6.2]) {
      const ti = sparkImpact(vy, k, g);
      expect(Math.abs(sparkHeight(vy, k, g, ti))).toBeLessThan(1e-4);
      expect(ti).toBeLessThan((2 * vy) / g);
      expect(sparkHeight(vy, k, g, ti * 0.5)).toBeGreaterThan(0);
    }
  });

  it("die Bahn geht am Aufprall ohne Sprung in den Hüpfer über und bleibt über dem Boden", () => {
    const v = [0.8, 5.5, -0.4] as const;
    const ti = sparkImpact(v[1], k, g);
    const a = sparkAt(v, k, g, ti - 1e-4);
    const b = sparkAt(v, k, g, ti + 1e-4);
    expect(a.bounces).toBe(0);
    expect(b.bounces).toBe(1);
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.01);
    for (let t = 0; t < 3; t += 0.01) expect(sparkAt(v, k, g, t).y).toBeGreaterThan(-1e-3);
  });

  it("Hüpfer: so hoch wie die gebremste Aufprallgeschwindigkeit erlaubt, danach liegt der Funke", () => {
    const vy = 5.5;
    const ti = sparkImpact(vy, k, g);
    const vHit = -(vy * Math.exp(-k * ti) - g * ti);
    const up = vHit * SPARK_BOUNCE;
    const peak = sparkAt([0, vy, 0], k, g, ti + up / g).y;
    expect(peak).toBeCloseTo((up * up) / (2 * g), 4);
    // deutlich unter der ersten Steighöhe, aber sichtbar (einige Zentimeter)
    expect(peak).toBeGreaterThan(0.05);
    expect(peak).toBeLessThan(0.3 * sparkHeight(vy, k, g, ti / 2));
    const rest = sparkAt([0.5, vy, 0], k, g, ti + (2 * up) / g + 0.5);
    expect(rest.bounces).toBe(2);
    expect(rest.y).toBeCloseTo(0, 6);
    expect(sparkAt([0.5, vy, 0], k, g, ti + (2 * up) / g + 0.9)).toEqual(rest);
  });

  it("die meisten Funken landen, bevor sie verglühen – auch der schnellste", () => {
    // Steiggeschwindigkeit: speed · (0,72…1) · cos(Streuung)
    const fastest = speed;
    const slowest = speed * 0.72 * Math.cos(Math.atan(spread));
    expect(sparkImpact(fastest, k, g)).toBeLessThan(life);
    expect(sparkImpact(slowest, k, g)).toBeLessThan(life * 0.7);
    // nach dem letzten Ausstoß fliegen sie noch eine Lebensdauer lang
    expect(LINGER_MS.funken).toBeGreaterThanOrEqual(life * 1000);
  });
  it("Glut am Boden: bei jedem Aufschlag glimmt der Funke kurz auf, beim zweiten schwächer, im Flug nie", () => {
    const vy = 5;
    const ti = sparkImpact(vy, k, g);
    for (let t = 0; t < ti; t += 0.01) expect(sparkEmber(vy, k, g, t)).toBe(0);
    expect(sparkEmber(vy, k, g, ti)).toBeCloseTo(1);
    // klingt schnell ab, bevor der Funke wieder landet
    let landed2 = 0;
    for (let t = ti; t < ti + 2; t += 0.001) if (!landed2 && sparkAt([0, vy, 0], k, g, t).bounces === 2) landed2 = t;
    expect(landed2).toBeGreaterThan(ti);
    expect(sparkEmber(vy, k, g, landed2 - 0.002)).toBeLessThan(0.6);
    // zweiter Aufschlag: wieder aufglimmen, schwächer
    const second = sparkEmber(vy, k, g, landed2 + 0.001);
    expect(second).toBeGreaterThan(SPARK_EMBER_SECOND * 0.9);
    expect(second).toBeLessThan(0.9);
    expect(sparkEmber(vy, k, g, landed2 + 1)).toBeLessThan(0.01);
  });
  it("liegengebliebene Funken glimmen rot nach – erst nach dem zweiten Aufschlag", () => {
    const vy = 5;
    let lie = 0;
    for (let t = 0; t < 3; t += 0.001) if (!lie && sparkAt([0, vy, 0], k, g, t).bounces === 2) lie = t;
    expect(lie).toBeGreaterThan(0);
    for (let t = 0; t < lie - 0.002; t += 0.01) expect(sparkRestGlow(vy, k, g, t)).toBe(0);
    expect(sparkRestGlow(vy, k, g, lie + 0.01)).toBeGreaterThan(0);
    expect(sparkRestGlow(vy, k, g, lie + 1)).toBe(1);
  });
  it("wer nah an einem Funkenbrunnen steht, weicht beim ersten Aufprall kurz von ihm weg", () => {
    const e = EMITTERS.funken;
    const impact = sparkImpact(e.speed, e.drag, e.gravity);
    const start = 10000;
    const at = (s: number) => fountainFlinchAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    // vor dem Start und lange danach nichts, um den Aufprall herum deutlich
    expect(at(-0.5)).toBe(0);
    expect(at(0.2)).toBe(0);
    let peak = 0;
    let peakAt = 0;
    for (let s = 0; s < 4; s += 0.005)
      if (at(s) > peak) {
        peak = at(s);
        peakAt = s;
      }
    expect(peak).toBeGreaterThan(0.99);
    // am weitesten weg kurz nach dem Aufprall (Zeit zum Erschrecken), wieder zurück, bevor der Strahl verlischt
    expect(peakAt).toBeGreaterThan(impact - 0.1);
    expect(peakAt).toBeLessThan(impact + 0.5);
    expect(at(impact + 1)).toBe(0);
    // weg von der Kanone, umso weiter, je näher man steht; außerhalb des Umkreises bleibt man stehen
    const o = e.origins[0]!;
    const near = fountainPush([o[0] + 0.3, o[2]], e.origins, 1);
    const far = fountainPush([o[0] + 1.0, o[2]], e.origins, 1);
    expect(near[0]).toBeGreaterThan(far[0]);
    expect(far[0]).toBeGreaterThan(0);
    expect(Math.abs(near[1])).toBeLessThan(1e-9);
    expect(Math.hypot(...near)).toBeLessThanOrEqual(FOUNTAIN_FLINCH_STEP);
    expect(fountainPush([o[0] + FOUNTAIN_FLINCH_RADIUS + 0.1, o[2]], e.origins, 1)).toEqual([0, 0]);
    expect(fountainPush([o[0] + 0.3, o[2]], e.origins, 0)).toEqual([0, 0]);
    // genau auf der Kanone: zur Bühnenmitte hin
    expect(fountainPush([o[0], o[2]], e.origins, 1)[0] * Math.sign(o[0])).toBeLessThan(0);
  });
  it("nach dem Ausweichen schütteln sie kurz den Kopf, als wäre nichts gewesen", () => {
    const e = EMITTERS.funken;
    const impact = sparkImpact(e.speed, e.drag, e.gravity);
    const start = 10000;
    const at = (s: number) => fountainShakeAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const flinch = (s: number) => fountainFlinchAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const from = impact - FOUNTAIN_FLINCH_LEAD + FOUNTAIN_FLINCH_LEN;
    // erst, wenn das Ausweichen vorbei ist – nie beides zugleich
    for (let s = 0; s < from + FOUNTAIN_SHAKE_LEN + 1; s += 0.01) expect(Math.min(Math.abs(at(s)), flinch(s))).toBe(0);
    let lo = 0;
    let hi = 0;
    for (let s = from; s < from + FOUNTAIN_SHAKE_LEN; s += 0.005) {
      lo = Math.min(lo, at(s));
      hi = Math.max(hi, at(s));
    }
    // nach beiden Seiten, deutlich, und klingt danach ab
    expect(hi).toBeGreaterThan(0.5);
    expect(lo).toBeLessThan(-0.4);
    expect(Math.abs(at(from + FOUNTAIN_SHAKE_LEN * 0.95))).toBeLessThan(0.06);
    expect(at(from + FOUNTAIN_SHAKE_LEN + 0.01)).toBe(0);
  });
  it("nach dem Kopfschütteln wischen sie sich mit dem Handrücken über die Stirn", () => {
    const e = EMITTERS.funken;
    const impact = sparkImpact(e.speed, e.drag, e.gravity);
    const start = 10000;
    const at = (s: number) => fountainWipeAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const shake = (s: number) => fountainShakeAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const from = impact - FOUNTAIN_FLINCH_LEAD + FOUNTAIN_FLINCH_LEN + FOUNTAIN_SHAKE_LEN;
    // erst nach dem Kopfschütteln, nie beides zugleich
    for (let s = 0; s < from + FOUNTAIN_WIPE_LEN + 1; s += 0.01) if (at(s)) expect(shake(s)).toBe(0);
    expect(at(from - 0.01)).toBeNull();
    expect(at(from + FOUNTAIN_WIPE_LEN + 0.01)).toBeNull();
    // Hand oben, quer über die Stirn: von der einen Seite zur anderen, nur vorwärts
    let prev = -1;
    for (let s = from + 0.01; s < from + FOUNTAIN_WIPE_LEN; s += 0.01) {
      const w = at(s)!;
      expect(w.across).toBeGreaterThanOrEqual(prev);
      prev = w.across;
    }
    const mid = at(from + FOUNTAIN_WIPE_LEN / 2)!;
    expect(mid.amount).toBe(1);
    expect(at(from + FOUNTAIN_WIPE_LEN * 0.2)!.across).toBe(0);
    expect(at(from + FOUNTAIN_WIPE_LEN * 0.8)!.across).toBe(1);
  });
  it("nach dem Stirnwischen klopft ein Nachbar, der nicht ausweichen musste, kurz auf die Schulter", () => {
    const e = EMITTERS.funken;
    const impact = sparkImpact(e.speed, e.drag, e.gravity);
    const start = 10000;
    const at = (s: number) => fountainPatAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const wipe = (s: number) => fountainWipeAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const from = impact - FOUNTAIN_FLINCH_LEAD + FOUNTAIN_FLINCH_LEN + FOUNTAIN_SHAKE_LEN + FOUNTAIN_WIPE_LEN;
    for (let s = 0; s < from + PAT_LEN + 1; s += 0.01) if (at(s)) expect(wipe(s)).toBeNull();
    expect(at(from - 0.01)).toBeNull();
    expect(at(from + PAT_LEN + 0.01)).toBeNull();
    // mehrmals: die Hand hebt sich und fällt wieder auf die Schulter
    let falls = 0;
    let prev = 0;
    for (let s = from + 0.005; s < from + PAT_LEN; s += 0.005) {
      const p = at(s)!;
      expect(p.amount).toBeGreaterThanOrEqual(0);
      if (prev > 0.5 && p.tap <= 0.5) falls++;
      prev = p.tap;
    }
    expect(falls).toBeGreaterThanOrEqual(2);
    // wer klopft: der nächste Nachbar, der selbst nicht nah an der Kanone stand – und nur in Reichweite
    const o = e.origins[0]!;
    const pos: Record<string, [number, number]> = {
      a: [o[0] + 0.3, o[2]],
      b: [o[0] + 0.3 + 1.0, o[2]],
      c: [o[0] + 0.3 + 2.0, o[2]],
      d: [o[0] + 0.3, o[2] + PAT_REACH + 3],
    };
    // b steht selbst noch im Umkreis der Kanone? dann klopft c
    const pairs = patPairs(pos, ["a", "b", "c", "d"], e.origins);
    expect(Object.values(pairs)).toContain("a");
    const by = Object.keys(pairs).find((k) => pairs[k] === "a")!;
    expect(["b", "c"]).toContain(by);
    expect(fountainShield(pos[by]!, e.origins, 1)).toBeNull();
    expect(pairs.d).toBeUndefined();
    expect(patPairs({ a: pos.a! }, ["a"], e.origins)).toEqual({});
  });
  it("die vorderste Reihe antwortet auf das Hände-Herz etwas später mit einem eigenen", () => {
    expect(fountainHeartReply(0)).toBe(0);
    expect(fountainHeartReply(1)).toBe(1);
    // setzt verzögert ein: während die Tänzer die Hände heben, hängt die Antwort hinterher
    for (const h of [0.2, 0.5, 0.8]) expect(fountainHeartReply(h)).toBeLessThan(h);
    // nur ein Teil der Leute, aber spürbar viele
    expect(FOUNTAIN_HEART_REPLY_SHARE).toBeGreaterThan(0.2);
    expect(FOUNTAIN_HEART_REPLY_SHARE).toBeLessThanOrEqual(FOUNTAIN_CATCH_SHARE);
  });
  it("die Paare der Kette stehen beim Zurückweichen fest und gelten bis zum Herz", () => {
    const e = EMITTERS.funken;
    const at = (starts: number[], t: number) => fountainChainFlinchMs(starts, t, e.speed, e.drag, e.gravity);
    const impact = sparkImpact(e.speed, e.drag, e.gravity);
    const from = 1000 + (impact - FOUNTAIN_FLINCH_LEAD) * 1000;
    expect(at([1000], from - 1)).toBeNull();
    expect(at([1000], from)).toBeCloseTo(from);
    // in jedem Schritt der Kette derselbe Zeitpunkt – auch noch beim Herz
    for (let t = from; t < from + 12000; t += 50) {
      const steps =
        fountainFlinchAt([1000], t, e.speed, e.drag, e.gravity) +
        (fountainPatAt([1000], t, e.speed, e.drag, e.gravity)?.amount ?? 0) +
        fountainClapAt([1000], t, e.speed, e.drag, e.gravity) +
        fountainHeartAt([1000], t, e.speed, e.drag, e.gravity);
      if (steps > 0) expect(at([1000], t)).toBeCloseTo(from);
    }
    const heartEnd = [...Array(400).keys()]
      .map((i) => from + i * 50)
      .filter((t) => fountainHeartAt([1000], t, e.speed, e.drag, e.gravity) > 0)
      .pop()!;
    expect(at([1000], heartEnd + 100)).toBeNull();
    // überlappen sich zwei Einsätze, gilt der spätere
    expect(at([1000, 4000], 4000 + (impact - FOUNTAIN_FLINCH_LEAD) * 1000 + 10)).toBeCloseTo(
      4000 + (impact - FOUNTAIN_FLINCH_LEAD) * 1000,
    );
    // eine Kette nach der anderen: Einsätze während einer laufenden Kette starten keine neue
    const gap = FOUNTAIN_CHAIN_LEN * 1000;
    expect(fountainChainStarts([5000 + gap, 1000, 4000, 1000 + gap])).toEqual([1000, 1000 + gap]);
    expect(fountainChainStarts([])).toEqual([]);
    // Reichweite: ein Nachbar gut zwei Meter neben dem Zurückweichenden klopft noch
    const o = e.origins[0]!;
    const near: [number, number] = [o[0], o[2] + 1.0];
    const side: [number, number] = [near[0] + Math.sign(-o[0]) * 2.25, near[1] + 0.3];
    expect(fountainShield(side, e.origins, 1)).toBeNull();
    expect(patPairs({ a: near, b: side }, ["a", "b"], e.origins)).toEqual({ b: "a" });
  });
  it("der Geklopfte dreht sich danach zum Nachbarn und nickt ihm dankbar zu", () => {
    const e = EMITTERS.funken;
    const impact = sparkImpact(e.speed, e.drag, e.gravity);
    const start = 10000;
    const at = (s: number) => fountainThanksAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const pat = (s: number) => fountainPatAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const from = impact - FOUNTAIN_FLINCH_LEAD + FOUNTAIN_FLINCH_LEN + FOUNTAIN_SHAKE_LEN + FOUNTAIN_WIPE_LEN + PAT_LEN;
    for (let s = 0; s < from + THANK_NOD_LEN + 1; s += 0.01) if (at(s)) expect(pat(s)).toBeNull();
    expect(at(from - 0.01)).toBeNull();
    expect(at(from + THANK_NOD_LEN + 0.01)).toBeNull();
    // erst den Kopf hin, dann einmal nicken, mit dem Kopf noch beim Nachbarn
    let nodTop = 0;
    for (let s = from + 0.005; s < from + THANK_NOD_LEN; s += 0.005) {
      const n = at(s)!;
      if (n.nod > 0) expect(n.turn).toBe(1);
      nodTop = Math.max(nodTop, n.nod);
    }
    expect(nodTop).toBeGreaterThan(0.99);
    expect(at(from + THANK_NOD_LEN * 0.1)!.nod).toBe(0);
  });
  it("nach dem Nicken klatschen beide kurz ab", () => {
    const e = EMITTERS.funken;
    const impact = sparkImpact(e.speed, e.drag, e.gravity);
    const start = 10000;
    const at = (s: number) => fountainFiveAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const thanks = (s: number) => fountainThanksAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const from =
      impact - FOUNTAIN_FLINCH_LEAD + FOUNTAIN_FLINCH_LEN + FOUNTAIN_SHAKE_LEN + FOUNTAIN_WIPE_LEN + PAT_LEN + THANK_NOD_LEN;
    for (let s = 0; s < from + THANK_FIVE_LEN + 1; s += 0.01) if (at(s) > 0) expect(thanks(s)).toBeNull();
    expect(at(from - 0.01)).toBe(0);
    expect(at(from + THANK_FIVE_LEN / 2)).toBeCloseTo(1);
    expect(at(from + THANK_FIVE_LEN + 0.01)).toBe(0);
  });
  it("nach dem Abklatschen stoßen beide kurz die Faust in die Luft", () => {
    const e = EMITTERS.funken;
    const impact = sparkImpact(e.speed, e.drag, e.gravity);
    const start = 10000;
    const at = (s: number) => fountainFistAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const five = (s: number) => fountainFiveAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const from =
      impact -
      FOUNTAIN_FLINCH_LEAD +
      FOUNTAIN_FLINCH_LEN +
      FOUNTAIN_SHAKE_LEN +
      FOUNTAIN_WIPE_LEN +
      PAT_LEN +
      THANK_NOD_LEN +
      THANK_FIVE_LEN;
    for (let s = 0; s < from + FIST_PUMP_LEN + 1; s += 0.01) if (at(s)) expect(five(s)).toBe(0);
    expect(at(from - 0.01)).toBeNull();
    expect(at(from + FIST_PUMP_LEN + 0.01)).toBeNull();
    // die Faust stößt mehrmals nach oben, solange der Arm oben ist
    let pumps = 0;
    let prev = 0;
    for (let s = from + 0.005; s < from + FIST_PUMP_LEN; s += 0.005) {
      const f = at(s)!;
      if (f.pump > 0) expect(f.amount).toBe(1);
      if (prev < 0.9 && f.pump >= 0.9) pumps++;
      prev = f.pump;
    }
    expect(pumps).toBeGreaterThanOrEqual(2);
    // … danach klatscht das Publikum davor zu: direkt im Anschluss, nie gleichzeitig mit den Fäusten
    const clap = (s: number) => fountainClapAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const after = from + FIST_PUMP_LEN;
    for (let s = 0; s < after + FOUNTAIN_CLAP_LEN + 1; s += 0.01) if (at(s)) expect(clap(s)).toBe(0);
    expect(clap(after - 0.01)).toBe(0);
    expect(clap(after + FOUNTAIN_CLAP_LEN / 2)).toBe(1);
    expect(clap(after + 0.01)).toBeGreaterThan(0);
    expect(clap(after + FOUNTAIN_CLAP_LEN + 0.01)).toBe(0);
    // lang genug für mehrere Klatscher
    expect(FOUNTAIN_CLAP_LEN).toBeGreaterThan(1);
    // nur ein paar pfeifen dabei auf den Fingern, die meisten klatschen
    expect(FOUNTAIN_WHISTLE_SHARE).toBeGreaterThan(0);
    expect(FOUNTAIN_WHISTLE_SHARE).toBeLessThan(0.5);
    // … und die Tänzer winken zurück: die Hand über dem Kopf, höher als zur Faust
    expect(FOUNTAIN_WAVE_HAND[1]).toBeGreaterThan(1);
    expect(FOUNTAIN_WAVE_HAND[1]).toBeGreaterThanOrEqual(FIST_HAND[1]);
    // … und verbeugen sich danach kurz: direkt nach dem Beifall, nie gleichzeitig mit dem Winken
    const bow = (s: number) => fountainBowAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const clapEnd = after + FOUNTAIN_CLAP_LEN;
    for (let s = 0; s < clapEnd + FOUNTAIN_BOW_LEN + 1; s += 0.01) {
      if (clap(s) > 0) expect(bow(s)).toBe(0);
      expect(bow(s)).toBeGreaterThanOrEqual(0);
      expect(bow(s)).toBeLessThanOrEqual(1);
    }
    expect(bow(clapEnd - 0.01)).toBe(0);
    expect(bow(clapEnd + FOUNTAIN_BOW_LEN / 2)).toBeCloseTo(1, 5);
    expect(bow(clapEnd + FOUNTAIN_BOW_LEN + 0.01)).toBe(0);
    // sanft: am Anfang kaum gebeugt, eine deutliche, aber keine tiefe Verbeugung
    expect(bow(clapEnd + 0.02)).toBeLessThan(0.05);
    expect(FOUNTAIN_BOW_ANGLE).toBeGreaterThan(0.2);
    expect(FOUNTAIN_BOW_ANGLE).toBeLessThan(0.6);
    // … und werfen danach eine Kusshand: direkt nach der Verbeugung, erst am Mund, dann nach vorn geworfen
    const kiss = (s: number) => fountainKissAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const bowEnd = clapEnd + FOUNTAIN_BOW_LEN;
    for (let s = 0; s < bowEnd + FOUNTAIN_KISS_LEN + 1; s += 0.01) if (bow(s) > 0) expect(kiss(s)).toBeNull();
    expect(kiss(bowEnd - 0.01)).toBeNull();
    expect(kiss(bowEnd + 0.3 * FOUNTAIN_KISS_LEN)).toMatchObject({ amount: 1, toss: 0 });
    expect(kiss(bowEnd + 0.72 * FOUNTAIN_KISS_LEN)).toMatchObject({ amount: 1, toss: 1 });
    expect(kiss(bowEnd + FOUNTAIN_KISS_LEN + 0.01)).toBeNull();
    // geworfen heißt: weiter vorn und höher als am Mund
    expect(FOUNTAIN_KISS_THROWN[2]).toBeGreaterThan(FOUNTAIN_KISS_MOUTH[2] + 0.2);
    expect(FOUNTAIN_KISS_THROWN[1]).toBeGreaterThan(FOUNTAIN_KISS_MOUTH[1]);
    // … ein Teil der vordersten Reihe fängt sie: Hände vor der Brust (unter dem Pfiff-Arm vor dem Mund)
    expect(FOUNTAIN_CATCH_SHARE).toBeGreaterThan(0.3);
    expect(FOUNTAIN_CATCH_SHARE).toBeLessThan(1);
    expect(FOUNTAIN_CATCH_ANGLE).toBeLessThan(FOUNTAIN_WHISTLE_ANGLE);
    // … und formen danach mit beiden Händen ein Herz: direkt nach der Kusshand, nie gleichzeitig, eine Weile gehalten
    const heart = (s: number) => fountainHeartAt([start], start + s * 1000, e.speed, e.drag, e.gravity);
    const kissEnd = bowEnd + FOUNTAIN_KISS_LEN;
    for (let s = 0; s < kissEnd + FOUNTAIN_HEART_LEN + 1; s += 0.01) if (kiss(s)) expect(heart(s)).toBe(0);
    expect(heart(kissEnd - 0.01)).toBe(0);
    expect(heart(kissEnd + FOUNTAIN_HEART_LEN / 2)).toBe(1);
    expect(heart(kissEnd + FOUNTAIN_HEART_LEN + 0.01)).toBe(0);
    let held = 0;
    for (let s = kissEnd; s < kissEnd + FOUNTAIN_HEART_LEN; s += 0.005) if (heart(s) === 1) held += 5;
    expect(held).toBeGreaterThan(400);
    // die Hände berühren sich fast in der Mitte, vor der Brust (unter dem Mund der Kusshand)
    expect(FOUNTAIN_HEART_HANDS[0]).toBeLessThan(0.06);
    expect(FOUNTAIN_HEART_HANDS[1]).toBeLessThan(FOUNTAIN_KISS_MOUTH[1]);
  });
  it("auch Funken zum Drop und auf Knopfdruck lassen die Tänzer zurückweichen – nur auf Bühnen mit Funken", () => {
    const planned: Cue[] = [
      { kind: "funken", startMs: 1000, durationMs: 500, intensity: 1, seed: 1 },
      { kind: "konfetti", startMs: 2000, durationMs: 500, intensity: 1, seed: 2 },
    ];
    const manual = {
      trackKey: "song",
      cues: [
        { kind: "funken" as const, songMs: 5000 },
        { kind: "co2" as const, songMs: 6000 },
      ],
    };
    const withSparks = { effects: ["funken", "konfetti", "co2"] as Cue["kind"][] };
    expect(sparkStartsFor(planned, withSparks, 3000, manual, "song").sort((a, b) => a - b)).toEqual([1000, 3000, 5000]);
    // Knopfdruck eines anderen Songs zählt nicht, ohne Drop kein Drop-Einsatz
    expect(sparkStartsFor(planned, withSparks, null, manual, "anderer")).toEqual([1000]);
    // Bühne ohne Funken: nichts
    expect(sparkStartsFor(planned, { effects: ["konfetti"] }, 3000, manual, "song")).toEqual([]);
  });
  it("wer zurückweicht, hebt den Arm zur Kanone schützend vors Gesicht – nah ganz, am Rand des Umkreises nicht", () => {
    const e = EMITTERS.funken;
    const o = e.origins[0]!;
    const near = fountainShield([o[0] + 0.3, o[2]], e.origins, 1)!;
    expect(near.amount).toBeCloseTo(1);
    expect(near.from).toEqual([o[0], o[2]]);
    const edge = fountainShield([o[0] + FOUNTAIN_FLINCH_RADIUS * 0.9, o[2]], e.origins, 1)!;
    expect(edge.amount).toBeLessThan(0.3);
    expect(fountainShield([o[0] + FOUNTAIN_FLINCH_RADIUS + 0.1, o[2]], e.origins, 1)).toBeNull();
    expect(fountainShield([o[0] + 0.3, o[2]], e.origins, 0)).toBeNull();
    // halb so stark ausgewichen: halb so hoch der Arm
    expect(fountainShield([o[0] + 0.3, o[2]], e.origins, 0.5)!.amount).toBeCloseTo(0.5);
    // … und dabei kneift man die Augen zu (Avatar.tsx: Augen um SHIELD_SQUINT · amount flacher) – fast, nicht ganz zu
    expect(SHIELD_SQUINT).toBeGreaterThan(0.5);
    expect(SHIELD_SQUINT).toBeLessThan(1);
  });

  it("das Publikum jubelt vor den vorderen Fontänen mit (gleiche Seitenlage, nicht bis zur Mitte)", () => {
    const front = EMITTERS.funken.origins.filter((o) => o[2] > 0);
    expect(front.length).toBeGreaterThan(0);
    for (const o of front) expect(Math.abs(o[0])).toBeCloseTo(FOUNTAIN_CHEER_X);
    // die Leute direkt vor dem Sänger (Mitte) jubeln nicht mit
    expect(FOUNTAIN_CHEER_RADIUS).toBeLessThan(FOUNTAIN_CHEER_X);
    expect(FOUNTAIN_CHEER_RADIUS).toBeGreaterThan(0.5);
  });
});
