import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fehlerText, OFFLINE_TEXT, statusText } from "@/lib/net/fehlertext";
import { merkeAbsturz, NEUSTART_MAX_S, NEUSTART_S, RUHE_MS, wartezeitS } from "@/lib/neustart";

describe("Fehlertexte", () => {
  it("Statuscode → deutscher Satz; offline geht vor (der Service Worker antwortet dann mit 503)", () => {
    expect(statusText(undefined, true)).toBe("Der Server ist gerade nicht erreichbar.");
    expect(statusText(401, true)).toBe("Nicht angemeldet.");
    expect(statusText(429, true)).toContain("kurz warten");
    expect(statusText(502, true)).toContain("502");
    expect(statusText(404, true)).toContain("404");
    expect(statusText(503, false)).toBe(OFFLINE_TEXT);
  });

  it("Browser-Meldungen und kaputte Antworten kommen nie roh durch, eigene Meldungen bleiben", () => {
    expect(fehlerText(new TypeError("Failed to fetch"), true)).toBe("Der Server ist gerade nicht erreichbar.");
    expect(fehlerText(new TypeError("Load failed"), false)).toBe(OFFLINE_TEXT);
    expect(fehlerText(new DOMException("signal timed out", "TimeoutError"), true)).toContain("nicht rechtzeitig");
    expect(fehlerText(z.object({ a: z.string() }).safeParse({}).error, true)).toBe("Unerwartete Antwort vom Server.");
    let kaputt: unknown;
    try {
      JSON.parse("<html>");
    } catch (e) {
      kaputt = e;
    }
    expect(fehlerText(kaputt, true)).toBe("Unerwartete Antwort vom Server.");
    expect(fehlerText(new Error("„Atlantis“ wurde nicht gefunden."), true)).toBe("„Atlantis“ wurde nicht gefunden.");
    expect(fehlerText("x", true)).toBe("Etwas ist schiefgegangen.");
  });
});

describe("Neustart nach einem Absturz", () => {
  const speicher = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };

  it("wartet jedes Mal doppelt so lange, höchstens 10 Minuten; nach einer ruhigen halben Stunde wieder von vorn", () => {
    const s = speicher();
    expect(merkeAbsturz(0, s)).toBe(NEUSTART_S);
    expect(merkeAbsturz(31_000, s)).toBe(2 * NEUSTART_S);
    expect(merkeAbsturz(92_000, s)).toBe(4 * NEUSTART_S);
    expect(wartezeitS(50)).toBe(NEUSTART_MAX_S);
    expect(merkeAbsturz(92_000 + RUHE_MS, s)).toBe(NEUSTART_S);
  });

  it("ohne oder mit kaputtem Speicher: erste Wartezeit", () => {
    expect(merkeAbsturz(0, null)).toBe(NEUSTART_S);
    const setItem = vi.fn(() => {
      throw new Error("voll");
    });
    expect(merkeAbsturz(0, { getItem: () => "{kaputt", setItem })).toBe(NEUSTART_S);
  });
});
