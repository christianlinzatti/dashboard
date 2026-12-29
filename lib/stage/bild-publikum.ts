import type { SongStatic } from "@/lib/song-context/schema";
import type { CrowdFrame } from "@/lib/stage/typen";
import type { Bildflaeche } from "./himmelsbild";
import { songbildTeile, type Songbild } from "./songbild";

/**
 * Das Publikum reagiert auf das Wandbild (lib/stage/songbild.ts) – zustandslos aus der Songzeit:
 *
 * - Regen, Gewitter: Schirme gehen auf, andere ziehen Regencapes über (auch bei Regen auf der Freiluftbühne)
 * - Strand: Wasserbälle auch in der Strophe, dazu aufblasbare Flamingos
 * - Sterne, Mond: Handylichter
 * - Feuerwerk: Jubel und Wunderkerzen
 * - Luftballons: Ballons steigen aus der Menge auf
 */
const GRUND = {
  regen: (b) => b.himmel === "regen" || b.himmel === "gewitter",
  strand: (b) => b.ort === "strand" && b.himmel !== "regen" && b.himmel !== "gewitter",
  sterne: (b) => b.himmel === "sterne" || b.himmel === "mond",
  feuerwerk: (b) => b.himmel === "feuerwerk",
  ballons: (b) => b.zeichen === "ballons",
} satisfies Record<string, (b: Songbild) => boolean>;
export type Anlass = keyof typeof GRUND;
const ANLAESSE = Object.keys(GRUND) as Anlass[];
export type BildPublikum = Record<Anlass, number>;
/** Beginn und Ende (ms) */
export type Strecke = readonly [number, number];

const NUR_WAND: Bildflaeche = { wand: true, himmel: [] };

/** kürzere Pausen zwischen zwei Bildern überbrückt die Menge: niemand klappt den Schirm für ein paar Takte zu */
const LUECKE_MS = 6000;
const AN_MS = 2500;
const AUS_MS = 2000;

const gemerkt = new WeakMap<object, Record<Anlass, Strecke[]>>();
/** wann im Song welcher Anlass gilt */
export function anlaesse(song: SongStatic): Record<Anlass, Strecke[]> {
  let alle = gemerkt.get(song);
  if (!alle) {
    const teile = songbildTeile(song);
    alle = Object.fromEntries(
      ANLAESSE.map((a) => [
        a,
        teile.filter(GRUND[a]).reduce<Strecke[]>((out, { startMs, endMs }) => {
          const vor = out.at(-1);
          if (vor && startMs - vor[1] <= LUECKE_MS) out[out.length - 1] = [vor[0], endMs];
          else out.push([startMs, endMs]);
          return out;
        }, []),
      ]),
    ) as Record<Anlass, Strecke[]>;
    gemerkt.set(song, alle);
  }
  return alle;
}

/** wie stark die Menge gerade worauf reagiert (je 0–1); ohne LED-Wand nur auf das Feuerwerk am Himmel, dort regnet es nicht */
export function bildPublikumAt(song: SongStatic, t: number, flaeche: Bildflaeche = NUR_WAND): BildPublikum {
  const alle = anlaesse(song);
  return Object.fromEntries(
    ANLAESSE.map((a) => [
      a,
      !flaeche.wand && !(a === "feuerwerk" && flaeche.himmel.includes(a))
        ? 0
        : alle[a].reduce((m, [von, bis]) => Math.max(m, Math.min(1, (t - von) / AN_MS, (bis - t) / AUS_MS)), 0),
    ]),
  ) as BildPublikum;
}

/** Anteil der Menge mit Wunderkerze */
const WUNDERKERZEN = 0.35;
const STERNE_HANDYS = 0.6;

/** Regie der Menge, ergänzt um das, was das Bild auslöst; wer springt, filmt nicht */
export function crowdMitBild(f: CrowdFrame, b: BildPublikum): CrowdFrame {
  const { sterne, feuerwerk } = b;
  if (!sterne && !feuerwerk) return f;
  return {
    ...f,
    phones: Math.max(f.phones, sterne * STERNE_HANDYS * (1 - 0.4 * Math.max(f.jump, f.mosh)), feuerwerk * WUNDERKERZEN),
    sway: Math.max(f.sway, 0.7 * sterne * (1 - f.jump)),
    hands: Math.max(f.hands, 0.6 * feuerwerk),
    jump: Math.max(f.jump, 0.3 * feuerwerk),
  };
}

export const BALLONS = 18;
/** so lange steigt ein Ballon (ms), bis er oben verschwindet */
const STEIGT_MS = 9000;

/**
 * Ballon i, der während einer der Strecken losgelassen wurde: Platz in der Menge, Höhe über den Köpfen und Größe 0–1; sonst null.
 * Was schon steigt, steigt nach dem Ende weiter.
 */
export function ballonAt(
  i: number,
  t: number,
  strecken: readonly Strecke[],
): { pos: [number, number, number]; groesse: number } | null {
  for (const [von, bis] of strecken) {
    const seit = t - von - (i / BALLONS) * STEIGT_MS;
    if (seit < 0) continue;
    const runde = Math.floor(seit / STEIGT_MS);
    if (von + (i / BALLONS + runde) * STEIGT_MS >= bis) continue;
    const u = seit / STEIGT_MS - runde;
    // goldener Schnitt: jede Runde ein anderer Platz, nie zwei nebeneinander
    const platz = ((i + runde * BALLONS) * 0.618034) % 1;
    const reihe = ((i + runde * BALLONS) * 0.754878) % 1;
    const s = t / 1000;
    return {
      pos: [
        (platz - 0.5) * 13 + 0.35 * Math.sin(s * 0.8 + i * 2.3),
        0.5 + 6.5 * u ** 1.25,
        5.8 + 4.5 * reihe + 0.25 * Math.sin(s * 0.6 + i),
      ],
      groesse: Math.min(1, u / 0.06, (1 - u) / 0.12),
    };
  }
  return null;
}

/** Schirme stehen so weit auseinander (m); die Mitte bleibt frei, damit man die Bühne sieht */
const SCHIRM_ABSTAND = 0.95;
const SCHIRM_MITTE = 0.9;
const SCHIRME = 60;
/** weiter außen sieht sie keine Kamera */
const SCHIRM_RAND = 8.5;

/**
 * Wer einen Schirm dabeihat: je Person 0 (keinen) oder ihr Platz in der Reihe des Öffnens (über 0 bis 1) – bei leichtem Regen gehen
 * nur die ersten auf. `spot` je Person x, z, Größe; `ohne`: Schilderträger haben keine Hand frei.
 */
export function schirmTraeger(spot: Float32Array, ohne: readonly number[]): Float32Array {
  const out = new Float32Array(spot.length / 3);
  const frei = new Set(ohne);
  const plaetze: Array<[number, number]> = [];
  for (let i = 0; i < out.length && plaetze.length < SCHIRME; i++) {
    const [x, z] = [spot[i * 3]!, spot[i * 3 + 1]!];
    if (frei.has(i) || Math.abs(x) < SCHIRM_MITTE || Math.abs(x) > SCHIRM_RAND || z < 0) continue;
    if (plaetze.some(([a, b]) => Math.hypot(a - x, b - z) < SCHIRM_ABSTAND)) continue;
    plaetze.push([x, z]);
    // die Plätze sind zufällig sortiert, der goldene Schnitt mischt auch kleine Mengen gleichmäßig
    out[i] = 0.05 + 0.95 * ((plaetze.length * 0.618034) % 1);
  }
  return out;
}
