import { describe, expect, it } from "vitest";
import { createHaenger, neuText, skriptName, type Lage } from "@/lib/stage/haenger";

const LAGE: Lage = { trackKey: "a", titel: "Lied", positionMs: 60_000, abschnitt: "chorus", buehne: "club", stufe: "hoch" };
const NICHTS = { shader: 0, texturen: 0, modelle: 0 };

/** spielt gleichmäßig Bilder ab, jedes mit 5 ms Rechenzeit der Bühne */
function geraet(abstand = 16) {
  const h = createHaenger(() => 1_000_000);
  h.kenntAufgaben();
  let t = 0;
  const lauf = (bilder: number, lage: Lage | null = LAGE) => {
    for (let i = 0; i < bilder; i++) {
      t += abstand;
      h.bild(t, lage);
      h.buehnenbild(t + 1, t + 6, NICHTS);
    }
  };
  return {
    h,
    lauf,
    jetzt: () => t,
    /** ein Bild, das `ms` auf sich warten lässt */
    haengt(ms: number, lage: Lage = LAGE) {
      t += ms;
      h.bild(t, lage);
      h.buehnenbild(t + 1, t + 6, NICHTS);
    },
    /** 10 s ruhig: so lange wirkt der Start nach */
    warm() {
      lauf(Math.ceil(10_000 / abstand));
    },
    /** warten, bis der Browser die langen Aufgaben nachgeliefert hat */
    fertig() {
      lauf(Math.ceil(2000 / abstand));
      return h.stand().liste;
    },
  };
}

describe("Hänger im Betrieb", () => {
  it("ohne lange Aufgabe kam der Grafikchip nicht nach", () => {
    const g = geraet();
    g.warm();
    g.haengt(200);
    expect(g.fertig()).toMatchObject([
      { ms: 200, ursache: "grafik", umstand: undefined, titel: "Lied", positionMs: 60_000, abschnitt: "chorus", buehne: "club" },
    ]);
  });

  it("rechnet die Bühne selbst so lange, steht dabei, was neu war", () => {
    const g = geraet();
    g.warm();
    const t = g.jetzt();
    g.h.buehnenbild(t + 6, t + 180, { shader: 3, texturen: 1, modelle: 0 });
    g.h.aufgabe(t, 190);
    g.haengt(200);
    const [h] = g.fertig();
    expect(h).toMatchObject({ ursache: "buehne", neu: { shader: 3, texturen: 1, modelle: 0 } });
    expect(h!.teile.buehne + h!.teile.skript + h!.teile.grafik).toBe(200);
    expect(neuText(h!.neu!)).toBe("neu: 3 Shader, 1 Textur");
  });

  it("in der Aufgabe der Bühne ist die Zeit nach dem Rechnen Warten auf den Grafikchip, kein JavaScript", () => {
    const g = geraet();
    g.warm();
    const t = g.jetzt();
    // wie gemessen: 1824 ms Aufgabe, aber nur 678 ms Skript
    g.h.buehnenbild(t + 6, t + 684, { ...NICHTS, shader: 12 });
    g.h.aufgabe(t, 1824);
    g.haengt(1830);
    expect(g.fertig()[0]).toMatchObject({ ursache: "grafik", teile: { skript: 0 }, neu: { shader: 12 } });
  });

  it("anderes JavaScript bekommt den Namen, den der Browser nennt, auch wenn er ihn erst später liefert", () => {
    const g = geraet();
    g.warm();
    const t = g.jetzt();
    g.haengt(150);
    g.lauf(10);
    g.h.aufgabe(t + 7, 130);
    g.h.skript(t + 7, 120, "React baut die Oberfläche um", "x.js:1");
    expect(g.fertig()[0]).toMatchObject({ ursache: "skript", wer: "React baut die Oberfläche um", quelle: "x.js:1" });
  });

  it("kennt der Browser keine langen Aufgaben, bleibt die Ursache offen", () => {
    const h = createHaenger();
    for (let t = 0; t < 10_000; t += 16) h.bild(t, LAGE);
    h.bild(10_300, LAGE);
    for (let t = 10_316; t < 13_000; t += 16) h.bild(t, LAGE);
    expect(h.stand().liste[0]).toMatchObject({ ursache: "unbekannt" });
  });

  it("nennt Start, Songwechsel und Bühnenwechsel, aber nur kurz danach", () => {
    const g = geraet();
    g.lauf(20);
    g.haengt(100);
    g.warm();
    g.haengt(400, { ...LAGE, trackKey: "b", titel: "Neu", positionMs: 0 });
    g.lauf(700, { ...LAGE, trackKey: "b" });
    g.haengt(120, { ...LAGE, trackKey: "b" });
    g.haengt(130, { ...LAGE, trackKey: "b", buehne: "stadion" });
    const liste = g.h.stand().liste;
    g.lauf(200, { ...LAGE, trackKey: "b", buehne: "stadion" });
    expect(liste).toHaveLength(2);
    expect(g.h.stand().liste.map((h) => [h.umstand, h.titel])).toEqual([
      ["buehnenwechsel", "Lied"],
      [undefined, "Lied"],
      ["songwechsel", "Neu"],
      ["start", "Lied"],
    ]);
  });

  it("läuft alles gleichmäßig langsam, ist das kein Hänger; Pause und Hintergrund auch nicht", () => {
    const langsam = geraet(90);
    langsam.warm();
    langsam.haengt(180);
    expect(langsam.fertig()).toEqual([]);
    langsam.haengt(400);
    expect(langsam.fertig()).toHaveLength(1);

    const g = geraet();
    g.warm();
    g.lauf(1, null);
    g.haengt(5000);
    g.lauf(20);
    g.h.unterbrochen();
    g.haengt(9000);
    expect(g.fertig()).toEqual([]);
  });

  it("die Probe nimmt jeden Hänger einmal mit, die Anzeige behält ihn", () => {
    const g = geraet();
    g.warm();
    g.haengt(100);
    g.lauf(20);
    g.haengt(300);
    g.fertig();
    expect(g.h.probe()).toMatchObject({ p95: 16, haenger: [{ ms: 300 }, { ms: 100 }] });
    expect(g.h.probe().haenger).toEqual([]);
    expect(g.h.stand()).toMatchObject({ gemessen: true, laengstes: 300, liste: [{ ms: 300 }, { ms: 100 }] });
  });

  it("übersetzt die Angaben des Browsers", () => {
    const n = (invokerType: string, invoker: string) => skriptName({ invokerType, invoker });
    expect(n("event-listener", "MessagePort.onmessage")).toBe("React baut die Oberfläche um");
    expect(n("user-callback", "TimerHandler:setTimeout")).toBe("Zeitgeber");
    expect(n("resolve-promise", "Response.json.then")).toBe("Daten verarbeitet");
    expect(n("classic-script", "https://…/x.js")).toBe("Programmteil gestartet");
    expect(n("event-listener", "Worker.onmessage")).toBe("Ergebnis eines Hintergrundprogramms");
  });
});
