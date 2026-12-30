import { describe, expect, it } from "vitest";
import { graffitiWort, hydraulikAt } from "@/lib/stage/hinterhof";

const licht = (pulse: number, scene: "refrain" | "strophe" = "refrain", blackout = 0) => ({
  scene,
  blackout,
  signal: { base: "#000", accent: "#fff", brightness: 1, pulse, chase: -1 },
});

describe("Hinterhof", () => {
  it("Lowrider: auf dem Schlag am Boden, dazwischen hoch – einer vorn, einer hinten; in der Strophe kaum, im Blackout nicht", () => {
    expect(hydraulikAt(null, 0)).toEqual({ y: 0, kipp: 0 });
    for (const p of [0, 1]) expect(hydraulikAt(licht(p), 0).y).toBe(0);
    const [a, b] = [hydraulikAt(licht(0.5), 0), hydraulikAt(licht(0.5), 1)];
    expect(a.y).toBeGreaterThan(0.15);
    expect(b.kipp).toBeCloseTo(-a.kipp);
    expect(hydraulikAt(licht(0.5, "strophe"), 0).y).toBeLessThan(a.y / 4);
    expect(hydraulikAt(licht(0.5, "refrain", 1), 0).y).toBe(0);
  });

  it("Graffiti: kurze Namen ganz, sonst das längste Wort, ohne Zusätze", () => {
    expect(graffitiWort("Mira Sol")).toBe("Mira Sol");
    expect(graffitiWort("Die Unglaublichen Drei")).toBe("Unglaublichen");
    expect(graffitiWort("Neonlicht (feat. Kai Vento)")).toBe("Neonlicht");
    expect(graffitiWort("Straßenbahnhaltestelle")).toBe("Straßenbahnhal");
    expect(graffitiWort("Wo wir einmal waren (Nachtfassung)")).toBe("Nachtfassung");
  });
});
