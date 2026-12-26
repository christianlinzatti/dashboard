import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ladeBisEsKlappt, programmteil, warteMs } from "@/lib/live/programmteil";

describe("Nachgeladene Programmteile", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("merkt sich nur den Erfolg: nach einem Fehler wird neu geholt, danach nie wieder", async () => {
    const hole = vi.fn(async () => "Bühne").mockRejectedValueOnce(new Error("404"));
    const teil = programmteil(hole);
    await expect(teil.laden()).rejects.toThrow("404");
    expect(teil.jetzt()).toBeNull();
    // gleichzeitige Anfragen teilen sich einen Abruf
    expect(await Promise.all([teil.laden(), teil.laden()])).toEqual(["Bühne", "Bühne"]);
    await teil.laden();
    expect(hole).toHaveBeenCalledTimes(2);
    expect(teil.jetzt()).toBe("Bühne");
  });

  it("versucht es in wachsenden Abständen, bis es klappt", async () => {
    let da = false;
    const hole = vi.fn(async () => {
      if (!da) throw new Error("weg");
      return 1;
    });
    const fertig = vi.fn();
    const fehlschlag = vi.fn();
    ladeBisEsKlappt(programmteil(hole), fertig, fehlschlag);
    await vi.advanceTimersByTimeAsync(warteMs(1) - 1);
    expect(hole).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fehlschlag.mock.calls.map(([n]) => n)).toEqual([1, 2]);
    da = true;
    await vi.advanceTimersByTimeAsync(warteMs(2));
    expect(fertig).toHaveBeenCalledExactlyOnceWith(1);
    expect(warteMs(99)).toBe(30_000);
  });

  it("abgebrochen: kein weiterer Versuch", async () => {
    const hole = vi.fn(async () => Promise.reject(new Error("weg")));
    const ab = ladeBisEsKlappt(programmteil(hole), vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    ab();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(hole).toHaveBeenCalledTimes(1);
  });
});
