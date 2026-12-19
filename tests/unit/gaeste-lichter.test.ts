import { beforeEach, describe, expect, it } from "vitest";
import { PUBLIKUM_CAM } from "@/lib/dance/evaluate";
import { runCommand } from "@/lib/live/run-command";
import {
  activeGuests,
  cleanGuestName,
  forcedGuests,
  GUEST_CAM_GAP,
  GUEST_HEARTBEAT_MS,
  GUEST_JUMP_MS,
  GUEST_MAX,
  GUEST_SPOTS,
  GUEST_SWAY_MAX,
  GUEST_TTL_MS,
  guestJumpAt,
  guestLights,
  guestSlot,
  guestSwayAt,
  guestUpdateDue,
  guestWaveAt,
  SWING_SEND_MS,
  swingLevel,
  swingStep,
} from "@/lib/show/gaeste-lichter";
import { commandSchema } from "@/lib/song-context/snapshot";
import { B_STAGE_R, B_STAGE_Z, RUNWAY_HALF_W } from "@/lib/stage/staging";

beforeEach(() => guestLights.getState().reset());

describe("Gäste-Handys im Publikum", () => {
  it("Name fürs Schild: sauber und kurz, leer heißt kein Name", () => {
    expect(cleanGuestName("  Anna  ")).toBe("Anna");
    expect(cleanGuestName("<b>Ben</b>\n")).toBe("bBen/b");
    expect(cleanGuestName("Maximilian-Alexander von Hohenberg")).toHaveLength(16);
    expect(cleanGuestName("   ")).toBeUndefined();
    expect(cleanGuestName(42)).toBeUndefined();
  });

  it("Schwenken aus den Drehraten: ruhig 0, gemächlich etwas, wild voll – in Stufen", () => {
    expect(swingLevel([])).toBe(0);
    expect(swingStep(swingLevel(Array.from({ length: 30 }, () => [5, 3, 4] as const)))).toBe(0);
    const calm = swingStep(swingLevel(Array.from({ length: 30 }, (_, i) => [0, 0, 120 * Math.sin(i / 3)] as const)));
    const wild = swingStep(swingLevel(Array.from({ length: 30 }, (_, i) => [200, 0, 400 * Math.sin(i / 3)] as const)));
    expect(calm).toBeGreaterThan(0);
    expect(calm).toBeLessThan(1);
    expect(wild).toBe(1);
  });

  it("das Handy meldet sich sparsam: Stufenwechsel (nicht zu oft) und sonst jede Minute", () => {
    expect(guestUpdateDue(null, 0, 0)).toBe(true);
    const last = { swing: 0, at: 1000 };
    expect(guestUpdateDue(last, 0, 1000 + GUEST_HEARTBEAT_MS - 1)).toBe(false);
    expect(guestUpdateDue(last, 0, 1000 + GUEST_HEARTBEAT_MS)).toBe(true);
    expect(guestUpdateDue(last, 1 / 3, 1000 + SWING_SEND_MS - 1)).toBe(false);
    expect(guestUpdateDue(last, 1 / 3, 1000 + SWING_SEND_MS)).toBe(true);
    // das Lebenszeichen kommt vor dem Verschwinden an
    expect(GUEST_HEARTBEAT_MS * 2).toBeLessThan(GUEST_TTL_MS);
  });

  it("Licht schwenkt im Takt, Weite nach Stufe", () => {
    expect(guestSwayAt(0, 1)).toBe(0);
    expect(guestSwayAt(1, 1)).toBeCloseTo(GUEST_SWAY_MAX);
    expect(guestSwayAt(1, 3)).toBeCloseTo(-GUEST_SWAY_MAX);
    expect(Math.abs(guestSwayAt(1 / 3, 1))).toBeLessThan(GUEST_SWAY_MAX / 2);
  });

  it("Jubeln: zwei Hüpfer, der zweite kleiner, danach steht er wieder", () => {
    const first = Math.max(...Array.from({ length: 45 }, (_, i) => guestJumpAt(i * 10)));
    const second = Math.max(...Array.from({ length: 45 }, (_, i) => guestJumpAt(450 + i * 10)));
    expect(second).toBeGreaterThan(0);
    expect(second).toBeLessThan(first);
    expect(guestJumpAt(GUEST_JUMP_MS)).toBe(0);
    expect(guestJumpAt(-5)).toBe(0);
    expect(guestJumpAt(Infinity)).toBe(0);
  });

  it("Lichtwelle läuft von Gast zu Gast – ein Gast allein leuchtet gleichmäßig", () => {
    expect(guestWaveAt(0, 1, 0)).toBe(1);
    const peaks = [0, 1, 2].map((order) => {
      const at = Array.from({ length: 40 }, (_, i) => i / 10).reduce((best, b) =>
        guestWaveAt(order, 3, b) > guestWaveAt(order, 3, best) ? b : best,
      );
      return at;
    });
    expect(peaks).toEqual([0, 1, 2]);
  });

  it("Plätze: nicht vor der Publikumskamera, nicht auf dem Laufsteg oder der B-Bühne", () => {
    for (let i = 0; i < GUEST_MAX; i++) {
      const [x, z] = guestSlot(i);
      const [cx, , cz] = PUBLIKUM_CAM.pos;
      expect(Math.hypot(x - cx, z - cz)).toBeGreaterThanOrEqual(GUEST_CAM_GAP);
      expect(Math.abs(x)).toBeGreaterThan(RUNWAY_HALF_W + 0.5);
      expect(Math.hypot(x, z - B_STAGE_Z)).toBeGreaterThan(B_STAGE_R + 0.5);
    }
    expect(GUEST_SPOTS.length).toBeGreaterThanOrEqual(GUEST_MAX);
  });

  it("Gäste kommen per Befehl, behalten ihren Platz, jubeln und gehen wieder", async () => {
    await runCommand({ id: "1", createdAt: 0, type: "handylicht", geraet: "handyanna1", on: true, name: " Anna ", swing: 0.5 });
    await runCommand({ id: "2", createdAt: 0, type: "handylicht", geraet: "handyben22", on: true });
    await runCommand({ id: "3", createdAt: 0, type: "handylicht", geraet: "handyanna1", on: true, name: "Anna", swing: 1 });
    let g = guestLights.getState().guests;
    expect(g.map((x) => x.id)).toEqual(["handyanna1", "handyben22"]);
    expect(g[0]).toMatchObject({ name: "Anna", swing: 1 });
    await runCommand({ id: "4", createdAt: 0, type: "jubeln", geraet: "handyben22" });
    expect(guestLights.getState().guests[1]!.cheerAt).toBeGreaterThan(0);
    await runCommand({ id: "5", createdAt: 0, type: "handylicht", geraet: "handyanna1", on: false });
    g = guestLights.getState().guests;
    expect(g.map((x) => x.id)).toEqual(["handyben22"]);
    // ohne Meldung verschwindet er
    expect(activeGuests(g, g[0]!.at + GUEST_TTL_MS)).toEqual([]);
  });

  it("höchstens GUEST_MAX vorn", () => {
    for (let i = 0; i < GUEST_MAX + 2; i++) guestLights.getState().update({ id: `handy${i}xx`, on: true }, 1000);
    expect(activeGuests(guestLights.getState().guests, 1000)).toHaveLength(GUEST_MAX);
  });

  it("Befehle: Geräte-ID geprüft, Schwenk 0..1", () => {
    expect(commandSchema.safeParse({ type: "handylicht", geraet: "abc123", on: true, swing: 0.5 }).success).toBe(true);
    expect(commandSchema.safeParse({ type: "handylicht", geraet: "../x", on: true }).success).toBe(false);
    expect(commandSchema.safeParse({ type: "handylicht", geraet: "abc123", on: true, swing: 2 }).success).toBe(false);
    expect(commandSchema.safeParse({ type: "jubeln", geraet: "abc123" }).success).toBe(true);
  });

  it("zum Ansehen erzwingen: ?gaeste=Anna,Ben bzw. ?gaeste=3", () => {
    expect(forcedGuests("?gaeste=Anna,Ben").map((g) => g.name)).toEqual(["Anna", "Ben"]);
    expect(forcedGuests("?gaeste=3")).toHaveLength(3);
    expect(forcedGuests("")).toEqual([]);
    expect(activeGuests(forcedGuests("?gaeste=2"), Date.now())).toHaveLength(2);
  });
});
