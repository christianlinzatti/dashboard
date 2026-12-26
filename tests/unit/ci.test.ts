import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error – Bauskript ohne Typen
import { ausCache, cacheOrdner, inCache } from "../../scripts/avatar-cache.mjs";

const lies = (f: string) => readFileSync(`.github/workflows/${f}`, "utf8");
const teile = (yml: string) =>
  [...yml.matchAll(/\{ project: "([^"]+)", shard: (\d+), shards: (\d+) \}/g)].map((m) => ({
    project: m[1]!,
    shard: Number(m[2]),
    shards: Number(m[3]),
  }));

describe("Workflows", () => {
  it("E2E und Screenshot-Bot teilen die Tests gleich auf, und jeder Teil kommt genau einmal vor", () => {
    const e2e = teile(lies("e2e.yml"));
    expect(e2e.length).toBeGreaterThan(3);
    expect(teile(lies("update-screenshots.yml"))).toEqual(e2e);
    for (const { project, shards } of e2e)
      expect(e2e.filter((t) => t.project === project).map((t) => t.shard)).toEqual(
        Array.from({ length: shards }, (_, i) => i + 1),
      );
  });

  it("der Screenshot-Bot erneuert nur Bilder, die den Vergleich nicht bestehen (sonst wächst das Repo um GB)", () => {
    expect(lies("update-screenshots.yml")).toContain("--update-snapshots=changed");
    expect(lies("update-screenshots.yml")).not.toContain("--update-snapshots=all");
  });
});

describe("Fertig komprimierte Figuren zwischen Builds aufheben", () => {
  let tmp = "";
  afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  it("hebt nur genannte Dateien auf, holt nur fehlende zurück und räumt alte Verfahren weg", async () => {
    tmp = mkdtempSync(path.join(tmpdir(), "figuren-"));
    const quelle = path.join(tmp, "public");
    const alt = path.join(tmp, "cache", "alt");
    const neu = path.join(tmp, "cache", "neu");
    mkdirSync(quelle);
    mkdirSync(alt, { recursive: true });
    for (const f of ["a.glb", "a.glb.sha", "weg.glb"]) writeFileSync(path.join(quelle, f), f);
    await inCache(neu, quelle, ["a.glb", "a.glb.sha"]);
    expect(readdirSync(path.join(tmp, "cache"))).toEqual(["neu"]);
    expect(readdirSync(neu).sort()).toEqual(["a.glb", "a.glb.sha"]);

    rmSync(path.join(quelle, "a.glb"));
    writeFileSync(path.join(quelle, "a.glb.sha"), "neuer");
    expect(await ausCache(neu, quelle)).toBe(1);
    expect(readFileSync(path.join(quelle, "a.glb"), "utf8")).toBe("a.glb");
    expect(readFileSync(path.join(quelle, "a.glb.sha"), "utf8")).toBe("neuer");
    expect(await ausCache(path.join(tmp, "gibt-es-nicht"), quelle)).toBe(0);
  });

  it("der Ordner hängt am Verfahren (Skripte, Paketversionen)", async () => {
    expect(await cacheOrdner(process.cwd())).toMatch(/\.next\/cache\/figuren\/[0-9a-f]{16}$/);
  });
});

describe("Typprüfung", () => {
  it("läuft vor jedem Build, denn Next prüft selbst nicht mehr", () => {
    const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
    expect(readFileSync("next.config.ts", "utf8")).toContain("ignoreBuildErrors: true");
    expect(scripts.build).toMatch(/^npm run typecheck && /);
    expect(scripts.typecheck).toContain("tsc --noEmit");
  });
});
