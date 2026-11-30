import { describe, expect, it, vi } from "vitest";
import { Loader } from "three";
import { isMissing, safeLoader } from "@/lib/avatars/safe-gltf";

class FakeLoader extends Loader {
  calls = 0;
  load(url: string, onLoad: (d: unknown) => void, _p?: unknown, onError?: (e: unknown) => void) {
    this.calls++;
    if (url.includes("kaputt")) onError?.(new Error("404"));
    else onLoad({ scene: {}, userData: {} });
  }
}

describe("Avatar-Modelle sicher laden", () => {
  it("Fehler → leeres Modell statt Ausnahme; nur einmal umgebaut", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const l = new FakeLoader();
    safeLoader(l);
    safeLoader(l); // zweites Mal: nichts doppelt
    const got: unknown[] = [];
    const onError = vi.fn();
    l.load("/avatars/kaputt.glb", (d) => got.push(d), undefined, onError);
    l.load("/avatars/gut.glb", (d) => got.push(d), undefined, onError);
    expect(onError).not.toHaveBeenCalled();
    expect(isMissing(got[0] as never)).toBe(true);
    expect(isMissing(got[1] as never)).toBe(false);
    expect(l.calls).toBe(2);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
