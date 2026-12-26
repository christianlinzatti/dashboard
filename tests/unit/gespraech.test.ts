import { beforeEach, describe, expect, it } from "vitest";
import { folgeAus, kapitelAus, kapitelBei, klartext } from "@/lib/gespraech/folge";
import { gespraechStore, gespraechVorbei, stelleVon, uebernimm } from "@/lib/gespraech/store";
import { haltungAt, redet, sprecher } from "@/lib/gespraech/szene";
import { gespraechDemo } from "@/lib/gespraech/demo";
import { pollDelay } from "@/lib/spotify/clock";

const MIN = 60_000;
const item = (extra: object = {}) => ({
  id: "e1",
  type: "episode",
  name: "Folge 1",
  duration_ms: 60 * MIN,
  description: "Ein Gespräch.",
  images: [{ url: "https://i.scdn.co/image/a", width: 640, height: 640 }],
  show: { name: "Mein Podcast", publisher: "Studio X", images: [] },
  ...extra,
});

describe("Folge aus Spotify", () => {
  it("Podcast mit Kapiteln aus dem Begleittext", () => {
    const f = folgeAus(
      item({
        html_description: "<p>Heute:</p><ul><li>(00:00) Hallo &amp; los</li><li>(12:30) Mitte</li><li>(45:00) Ende</li></ul>",
      }),
    )!;
    expect(f).toMatchObject({ art: "podcast", sendung: "Mein Podcast", von: "Studio X", dauerMs: 60 * MIN });
    expect(f.kapitel).toEqual([
      { ab: 0, titel: "Hallo & los" },
      { ab: 12.5 * MIN, titel: "Mitte" },
      { ab: 45 * MIN, titel: "Ende" },
    ]);
    expect(f.text).toBeUndefined();
  });
  it("Hörbuch mit Autoren; ohne Kapitel der Anfang des Texts; Cover notfalls von der Sendung", () => {
    const f = folgeAus(
      item({
        type: "chapter",
        images: [],
        show: null,
        audiobook: { name: "Buch", authors: [{ name: "A" }, { name: "B" }], images: [{ url: "u", width: 300 }] },
      }),
    )!;
    expect(f).toMatchObject({ art: "hoerbuch", sendung: "Buch", von: "A, B", coverUrl: "u", text: "Ein Gespräch." });
  });
  it("Werbung und Unbekanntes sind keine Folge", () => {
    expect(folgeAus(null)).toBeNull();
    expect(folgeAus({ type: "ad", name: "Werbung" })).toBeNull();
    expect(folgeAus(item({ show: null }))).toBeNull();
  });
});

describe("Kapitel aus Zeitmarken", () => {
  const titel = (t: string, dauer = 120 * MIN) => kapitelAus(t, dauer).map((k) => `${k.ab / 1000} ${k.titel}`);
  it("verschiedene Schreibweisen", () => {
    expect(titel("00:00 – Intro\n05:10 – Thema\n1:02:03 – Schluss")).toEqual(["0 Intro", "310 Thema", "3723 Schluss"]);
    expect(titel("[0:00] A [1:00] B: mit Doppelpunkt [2:00] C")).toEqual(["0 A", "60 B: mit Doppelpunkt", "120 C"]);
    expect(titel("Intro 0:00\nThema (5:00)\nSchluss 75:30")).toEqual(["0 Intro", "300 Thema", "4530 Schluss"]);
  });
  it("Uhrzeiten, falsche Reihenfolge, zu lange Zeiten: lieber nichts", () => {
    expect(titel("Live um 20:15 Uhr, Einlass 19:00.")).toEqual([]);
    expect(titel("Mo 20:15 Uhr\nDi 19:00 Uhr\nMi 18:30 Uhr")).toEqual([]);
    expect(titel("0:00 A\n5:00 B\n50:00 C", 30 * MIN)).toEqual([]);
    expect(titel("Am 12.10:30 Bibelstelle 1:2")).toEqual([]);
  });
  it("Text ohne Auszeichnung", () => {
    expect(klartext('<p>Eins<br/>zwei</p><a href="x">Link</a> &quot;drei&quot;')).toBe('Eins\nzwei\nLink "drei"');
    expect(klartext("a <<b>script>x<</b>/script> b")).toBe("a x b");
  });
  it("laufendes Kapitel", () => {
    const k = kapitelAus("1:00 A\n2:00 B\n3:00 C", 10 * MIN);
    expect([0, 1, 2.5, 9].map((m) => kapitelBei(k, m * MIN))).toEqual([-1, 0, 1, 2]);
  });
});

describe("Stand der Folge", () => {
  beforeEach(() => gespraechStore.setState({ jetzt: null }));
  const folge = folgeAus(item())!;
  const stand = () => gespraechStore.getState().jetzt!;
  it("läuft zwischen den Abfragen weiter, springt beim Spulen, steht in der Pause", () => {
    uebernimm({ folge, laeuft: true, progressMs: 10_000 }, 0, 1000);
    expect(stelleVon(stand(), 4000)).toBe(13_000);
    uebernimm({ folge: { ...folge }, laeuft: true, progressMs: 13_000 }, 0, 4000);
    expect(stand().folge).toBe(folge); // dasselbe Objekt: kein Neuaufbau der Szene
    uebernimm({ folge, laeuft: true, progressMs: 90_000 }, 0, 5000);
    expect(stelleVon(stand(), 5000)).toBe(90_000);
    uebernimm({ folge, laeuft: false, progressMs: 91_000 }, 0, 6000);
    expect(stelleVon(stand(), 99_000)).toBe(91_000);
    gespraechVorbei();
    expect(gespraechStore.getState().jetzt).toBeNull();
  });
  it("die Ansicht zum Ausprobieren bleibt stehen", () => {
    const d = gespraechDemo("?gespraech=podcast&t=5000")!;
    gespraechStore.setState({ jetzt: { folge: d.folge, laeuft: true, positionMs: d.t, am: 0, fest: true } });
    gespraechVorbei();
    expect(stelleVon(stand(), 1e6)).toBe(5000);
    expect(gespraechDemo("?gespraech=x")).toBeNull();
  });
  it("fragt bei Folgen seltener, kurz vor Schluss öfter", () => {
    expect(pollDelay({ isPlaying: true, remainingMs: 1e6, gespraech: true })).toBe(8000);
    expect(pollDelay({ isPlaying: true, remainingMs: 5000, gespraech: true })).toBe(3000);
  });
});

describe("Szene", () => {
  it("beide kommen zu Wort, keiner länger als drei Züge; immer genau einer redet", () => {
    for (const id of ["a", "b", "c"]) {
      const folge = Array.from({ length: 60 }, (_, n) => sprecher(id, n)).join("");
      expect(folge).not.toMatch(/0{5}|1{5}/);
      expect(folge.replace(/1/g, "").length).toBeGreaterThan(15);
      expect(folge.replace(/0/g, "").length).toBeGreaterThan(15);
      for (let ms = 0; ms < 60_000; ms += 700) expect(redet(id, 0, ms) + redet(id, 1, ms)).toBeCloseTo(1);
    }
  });
  it("nur wer redet, bewegt den Mund; dieselbe Stelle gibt dieselbe Haltung", () => {
    const ms = 5000;
    const still = (1 - sprecher("a", 0)) as 0 | 1;
    expect(haltungAt("a", still, ms).mund).toBe(0);
    expect(haltungAt("a", 0, ms)).toEqual(haltungAt("a", 0, ms));
  });
});
