import { describe, expect, it } from "vitest";
import {
  darfNeuLaden,
  darfSofortNeuLaden,
  letzterVersuch,
  merkeVersuch,
  neueVersion,
  NEUER_VERSUCH_MS,
  PAUSE_MS,
  VERSION_HEADER,
} from "@/lib/live/neue-version";

describe("Neue Fassung: Kiosk lädt sich selbst neu", () => {
  const kopf = (v?: string) => new Headers(v ? { [VERSION_HEADER]: v } : {});

  it("erkennt eine andere Fassung des Servers; ohne Angabe (alter Server) passiert nichts", () => {
    expect(neueVersion(kopf("abc"), "abc")).toBeNull();
    expect(neueVersion(kopf("def"), "abc")).toBe("def");
    expect(neueVersion(kopf(), "abc")).toBeNull();
  });

  it("nur in einer langen Pause, nicht im Vollbild und nicht bei ausgeschaltetem Bildschirm", () => {
    const now = 1_000_000_000;
    const stand = { neu: "def", ruhigSeit: now - PAUSE_MS, vollbild: false, bildschirmAus: false };
    expect(darfNeuLaden(stand, null, now)).toBe(true);
    expect(darfNeuLaden({ ...stand, neu: null }, null, now)).toBe(false);
    expect(darfNeuLaden({ ...stand, ruhigSeit: now - PAUSE_MS + 1 }, null, now)).toBe(false);
    expect(darfNeuLaden({ ...stand, vollbild: true }, null, now)).toBe(false);
    expect(darfNeuLaden({ ...stand, bildschirmAus: true }, null, now)).toBe(false);
  });

  it("keine Neulade-Schleife: dieselbe Fassung erst nach einer Stunde wieder, eine neuere sofort", () => {
    const now = 1_000_000_000;
    const stand = { neu: "def", ruhigSeit: 0, vollbild: false, bildschirmAus: false };
    expect(darfNeuLaden(stand, { v: "def", at: now - 1000 }, now)).toBe(false);
    expect(darfNeuLaden(stand, { v: "def", at: now - NEUER_VERSUCH_MS }, now)).toBe(true);
    expect(darfNeuLaden({ ...stand, neu: "ghi" }, { v: "def", at: now - 1000 }, now)).toBe(true);
  });

  it("merkt sich den Versuch; ohne Speicher wird nicht neu geladen", () => {
    const m = new Map<string, string>();
    const speicher = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(letzterVersuch(speicher)).toBeNull();
    expect(merkeVersuch(speicher, "def", 5)).toBe(true);
    expect(letzterVersuch(speicher)).toEqual({ v: "def", at: 5 });
    m.set([...m.keys()][0]!, "kaputt");
    expect(letzterVersuch(speicher)).toBeNull();
    expect(merkeVersuch(null, "def", 5)).toBe(false);
    const voll = {
      setItem: () => {
        throw new Error("voll");
      },
    };
    expect(merkeVersuch(voll, "def", 5)).toBe(false);
  });

  it("fehlt die Bühne, sofort neu laden – aber höchstens einmal je Stunde und nie bei „Bildschirm aus“", () => {
    const an = { neu: "def", bildschirmAus: false };
    const now = 5 * NEUER_VERSUCH_MS;
    expect(darfSofortNeuLaden(an, null, now)).toBe(true);
    expect(darfSofortNeuLaden({ ...an, neu: null }, null, now)).toBe(false);
    expect(darfSofortNeuLaden({ ...an, bildschirmAus: true }, null, now)).toBe(false);
    expect(darfSofortNeuLaden(an, { v: "def", at: now - 60_000 }, now)).toBe(false);
    expect(darfSofortNeuLaden(an, { v: "abc", at: now - 60_000 }, now)).toBe(true);
    expect(darfSofortNeuLaden(an, { v: "def", at: now - NEUER_VERSUCH_MS }, now)).toBe(true);
  });
});
