import { describe, expect, it } from "vitest";
import { planChoreography } from "@/lib/dance/plan";
import { fixtures } from "@/lib/song-context/fixtures";
import { LETZTE_ZEILE_BARS, rufText, tafelAt, TITEL_BARS } from "@/lib/stage/tafel";
import { vorspannChant, chantName } from "@/lib/stage/vorspann-show";

const plan = (k: keyof typeof fixtures) => {
  const s = fixtures[k]!;
  return { s, c: planChoreography(s, s.music.bpmHint ?? 120) };
};

describe("Stadion-Tafeln", () => {
  it("Sprechchor im Vorspann: Silben erscheinen mit dem Ruf der Menge", () => {
    const { s, c } = plan("neonlicht");
    const syl = vorspannChant(c, chantName(s));
    expect(syl.map((x) => x.text)).toEqual(["Mi", "ra"]);
    expect(tafelAt(c, s, syl[0]!.atMs + 50)).toMatchObject({ kind: "chor", text: "MI-" });
    const full = tafelAt(c, s, syl[1]!.atMs + 50)!;
    expect(full).toMatchObject({ kind: "chor", text: "MI-RA!", amount: 1 });
    expect(full.pulse).toBeGreaterThan(0.7);
    // im dunklen Takt ist die Wand frei
    expect(tafelAt(c, s, c.vorspann!.dunkelMs + 10)).toBeNull();
  });

  it("Titel zum Einsatz, zwei Takte lang", () => {
    const { s, c } = plan("neonlicht");
    const from = c.vorspann!.einsatzMs;
    expect(tafelAt(c, s, from + c.barMs)).toMatchObject({
      kind: "titel",
      text: s.track.title.toLocaleUpperCase("de-DE"),
      sub: s.artists[0]!.name.toLocaleUpperCase("de-DE"),
      amount: 1,
    });
    expect(tafelAt(c, s, from + TITEL_BARS * c.barMs + 1)).toBeNull();
    // ohne Vorspann ab Songbeginn
    const a = plan("abendrot");
    expect(tafelAt(a.c, a.s, 1000)?.kind).toBe("titel");
  });

  it("Countdown vor dem Einsatz nach einem bekannten Break", () => {
    const { s, c } = plan("neonlicht");
    const pause = { startMs: 50_000, endMs: 50_000 + 8 * c.beatMs };
    const withPause = { ...c, knownPauses: [pause] as typeof c.knownPauses };
    expect(tafelAt(withPause, s, pause.endMs - 2.5 * c.beatMs)).toMatchObject({ kind: "countdown", text: "3" });
    expect(tafelAt(withPause, s, pause.endMs - 0.5 * c.beatMs)).toMatchObject({ kind: "countdown", text: "1" });
    expect(tafelAt(withPause, s, pause.endMs + 10)?.kind).not.toBe("countdown");
  });

  it("Antwort beim Call-and-Response (Funkenflug)", () => {
    const { s, c } = plan("funkenflug");
    const r = c.rufe![0]!;
    expect(rufText(s, r.lineIdx, r.words)).toBe("FUNKENFLUG!");
    expect(tafelAt(c, s, (r.startMs + r.endMs) / 2)).toMatchObject({ kind: "ruf", text: "FUNKENFLUG!", amount: 1 });
  });

  it("Bridge-Zeile leuchtet Wort für Wort auf der Wand, die letzte Zeile steht noch nach", () => {
    const { s, c } = plan("neonlicht");
    const bridge = s.lyrics!.lines.find((l) => l.startMs === 110_000)!;
    const early = tafelAt(c, s, bridge.startMs + 300)!;
    expect(early).toMatchObject({ kind: "zeile", text: "WENN ALLES STILL WIRD, BLEIBT DER KLANG", amount: 1, lit: 1 });
    expect(tafelAt(c, s, bridge.endMs)?.lit).toBe(bridge.words!.length);
    // verschobene Lyrics: die Wand geht mit
    expect(tafelAt(c, s, bridge.startMs + 300, 1000)).toBeNull();
    expect(tafelAt(c, s, bridge.startMs + 1300, 1000)).toEqual(early);
    expect(tafelAt(c, s, bridge.endMs + 600)).toBeNull();
    const last = s.lyrics!.lines.at(-1)!;
    expect(tafelAt(c, s, last.endMs - 100)).toBeNull();
    expect(tafelAt(c, s, last.endMs + 500)).toMatchObject({ kind: "zeile", text: "HEUTE NACHT SIND WIR GANZ GROSS" });
    expect(tafelAt(c, s, last.endMs + LETZTE_ZEILE_BARS * c.barMs + 1)).toBeNull();
  });

  it("sonst zeigt die Wand ihr eigenes Bild", () => {
    const { s, c } = plan("neonlicht");
    for (const t of [20_000, 46_000, 98_000]) expect(tafelAt(c, s, t)).toBeNull();
  });
});
