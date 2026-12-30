import { ROAR_CHEER, whistle, type Ausgang } from "./crowd-sound";

/** Techno-Publikum: Trillerpfeifen im Takt und das Pfeifen und Johlen, das vor dem Drop immer lauter wird. Wann, steht in `mitruf.ts`. */

type Pfiff = { at: number; dur: number };

/** So schnell flattert die Kugel in der Pfeife (Hz) */
const KUGEL_HZ = 31;
const LAUT = 0.075;
/** Zwei Leute mit Pfeife, links und rechts in der Menge: Platz, Tonhöhe (Hz), Verspätung (s) */
const PFEIFER = [
  { pan: -0.55, hz: 2780, nach: 0 },
  { pan: 0.5, hz: 3040, nach: 0.028 },
] as const;

/** Trillerpfeifen; `toene` in Sekunden ab `t0` */
export function trillern({ a, master }: Pick<Ausgang, "a" | "master">, t0: number, toene: readonly Pfiff[]) {
  const letzter = toene.at(-1);
  if (!letzter) return;
  const ende = t0 + letzter.at + letzter.dur + 0.2;
  for (const { pan, hz, nach } of PFEIFER) {
    const o = a.createOscillator();
    o.frequency.value = hz;
    // die Kugel deckt das Loch auf und zu: Lautstärke und Tonhöhe flattern gemeinsam
    const kugel = a.createOscillator();
    kugel.frequency.value = KUGEL_HZ + pan * 3;
    const hub = a.createGain();
    hub.gain.value = 130;
    const flattern = a.createGain();
    flattern.gain.value = 0.6;
    const tiefe = a.createGain();
    tiefe.gain.value = 0.4;
    kugel.connect(hub).connect(o.frequency);
    kugel.connect(tiefe).connect(flattern.gain);
    const g = a.createGain();
    g.gain.value = 0;
    for (const t of toene) {
      const at = t0 + nach + t.at;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(LAUT, at + 0.012);
      g.gain.setValueAtTime(LAUT, at + Math.max(0.012, t.dur - 0.03));
      g.gain.linearRampToValueAtTime(0, at + t.dur);
    }
    o.connect(flattern).connect(g);
    if (typeof a.createStereoPanner === "function") {
      const p = a.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(master);
    } else g.connect(master);
    for (const x of [o, kugel]) {
      x.start(t0);
      x.stop(ende);
    }
  }
}

/** Hüllkurve vor dem Drop (s → Lautstärke): erst kaum zu hören, am Ende fast der Jubel – und genau zum Drop weg */
export const spannungskurve = (dauerS: number): Array<[number, number]> => [
  [0, 0],
  [dauerS * 0.5, ROAR_CHEER * 0.12],
  [dauerS * 0.85, ROAR_CHEER * 0.4],
  [dauerS, ROAR_CHEER * 0.65],
  [dauerS + 0.12, 0],
];

/** Pfiffe vor dem Drop (s): immer dichter hintereinander */
export const pfiffeVorDrop = (dauerS: number, n = 8) =>
  Array.from({ length: n }, (_, i) => dauerS * (0.25 + 0.7 * Math.sqrt(i / (n - 1))));

export function spannung({ a, master, rauschen }: Ausgang & { rauschen: AudioBuffer }, t0: number, dauerS: number) {
  const src = a.createBufferSource();
  src.buffer = rauschen;
  src.loop = true;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 0.5;
  bp.frequency.setValueAtTime(750, t0);
  bp.frequency.linearRampToValueAtTime(1700, t0 + dauerS);
  const g = a.createGain();
  const [erster, ...rest] = spannungskurve(dauerS);
  g.gain.setValueAtTime(erster![1], t0);
  for (const [s, v] of rest) g.gain.linearRampToValueAtTime(v, t0 + s);
  src.connect(bp).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dauerS + 0.2);
  for (const s of pfiffeVorDrop(dauerS)) whistle(a, master, t0 + s);
}
