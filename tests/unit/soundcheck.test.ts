import { beforeEach, describe, expect, it } from "vitest";
import { SOUNDCHECK_MS, soundcheckStore } from "@/lib/show/soundcheck";
import {
  arbeitslichtAt,
  FELL_MS,
  FELLE,
  KISTE,
  kisteAt,
  MIKRO,
  pegelAt,
  RUNDE_MS,
  schlagzeugerAt,
  soundcheckKamera,
  tonAt,
  type Haltung,
} from "@/lib/stage/soundcheck";

describe("Soundcheck: wann er läuft (lib/show/soundcheck.ts)", () => {
  const s = () => soundcheckStore.getState();
  beforeEach(() => soundcheckStore.setState({ seit: null, bis: 0, dunkel: false }));

  it("läuft ein paar Minuten; eine Berührung verlängert, ohne von vorn zu beginnen", () => {
    s().beginne(1000);
    expect(s()).toMatchObject({ seit: 1000, bis: 1000 + SOUNDCHECK_MS });
    s().beginne(61_000);
    expect(s()).toMatchObject({ seit: 1000, bis: 61_000 + SOUNDCHECK_MS });
    // nach dem Ende beginnt er von vorn
    s().beginne(61_000 + SOUNDCHECK_MS + 1);
    expect(s().seit).toBe(61_000 + SOUNDCHECK_MS + 1);
  });

  it("Musik macht das Saallicht aus – aber nur, wenn er lief", () => {
    s().musik();
    expect(s().dunkel).toBe(false);
    s().beginne(1000);
    s().musik();
    expect(s()).toMatchObject({ seit: null, dunkel: true });
    s().hell();
    expect(s().dunkel).toBe(false);
  });
});

describe("Soundcheck: was auf der Bühne geschieht (lib/stage/soundcheck.ts)", () => {
  /** niemand springt: zwischen zwei Bildern höchstens ein schneller Schritt, außer hinter der Bühne */
  const ohneSprung = (wo: (ms: number) => { x: number; z: number } | null, bis: number) => {
    let vor = wo(0);
    for (let ms = 40; ms < bis; ms += 40) {
      const jetzt = wo(ms);
      if (vor && jetzt) expect(Math.hypot(jetzt.x - vor.x, jetzt.z - vor.z), `${ms} ms`).toBeLessThan(0.1);
      // auftauchen und verschwinden nur außerhalb des Bildes
      else if (vor || jetzt) expect(Math.abs((vor ?? jetzt)!.x), `${ms} ms`).toBeGreaterThan(6);
      vor = jetzt;
    }
  };

  it("Roadies kommen und gehen am Rand und springen nie", () => {
    ohneSprung(tonAt, 2 * RUNDE_MS);
    ohneSprung((ms) => kisteAt(ms).roadie, 4 * RUNDE_MS);
  });

  it("die Kiste springt nie und bleibt über die Runde stehen, bis sie jemand abholt", () => {
    ohneSprung((ms) => {
      const k = kisteAt(ms).kiste;
      return k && { x: k[0], z: k[1] };
    }, 4 * RUNDE_MS);
    expect(kisteAt(RUNDE_MS - 1).kiste).toEqual(KISTE);
    expect(kisteAt(RUNDE_MS).kiste).toEqual(KISTE);
    expect(kisteAt(2 * RUNDE_MS - 1).kiste).toBeNull();
  });

  it("wer schiebt, steht hinter der Kiste und schaut sie an", () => {
    let gesehen = 0;
    for (let ms = 0; ms < 2 * RUNDE_MS; ms += 100) {
      const { kiste, roadie } = kisteAt(ms);
      if (!kiste || !roadie?.walking || roadie.schieben !== 1) continue;
      gesehen++;
      expect(Math.sign(kiste[0] - roadie.x)).toBe(Math.sign(Math.sin(roadie.yaw)));
    }
    expect(gesehen).toBeGreaterThan(100);
  });

  it("Mikrofonprobe: die Boxen schlagen nur aus, wenn jemand am Mikrofon steht", () => {
    let laut = 0;
    for (let ms = 0; ms < RUNDE_MS; ms += 20) {
      if (pegelAt(ms) <= 0.05) continue;
      laut++;
      const r = tonAt(ms) as Haltung;
      expect(Math.hypot(r.x - MIKRO[0], r.z - MIKRO[1])).toBeLessThan(0.6);
    }
    expect(laut).toBeGreaterThan(20);
  });

  it("der Schlagzeuger stimmt jedes Fell: schlagen, lauschen, nachdrehen", () => {
    expect(FELLE.map((_, i) => schlagzeugerAt(i * FELL_MS + 100).fell)).toEqual([...FELLE]);
    expect(schlagzeugerAt(900).stock).toBeCloseTo(1, 1);
    expect(schlagzeugerAt(950).klang).toBeGreaterThan(0.7);
    const drehen = schlagzeugerAt(5000);
    expect(drehen.beugen).toBe(1);
    expect(drehen.stock).toBe(0);
    expect(schlagzeugerAt(5900).dreh).toBeGreaterThan(schlagzeugerAt(3700).dreh);
  });

  it("Arbeitslicht springt an und bleibt, die Kamera wandert langsam", () => {
    expect(arbeitslichtAt(0)).toBeLessThan(0.5);
    expect(arbeitslichtAt(60_000)).toBe(1);
    const [a, b] = [soundcheckKamera(10_000).pos, soundcheckKamera(11_000).pos];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.15);
  });
});
