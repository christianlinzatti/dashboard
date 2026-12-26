import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { recapStore } from "@/lib/show/recap";
import { neonlicht } from "@/lib/song-context/fixtures/neonlicht";
import { memoryCache } from "@/lib/lyrics/cache";
import { createVideoStore, VIDEO_HOURLY_MAX } from "@/lib/server/video-store";
import { seal } from "@/lib/server/crypto";
import { aufnahmeStore, zumAnschreiben } from "@/lib/video/aufnahme";
import { MAX_TEILE, TEIL_BYTES, VIDEO_MAX_BYTES } from "@/lib/video/grenzen";
import { ladeHoch } from "@/lib/video/hochladen";
import { besteStelle, VIDEO_MS, type Vorlage } from "@/lib/video/moment";
import { schreibeMp4 } from "@/lib/video/mp4";
import { fundVon, gehoert, merkeVorlage, schliesseAb, videoStore } from "@/lib/video/store";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined),
    set: (n: string, v: string) => void jar.set(n, v),
    delete: (n: string) => void jar.delete(n),
  }),
}));

const vorlage = (trackKey: string, phase: Vorlage["phase"] = "steigerung"): Vorlage => {
  const song = { ...neonlicht, trackKey };
  return {
    song,
    choreo: planChoreography(song, 124, { phase }),
    cues: [],
    signs: [],
    theme: "festival",
    phase,
    stimmung: 0.5,
    wetter: "aus",
    qualitaet: "niedrig",
    bpm: 124,
  };
};

describe("Kurzvideo: MP4", () => {
  /** Blöcke einer Ebene: Art → [Anfang des Inhalts, Ende] */
  const bloecke = (b: Uint8Array, von = 0, bis = b.length) => {
    const d = new DataView(b.buffer, b.byteOffset);
    const out = new Map<string, [number, number]>();
    for (let i = von; i < bis;) {
      const n = d.getUint32(i);
      out.set(String.fromCharCode(...b.subarray(i + 4, i + 8)), [i + 8, i + n]);
      i += n;
    }
    return out;
  };
  it("Angaben vorn, und sie zeigen genau auf das erste Bild", () => {
    const bilder = [
      { daten: Uint8Array.from([1, 2, 3]), schluessel: true },
      { daten: Uint8Array.from([4]), schluessel: false },
      { daten: Uint8Array.from([5, 6]), schluessel: true },
    ];
    const b = schreibeMp4({ breite: 1280, hoehe: 720, fps: 30, codec: "avc1", config: Uint8Array.from([9, 9]) }, bilder);
    const d = new DataView(b.buffer);
    const oben = bloecke(b);
    expect([...oben.keys()]).toEqual(["ftyp", "moov", "mdat"]);
    let [von, bis] = oben.get("moov")!;
    for (const art of ["trak", "mdia", "minf", "stbl"]) [von, bis] = bloecke(b, von, bis).get(art)!;
    const stbl = bloecke(b, von, bis);
    const stelle = d.getUint32(stbl.get("stco")![0] + 8);
    expect(stelle).toBe(oben.get("mdat")![0]);
    expect([...b.subarray(stelle)]).toEqual([1, 2, 3, 4, 5, 6]);
    const liste = (art: string, ab: number, n: number) =>
      Array.from({ length: n }, (_, i) => d.getUint32(stbl.get(art)![0] + ab + 4 * i));
    expect(liste("stsz", 8, 4)).toEqual([3, 3, 1, 2]);
    expect(liste("stss", 4, 3)).toEqual([2, 1, 3]);
  });
});

describe("Kurzvideo: welcher Moment", () => {
  const v = vorlage("a");
  const ganz = v.choreo.durationMs;
  it("15 Sekunden mit Vorlauf um einen großen Einsatz, immer ganz im Song", () => {
    const s = besteStelle(v, ganz, undefined)!;
    expect(v.choreo.climaxes.some((k) => k.atMs > s.vonMs && k.atMs < s.vonMs + VIDEO_MS)).toBe(true);
    expect(s.vonMs + VIDEO_MS).toBeLessThanOrEqual(ganz);
    expect(besteStelle({ ...v, choreo: { ...v.choreo, durationMs: 10_000 } }, ganz, undefined)).toBeNull();
  });
  it("nur, was schon lief: nach dem Weiterschalten zählt der spätere Refrain nicht", () => {
    const erster = Math.min(...v.choreo.climaxes.map((k) => k.atMs));
    expect(besteStelle(v, erster - 5000, undefined)).toBeNull();
    const s = besteStelle(v, erster + 20_000, undefined)!;
    expect(s.vonMs + VIDEO_MS).toBeLessThanOrEqual(erster + 21_000);
  });
  it("von Hand markiert schlägt alles; gezeigt wird vor allem, was davor war", () => {
    const s = besteStelle(v, ganz, { momente: [{ art: "markiert", ms: 60_000, at: 0 }] })!;
    expect(s.vonMs).toBe(50_000);
    expect(s.punkte).toBeGreaterThan(besteStelle(vorlage("a", "zugabe"), ganz, { liked: true })!.punkte);
  });
});

describe("Kurzvideo: Gedächtnis des Abends", () => {
  beforeEach(() => {
    recapStore.setState({ log: [] });
    schliesseAb();
    videoStore.setState({ beste: null, phase: "aus", id: null });
  });
  const spiele = (v: Vorlage, bis = v.choreo.durationMs) => {
    merkeVorlage(v);
    gehoert(v.song.trackKey, bis);
  };
  it("der beste Song bleibt, bei Gleichstand der spätere; ein neuer Fund verwirft das alte Video", () => {
    const beste = () => videoStore.getState().beste?.vorlage.song.trackKey;
    spiele(vorlage("a"));
    spiele(vorlage("b", "zugabe")); // Songwechsel schließt a ab
    expect(beste()).toBe("a");
    videoStore.setState({ phase: "fertig", id: "x" });
    spiele(vorlage("c"));
    expect(beste()).toBe("b");
    expect(videoStore.getState()).toMatchObject({ phase: "aus", id: null });
    schliesseAb();
    expect(beste()).toBe("b");
    spiele(vorlage("d", "zugabe"));
    schliesseAb();
    expect(beste()).toBe("d");
  });
  it("kaum angespielt zählt nicht; nach sechs Stunden ist der Abend vorbei", () => {
    spiele(vorlage("a"), 3000);
    schliesseAb();
    expect(videoStore.getState().beste).toBeNull();
    spiele(vorlage("a", "zugabe"));
    schliesseAb(1000);
    const { beste } = videoStore.getState();
    expect(fundVon(beste, 2000)).toBe(beste);
    expect(fundVon(beste, 7 * 3600_000)).toBeNull();
    spiele(vorlage("b"));
    schliesseAb(7 * 3600_000);
    expect(videoStore.getState().beste?.vorlage.song.trackKey).toBe("b");
  });
  it("im Video steht kein Songtext auf der Bühne", () => {
    expect(zumAnschreiben(neonlicht.lyrics)).toBe(neonlicht.lyrics);
    aufnahmeStore.setState({ vorlage: vorlage("a") });
    expect(zumAnschreiben(neonlicht.lyrics)).toBeUndefined();
    aufnahmeStore.setState({ vorlage: null });
  });
});

const mp4 = (n: number) => {
  const b = new Uint8Array(n).map((_, i) => i % 251);
  b.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70]);
  return b;
};

describe("Kurzvideo: Speicher", () => {
  it("in Teilen; abrufbar erst, wenn alles da ist, und nur das eigene lässt sich ergänzen", async () => {
    const s = createVideoStore(memoryCache());
    const id = (await s.put("u", mp4(10), 0, 2))!;
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await s.get(id)).toBeNull();
    expect(await s.put("fremd", mp4(8), 1, 2, id)).toBeNull();
    expect(await s.put("u", mp4(8), 1, 3, id)).toBeNull();
    expect(await s.put("u", mp4(8), 1, 2, id)).toBe(id);
    expect((await s.get(id))!.length).toBe(18);
    expect(await s.put("u", mp4(8), 1, 2, id)).toBeNull(); // fertig ist fertig
    expect(await s.put("u", mp4(8), 0, MAX_TEILE + 1)).toBeNull();
    expect(await s.put("u", mp4(TEIL_BYTES + 1), 0, 1)).toBeNull();
  });
  it("fehlt ein Teil, gibt es kein kaputtes Video", async () => {
    const s = createVideoStore(memoryCache());
    const id = (await s.put("u", mp4(10), 0, 3))!;
    await s.put("u", mp4(10), 2, 3, id);
    expect(await s.get(id)).toBeNull();
  });
  it("Stundenlimit je Konto", async () => {
    const s = createVideoStore(memoryCache());
    for (let i = 0; i < VIDEO_HOURLY_MAX; i++) expect(await s.allowUpload("a", 0)).toBe(true);
    expect(await s.allowUpload("a", 0)).toBe(false);
    expect(await s.allowUpload("b", 0)).toBe(true);
  });
});

describe("Kurzvideo: Hochladen und Abrufen", () => {
  const SECRET = "s".repeat(40);
  beforeEach(() => {
    jar.clear();
    vi.resetModules();
    vi.stubEnv("SESSION_SECRET", SECRET);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("KV_REST_API_URL", "");
  });
  afterEach(() => vi.unstubAllEnvs());
  const login = () =>
    jar.set(
      "ss_session",
      seal(
        { uid: "u", name: "n", accessToken: "a", expiresAt: Date.now() + 3_600_000, refreshToken: "r", scope: "" },
        SECRET,
        "sitzung",
      ),
    );
  const post = async (q: string, body: Uint8Array, type = "video/mp4") => {
    const { POST } = await import("@/app/api/kurzvideo/route");
    return POST(
      new Request(`http://x/api/kurzvideo?${q}`, { method: "POST", headers: { "content-type": type }, body: body as BodyInit }),
    );
  };
  it("vom Bildschirm in Teilen hoch, vom Handy ohne Anmeldung am Stück herunter", async () => {
    login();
    const datei = mp4(TEIL_BYTES * 2 + 123);
    const anfragen: string[] = [];
    const id = await ladeHoch(datei.buffer, (url, init) => {
      anfragen.push(String(url));
      return post(String(url).split("?")[1]!, new Uint8Array(init!.body as ArrayBuffer));
    });
    expect(anfragen).toHaveLength(3);
    jar.clear();
    const { GET } = await import("@/app/api/kurzvideo/[id]/route");
    const hole = (x: string) => GET(new Request(`http://x/api/kurzvideo/${x}`), { params: Promise.resolve({ id: x }) });
    const res = await hole(id);
    expect(res.headers.get("content-type")).toBe("video/mp4");
    expect(Buffer.from(await res.arrayBuffer()).equals(Buffer.from(datei))).toBe(true);
    expect((await hole("A".repeat(22))).status).toBe(404);
    expect((await hole("../x")).status).toBe(404);
  });
  it("abgewiesen: ohne Anmeldung, kein MP4, zu groß, fremde Adresse", async () => {
    expect((await post("teil=0&teile=1", mp4(50))).status).toBe(401);
    login();
    expect((await post("teil=0&teile=1", mp4(50), "text/html")).status).toBe(415);
    expect((await post("teil=0&teile=1", new Uint8Array(50))).status).toBe(400);
    expect((await post("teil=0&teile=99", mp4(50))).status).toBe(400);
    expect((await post("teil=0&teile=1", mp4(TEIL_BYTES + 1))).status).toBe(413);
    expect((await post(`teil=1&teile=2&id=${"A".repeat(22)}`, mp4(50))).status).toBe(409);
    await expect(ladeHoch(new ArrayBuffer(VIDEO_MAX_BYTES + 1))).rejects.toThrow("zu groß");
  });
});
