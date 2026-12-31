import { expect, test } from "@playwright/test";
import { HUD_TOP_NDC } from "../../lib/stage/chorus-sign";
import { collectErrors, ready, tapControl } from "./helpers";

test.describe("Bühne & Licht", () => {
  for (const q of ["niedrig", "mittel", "hoch"] as const) {
    test(`Qualitätsstufe ${q}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`/?demo=neonlicht&t=46000&lyrics=karaoke&qualitaet=${q}`);
      await ready(page);
      await expect(page.locator(`[data-quality=${q}]`)).toBeVisible();
      await expect(page).toHaveScreenshot(`buehne-${q}.png`);
      expect(errors).toEqual([]);
    });
  }

  // Jede Bühne mit typischem Effekt (Songzeit fest → Partikel deterministisch)
  const themes = [
    { theme: "festival", q: "demo=neonlicht&t=41000&lyrics=karaoke", fx: "pyro" },
    { theme: "festival-finale", q: "demo=neonlicht&t=129000&lyrics=karaoke&buehne=festival", fx: "konfetti" },
    { theme: "festival-schaum", q: "demo=neonlicht&t=98000&lyrics=karaoke", fx: "schaum" },
    { theme: "club", q: "demo=instrumental&t=44200&buehne=club", fx: "co2" },
    { theme: "synthwave", q: "demo=hoshizora&t=31000", fx: "ringe" },
    { theme: "jazz", q: "demo=abendrot&t=44000", fx: "glitzer" },
    { theme: "weltraum", q: "demo=neonlicht&t=9000&buehne=weltraum", fx: "sternschnuppen" },
    { theme: "stadion", q: "demo=neonlicht&t=98000&lyrics=karaoke&buehne=stadion", fx: "flammen" },
    { theme: "strand", q: "demo=neonlicht&t=46000&lyrics=karaoke&buehne=strand", fx: "konfetti" },
    { theme: "lagerhalle", q: "demo=instrumental&t=44200&buehne=lagerhalle", fx: "co2" },
    { theme: "kathedrale", q: "demo=abendrot&t=44000&buehne=kathedrale", fx: "funken" },
    // Rap wählt die Bühne selbst; Fenster als Equalizer
    { theme: "hinterhof", q: "demo=neonlicht&typ=hiphop&t=126000&lyrics=karaoke", fx: "funken" },
    { theme: "hinterhof-fenster", q: "demo=neonlicht&typ=hiphop&t=137100&lyrics=karaoke", fx: "konfetti" },
    // Laser malen auf die Hauswände, die Kamera zeigt die Häuser hinter der Bühne
    { theme: "hinterhof-laser", q: "demo=neonlicht&typ=hiphop&t=46800&lyrics=karaoke&laser=zacken", fx: "konfetti" },
    // Laser schneiden durch den Rauch: gekreuzt wie Schlägel und Eisen
    {
      theme: "zeche-laser",
      q: "demo=neonlicht&buehne=zeche&deutschrock=1&t=46500&lyrics=karaoke&laser=schlaegel",
      fx: "konfetti",
    },
    // glühende Hallen, flüssiges Eisen, Förderturm von unten
    { theme: "zeche", q: "demo=neonlicht&buehne=zeche&deutschrock=1&t=126000&lyrics=karaoke", fx: "funken" },
    { theme: "zeche-abstich", q: "demo=neonlicht&buehne=zeche&deutschrock=1&t=137100&lyrics=karaoke", fx: "konfetti" },
  ] as const;
  for (const { theme, q, fx } of themes) {
    test(`Bühne ${theme}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`/?${q}&qualitaet=hoch`);
      await ready(page);
      await expect(page.locator(`[data-theme=${theme.split("-")[0]}]`)).toBeVisible();
      await expect(page.locator(`[data-testid=stage] canvas[data-fx*=${fx}]`)).toHaveCount(1);
      await expect(page).toHaveScreenshot(`buehne-${theme}.png`);
      expect(errors).toEqual([]);
    });
  }

  // Kamera-Einstellungen und Drehbühne (aus dem Plan des Demo-Songs)
  const shots = [
    { name: "kamera-nah", q: "demo=neonlicht&t=20000&lyrics=karaoke", camera: "nah", schaerfe: "1" },
    { name: "kamera-kreisfahrt", q: "demo=neonlicht&t=50000&lyrics=karaoke", camera: "kreisfahrt", schaerfe: "" },
    { name: "drehbuehne", q: "demo=abendrot&t=45000", camera: "untersicht+drehbuehne", schaerfe: "" },
    // Abschied: der Kran zieht sich in der letzten Outro-Phrase zurück
    { name: "kamera-kran", q: "demo=neonlicht&t=196000", camera: "kran", schaerfe: "" },
  ] as const;
  for (const { name, q, camera, schaerfe } of shots) {
    test(`Kamera ${name}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`/?${q}&qualitaet=hoch`);
      await ready(page);
      await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-camera", camera);
      // Tiefenschärfe: nah der Hintergrund, aus der Menge der Vordergrund
      await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-schaerfe", schaerfe);
      await expect(page).toHaveScreenshot(`${name}.png`);
      expect(errors).toEqual([]);
    });
  }

  test("Choreografie-Moment: Refrain synchron oder als Kanon, Intro frei", async ({ page }) => {
    const canvas = page.locator("[data-testid=stage] canvas");
    await page.goto("/?demo=neonlicht&t=52000&qualitaet=niedrig");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-moment", /^(synchron|kanon)$/);
    await page.goto("/?demo=neonlicht&t=1000&qualitaet=niedrig");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-moment", "frei");
  });

  test("Countdown vor dem ersten Refrain: Blackout, Ziffer 1 auf dem letzten Schlag", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=39700&qualitaet=niedrig");
    await ready(page);
    await expect(page.getByTestId("countdown")).toHaveText("1");
    await page.goto("/?demo=neonlicht&t=30000&qualitaet=niedrig");
    await ready(page);
    await expect(page.getByTestId("countdown")).toHaveText("");
  });

  test("Ballade: Feuerzeuge statt Handys im Publikum", async ({ page }) => {
    await page.goto("/?demo=abendrot&t=5000&qualitaet=niedrig");
    await ready(page);
    await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-crowd", "feuerzeuge");
  });

  test("Live-Bildschirme: eine zweite Kamera filmt die Sängerin", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=40150&qualitaet=hoch");
    await ready(page);
    await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-screen", "saenger");
  });

  test("Wetter: Regen über dem Stadion (erzwungen), sonst trocken", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=46000&lyrics=karaoke&buehne=stadion&wetter=regen&qualitaet=mittel");
    await ready(page);
    await expect(page.locator("[data-weather=regen]")).toHaveCount(1);
    await expect(page).toHaveScreenshot("wetter-regen.png");
    await page.goto("/?demo=neonlicht&t=46000&buehne=stadion&qualitaet=niedrig");
    await ready(page);
    await expect(page.locator("[data-weather=kein]")).toHaveCount(1);
  });

  // Live (Zeit läuft): Szenen werden laufend aktualisiert – Fehler zeigen sich erst dabei, nicht im Standbild
  for (const q of ["demo=hoshizora", "demo=neonlicht&buehne=kathedrale", "demo=neonlicht&buehne=strand&wetter=regen"]) {
    test(`Live ohne Fehler: ${q}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?${q}&qualitaet=niedrig`);
      await ready(page);
      await page.waitForTimeout(6000);
      await expect(page.locator("[data-testid=stage] canvas")).toHaveCount(1);
      expect(errors).toEqual([]);
    });
  }

  // Übergang zwischen Songs – je Art ein eigener Test (bei 1920×1200 ohne GPU sprengen mehrere Seiten das Zeitlimit)
  for (const kind of ["umbau", "zugabe"] as const) {
    test(`Übergang zwischen Songs: ${kind} (erzwungen)`, async ({ page }) => {
      await page.goto(`/?demo=neonlicht&t=2000&uebergang=${kind}&qualitaet=niedrig`);
      await ready(page);
      await expect(page.getByTestId("song-transition")).toHaveAttribute("data-kind", kind);
      await expect(page).toHaveScreenshot(`uebergang-${kind}.png`);
    });
  }

  test("Motto läuft zum Songstart ein und blendet wieder aus", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=3000&qualitaet=niedrig");
    await ready(page);
    await expect(page.getByTestId("motto")).toHaveAttribute("data-visible", "true");
    await page.goto("/?demo=neonlicht&t=20000&qualitaet=niedrig");
    await ready(page);
    await expect(page.getByTestId("motto")).toHaveAttribute("data-visible", "false");
  });

  test("Zwischenruf im Rap: beim Sprung aus der Hocke ruft der Lead „Und hoch!“", async ({ page }) => {
    await page.goto("/?demo=neonlicht&typ=hiphop&rap=1&t=124800&qualitaet=niedrig&buehne=lagerhalle");
    await ready(page);
    await expect(page.getByTestId("zwischenruf")).toHaveAttribute("data-visible", "true");
    await expect(page.getByTestId("zwischenruf")).toContainText("Und hoch!");
    await expect(page.getByTestId("announcement")).toHaveAttribute("data-ton", "rap");
    await expect(page.getByTestId("announcement")).toHaveAttribute("data-visible", "false");
  });

  test("Mitsing-Moment im letzten Refrain: Einblendung, Kamera über die Köpfe", async ({ page }) => {
    // Bühne ohne Laufsteg (mit Laufsteg singt der Lead draußen auf der B-Bühne, eigener Test)
    await page.goto("/?demo=neonlicht&t=131000&qualitaet=niedrig&buehne=synthwave");
    await ready(page);
    await expect(page.getByTestId("singalong")).toHaveAttribute("data-visible", "true");
    // über der Leuchtschrift mit dem Songtext (sie blendet sich oberhalb von HUD_TOP_NDC aus) und unter dem Interpreten
    const kasten = (await page.getByTestId("singalong").locator("span").boundingBox())!;
    expect(kasten.y + kasten.height).toBeLessThan((page.viewportSize()!.height * (1 - HUD_TOP_NDC)) / 2);
    const interpret = (await page.getByTestId("now-playing").locator("p").first().boundingBox())!;
    expect(kasten.y).toBeGreaterThan(interpret.y + interpret.height - 6); // unten im Kasten ist Luft
    // reichen die Knöpfe zum Folgen bis in die Mitte, rückt sie daneben
    const knoepfe = page.getByTestId("like-badges");
    await knoepfe.evaluate((el) => (el.style.minWidth = "50vw"));
    await expect
      .poll(async () => (await page.getByTestId("singalong").locator("span").boundingBox())!.x)
      .toBeGreaterThan((await knoepfe.boundingBox())!.x + (await knoepfe.boundingBox())!.width);
    await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-camera", /^ueberkopf/);
    await page.goto("/?demo=neonlicht&t=46000&qualitaet=niedrig");
    await ready(page);
    await expect(page.getByTestId("singalong")).toHaveAttribute("data-visible", "false");
  });

  test("Live-Bildschirme: auf niedriger Qualität aus", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=40150&qualitaet=niedrig");
    await ready(page);
    await expect(page.locator("[data-testid=stage] canvas")).not.toHaveAttribute("data-screen", /.+/);
  });

  // Publikum: Handylichter im ruhigen Outro, Springen mit Armbändern im Refrain
  const crowd = [
    { name: "publikum-handys", q: "demo=neonlicht&t=180000&buehne=festival", state: "handys", schaerfe: "vorn" },
    // zweiter Refrain: im ersten springt erst die Hälfte (lib/stage/refrain-gesicht.ts)
    { name: "publikum-refrain", q: "demo=neonlicht&t=96000&lyrics=karaoke&buehne=festival", state: "springen", schaerfe: "" },
    // Rap: vor dem Refrain weicht die Menge zu einem Kreis auseinander; Techno: alle stampfen (lib/stage/crowd-stile.ts)
    { name: "publikum-moshkreis", q: "demo=neonlicht&typ=hiphop&t=87000&buehne=festival", state: "moshkreis", schaerfe: "" },
    // Rap (hier erzwungen): „Alle runter!“ vor dem letzten Refrain, Geldregen im vorletzten, Cypher der Crew in der Strophe
    {
      name: "publikum-hocke",
      q: "demo=neonlicht&typ=hiphop&rap=1&t=121300&buehne=lagerhalle&lyrics=karaoke",
      state: "hocke",
      schaerfe: "",
    },
    {
      name: "publikum-geldregen",
      q: "demo=neonlicht&typ=hiphop&rap=1&t=95500&buehne=lagerhalle&lyrics=karaoke",
      state: "geldregen",
      schaerfe: "vorn",
    },
    {
      name: "crew-cypher",
      q: "demo=neonlicht&typ=hiphop&rap=1&t=70500&buehne=lagerhalle&lyrics=karaoke",
      state: "springen",
      schaerfe: "",
    },
    // Rock: vor dem Refrain teilt sie sich zur Wall of Death (hier erzwungen), im Instrumentalteil rennt sie im Kreis (lib/stage/pits.ts)
    { name: "publikum-wall", q: "demo=funkenflug&pit=wall&t=71500&buehne=festival", state: "wallofdeath", schaerfe: "" },
    { name: "publikum-circlepit", q: "demo=funkenflug&t=49500&buehne=festival", state: "circlepit", schaerfe: "" },
    { name: "publikum-techno", q: "demo=instrumental&t=52273&buehne=lagerhalle", state: "stampfen", schaerfe: "" },
    // … vor dem Drop steigt die Laserdecke über der Menge, danach läuft der Lichttunnel (lib/stage/rave.ts)
    { name: "publikum-laserdecke", q: "demo=instrumental&t=39500&buehne=club", state: "haende", schaerfe: "vorn" },
    { name: "publikum-lichttunnel", q: "demo=instrumental&t=50000&buehne=lagerhalle", state: "stampfen", schaerfe: "vorn" },
    // … und jeder Drop hat seine eigene Laserfigur (lib/stage/laser-show.ts, hier erzwungen)
    { name: "publikum-laserwelle", q: "demo=instrumental&t=39500&buehne=club&laser=welle", state: "haende", schaerfe: "vorn" },
    {
      name: "publikum-lasergitter",
      q: "demo=instrumental&t=53700&buehne=club&laser=gitter",
      state: "stampfen",
      schaerfe: "vorn",
    },
    // Deutschrock: die Crew Arm in Arm, die Menge schunkelt mit; Fahnen und Bengalos im letzten Refrain (hier erzwungen)
    {
      name: "publikum-arm-in-arm",
      q: "demo=neonlicht&deutschrock=1&t=93500&buehne=lagerhalle&lyrics=karaoke",
      state: "schunkeln",
      schaerfe: "",
    },
    // … und nach dem letzten Refrain schwenken alle beide Arme zum „Ohoho“ (lib/stage/menge-rufe.ts)
    {
      name: "publikum-ohoho",
      q: "demo=neonlicht&deutschrock=1&t=152300&buehne=zeche&lyrics=karaoke",
      state: "schwenken",
      schaerfe: "",
    },
    // … der Ruf steht zum Mitsingen auf der LED-Wand (lib/stage/wand-rufe.ts)
    {
      name: "wand-ohoho",
      q: "demo=neonlicht&deutschrock=1&t=149400&buehne=zeche&lyrics=karaoke",
      state: "schwenken",
      schaerfe: "vorn",
    },
    // Rap: „HEY!“ als Graffiti, die Leuchtschrift im Refrain macht Platz
    {
      name: "wand-hey",
      q: "demo=neonlicht&typ=hiphop&rap=1&t=126500&buehne=hinterhof&lyrics=karaoke",
      state: "springen",
      schaerfe: "vorn",
    },
    {
      name: "publikum-bengalos",
      q: "demo=neonlicht&deutschrock=1&t=131000&buehne=lagerhalle&lyrics=karaoke",
      state: "haende",
      schaerfe: "vorn",
    },
  ] as const;
  for (const { name, q, state, schaerfe } of crowd) {
    test(`Publikum ${name}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`/?${q}&qualitaet=hoch`);
      await ready(page);
      await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-crowd", state);
      // aus der Menge gefilmt verschwimmen die Hände dicht vor der Linse
      await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-schaerfe", schaerfe);
      await expect(page).toHaveScreenshot(`${name}.png`);
      expect(errors).toEqual([]);
    });
  }

  for (const [name, cast, theme] of [
    ["baer-bot-diva", "disco-baer,retro-bot,glitzer-diva", "club"],
    ["punk-alien-astro", "punk-rocker,kosmo-alien,astro-nova", "festival"],
    ["cowboy-ritter-katze", "cowboy-joe,eisen-ritter,mietz-katze", "strand"],
    ["skelett-pinguin-mc", "knochen-kalle,frack-pinguin,mc-flow", "kathedrale"],
    ["tracht-disco-mariachi", "lederhosn-sepp,dirndl-vroni,disco-king", "festival"],
    ["weihnachts-crew", "weihnachtsmann,rentier,schneemann", "stadion"],
    ["dino-einhorn-ninja", "dino-rex,einhorn,ninja-nori", "club"],
    ["drache-krake-pharao", "drache-drago,kraken-dj,pharao-ramses", "club"],
    ["chibi-pixel-mika-kai", "chibi-pixel,chibi-mika,chibi-kai", "synthwave"],
    ["chibi-fuchsi-hana-tora", "chibi-fuchsi,chibi-hana,chibi-tora", "strand"],
    // importiert (Quaternius, CC0): fremdes Skelett auf das gemeinsame übertragen
    ["helden-quaternius", "heldin-lea,held-max,heldin-mia", "festival"],
    ["modular-quaternius", "frau-hexe,mann-koenig,frau-scifi", "festival"],
    ["figuren-roboter-quaternius", "figur-klara,roboter-rob,mann-arbeiter", "festival"],
  ] as const) {
    // ohne Tiefenschärfe: geprüft werden alle drei Figuren, nicht nur der Sänger vorn
    test(`Neue Avatare tanzen: ${name}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?demo=neonlicht&t=24000&avatare=${cast}&buehne=${theme}&qualitaet=hoch&schaerfe=0`);
      await ready(page);
      await expect(page.locator("[data-cast]")).toHaveAttribute("data-cast", cast);
      await expect(page).toHaveScreenshot(`avatare-${name}.png`);
      expect(errors).toEqual([]);
    });
  }

  // Umbaupause (Musik angehalten): plaudernde Crew mit Setlist, wartende Menge
  for (const [art, ms] of [
    ["gespraech", 23_000],
    ["menge", 49_000],
  ] as const) {
    test(`Umbaupause ${art}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?demo=neonlicht&t=60000&pause=${ms}&programm=1&qualitaet=hoch`);
      await ready(page);
      await expect(page.locator("[data-umbau]")).toHaveAttribute("data-umbau", art);
      await expect(page.getByTestId("pausen-setlist")).toBeVisible();
      await expect(page).toHaveScreenshot(`umbaupause-${art}.png`);
      expect(errors).toEqual([]);
    });
  }

  // Eröffnung eines Abends in einer Musikrichtung: solange sein Name auf der Wand steht, verdeckt ihn keine Einblendung
  test("Techno-Abend: Name auf der Rückwand, Motto und Infokarte warten", async ({ page }) => {
    const errors = collectErrors(page);
    const abend = page.locator("[data-abend]");
    const [motto, karte] = [page.getByTestId("motto"), page.getByTestId("info-card")];
    await page.goto("/?demo=neonlicht&t=6000&programm=erster&richtungen=techno");
    await ready(page);
    await expect(abend).toHaveAttribute("data-abend", "TECHNO-ABEND");
    await expect(abend).toHaveAttribute("data-theme", "lagerhalle");
    await expect(motto).toHaveAttribute("data-visible", "false");
    await expect(karte).toHaveCount(0);
    // erster Song einer Playlist ohne Musikrichtung: alles wie sonst
    await page.goto("/?demo=neonlicht&t=6000&programm=erster");
    await ready(page);
    await expect(motto).toHaveAttribute("data-visible", "true");
    await expect(karte).toBeVisible();
    await expect(abend).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("Finale des Abends: Dank und Name am Ende des letzten Songs, keine Karte verdeckt ihn", async ({ page }) => {
    const errors = collectErrors(page);
    const abend = page.locator("[data-abendfinale='1']");
    const karten = ["concert-card", "up-next"].map((id) => page.getByTestId(id));
    await page.goto("/?demo=neonlicht&t=193000&programm=letzter&richtungen=deutschrock");
    await ready(page);
    await expect(abend).toHaveAttribute("data-abend", "DEUTSCHROCK-ABEND");
    await expect(abend).toHaveAttribute("data-theme", "zeche");
    for (const karte of karten) await expect(karte).toHaveCount(0);
    // letzter Song einer Playlist ohne Musikrichtung: alles wie sonst
    await page.goto("/?demo=neonlicht&t=193000&programm=letzter");
    await ready(page);
    for (const karte of karten) await expect(karte).toHaveCount(1);
    await expect(abend).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("Halbzeit des Konzerts: Stand auf der Wand, die Karten warten – ohne LED-Wand nennt „Gleich“ den nächsten Song", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    const buehne = page.locator("[data-theme]");
    const [konzert, gleich] = [page.getByTestId("concert-card"), page.getByTestId("up-next")];
    await page.goto("/?demo=neonlicht&t=191500&programm=halbzeit&richtungen=deutschrap");
    await ready(page);
    await expect(buehne).toHaveAttribute("data-halbzeit", "3/6");
    await expect(konzert).toHaveCount(0);
    await expect(gleich).toHaveCount(0);
    await page.goto("/?demo=neonlicht&t=191500&programm=halbzeit&richtungen=techno");
    await ready(page);
    await expect(buehne).toHaveAttribute("data-halbzeit", "3/6");
    await expect(konzert).toHaveCount(0);
    await expect(gleich).toHaveAttribute("data-visible", "true");
    expect(errors).toEqual([]);
  });

  // Lange Ausklänge: das Licht wechselt die Stimmung, dazu ein stiller Moment
  for (const [art, demo, t, marke] of [
    ["gluehwuermchen", "abendrot", 94_000, /\+?gluehwuermchen$/],
    ["glut", "hoshizora", 108_000, /^kuehl\+glut$/],
  ] as const) {
    test(`Stiller Moment ${art}`, async ({ page }) => {
      const errors = collectErrors(page);
      await page.goto(`/?demo=${demo}&t=${t}&qualitaet=mittel`);
      await ready(page);
      await expect(page.locator("[data-ruhelicht]")).toHaveAttribute("data-ruhelicht", marke);
      await expect(page).toHaveScreenshot(`stiller-moment-${art}.png`);
      expect(errors).toEqual([]);
    });
  }

  test("Freiluftbühnen nach Tageszeit: erzwungen per URL, Demos sonst mit gestaltetem Himmel", async ({ page }) => {
    await page.goto("/?demo=abendrot&t=50000&buehne=strand&tageszeit=nacht&qualitaet=niedrig");
    await ready(page);
    await expect(page.locator("[data-daylight]")).toHaveAttribute("data-daylight", "nacht");
    await page.goto("/?demo=abendrot&t=50000&buehne=strand&qualitaet=niedrig");
    await ready(page);
    await expect(page.locator("[data-daylight]")).toHaveAttribute("data-daylight", "gestaltet");
  });

  test("Spotify Canvas ersetzt die 3D-Bühne, HUD liegt darüber", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/?demo=neonlicht&t=46000&canvas=/demo/pulsar.svg&lyrics=karaoke");
    await page.locator("[data-testid=canvas-background]").waitFor();
    await ready(page, false);
    // keine 3D-Bühne gemountet
    await expect(page.locator("[data-testid=stage]")).toHaveCount(0);
    await expect(page.getByTestId("now-playing")).toBeVisible();
    await expect(page).toHaveScreenshot("canvas-hintergrund.png");
    expect(errors).toEqual([]);
  });

  test("Spotify Canvas auf der LED-Wand der Bühne statt Wandfoto und Logo", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/?demo=neonlicht&t=150000&canvas=/demo/canvas.svg&canvasort=buehne&buehne=club&qualitaet=mittel");
    await ready(page);
    await expect(page.locator("[data-testid=canvas-background]")).toHaveCount(0);
    await expect(page.locator("[data-wall-canvas]")).toHaveAttribute("data-wall-canvas", "image");
    await expect(page.getByTestId("wall-photo-credit")).toHaveCount(0);
    await expect(page).toHaveScreenshot("canvas-leinwand.png");
    // Bühnen ohne LED-Wand: kein Canvas, Bühne wie sonst
    await page.goto("/?demo=neonlicht&t=46000&canvas=/demo/canvas.svg&canvasort=buehne&buehne=jazz&qualitaet=niedrig");
    await ready(page);
    await expect(page.locator("[data-theme]")).toHaveAttribute("data-theme", "jazz");
    await expect(page.locator("[data-wall-canvas]")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("Canvas-Datei nur mit Anmeldung und gültiger Track-ID", async ({ request }) => {
    expect((await request.get("/api/canvas/video?track=4uLU6hMCjMI75M1A2tKUQC")).status()).toBe(401);
    expect((await request.get("/api/canvas/video?track=../../etc")).status()).toBe(401);
  });

  test("Auftakt: der Lead fährt mit dem Hubpodest aus dem Boden", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=2200&buehne=club&qualitaet=niedrig");
    await ready(page);
    await expect(page.locator("[data-evening]")).toHaveAttribute("data-evening", "auftakt");
  });

  test("Spannungsaufbau vor dem großen Einsatz: Licht, Kamera und Publikum ziehen sich zusammen", async ({ page }) => {
    const canvas = page.locator("[data-testid=stage] canvas");
    await page.goto("/?demo=neonlicht&t=36000&buehne=club&qualitaet=mittel");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-scene", "aufbau");
    await expect(canvas).toHaveAttribute("data-camera", "aufbau");
    await expect(page).toHaveScreenshot("aufbau.png");
  });

  test("Zugabe, letzter Refrain: der Lead draußen auf der B-Bühne, Luftschlangen über der Menge", async ({ page }) => {
    const errors = collectErrors(page);
    const canvas = page.locator("[data-testid=stage] canvas");
    await page.goto("/?demo=neonlicht&t=134000&buehne=festival&qualitaet=mittel&abend=zugabe");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-runway", "draussen");
    await expect(canvas).toHaveAttribute("data-camera", "bbuehne");
    await expect(canvas).toHaveAttribute("data-fx", /luftschlangen/);
    await expect(page).toHaveScreenshot("laufsteg-b-buehne.png");
    expect(errors).toEqual([]);
  });

  test("Zugabe, Outro unter freiem Himmel: Drohnen formen ein Herz", async ({ page }) => {
    const errors = collectErrors(page);
    const canvas = page.locator("[data-testid=stage] canvas");
    await page.goto("/?demo=neonlicht&t=155000&buehne=festival&qualitaet=mittel&abend=zugabe");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-drones", "herz");
    await expect(canvas).toHaveAttribute("data-camera", "himmel");
    await expect(page).toHaveScreenshot("drohnen-herz.png");
    expect(errors).toEqual([]);
  });

  test("Drohnen nur draußen: im Club auch zur Zugabe keine", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=155000&buehne=club&qualitaet=niedrig&abend=zugabe");
    await ready(page);
    await expect(page.locator("[data-testid=stage] canvas")).not.toHaveAttribute("data-drones", /.+/);
  });

  test("Große Auftritte nur zu besonderen Momenten: sonst kein Laufsteg-Gang und keine Drohnen", async ({ page }) => {
    const canvas = page.locator("[data-testid=stage] canvas");
    await page.goto("/?demo=neonlicht&t=134000&buehne=festival&qualitaet=niedrig");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-runway", "");
    await expect(canvas).not.toHaveAttribute("data-drones", /.+/);
  });

  test("Bühnennebel ab „mittel“: Bodennebel in der Ballade, Nebelmaschinen beim Abschnittswechsel; auf „niedrig“ keiner", async ({
    page,
  }) => {
    const canvas = page.locator("[data-testid=stage] canvas");
    await page.goto("/?demo=abendrot&t=15000&qualitaet=mittel");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-smoke", "boden,stoss");
    await page.goto("/?demo=abendrot&t=15000&qualitaet=niedrig");
    await ready(page);
    await expect(canvas).not.toHaveAttribute("data-smoke", /.+/);
  });

  test("Publikum: Wasserbälle im fröhlichen Refrain", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=48000&buehne=strand&qualitaet=mittel");
    await ready(page);
    await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-crowd-props", /baelle/);
  });

  test("Handkamera aus der ersten Reihe in der Strophe", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=70000&buehne=club&qualitaet=niedrig");
    await ready(page);
    await expect(page.locator("[data-testid=stage] canvas")).toHaveAttribute("data-camera", "fan");
  });

  test("Avatar-Stil „nur Chibis“: alle Figuren auf der Bühne sind Chibis", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/?demo=neonlicht&t=24000&stil=chibi&buehne=festival&qualitaet=hoch&schaerfe=0");
    await ready(page);
    const cast = (await page.locator("[data-cast]").getAttribute("data-cast"))!.split(",");
    expect(cast.length).toBeGreaterThanOrEqual(3);
    for (const id of cast) expect(id).toMatch(/^chibi-/);
    await expect(page).toHaveScreenshot("avatar-stil-chibi.png");
    expect(errors).toEqual([]);
  });

  test("Outfits: die Crew trägt den Look des Leads", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/?demo=hoshizora&t=12000&qualitaet=hoch&schaerfe=0");
    await ready(page);
    await expect(page.locator("[data-outfits]")).toHaveAttribute("data-outfits", "eis,eis,eis");
    await expect(page).toHaveScreenshot("outfit-eis.png");
    // ohne Outfit bleibt das Original der Modelle
    await page.goto("/?demo=neonlicht&t=12000");
    await ready(page);
    await expect(page.locator("[data-outfits]")).toHaveAttribute("data-outfits", "original,original,original");
    expect(errors).toEqual([]);
  });

  test("Bühne lässt sich umschalten und bleibt gespeichert", async ({ page }) => {
    await page.goto("/?demo=neonlicht&t=46000");
    await expect(page.locator("[data-theme=festival]")).toBeVisible();
    await page.mouse.click(640, 300);
    const toggle = page.getByTestId("stage-toggle");
    await expect(toggle).toHaveText("Bühne: Auto");
    await tapControl(page, toggle);
    await expect(toggle).toHaveText("Bühne: Club");
    await expect(page.locator("[data-theme=club]")).toBeVisible();
    await page.reload();
    await expect(page.locator("[data-theme=club]")).toBeVisible();
  });

  test("Qualität und Strobe lassen sich umschalten und bleiben gespeichert", async ({ page }) => {
    await page.goto("/?demo=neonlicht");
    await expect(page.getByTestId("now-playing")).toBeVisible();
    const tap = (id: string) => tapControl(page, page.getByTestId(id));
    await page.mouse.click(640, 300);
    await expect(page.getByTestId("quality-toggle")).toHaveText("Qualität: Auto");
    await tap("quality-toggle");
    await expect(page.getByTestId("quality-toggle")).toHaveText("Qualität: Niedrig");
    await expect(page.locator("[data-quality=niedrig]")).toBeVisible();
    await tap("strobe-toggle");
    await expect(page.getByTestId("strobe-toggle")).toHaveText("Strobo aus");

    await page.reload();
    await expect(page.locator("[data-quality=niedrig]")).toBeVisible();
    await page.mouse.click(640, 300);
    await expect(page.getByTestId("strobe-toggle")).toHaveText("Strobo aus");
  });
});

test.describe("Robustheit der Bühne", () => {
  test("ohne WebGL: 2D-Hintergrund statt Absturz, Lyrics laufen weiter", async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      // WebGL nicht verfügbar (z. B. Grafiktreiber-Problem auf dem Pi)
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type.startsWith("webgl")) return null;
        return (orig as (...a: unknown[]) => RenderingContext | null).call(this, type, ...args);
      } as typeof orig;
    });
    await page.goto("/?demo=neonlicht&t=46000&lyrics=karaoke");
    await expect(page.getByTestId("stage-fallback")).toBeVisible();
    await expect(page.getByTestId("lyrics-current")).toHaveText("bis der Morgen uns zerbricht");
  });

  test("Bühne hält nur einen Grafikkontext offen (WebGL-Prüfung gibt ihren frei)", async ({ page }) => {
    // Browser lassen nur wenige aktive Kontexte zu (Chromium 16): früher blieb bei jedem abgebrochenen Rendern ein
    // Prüf-Kontext liegen (14 beim Laden), in CI verlor dann die Bühne ihren Kontext und baute neu auf.
    await page.addInitScript(() => {
      const w = window as unknown as { __webgl: { made: number; released: number } };
      w.__webgl = { made: 0, released: 0 };
      const orig = HTMLCanvasElement.prototype.getContext;
      const seen = new WeakSet<HTMLCanvasElement>();
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        const ctx = (orig as (...a: unknown[]) => RenderingContext | null).call(this, type, ...args);
        if (ctx && type.startsWith("webgl") && !seen.has(this)) {
          seen.add(this);
          w.__webgl.made++;
          this.addEventListener("webglcontextlost", () => w.__webgl.released++);
        }
        return ctx;
      } as typeof orig;
    });
    await page.goto("/?demo=neonlicht");
    await ready(page);
    const { made, released } = await page.evaluate(
      () => (window as unknown as { __webgl: { made: number; released: number } }).__webgl,
    );
    expect(made - released).toBe(1);
  });

  test("Songwechsel hin und zurück: kein Shader wird ein zweites Mal übersetzt", async ({ page }) => {
    // three löscht Shader mit ihrem letzten Material; ohne lib/stage/shader-behalten.ts hielt jeder Wechsel darauf an
    await page.setViewportSize({ width: 320, height: 200 });
    await page.addInitScript(() => {
      localStorage.setItem("ss_settings", JSON.stringify({ quality: "niedrig", strobe: true }));
      const w = window as unknown as { __shader: string[] };
      w.__shader = [];
      const P = WebGL2RenderingContext.prototype;
      const { shaderSource, attachShader, linkProgram } = P;
      const text = new WeakMap<WebGLShader, string>();
      const teile = new WeakMap<WebGLProgram, string>();
      P.shaderSource = function (shader, quelle) {
        text.set(shader, quelle);
        shaderSource.call(this, shader, quelle);
      };
      P.attachShader = function (programm, shader) {
        teile.set(programm, (teile.get(programm) ?? "") + text.get(shader));
        attachShader.call(this, programm, shader);
      };
      P.linkProgram = function (programm) {
        w.__shader.push(teile.get(programm) ?? "");
        linkProgram.call(this, programm);
      };
    });
    let id = "shader-eins";
    await page.route("**/api/now-playing", (route) =>
      route.fulfill({
        json: {
          state: "playing",
          progressMs: 20_000,
          fetchedAt: Date.now(),
          track: {
            id,
            type: "track",
            name: `Lied ${id}`,
            duration_ms: 200_000,
            explicit: false,
            artists: [{ id: `ar-${id}`, name: `Band ${id}` }],
            album: { name: `Album ${id}`, images: [] },
          },
        },
      }),
    );
    await page.goto("/");
    for (const naechster of ["shader-eins", "shader-zwei", "shader-eins"]) {
      id = naechster;
      await page.evaluate(() => window.dispatchEvent(new Event("ss:poll-now")));
      await page.locator(`canvas[data-warmup*="${id}"]`).waitFor({ timeout: 60_000 });
    }
    const alle = await page.evaluate(() => (window as unknown as { __shader: string[] }).__shader);
    expect(alle.length).toBeGreaterThan(20);
    expect(alle.length - new Set(alle).size).toBe(0);
  });

  test("ein Avatar lädt nicht: die anderen tanzen weiter", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/avatars/atlas-prism.glb?*", (route) => route.abort());
    await page.goto("/?demo=neonlicht&t=46000&lyrics=karaoke");
    await ready(page);
    await expect(page.getByTestId("stage")).toBeVisible();
    await expect(page.getByTestId("stage-fallback")).toHaveCount(0);
    // Namensschild des fehlenden Avatars (Kai Vento) fehlt, das der anderen ist da
    await expect(page.getByTestId("name-tag")).toHaveText([/^Mira Sol/]);
    // der Ladefehler wird nicht geworfen (lib/avatars/safe-gltf.ts) – also gar kein Seitenfehler, auch kein #520
    expect(errors).toEqual([]);
  });

  test("Band-Solo im Instrumentalteil: Gitarre, dann Schlagzeug im Verfolger", async ({ page }) => {
    await page.goto("/?demo=funkenflug&t=47000&qualitaet=mittel");
    await ready(page);
    const canvas = page.locator("[data-testid=stage] canvas");
    await expect(canvas).toHaveAttribute("data-solo", "gitarre");
    await expect(canvas).toHaveAttribute("data-camera", "solo");
    await expect(page).toHaveScreenshot("band-solo.png");
    await page.goto("/?demo=funkenflug&t=61000&qualitaet=mittel");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-solo", "schlagzeug");
  });

  // Signature-Momente: jede große Bühne hat ihre Szene, mit eigener Kamera und ohne Shader-Fehler
  const signatures = [
    { theme: "stadion", t: 139000, sig: "lichtwelle", camera: "tribuene", zone: "publikum" },
    { theme: "lagerhalle", t: 120500, sig: "traverse", camera: "aufblick", zone: "vorderbuehne" },
    { theme: "strand", t: 137500, sig: "brise", camera: "panorama", zone: "alle" },
    { theme: "kathedrale", t: 113000, sig: "buntglas", camera: "vogel", zone: "vorderbuehne" },
    { theme: "weltraum", t: 126500, sig: "portal", camera: "aufblick", zone: "alle" },
    { theme: "hinterhof", t: 137100, sig: "fensterlicht", camera: "aufblick", zone: "alle" },
    { theme: "zeche", t: 137100, sig: "abstich", camera: "aufblick", zone: "alle" },
  ];
  for (const { theme, t, sig, camera, zone } of signatures) {
    test(`Signature-Moment ${theme}: ${sig}`, async ({ page }) => {
      const errors = collectErrors(page);
      const canvas = page.locator("[data-testid=stage] canvas");
      await page.goto(`/?demo=neonlicht&t=${t}&buehne=${theme}&qualitaet=niedrig`);
      await ready(page);
      await expect(canvas).toHaveAttribute("data-signature", sig);
      await expect(canvas).toHaveAttribute("data-camera", camera);
      await expect(canvas).toHaveAttribute("data-zone", zone);
      expect(errors).toEqual([]);
    });
  }

  test("Spannungsbogen: Bridge als Kontrast, Refrain-Einsatz mit Schnitt aufs Publikum", async ({ page }) => {
    const canvas = page.locator("[data-testid=stage] canvas");
    await page.goto("/?demo=neonlicht&t=111000&buehne=club&qualitaet=niedrig");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-arc", "kontrast");
    await page.goto("/?demo=neonlicht&t=91000&buehne=club&qualitaet=niedrig");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-arc", "refrain");
    await expect(canvas).toHaveAttribute("data-camera", /^publikum/);
  });

  test("Eigenheit: das Einhorn zeigt seinen Regenbogen, das Namensschild macht Platz", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/?demo=neonlicht&avatare=einhorn,figur-alex,figur-klara&t=118000");
    await ready(page);
    await expect(page.locator("canvas[data-eigenheit=regenbogen]")).toHaveCount(1);
    await expect(page.locator("canvas[data-camera=figur]")).toHaveCount(1);
    await expect(page.getByTestId("name-tag").filter({ hasText: "Mira Sol" })).toHaveCSS("opacity", "0");
    // die anderen behalten ihres
    await expect(page.getByTestId("name-tag").filter({ hasText: "Kai Vento" })).toHaveCSS("opacity", "1");
    expect(errors).toEqual([]);
  });

  // in „hoch“: siehe „Kamera …“ oben
  test("Tiefenschärfe: in „mittel“ auch in der Nahaufnahme nicht", async ({ page }) => {
    const errors = collectErrors(page);
    const canvas = page.locator("[data-testid=stage] canvas");
    await page.goto("/?demo=neonlicht&t=20000&qualitaet=mittel");
    await ready(page);
    await expect(canvas).toHaveAttribute("data-camera", "nah");
    await expect(canvas).not.toHaveAttribute("data-schaerfe");
    expect(errors).toEqual([]);
  });

  test("Garderobe: Glitzerjacke und Umhang ohne Fehler, Kostüme zählen nicht als Figuren", async ({ page }) => {
    const errors = collectErrors(page);
    const canvas = page.locator("[data-testid=stage] canvas");
    for (const stueck of ["glitzerjacke", "umhang"]) {
      await page.goto(`/?demo=neonlicht&garderobe=${stueck}&t=48000`);
      await ready(page);
      await expect(canvas).toHaveAttribute("data-avatars", "3");
    }
    expect(errors).toEqual([]);
  });
});
