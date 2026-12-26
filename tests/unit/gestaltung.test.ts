import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buehnenKnopf, type BuehnenKnopfArt } from "@/components/ui/buehne";
import { knopf, linkKnopf, wahl, type KnopfArt, type KnopfGroesse } from "@/components/ui/stil";

/** Bedienseiten: hier kommen Knöpfe, Karten, Felder und Meldungen aus `components/ui` */
const ORDNER = ["settings", "remote", "concerts", "playlists", "artist", "favorites"];
/** liegen auf der Bühne bzw. dem Startbildschirm, nicht auf einer Bedienseite */
const BUEHNE = ["concerts/ConcertReminder.tsx", "concerts/ConcertOverlay.tsx", "playlists/PlaylistTiles.tsx"];
const seiten = ORDNER.flatMap((o) =>
  readdirSync(`components/${o}`)
    .filter((f) => f.endsWith(".tsx") && !BUEHNE.includes(`${o}/${f}`))
    .map((f) => ({ name: `${o}/${f}`, text: readFileSync(`components/${o}/${f}`, "utf8") })),
);

const HOEHE = { "min-h-11": 44, "min-h-12": 48, "min-h-14": 56, "size-11": 44 } as const;
const hoehe = (klassen: string) => Math.max(...Object.entries(HOEHE).map(([k, px]) => (klassen.split(" ").includes(k) ? px : 0)));

describe("Gestaltung der Bedienseiten", () => {
  it("jeder Knopf ist mindestens 44 px hoch und zeigt den Tastatur-Fokus", () => {
    const arten: KnopfArt[] = ["neben", "haupt", "spotify", "favorit"];
    const groessen: KnopfGroesse[] = ["gross", "m", "s", "klein", "rund"];
    for (const a of arten)
      for (const g of groessen) {
        expect(hoehe(knopf(a, g)), `${a}/${g}`).toBeGreaterThanOrEqual(44);
        expect(knopf(a, g)).toContain("focus-visible:outline-2");
      }
  });

  it("das Gewählte sieht aus wie der wichtigste Knopf, Links zentrieren ihren Text", () => {
    expect(wahl(true, "s")).toBe(knopf("haupt", "s"));
    expect(wahl(false)).toBe(knopf("neben", "m"));
    expect(linkKnopf()).toMatch(/inline-flex items-center justify-center/);
  });

  it("Bedienseiten bauen keine eigenen Karten, Meldungen, Felder und Spotify-Farben", () => {
    const verboten: Array<[RegExp, string]> = [
      [/rounded-2xl bg-white\/(5|10)/, "Karte: <Karte> oder karte()"],
      [/bg-(red|emerald)-700/, "Meldung: <Meldung>"],
      [/rounded-(lg|xl) bg-white\/10 px-/, "Eingabefeld: feld"],
      [/<a href="\/api\/auth\/login"/, "Anmelden: <Anmelden>"],
      [/#1ed760|#05030a|#ff9de6/i, "Farbe: text-spotify, bg-grund, bg-neu (app/globals.css)"],
      [/<ScrollPage>/, "Seitengerüst: <Seite>"],
    ];
    const treffer = seiten.flatMap((s) => verboten.filter(([re]) => re.test(s.text)).map(([, hilfe]) => `${s.name} – ${hilfe}`));
    expect(treffer).toEqual([]);
  });

  it("Bedienseiten bauen keine eigenen Knöpfe", () => {
    // Knopf mit runder Fläche und eigener Hintergrundfarbe direkt in der Klasse
    const eigen = /<(?:button|Link)\b(?:(?!<\/).)*?className=(?:"|\{`)[^"`]*rounded-full[^"`]*bg-/s;
    expect(seiten.filter((s) => eigen.test(s.text)).map((s) => s.name)).toEqual([]);
  });

  it("Knöpfe über der Bühne sind mindestens 44 px hoch und zeigen den Tastatur-Fokus", () => {
    const arten: BuehnenKnopfArt[] = ["leiste", "karte", "leise", "spotify"];
    for (const a of arten) {
      expect(hoehe(buehnenKnopf(a)), a).toBeGreaterThanOrEqual(44);
      expect(buehnenKnopf(a)).toContain("focus-visible:outline-2");
    }
  });

  it("Bühnenteile bauen keine eigenen Glasflächen, Knöpfe, Farben und kleinen Schriftgrößen", () => {
    const teile = [
      ...["hud", "discover", "personal", "info", "live", "gespraech"].flatMap((o) =>
        readdirSync(`components/${o}`)
          .filter((f) => f.endsWith(".tsx"))
          .map((f) => `${o}/${f}`),
      ),
      ...BUEHNE,
      "photo/PhotoOverlay.tsx",
    ];
    const verboten: Array<[RegExp, string]> = [
      [/bg-(black|grund)\/\d+[^"`]*backdrop-blur-md|rounded-(2xl|xl)[^"`]*bg-black\/\d/, "Fläche: glas oder glasPille"],
      [/rounded-full bg-(white\/15|white\/12|spotify) px-/, "Knopf: buehnenKnopf()"],
      [/text-\[clamp\((8|9|1[0-6])px/, "Schrift: text-b-fuss … text-b-gross (app/globals.css)"],
      [/#1ed760|#05030a/i, "Farbe: text-spotify, bg-grund (app/globals.css)"],
    ];
    const treffer = teile.flatMap((name) => {
      const text = readFileSync(`components/${name}`, "utf8");
      return verboten.filter(([re]) => re.test(text)).map(([, hilfe]) => `${name} – ${hilfe} (components/ui/buehne.ts)`);
    });
    expect(treffer).toEqual([]);
  });

  it("feste Animationszeiten stehen nur in den Theme-Variablen", () => {
    const dateien = ["hud", "personal", "discover", ...ORDNER].flatMap((o) =>
      readdirSync(`components/${o}`)
        .filter((f) => f.endsWith(".tsx"))
        .map((f) => `components/${o}/${f}`),
    );
    // lange, eigene Zeiten in ms (Startbildschirm: 3 s) bleiben erlaubt
    expect(dateien.filter((f) => /\bduration-\d/.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});
