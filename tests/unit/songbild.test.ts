import { afterEach, describe, expect, it, vi } from "vitest";
import { sanitizeBrief, type ShowBrief } from "@/lib/show/brief";
import { fixtures } from "@/lib/song-context/fixtures";
import type { SongStatic } from "@/lib/song-context/schema";
import {
  BLENDE_MS,
  songbildAt,
  songbildDeckung,
  songbilder,
  songbildId,
  songbildNaehe,
  songbildStaerke,
} from "@/lib/stage/songbild";
import { HIMMEL_WORTE, ORT_WORTE, ZEICHEN_WORTE } from "@/lib/stage/songbild-worte";
import { keywordAmount } from "@/lib/stage/wall";

/** Song aus einer Strophe (0–20 s) mit je 5 s je Zeile und einem Refrain danach */
const lied = (title: string, strophe: string[], refrain: string[] = ["la la la"], brief?: Partial<ShowBrief>): SongStatic => {
  const vorlage = fixtures.neonlicht!;
  const zeile = (text: string, i: number, ab: number) => ({
    ...vorlage.lyrics!.lines[0]!,
    text,
    words: undefined,
    startMs: ab + i * 5000,
    endMs: ab + i * 5000 + 4500,
  });
  const ende = strophe.length * 5000;
  return {
    ...vorlage,
    trackKey: `test:${title}`,
    track: { ...vorlage.track, title },
    show: brief as ShowBrief | undefined,
    lyrics: {
      ...vorlage.lyrics!,
      lines: [...strophe.map((t, i) => zeile(t, i, 0)), ...refrain.map((t, i) => zeile(t, i, ende))],
      sections: [
        { kind: "verse", startMs: 0, endMs: ende },
        { kind: "chorus", startMs: ende, endMs: ende + refrain.length * 5000 },
      ],
    },
  } as SongStatic;
};
const ids = (s: SongStatic) => songbilder(s).map(songbildId);
const leise = ["na na na", "du weißt es doch", "ich sag es dir", "noch einmal"];

describe("Wandbild zum Songthema", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("die Wand zeigt, wovon die Zeilen gerade singen; ein zu kurzer Refrain bekommt keins", () => {
    const s = lied("Unterwegs", [
      "Wir fahren auf der Straße",
      "die Sterne über uns",
      "weiter, immer weiter",
      "und keiner hält uns auf",
      "Da liegt das Meer im Regen",
      "ein Schiff am Horizont",
      "wir bleiben einfach stehen",
      "und reden bis es hell wird",
    ]);
    expect(ids(s)).toEqual(["strasse-sterne-auto", "meer-regen-schiff"]);
    const [a, b] = songbilder(s);
    expect([a!.startMs, a!.endMs, b!.startMs, b!.endMs]).toEqual([0, 20_000, 20_000, 40_000]);
    expect(songbildAt(s, 41_000)).toBeNull();
  });

  it("Refrain: wovon er selbst singt, ergänzt um das Bild der Strophe davor", () => {
    const strophe = ["Wir fahren auf der Straße", "die Sterne über uns", ...leise.slice(2)];
    const sum = (n: number) => Array<string>(n).fill("la la la");
    expect(ids(lied("x", strophe, sum(4)))).toEqual(["strasse-sterne-auto", "strasse-sterne-auto"]);
    expect(ids(lied("x", strophe, ["Es brennt ein Feuer", ...sum(3)]))).toEqual(["strasse-sterne-auto", "strasse-feuer-auto"]);
    // acht Zeilen: im Refrain trotzdem ein Bild, nicht zwei
    const lang = lied("x", strophe, ["Es brennt ein Feuer", ...sum(3), "mitten in der Stadt", ...sum(3)]);
    expect(ids(lang)).toEqual(["strasse-sterne-auto", "stadt-feuer-auto"]);
    expect(songbilder(lang).map((b) => !!b.refrain)).toEqual([false, true]);
    expect(ids(lied("x", leise, sum(4)))).toEqual([]);
  });

  it("dasselbe Bild steht zwischen Strophe und Refrain durch und kommt dort näher, ein anderes blendet", () => {
    const strophe = ["Wir fahren auf der Straße", ...leise.slice(1)];
    const [a, b] = songbilder(lied("x", strophe, leise));
    expect([songbildStaerke(a!, 0), songbildStaerke(a!, 19_999), songbildStaerke(b!, 20_000)]).toEqual([0, 1, 1]);
    expect(songbildStaerke(b!, 40_000)).toBe(0);
    expect([songbildNaehe(a!, 19_999), songbildNaehe(b!, 20_000), songbildNaehe(b!, 21_000)]).toEqual([0, 0, 1]);
    const [c, d] = songbilder(lied("x", strophe, ["Da liegt das Meer", ...leise.slice(1)]));
    expect([songbildStaerke(c!, 20_000), songbildStaerke(d!, 20_000)]).toEqual([0, 0]);
  });

  it("im Refrain wechselt es sich mit dem Schlagwort ab und blitzt am Rand nie nur kurz auf", () => {
    for (const [name, s] of Object.entries(fixtures)) {
      const bpm = s.music.bpmHint ?? 120;
      const takt = 240_000 / bpm;
      const teile = songbilder(s);
      for (const b of teile.filter((x) => x.refrain)) {
        let seit: number | null = null;
        let bilder = 0;
        for (let t = b.startMs; t <= b.endMs; t += 20) {
          const d = songbildDeckung(b, t, bpm);
          // nie beides: Schlagwort und Bild ergänzen sich
          expect(d + keywordAmount(t, bpm, true), `${name} ${t}`).toBeLessThanOrEqual(1.0001);
          if (d > 0 && seit === null) seit = t;
          if ((d === 0 || t + 20 > b.endMs) && seit !== null) {
            // am nahtlosen Rand gehört die Strophe davor oder danach dazu
            if (!(seit === b.startMs && b.nahtlos?.vorn) && !(d > 0 && b.nahtlos?.hinten))
              expect(t - seit, `${name} ab ${seit}`).toBeGreaterThan(takt * 0.9);
            bilder++;
            seit = null;
          }
        }
        expect(bilder, `${name} ab ${b.startMs}`).toBeGreaterThan(0);
      }
      // in der Strophe redet das Schlagwort nicht mit
      for (const b of teile.filter((x) => !x.refrain)) expect(songbildDeckung(b, (b.startMs + b.endMs) / 2, bpm)).toBe(1);
    }
  });

  it("singen die Zeilen von nichts, gilt das Thema des Songs; hat er keins, bleibt das Künstlerfoto", () => {
    expect(ids(lied("Ocean Eyes", leise))).toEqual(["meer-nacht-keins"]);
    expect(ids(lied("Weißt du", leise))).toEqual([]);
    // ein einzelnes Wort irgendwo ist noch kein Thema, zwei verschiedene Zeilen schon; die gleiche Zeile zählt einmal
    const strophe = (s: SongStatic) =>
      songbilder(s)
        .filter((b) => !b.refrain)
        .map(songbildId);
    expect(strophe(lied("Weißt du", leise, ["der Regen", "der Regen", "der Regen"]))).toEqual([]);
    expect(strophe(lied("Weißt du", leise, ["der Regen fällt", "im Regen stehen"]))).toEqual(["huegel-regen-keins"]);
  });

  it("die KI-Regie nennt das Thema, der Text geht vor", () => {
    const bild = { ort: "wald", himmel: "mond", zeichen: "keins" } as const;
    expect(ids(lied("Weißt du", leise, ["la"], { bild }))).toEqual(["wald-mond-keins"]);
    expect(ids(lied("Weißt du", ["Mitten in der Stadt", ...leise.slice(1)], ["la"], { bild }))).toEqual(["stadt-mond-keins"]);
  });

  it("Schiffe fahren auf dem Wasser, Autos auf der Straße", () => {
    expect(ids(lied("x", ["Komm auf mein Boot", ...leise.slice(1)]))).toEqual(["meer-nacht-schiff"]);
    expect(ids(lied("x", ["Komm in mein Auto", ...leise.slice(1)]))).toEqual(["strasse-nacht-auto"]);
    expect(ids(lied("x", ["Ein Boot in der Wüste", ...leise.slice(1)]))).toEqual(["wueste-nacht-keins"]);
    expect(ids(lied("x", ["Mit dem Auto ans Meer", ...leise.slice(1)]))).toEqual(["meer-nacht-keins"]);
    expect(ids(lied("x", ["Mit dem Auto in den Club", ...leise.slice(1)]))).toEqual(["tanzflaeche-nacht-keins"]);
  });

  it.each([
    ["under the stars, by the ocean", "meer-sterne-keins"],
    ["Sternenhimmel über der Großstadt", "stadt-sterne-keins"],
    ["la luna y el corazón", "huegel-mond-herz"],
    ["星空 と 海", "meer-sterne-keins"],
    ["Wir tanzen, bis die Disco schließt", "tanzflaeche-nacht-keins"],
    ["Komm, wir tanzen am Strand", "strand-nacht-keins"],
    ["Feuerwerk über der Stadt", "stadt-feuerwerk-keins"],
    ["baby you're a firework", "huegel-feuerwerk-keins"],
    ["花火 が 見える", "huegel-feuerwerk-keins"],
    ["somewhere over the rainbow", "huegel-regenbogen-keins"],
    ["Es ist kurz nach Mitternacht", "huegel-nacht-uhr"],
    ["Dein Anruf auf dem Handy", "huegel-nacht-telefon"],
    ["I will be king and you will be queen", "huegel-nacht-krone"],
    ["Neunundneunzig Luftballons", "huegel-nacht-ballons"],
    ["shine bright like a diamond", "huegel-nacht-diamant"],
    ["Noch ein Bier an der Theke", "huegel-nacht-glaeser"],
    ["float like a butterfly", "huegel-nacht-schmetterling"],
    // Fallen: weinen, herum, zerbrechlich, nennen, rein
    ["Ich wein' und dreh mich rum, Herzen aus Glas", "huegel-nacht-herz"],
    ["call it what you want, reine Liebe", ""],
    // Fallen: sehen, was auch immer, Rockstar, Donnerstag, im Namen des Hundes
    ["I see you, lo que sea, superstar", ""],
    ["Donnerstag bin ich wieder da", ""],
    ["we were starting something", ""],
  ])("„%s“ → %s", (zeile, id) => {
    expect(ids(lied("x", [zeile, ...leise.slice(1)]))).toEqual(id ? [id] : []);
  });

  it("jedes Wort steht nur bei einem Ort, einem Himmel, einem Zeichen", () => {
    for (const worte of [ORT_WORTE, HIMMEL_WORTE, ZEICHEN_WORTE]) {
      const alle = Object.values(worte).flatMap((t) => t.split(" "));
      expect(alle.filter((w, i) => alle.indexOf(w) !== i)).toEqual([]);
      expect(alle.filter((w) => w !== w.toLowerCase() || !w)).toEqual([]);
    }
  });

  it("blendet rein aus der Songzeit und steht nie kürzer als acht Sekunden", () => {
    for (const s of Object.values(fixtures))
      for (const b of songbilder(s)) {
        expect(b.endMs - b.startMs).toBeGreaterThanOrEqual(8000);
        expect(songbildStaerke(b, b.startMs)).toBe(b.nahtlos?.vorn ? 1 : 0);
        expect(songbildStaerke(b, b.startMs + BLENDE_MS)).toBe(1);
        expect(songbildStaerke(b, b.endMs)).toBe(b.nahtlos?.hinten ? 1 : 0);
      }
    expect(ids(fixtures.neonlicht!)[0]).toBe("strasse-nacht-herz");
    expect(ids(fixtures.funkenflug!)).toEqual(["strasse-sonne-auto", "strasse-feuer-auto", "strasse-feuer-auto"]);
  });

  it("?songbild= gibt das Bild vor oder schaltet es ab; Unbekanntes zählt nicht", () => {
    const mit = (search: string) => {
      vi.stubGlobal("window", { location: { search } });
      return ids(lied("x", leise));
    };
    expect(mit("?songbild=meer,sonne,schiff")).toEqual(["meer-sonne-schiff"]);
    expect(mit("?songbild=__proto__,wald")).toEqual(["wald-nacht-keins"]);
    vi.stubGlobal("window", { location: { search: "?songbild=0" } });
    expect(ids(fixtures.funkenflug!)).toEqual([]);
  });

  it("alte Regieanweisungen ohne Bild bleiben gültig", () => {
    const alt = { stage: "club", mood: "ruhig", genres: [], motto: "x", sections: [] };
    expect(sanitizeBrief(alt)).toMatchObject({ motto: "x" });
    expect(sanitizeBrief({ ...alt, bild: { ort: "meer", himmel: "sonne", zeichen: "schiff" } })?.bild?.ort).toBe("meer");
  });
});
