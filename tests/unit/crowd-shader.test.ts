import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MOTION } from "@/components/stage/crowd/shared";

/**
 * Regeln des Publikums-Shaders, die sonst erst im Bild auffallen (siehe AGENTS.md, „Sichtprüfung ohne passende Demo“):
 * - GLSL kennt keine späteren Funktionen: jede Funktion in MOTION ruft nur Funktionen, die vor ihr stehen.
 * - Der Shader der Handys und Armbänder bekommt nur `shared` (Crowd.tsx). Was er über MOTION liest, muss dort stehen –
 *   sonst bleibt die Uniform dort 0, und Handy oder Armband bewegen sich nicht mit der Person.
 */

type Fn = { name: string; body: string };

/** Funktionen in GLSL-Text samt Rumpf, in Reihenfolge */
function functions(src: string): Fn[] {
  const head = /^\s*(?:float|vec2|vec3|vec4|void|bool|int|mat2|mat3)\s+(\w+)\s*\([^)]*\)\s*\{/gm;
  const out: Fn[] = [];
  for (let m = head.exec(src); m; m = head.exec(src)) {
    const open = src.indexOf("{", m.index);
    let depth = 0;
    let end = open;
    for (; end < src.length; end++) {
      if (src[end] === "{") depth++;
      else if (src[end] === "}" && --depth === 0) break;
    }
    out.push({ name: m[1]!, body: src.slice(open, end + 1) });
  }
  return out;
}

const calls = (body: string, name: string) => new RegExp(`\\b${name}\\s*\\(`).test(body);
const uniformsIn = (body: string) => [...body.matchAll(/\b(u[A-Z]\w*)\b/g)].map((m) => m[1]!);

const fns = functions(MOTION);
const names = fns.map((f) => f.name);
const crowd = readFileSync("components/stage/crowd/Crowd.tsx", "utf8");

/** Ausschnitt des Quelltexts zwischen zwei Marken (beide müssen vorkommen) */
function between(src: string, from: string, to: string): string {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a);
  expect(a, from).toBeGreaterThan(-1);
  expect(b, to).toBeGreaterThan(a);
  return src.slice(a, b);
}

describe("Publikums-Shader (MOTION)", () => {
  it("die Funktionen werden gefunden", () => {
    expect(names).toEqual(expect.arrayContaining(["prep", "armAngle", "armRoll", "armXform", "toWorld"]));
  });

  it("jede Funktion ruft nur Funktionen, die vor ihr stehen", () => {
    const late = fns.flatMap((f, i) =>
      names.slice(i + 1).flatMap((later) => (calls(f.body, later) ? [`${f.name} → ${later}`] : [])),
    );
    expect(late).toEqual([]);
  });

  it("was der Shader der Handys und Armbänder über MOTION liest, steht in shared", () => {
    // Einstieg: die MOTION-Funktionen, die der Vertex-Shader der Lichter aufruft
    const lights = between(crowd, "uniforms: lightUniforms", "fragmentShader");
    const roots = names.filter((n) => calls(lights, n));
    expect(roots).toEqual(expect.arrayContaining(["prep", "armXform", "toWorld"]));

    // alle davon erreichbaren Funktionen
    const byName = new Map(fns.map((f) => [f.name, f]));
    const reach = new Set<string>();
    const todo = [...roots];
    while (todo.length) {
      const n = todo.pop()!;
      if (reach.has(n)) continue;
      reach.add(n);
      for (const other of names) if (calls(byName.get(n)!.body, other)) todo.push(other);
    }
    const read = new Set([...reach].flatMap((n) => uniformsIn(byName.get(n)!.body)));

    const sharedSrc = between(crowd, "const shared = useMemo(", "const peopleUniforms");
    const shared = new Set([...sharedSrc.matchAll(/^\s*(u\w+):/gm)].map((m) => m[1]!));
    expect(shared.size).toBeGreaterThan(20);
    expect([...read].filter((u) => !shared.has(u))).toEqual([]);
  });
});
