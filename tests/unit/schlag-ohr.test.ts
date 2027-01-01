import { describe, expect, it } from "vitest";
import { ankerNachWechsel, rasterMs, updateAnchor } from "@/lib/audio/lock";
import { SchlagOhr } from "@/lib/audio/schlag-ohr";
import aufnahme from "../fixtures/mikrofon/einsaetze-127.json";

/** Zufall mit festem Startwert */
const wuerfel = (seed: number) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

type Ton = { t: number; x: number; tief: number };
type Art = { abS?: number; vorherS?: number; hihat?: number; bumm?: number; schritt?: () => number };

/**
 * Einsätze im Tempo `bpm` mit Bassdrum auf dem Schlag, Hi-Hat dazwischen (`bumm` und `hihat`: wie laut), Rauschen und Wackeln;
 * `abS`: Zeit des ersten Schlags, `vorherS`: Stille davor
 */
function einsaetze(
  bpm: number,
  sek: number,
  { abS = 0.2, vorherS = 0, hihat = 2, bumm = 6, schritt = () => 0.01 }: Art = {},
): Ton[] {
  const r = wuerfel(7);
  const schlag = 60 / bpm;
  const out: Ton[] = [];
  for (let t = 0; t < sek; t += schritt()) out.push({ t, x: r() * 0.4, tief: r() * 0.4 });
  for (let b = abS; b < sek; b += schlag / 2) {
    if (b < vorherS) continue;
    const ganz = Math.round((b - abS) / (schlag / 2)) % 2 === 0;
    const wann = b + (r() - 0.5) * 0.02;
    // ein Einsatz ist über mehrere Bilder zu hören und klingt ab
    for (const o of out.filter((o) => o.t >= wann && o.t < wann + 0.06)) {
      const klang = Math.exp((wann - o.t) / 0.02);
      o.x += (ganz ? bumm : hihat) * klang;
      if (ganz) o.tief += 6 * klang;
    }
  }
  return out;
}

/** Lässt das Ohr hören: erster sicherer Schlag und alle gemeldeten mit ihrem Abstand zum wahren (in Schlägen) */
function hoere(e: Ton[], bpm: (t: number) => number | null, wahr: { bpm: number; abS: number }) {
  const ohr = new SchlagOhr();
  const funde = e.flatMap(({ t, x, tief }) => {
    const s = ohr.push(x, tief, t, bpm(t));
    if (s === null) return [];
    const q = ((s - wahr.abS) * wahr.bpm) / 60;
    return [{ t, s, daneben: Math.abs(q - Math.round(q)) }];
  });
  return { erst: funde[0]?.t ?? null, funde, schlimmster: Math.max(0, ...funde.map((f) => f.daneben)) };
}

describe("Schlag-Ohr: der Schlag bei bekanntem Tempo", () => {
  it.each([84, 95, 128, 140, 174])("hört ihn bei %d BPM in den ersten drei Sekunden und bleibt darauf", (bpm) => {
    const h = hoere(einsaetze(bpm, 20), () => bpm, { bpm, abS: 0.2 });
    expect(h.erst).toBeLessThan(3);
    expect(h.schlimmster).toBeLessThan(0.1);
    // danach viermal je Sekunde
    expect(h.funde.length).toBeGreaterThan(50);
  });

  it("nach einem stillen Anfang zählt erst die Musik", () => {
    const h = hoere(einsaetze(128, 20, { vorherS: 6 }), () => 128, { bpm: 128, abS: 0.2 });
    expect(h.erst).toBeGreaterThan(6);
    expect(h.erst).toBeLessThan(10);
    expect(h.schlimmster).toBeLessThan(0.1);
  });

  it("fängt nicht auf der Hi-Hat an (im Browser aufgezeichnet: Bassdrum leiser als die Hi-Hat, aber viel tiefer)", () => {
    // je Bild: Zeit ab einem Schlag (ms), Einsatz und Einsatz in den Tiefen (Zehntel) – die ersten Sekunden nach einem Songwechsel
    const { bpm, bilder } = aufnahme;
    const e = bilder.map(([ms, x, tief]) => ({ t: ms! / 1000, x: x! / 10, tief: tief! / 10 }));
    const h = hoere(e, () => bpm, { bpm, abS: 0 });
    expect(h.erst).toBeLessThan(5);
    expect(h.schlimmster).toBeLessThan(0.1);
  });

  it("zählt echte Zeit: auf einem langsamen Gerät kommen die Bilder ungleichmäßig", () => {
    const r = wuerfel(3);
    const h = hoere(einsaetze(128, 20, { schritt: () => 0.008 + r() * 0.02 }), () => 128, { bpm: 128, abS: 0.2 });
    expect(h.erst).toBeLessThan(4);
    expect(h.schlimmster).toBeLessThan(0.12);
  });

  it("findet ihn auch, wenn das Bild immer wieder kurz hängt", () => {
    const r = wuerfel(5);
    const h = hoere(einsaetze(128, 20, { schritt: () => (r() < 0.03 ? 0.12 : 0.01) }), () => 128, { bpm: 128, abS: 0.2 });
    expect(h.erst).toBeLessThan(6);
    expect(h.schlimmster).toBeLessThan(0.15);
  });

  it("Techno: die Bassdrum zählt, auch wenn die Hi-Hat dazwischen lauter ist – und im Breakdown ohne sie bleibt es dabei", () => {
    const wahr = { bpm: 128, abS: 0.2 };
    const laut = einsaetze(128, 30, { hihat: 9, bumm: 2 });
    const h = hoere(laut, () => 128, wahr);
    expect(h.erst).toBeLessThan(4);
    expect(h.schlimmster).toBeLessThan(0.1);
    // ab 10 s spielt nur noch die Hi-Hat
    const r = wuerfel(9);
    const breakdown = laut.map((o) => {
      const q = ((o.t - 0.2) * 128) / 60;
      const aufSchlag = Math.abs(q - Math.round(q)) < 0.25;
      return o.t < 10 ? o : { t: o.t, x: aufSchlag ? r() * 0.4 : o.x, tief: r() * 0.4 };
    });
    expect(hoere(breakdown, () => 128, wahr).schlimmster).toBeLessThan(0.1);
  });

  it("geraten ist nicht gehört: ohne Tempo, bei falschem Tempo und im Rauschen bleibt es still", () => {
    const e = einsaetze(128, 20);
    const wahr = { bpm: 128, abS: 0.2 };
    expect(hoere(e, () => null, wahr).erst).toBeNull();
    for (const falsch of [110, 117, 143]) expect(hoere(e, () => falsch, wahr).erst).toBeNull();
    const r = wuerfel(11);
    const rauschen = e.map(({ t }) => ({ t, x: r(), tief: r() }));
    expect(hoere(rauschen, () => 128, wahr).erst).toBeNull();
    const still = e.map(({ t }) => ({ t, x: 0, tief: 0 }));
    expect(hoere(still, () => 128, wahr).erst).toBeNull();
  });

  it("wird das Tempo erst später bekannt, zählt, was es schon gehört hat", () => {
    const h = hoere(einsaetze(128, 20), (t) => (t < 6 ? null : 128), { bpm: 128, abS: 0.2 });
    expect(h.erst).toBeLessThan(7);
  });

  it("ein genaueres Tempo unterbricht nicht, nach einem neuen Song fängt es von vorn an", () => {
    const e = einsaetze(128, 20);
    const h = hoere(e, (t) => (t < 8 ? 127 : 128), { bpm: 128, abS: 0.2 });
    const um8 = h.funde.filter((f) => f.t > 7.5 && f.t < 8.6);
    expect(um8.length).toBeGreaterThan(3);
    const ohr = new SchlagOhr();
    for (const { t, x, tief } of e.filter((o) => o.t < 6)) ohr.push(x, tief, t, 128);
    ohr.reset();
    const danach = e.filter((o) => o.t >= 6).find(({ t, x, tief }) => ohr.push(x, tief, t, 128) !== null);
    expect(danach!.t).toBeGreaterThan(7.4);
  });

  it("rückt die Musik um einen halben Schlag, zieht es nach statt zu flackern", () => {
    const schlag = 60 / 128;
    const a = einsaetze(128, 12);
    const b = einsaetze(128, 24, { abS: 0.2 + schlag / 2 });
    const h = hoere([...a, ...b.filter((o) => o.t >= 12)], () => 128, { bpm: 128, abS: 0.2 });
    const falsch = h.funde.map((f) => f.daneben > 0.25);
    // genau ein Wechsel, und der erst, wenn er sicher ist
    expect(falsch.filter((f, i) => i > 0 && f !== falsch[i - 1]).length).toBe(1);
    expect(h.funde.find((f) => f.daneben > 0.25)!.t).toBeGreaterThan(13);
  });
});

describe("Raster aus dem gehörten Schlag", () => {
  it("tanzt die Crew im halben Tempo, bleibt sie auf denselben Schlägen", () => {
    // 200 BPM: getanzt wird auf jeden zweiten Schlag (600 ms), gemeldet wird mal der eine, mal der andere
    expect(rasterMs(200)).toBe(600);
    let a = updateAnchor(null, 3000, 300, 600);
    for (const s of [3300, 3900, 4210, 5090]) a = updateAnchor(a, s, 300, 600);
    expect(Math.abs(a - 3000)).toBeLessThan(10);
  });

  it("ein genaueres Tempo lässt den Takt weiterlaufen, ein anderes verwirft ihn", () => {
    const a = ankerNachWechsel(500, 128, 129, 60_000)!;
    expect(a).toBeGreaterThan(60_000 - rasterMs(128));
    expect(a).toBeLessThanOrEqual(60_000);
    const schlaege = (a - 500) / rasterMs(128);
    expect(schlaege).toBeCloseTo(Math.round(schlaege));
    expect(ankerNachWechsel(500, 128, 96, 60_000)).toBeNull();
  });
});
