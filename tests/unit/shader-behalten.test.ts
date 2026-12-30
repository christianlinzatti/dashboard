import { Material, MeshBasicMaterial, ShaderMaterial, type WebGLRenderer } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { behalteShader, HOECHSTENS } from "@/lib/stage/shader-behalten";

type Shader = { usedTimes: number };

/** So zählt three mit: je Material seine Shader, beim Löschen einer weniger, bei null ist er weg */
function zeichner() {
  const von = new Map<object, { programs: Map<string, Shader> }>();
  const gl = { properties: { has: (m: object) => von.has(m), get: (m: object) => von.get(m) } } as unknown as Pick<
    WebGLRenderer,
    "properties"
  >;
  const benutze = (m: Material, s: Shader) => {
    s.usedTimes++;
    von.set(m, { programs: new Map([["s", s]]) });
    m.addEventListener("dispose", () => {
      s.usedTimes--;
      von.delete(m);
    });
    return m;
  };
  return { gl, benutze };
}

describe("Shader über Songwechsel behalten", () => {
  const original = Material.prototype.dispose;
  let aus: (() => void) | undefined;
  afterEach(() => {
    aus?.();
    aus = undefined;
    expect(Material.prototype.dispose).toBe(original);
  });

  it("behält den Shader, wenn das letzte Material geht – das Material wird trotzdem gelöscht", () => {
    const { gl, benutze } = zeichner();
    aus = behalteShader(gl);
    const s = { usedTimes: 0 };
    // drei Songs nacheinander: der Shader bleibt, und es zählt niemand immer weiter hoch
    for (let i = 0; i < 3; i++) {
      const m = benutze(new MeshBasicMaterial(), s);
      m.dispose();
      expect(gl.properties.has(m)).toBe(false);
      expect(s.usedTimes).toBe(1);
    }
  });

  it("eigene Shader: nur das letzte Material bleibt liegen, bis zum Abschalten", () => {
    const { gl, benutze } = zeichner();
    aus = behalteShader(gl);
    const s = { usedTimes: 0 };
    const [a, b] = [benutze(new ShaderMaterial(), s), benutze(new ShaderMaterial(), s)];
    a.dispose();
    expect(gl.properties.has(a)).toBe(false);
    b.dispose();
    b.dispose();
    expect(gl.properties.has(b)).toBe(true);
    expect(s.usedTimes).toBe(1);
    aus();
    expect(s.usedTimes).toBe(0);
  });

  it("löscht wieder, wenn es zu viele werden", () => {
    const { gl, benutze } = zeichner();
    aus = behalteShader(gl);
    const alle = Array.from({ length: HOECHSTENS + 5 }, () => ({ usedTimes: 0 }));
    for (const s of alle) benutze(new MeshBasicMaterial(), s).dispose();
    expect(alle.filter((s) => s.usedTimes > 0)).toHaveLength(HOECHSTENS);
  });

  it("lässt Materialien ohne Shader in Ruhe", () => {
    aus = behalteShader(zeichner().gl);
    let weg = 0;
    const m = new MeshBasicMaterial();
    m.addEventListener("dispose", () => weg++);
    m.dispose();
    expect(weg).toBe(1);
  });
});
