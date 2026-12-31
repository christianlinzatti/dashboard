/**
 * Aufnahmen auf den Schlag legen (Teil von `npm run mixamo`): Tempo aus der ganzen Bewegung schätzen, die Schleife auf
 * ganze Takte schneiden und so drehen, dass sie auf einem Schlag beginnt. Ein Schlag ist da, wo der Körper unten ankommt
 * (Hüfte und Kopf tief) und die Füße kurz darauf stehen. Bei den selbst gebauten Tänzen, deren Schläge feststehen, trifft
 * das in neun von zehn Fällen auf ein Zehntel (tests/unit/clip-takt.test.ts prüft es).
 */
import { Vector3 } from "three";
import { buildRig, makeLoop, type RestBone, type Sampled } from "../../lib/dance/retarget";

/** Tempo, auf das alle Tänze gebracht werden (1 Schlag = 0,5 s) */
const SCHLAG_S = 0.5;
/** Ab dieser Länge (s) lässt sich das Tempo prüfen: beide Hälften müssen dasselbe ergeben */
const PRUEFBAR_S = 10;
/** So weit dürfen die Tempi beider Hälften vom Ganzen abliegen (Anteil) */
const EINIG = 0.035;
/** Kleinere Abweichungen lohnen keinen neuen Schnitt */
const GENAU = 0.008;
/** So deutlich muss der Schlag in der Bewegung stecken, damit die Schleife gedreht wird (Eigen_-Tänze: 0,1 bis 0,9) */
const DEUTLICH = 0.08;
/** So weit (Schläge) dürfen die Hälften beim Einstieg auseinanderliegen */
const EINIG_SCHLAG = 0.12;
/** Füße stehen erst kurz nach dem Schlag still (Schläge, an den Eigen_-Tänzen gemessen) */
const FUSS_SPAETER = 0.13;

/** So viel größer als die Schritte davor und danach darf einer nach dem Schneiden höchstens werden (Hüfthöhen) */
const RUCK = 0.2;

/** Bewegung je Bild, je Spur Mittel 0 und Streuung 1; hoch = „hier könnte ein Schlag sein“ (Füße, Hüfte, Kopf, Hände, Brust) */
type Bewegung = number[][];

function glaetten(x: number[], w: number): number[] {
  const n = x.length;
  const sum = [0];
  for (let i = 0; i < n * 3; i++) sum.push(sum[i]! + x[i % n]!);
  const von = n - Math.floor(w / 2);
  return x.map((_, i) => (sum[von + i + w]! - sum[von + i]!) / w);
}

/** Gelenke der Schleife verfolgen (Vorwärtskinematik auf dem Avatar-Skelett) */
function gelenkeOf(s: Sampled, rest: RestBone[]): Map<string, Vector3[]> {
  const rig = buildRig(rest);
  const namen = ["LeftFoot", "RightFoot", "Hips", "Head", "LeftHand", "RightHand", "Chest"];
  const P = new Map(namen.map((n) => [n, [] as Vector3[]]));
  for (let f = 0; f < s.frames; f++) {
    for (const o of rig.order) {
      const q = s.rotations.get(o.name);
      if (q) o.quaternion.fromArray(q, f * 4);
      if (o.name === "Hips") o.position.fromArray(s.hips, f * 3);
    }
    rig.root.updateMatrixWorld(true);
    for (const n of namen) P.get(n)!.push(rig.byName.get(n)!.getWorldPosition(new Vector3()));
  }
  return P;
}

/**
 * Größter Sprung von Händen und Füßen in der geschlossenen Schleife: um so viel ist ein Schritt von Bild zu Bild größer
 * als seine beiden Nachbarn. Schnelle Bewegungen haben große Schritte, aber keinen einzelnen Ausreißer.
 */
export function groessterRuck(spuren: readonly Vector3[][]): number {
  let ruck = 0;
  for (const p of spuren) {
    const n = p.length;
    const schritt = p.map((v, i) => v.distanceTo(p[(i + 1) % n]!));
    schritt.forEach((x, i) => (ruck = Math.max(ruck, x - Math.max(schritt[(i + 1) % n]!, schritt[(i + n - 1) % n]!))));
  }
  return ruck;
}

const ruckOf = (s: Sampled, rest: RestBone[]) => {
  const P = gelenkeOf(s, rest);
  return groessterRuck(["LeftHand", "RightHand", "LeftFoot", "RightFoot"].map((n) => P.get(n)!));
};

export function bewegungOf(s: Sampled, rest: RestBone[]): Bewegung {
  const P = gelenkeOf(s, rest);
  const tempo = (n: string) => {
    const p = P.get(n)!;
    const v = p.map((a, i) => a.distanceTo(p[(i + 1) % p.length]!) * s.fps);
    // einzelne Ausreißer (Schleifennaht) nicht den Ton angeben lassen
    const grenze = [...v].sort((a, b) => a - b)[Math.floor(v.length * 0.97)]!;
    return v.map((x) => Math.min(x, grenze));
  };
  const ruhig = (a: string, b?: string) => {
    const [x, y] = [tempo(a), b ? tempo(b) : null];
    return x.map((v, i) => -(v + (y?.[i] ?? 0)));
  };
  const tief = (n: string) => P.get(n)!.map((p) => -p.y);
  // langsame Anteile (über eine Sekunde) sind Haltung, kein Schlag
  const w = Math.max(3, Math.min(s.frames, Math.round(s.fps)));
  return [ruhig("LeftFoot", "RightFoot"), tief("Hips"), tief("Head"), ruhig("LeftHand", "RightHand"), ruhig("Chest")].map((x) => {
    const g = glaetten(x, w);
    const y = x.map((v, i) => v - g[i]!);
    const streuung = Math.sqrt(y.reduce((a, v) => a + v * v, 0) / y.length);
    return streuung > 1e-5 ? y.map((v) => v / streuung) : y.map(() => 0);
  });
}

type Teil = "ganz" | "vorn" | "hinten";

/** Schwingung mit f Durchgängen je Schleife: [cos-, sin-Anteil] */
function schwingung(x: number[], f: number, teil: Teil): [number, number] {
  const n = x.length;
  const mitte = Math.floor(n / 2);
  const [von, bis] = teil === "ganz" ? [0, n] : teil === "vorn" ? [0, mitte] : [mitte, n];
  let [c, s, g] = [0, 0, 0];
  for (let i = von; i < bis; i++) {
    const h = teil === "ganz" ? 1 : Math.sin((Math.PI * (i - von)) / (bis - von - 1)) ** 2;
    const w = (2 * Math.PI * f * i) / n;
    c += x[i]! * h * Math.cos(w);
    s += x[i]! * h * Math.sin(w);
    g += h;
  }
  return [(2 * c) / g, (2 * s) / g];
}

const staerke = (b: Bewegung, f: number, teil: Teil) =>
  b.reduce((sum, x, i) => {
    const [c, s] = schwingung(x, f, teil);
    return sum + (i < 3 ? 1 : 0.5) * (c * c + s * s);
  }, 0);

/** Tempo (BPM) mit der meisten Bewegung im Schlag, halben und doppelten Schlag; im Zweifel eher um 110 */
function tempoOf(b: Bewegung, dauerS: number, teil: Teil = "ganz", [von, bis, schritt] = [70, 170, 0.5]): number {
  let best = { bpm: von, wert: -1 };
  for (let bpm = von; bpm <= bis; bpm += schritt) {
    const f = (bpm * dauerS) / 60;
    const wert =
      (staerke(b, f, teil) + 0.5 * staerke(b, f / 2, teil) + 0.3 * staerke(b, f * 2, teil)) *
      Math.exp(-0.5 * (Math.log2(bpm / 110) / 0.6) ** 2);
    if (wert > best.wert) best = { bpm, wert };
  }
  return best.bpm;
}

/** Tempo nur, wenn es sicher ist: beide Hälften der Aufnahme ergeben dasselbe */
function sicheresTempo(b: Bewegung, dauerS: number): number | null {
  if (dauerS < PRUEFBAR_S) return null;
  const ganz = tempoOf(b, dauerS);
  const nah = (x: number) => Math.abs(x / ganz - 1) <= EINIG;
  if (!nah(tempoOf(b, dauerS, "vorn")) || !nah(tempoOf(b, dauerS, "hinten"))) return null;
  const genau = tempoOf(b, dauerS, "ganz", [ganz - 0.5, ganz + 0.5, 0.05]);
  // unter 80 wippt der Tanz nur jeden zweiten Schlag – sonst liefe er auf der Bühne viel zu schnell
  return genau < 80 ? genau * 2 : genau;
}

const kreis = (x: number) => ((((x + 0.5) % 1) + 1) % 1) - 0.5;

/** Wo liegt der Schlag (in Schlägen nach dem ersten Bild, −0,5 … 0,5), und wie deutlich steckt er in der Bewegung (0..1)? */
export function schlagLage(b: Bewegung, schlaege: number, teil: Teil = "ganz"): { lage: number; deutlich: number } {
  let [c, s] = [0, 0];
  b.slice(0, 3).forEach((x, i) => {
    const [a, d] = schwingung(x, schlaege, teil);
    const w = i === 0 ? 2 * Math.PI * FUSS_SPAETER : 0;
    // um die Verspätung der Füße zurückdrehen
    c += a * Math.cos(w) + d * Math.sin(w);
    s += d * Math.cos(w) - a * Math.sin(w);
  });
  return { lage: kreis(Math.atan2(s, c) / (2 * Math.PI)), deutlich: (c * c + s * s) / 18 };
}

/** Ausschnitt einer geschlossenen Schleife ab Bild `von`, so viele Bilder wie nötig (läuft über die Naht) */
function abBild(s: Sampled, von: number, frames: number): Sampled {
  const nimm = (arr: Float32Array, size: number) => {
    const out = new Float32Array(frames * size);
    for (let f = 0; f < frames; f++) {
      const k = (((von + f) % s.frames) + s.frames) % s.frames;
      out.set(arr.subarray(k * size, (k + 1) * size), f * size);
    }
    return out;
  };
  return { ...s, frames, rotations: new Map([...s.rotations].map(([n, a]) => [n, nimm(a, 4)])), hips: nimm(s.hips, 3) };
}

/** So verschieden sind die Haltungen in zwei Bildern (Summe der Winkel) – je ähnlicher, desto weicher die Überblendung */
function abstand(s: Sampled, a: number, b: number): number {
  let sum = 0;
  for (const q of s.rotations.values()) {
    let dot = 0;
    for (let k = 0; k < 4; k++) dot += q[a * 4 + k]! * q[b * 4 + k]!;
    sum += 2 * Math.acos(Math.min(1, Math.abs(dot)));
  }
  return sum;
}

/** Auf ganze Takte in diesem Tempo schneiden, wo Anfang und Ende am besten zusammenpassen; null, wenn es dort ruckt */
function schneiden(s: Sampled, bpm: number, rest: RestBone[]): { loop: Sampled; beats: number } | null {
  const schlag = (60 / bpm) * s.fps;
  const blend = Math.round(schlag / 2);
  const beats = Math.floor((s.frames - blend) / schlag / 4) * 4;
  if (beats < 4) return null;
  const bilder = Math.round(beats * schlag);
  const spiel = s.frames - bilder - blend;
  let best = { von: 0, wert: Infinity };
  for (let von = 0; von <= spiel; von++) {
    const wert = abstand(s, von, von + bilder) + abstand(s, von + blend, von + bilder + blend - 1);
    if (wert < best.wert) best = { von, wert };
  }
  const loop = makeLoop(abBild(s, best.von, bilder + blend), blend);
  return ruckOf(loop, rest) > Math.max(RUCK, ruckOf(s, rest) + 0.05) ? null : { loop, beats };
}

/**
 * Geschlossene Schleife in Aufnahmegeschwindigkeit → auf den Schlag: sicheres Tempo (außer es ist mit `fest` vorgegeben),
 * neu auf ganze Takte geschnitten, Beginn auf einem Schlag. `fps` bleibt die der Aufnahme.
 */
export function aufDenSchlag(s: Sampled, schlaege: number, rest: RestBone[], fest = false) {
  let [loop, beats] = [s, schlaege];
  let b = bewegungOf(loop, rest);
  const dauer = s.frames / s.fps;
  const bpm = fest ? null : sicheresTempo(b, dauer);
  const verhaeltnis = bpm ? (bpm * dauer) / 60 / schlaege : 1;
  // halbes oder doppeltes Tempo liegt auch auf dem Schlag
  const daneben = [0.5, 1, 2].every((k) => Math.abs(verhaeltnis / k - 1) > GENAU);
  const neu = bpm && daneben ? schneiden(s, bpm, rest) : null;
  if (neu) {
    ({ loop, beats } = neu);
    b = bewegungOf(loop, rest);
  }
  // liegt der Schlag eher im halben Tempo (ein Wippen je zwei Schläge), dort messen
  const teiler = schlagLage(b, beats / 2).deutlich > schlagLage(b, beats).deutlich ? 2 : 1;
  const { lage, deutlich } = schlagLage(b, beats / teiler);
  const einig =
    loop.frames / loop.fps < PRUEFBAR_S / 2 ||
    Math.abs(kreis(schlagLage(b, beats / teiler, "vorn").lage - schlagLage(b, beats / teiler, "hinten").lage)) * teiler <=
      EINIG_SCHLAG;
  const um = deutlich >= DEUTLICH && einig ? kreis(lage * teiler) : 0;
  const bilder = Math.round((um * loop.frames) / beats);
  return {
    loop: bilder ? abBild(loop, bilder, loop.frames) : loop,
    beats,
    bpm: Math.round(((beats * 60 * loop.fps) / loop.frames) * 10) / 10,
    versatz: um,
    geschnitten: loop !== s,
  };
}

/** Bildrate, bei der ein Schlag genau eine halbe Sekunde dauert (Clips sind auf 120 BPM gebracht) */
export const taktFps = (frames: number, beats: number) => frames / (beats * SCHLAG_S);
