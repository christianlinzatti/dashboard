import { phraseIndexAt, ROLL_CRASH_MS, rollEndCrash, snareRollAt } from "@/lib/dance/evaluate";
import type { Choreography, Phrase } from "@/lib/dance/plan";
import { bandSaluteWindow } from "@/lib/dance/gestures";
import { countdownAt } from "@/lib/dance/pauses";
import { blocksOf, finaleBlock } from "./show-arc";
import { duellAt } from "./duell";
import { szeneAt } from "./dj-modus";

/**
 * Was die Band gerade spielt – zustandslos aus Songzeit und Choreografie (gleiche Zeit → gleiches Bild):
 * Schlagzeug-Treffer (Bassdrum, Snare, Hi-Hat, Becken), Plattenteller, Akkordwechsel am Keyboard, Kopfnicken.
 * Die Werte sind Impulse 0..1, die nach dem Treffer schnell abklingen.
 */
/** `hatOpen`: wie weit die Hi-Hat gerade offen ist (0..1; offen geschlagen, klingt länger) */
export type DrumHits = { kick: number; snare: number; hat: number; hatOpen: number; ride: number; crash: number };

/** Abklingzeit eines Treffers (ms) */
const DECAY_MS = 140;
const pulse = (sinceMs: number, decay = DECAY_MS) => (sinceMs < 0 ? 0 : Math.exp(-sinceMs / decay));

/** Schlag-Raster: Schlag im Takt (0..3), Zeit seit dem Schlag und Takt seit Phrasenbeginn */
export function grid(c: Choreography, t: number, anchorMs: number | null) {
  const base = anchorMs ?? 0;
  const beats = (t - base) / c.beatMs;
  const beat = Math.floor(beats);
  const since = (beats - beat) * c.beatMs;
  const p = c.phrases[phraseIndexAt(c, t)];
  const barInPhrase = p ? Math.floor((t - p.startMs) / c.barMs) : 0;
  return { beatInBar: ((beat % 4) + 4) % 4, since, phrase: p, barInPhrase, beats };
}

/** Gehörte Schläge (Mikrofon): Songzeit des letzten Treffers je Trommel (Toms und Becken nicht immer gemessen) */
export type HeardDrums = {
  kick: number | null;
  snare: number | null;
  hat: number | null;
  tom?: number | null;
  floor?: number | null;
  ride?: number | null;
  crash?: number | null;
  hatOpen?: number | null;
  /** Beginn des laufenden Snare-Wirbels (lib/audio/drums.ts) */
  snareRoll?: number | null;
};

/** Schluss-Crash eines Wirbels: das Becken schwingt so viele Takte aus (bis es auf ein Zwanzigstel abgeklungen ist) */
export const ROLL_CRASH_RING_BARS = 2;

/** Gehörte Becken gelten so viele Takte – solange spielt das Becken nur, was zu hören ist, danach nach der Songstruktur */
const HEARD_CRASH_BARS = 8;

/**
 * Treffer zur Songzeit t. Mit Mikrofon (`heard`) spielt das Schlagzeug, was wirklich zu hören ist; ohne nach dem
 * Raster (Bassdrum auf 1 und 3, Snare auf 2 und 4, Hi-Hat in Achteln). Becken nach der Songstruktur – mit Mikrofon die
 * gehörten, solange in den letzten acht Takten welche zu hören waren.
 */
export function drumHits(c: Choreography, t: number, anchorMs: number | null = null, heard?: HeardDrums | null): DrumHits {
  const { beatInBar, since, phrase, barInPhrase, beats } = grid(c, t, anchorMs);
  if (heard && phrase) {
    const at = (ms: number | null, decay?: number) => (ms === null ? 0 : pulse(t - ms, decay));
    const crashBar = barInPhrase === 0 || (phrase.section === "chorus" && barInPhrase % 4 === 0);
    const crashMs = heard.crash ?? null;
    const heardCrash = crashMs !== null && t >= crashMs && t - crashMs < HEARD_CRASH_BARS * c.barMs;
    return {
      kick: at(heard.kick),
      snare: at(heard.snare),
      hat: at(heard.hat, 60),
      hatOpen: at(heard.hatOpen ?? null, 400),
      ride: at(heard.ride ?? null, 200),
      // ein Crash, mit dem ein Wirbel endet, schwingt zwei Takte lang aus (statt 0,6 s)
      crash: heardCrash
        ? at(
            crashMs,
            rollEndCrash({ snareRollMs: heard.snareRoll, snareHeardMs: heard.snare, crashHeardMs: crashMs }) === null
              ? 600
              : (ROLL_CRASH_RING_BARS * c.barMs) / 3,
          )
        : crashBar
          ? pulse(t - phrase.startMs - barInPhrase * c.barMs, 600)
          : 0,
    };
  }
  // ohne Mikrofon spielt die rechte Hand das Ride (Achtel bzw. ruhig Viertel) – das Becken schwingt mit, die Hi-Hat
  // bleibt geschlossen
  if (!phrase || phrase.energy <= 0) return { kick: 0, snare: 0, hat: 0, hatOpen: 0, ride: pulse(since, 200) * 0.3, crash: 0 };
  const loud = phrase.energy >= 2;
  // Bassdrum auf 1 und 3 (laut: auf jedem Schlag), Snare auf 2 und 4, Hi-Hat in Achteln
  const kick = loud || beatInBar % 2 === 0 ? pulse(since) : 0;
  const snare = beatInBar % 2 === 1 ? pulse(since) : 0;
  const eighth = (beats * 2 - Math.floor(beats * 2)) * (c.beatMs / 2);
  const ride = pulse(eighth, 200) * (loud ? 0.8 : 0.5);
  // Becken: auf der Eins jeder Phrase, im Refrain alle vier Takte; klingt lange nach
  // (gezählt ab Phrasenbeginn – Phrasen beginnen auf ihrer eigenen Eins)
  const crashBar = barInPhrase === 0 || (phrase.section === "chorus" && barInPhrase % 4 === 0);
  const sinceBar = t - phrase.startMs - barInPhrase * c.barMs;
  // Einsatz nach einem bekannten Break: der Crash beider Hände
  const entry = c.knownPauses?.find((k) => t >= k.endMs && t - k.endMs < c.barMs);
  const crash = Math.max(crashBar ? pulse(sinceBar, 600) : 0, entry ? pulse(t - entry.endMs, 600) : 0);
  return { kick, snare, hat: 0, hatOpen: 0, ride, crash };
}

/** Plattenteller: 33⅓ Umdrehungen pro Minute (Winkel in Rad) */
export const deckAngle = (t: number) => ((t / 1000) * (33.333 / 60) * 2 * Math.PI) % (2 * Math.PI);

/** DJ: im Refrain und bei hoher Energie wird gescratcht – Hand vor und zurück im Achteltakt (-1..1), sonst ruhig */
export function scratchAt(c: Choreography, t: number, anchorMs: number | null = null): number {
  const { phrase, beats } = grid(c, t, anchorMs);
  if (!phrase || (phrase.section !== "chorus" && phrase.energy < 3)) return 0;
  return Math.sin(beats * Math.PI * 2);
}

/** Keyboard: Akkord je Takt (welche von vier Tastengruppen gedrückt sind) und Anschlag auf jedem Schlag */
export function keysAt(c: Choreography, t: number, anchorMs: number | null = null): { zones: boolean[]; press: number } {
  const { since, phrase, beats } = grid(c, t, anchorMs);
  const bar = Math.floor(beats / 4);
  const root = ((bar % 4) + 4) % 4;
  const zones = [0, 1, 2, 3].map((z) => z === root || z === (root + 2) % 4);
  const press = phrase && phrase.energy > 0 ? pulse(since, 220) : pulse(since, 400) * 0.4;
  return { zones, press };
}

/** Kopfnicken der Musiker im Takt (Rad, nach vorn); bei Rock-Refrains Headbangen */
export function headNodAt(c: Choreography, t: number, anchorMs: number | null = null, rock = false): number {
  const { phrase, since } = grid(c, t, anchorMs);
  if (!phrase || phrase.energy <= 0) return 0;
  const hard = rock && (phrase.section === "chorus" || phrase.energy >= 3);
  const down = Math.sin(Math.PI * Math.min(since / c.beatMs, 1));
  return down * (hard ? 0.45 : 0.12);
}

/** so weit tritt der Solist auf dem Podest nach vorn (m) */
export const SOLO_STEP = 0.45;

/**
 * Band-Solo zur Zeit t: welcher Musiker und wie weit er vorgetreten ist (0..1; einen Schlag hinein, einen hinaus).
 * null außerhalb eines Solos.
 */
export function soloAt(c: Choreography, t: number): { role: NonNullable<Phrase["solo"]>; w: number } | null {
  // Duell (lib/stage/duell.ts): wer gerade dran ist, spielt wie im Solo; im gemeinsamen Schluss keiner allein
  const duell = duellAt(c, t);
  if (duell) return duell.turn ? { role: duell.turn, w: duell.w } : null;
  // DJ-Modus: der DJ tritt nur in seinen Szenen vor, nicht über ganze Phrasen
  const szene = szeneAt(c, t);
  if (szene) {
    if (szene.art !== "pult") return null;
    const w = Math.min(1, (t - szene.startMs) / c.beatMs, (szene.endMs - t) / c.beatMs);
    return { role: "dj", w: Math.max(0, w) };
  }
  // mit Mikrofon gehörtes Solo (lib/stage/dynamik.ts): der Musiker tritt vor, auch wenn der Plan ihn nicht kannte
  const live = c.gehoert?.solo;
  if (live) return { role: live.role, w: live.w };
  const p = c.phrases[phraseIndexAt(c, t)];
  if (!p?.solo) return null;
  const w = Math.min(1, (t - p.startMs) / c.beatMs, (p.endMs - t) / c.beatMs);
  return { role: p.solo, w: Math.max(0, w) };
}

/**
 * Schlagzeug-Aufbau im Raum des Schlagzeugers (m; er sitzt im Ursprung und schaut nach +z). Geteilt mit dem Kit in
 * components/stage/Band.tsx, damit die Stöcke genau die Felle treffen: Mitte und Radius jedes Fells, Höhe der
 * Schlagfläche.
 */
export const KIT = {
  // Snare links neben Tom 1 (nicht dahinter), damit man sie – und die Besen-Spur – von vorn sieht
  snare: { x: -0.44, y: 0.62, z: 0.5, r: 0.17, h: 0.12 },
  tom1: { x: -0.12, y: 0.82, z: 0.6, r: 0.13, h: 0.14 },
  tom2: { x: 0.14, y: 0.82, z: 0.6, r: 0.14, h: 0.15 },
  floor: { x: 0.42, y: 0.42, z: 0.35, r: 0.2, h: 0.36 },
  crash: { x: -0.55, y: 1.0, z: 0.62, r: 0.24, h: 0 },
  ride: { x: 0.6, y: 1.05, z: 0.72, r: 0.24, h: 0 },
  // Hi-Hat über dem linken Fuß des Schlagzeugers (+x), der ihr Pedal tritt
  hihat: { x: 0.8, y: 0.84, z: 0.28, r: 0.16, h: 0 },
} as const;
export type KitPiece = keyof typeof KIT;

/** Höhe des Band-Podests: die Band schaut über die Schultern der Tänzer */
export const RISER = 0.42;

/**
 * Crash, Ride und Snare-Fell in Weltkoordinaten für ein Schlagzeug am Bodenplatz `pos` (Ziele der Schnitte im
 * Schlagzeug-Solo)
 */
export function drumCymbals([x, z]: readonly [number, number]): {
  crash: [number, number, number];
  ride: [number, number, number];
  snare: [number, number, number];
} {
  const at = (k: "crash" | "ride" | "snare"): [number, number, number] => [
    x + KIT[k].x,
    RISER + KIT[k].y + KIT[k].h / 2,
    z + KIT[k].z,
  ];
  return { crash: at("crash"), ride: at("ride"), snare: at("snare") };
}

/** Schlagpunkt: etwas zum Schlagzeuger hin versetzt (Becken: am Rand), auf der Oberfläche */
export function strikePoint(piece: KitPiece): [number, number, number] {
  const k = KIT[piece];
  const toward = k.h === 0 ? 0.75 : 0.3;
  return [k.x * (1 - (k.h === 0 ? 0.25 : 0)), k.y + k.h / 2, k.z - k.r * toward];
}

/** Hand aus Sicht des Publikums: „links“ ist die Seite −x (Snare, Crash), „rechts“ die Seite +x (Ride, Standtom) */
type Hand = "links" | "rechts";
const FILL_R: KitPiece[] = ["tom1", "tom2", "floor", "floor"];
const FILL_L: KitPiece[] = ["tom1", "tom2", "snare", "snare"];

/**
 * Was die Hand auf dieser Sechzehntel (absolut ab dem Raster) schlägt – null, wenn sie nicht schlägt. Phrasen liegen
 * nicht unbedingt auf dem Taktraster: Crash und Fill zählen deshalb ab Anfang bzw. Ende der Phrase.
 */
function strokeAt(c: Choreography, hand: Hand, n: number, anchorMs: number | null): KitPiece | null {
  const sixteenth = c.beatMs / 4;
  const t = (anchorMs ?? 0) + n * sixteenth;
  const { phrase } = grid(c, t + 1, anchorMs);
  if (!phrase) return null;
  const s = ((n % 16) + 16) % 16;
  // Fill in den letzten zwei Schlägen der Phrase: Sechzehntel im Wechsel über die Toms
  const fillFrom = phrase.endMs - 2 * c.beatMs;
  if (phrase.energy >= 1 && phrase.endMs - phrase.startMs >= 2 * c.barMs && t >= fillFrom) {
    const piece = Math.min(3, Math.floor((t - fillFrom) / (2 * sixteenth)));
    if (hand === "rechts") return n % 2 === 0 ? FILL_R[piece]! : null;
    return n % 2 !== 0 ? FILL_L[piece]! : null;
  }
  if (hand === "rechts") {
    // Ride: in ruhigen Teilen Viertel, sonst Achtel
    if (phrase.energy <= 0) return s % 4 === 0 ? "ride" : null;
    return s % 2 === 0 ? "ride" : null;
  }
  // Crash: erste Sechzehntel der Phrase, im Refrain alle vier Takte
  const since = t - phrase.startMs;
  const every = phrase.section === "chorus" ? 4 * c.barMs : Infinity;
  if (phrase.energy >= 1 && since >= 0 && (since < sixteenth || since % every < sixteenth)) return "crash";
  return phrase.energy >= 1 && (s === 4 || s === 12) ? "snare" : null;
}

export type StickState = {
  /** Schlagpunkt, auf den die Hand gerade zielt (zwischen zwei Schlägen weich von einem zum nächsten) */
  at: [number, number, number];
  /** 0 = Stock auf dem Fell (Treffer), 1 = ganz ausgeholt */
  lift: number;
};

const smooth = (u: number) => u * u * (3 - 2 * u);
/** Gehörte Schläge gelten so viele Takte; danach (z. B. Strophe ohne Schlagzeug) spielt die Hand wieder das Raster */
export const HEARD_FRESH_BARS = 2;
/** Ausholhöhe, auf der die Hand nach einem gehörten Schlag auf den nächsten wartet */
export const HEARD_READY = 0.6;

/**
 * Hand nach einem gehörten Schlag: im Moment der Erkennung auf dem Fell (lift 0), federt in einem Viertelschlag hoch und
 * wartet ausgeholt – der nächste Schlag ist nicht vorherzusehen, er zieht die Spitze dann sofort aufs Fell.
 */
export function heardLift(sinceMs: number, beatMs: number): number {
  return HEARD_READY * smooth(Math.min(1, Math.max(0, sinceMs / (beatMs / 4))));
}

/**
 * Jüngster gehörter Schlag einer Hand: links Snare und Crash, rechts Ride und Hi-Hat. Toms im Wechsel wie
 * ein Fill – auf geraden Sechzehnteln die rechte Hand (hohes Tom 2), auf ungeraden die linke (Tom 1); das Standtom
 * spielt die rechte Hand.
 */
function heardStroke(
  c: Choreography,
  hand: Hand,
  heard: HeardDrums,
  anchorMs: number | null,
): { ms: number; piece: KitPiece } | null {
  const tom = heard.tom ?? null;
  const tomHand: Hand | null =
    tom === null ? null : Math.round((tom - (anchorMs ?? 0)) / (c.beatMs / 4)) % 2 === 0 ? "rechts" : "links";
  const options: Array<{ ms: number | null; piece: KitPiece }> =
    hand === "links"
      ? [
          { ms: heard.snare, piece: "snare" },
          { ms: heard.crash ?? null, piece: "crash" },
          { ms: tomHand === "links" ? tom : null, piece: "tom1" },
        ]
      : [
          { ms: heard.ride ?? null, piece: "ride" },
          { ms: heard.hat, piece: "hihat" },
          { ms: tomHand === "rechts" ? tom : null, piece: "tom2" },
          { ms: heard.floor ?? null, piece: "floor" },
        ];
  let best: { ms: number; piece: KitPiece } | null = null;
  for (const o of options) if (o.ms !== null && (!best || o.ms > best.ms)) best = { ms: o.ms, piece: o.piece };
  return best;
}

export type TomHits = { tom1: number; tom2: number; floor: number };
const TOMS = ["tom1", "tom2", "floor"] as const;

/**
 * Tom-Felle zur Songzeit t (Impulse 0..1 wie `drumHits`): ohne Mikrofon aus den Fills des Rasters (dieselben Schläge,
 * die die Stöcke spielen), mit Mikrofon der gehörte Tom – Tom 1 oder Tom 2 je nach Hand wie in `heardStroke`, dazu das gehörte Standtom.
 */
export function tomHits(c: Choreography, t: number, anchorMs: number | null = null, heard?: HeardDrums | null): TomHits {
  const out: TomHits = { tom1: 0, tom2: 0, floor: 0 };
  const tom = heard?.tom ?? null;
  if (heard) {
    if (tom !== null && t >= tom) {
      const right = Math.round((tom - (anchorMs ?? 0)) / (c.beatMs / 4)) % 2 === 0;
      out[right ? "tom2" : "tom1"] = pulse(t - tom);
    }
    const floor = heard.floor ?? null;
    if (floor !== null && t >= floor) out.floor = pulse(t - floor);
    return out;
  }
  const sixteenth = c.beatMs / 4;
  const n0 = Math.floor((t - (anchorMs ?? 0)) / sixteenth + 1e-9);
  // die letzten Sechzehntel zurück: jüngster Schlag je Tom (ein Impuls ist nach ~4 Sechzehnteln abgeklungen)
  for (let k = 0; k <= 6; k++) {
    const n = n0 - k;
    const at = (anchorMs ?? 0) + n * sixteenth;
    for (const hand of ["links", "rechts"] as const) {
      const piece = strokeAt(c, hand, n, anchorMs);
      if (piece && (TOMS as readonly string[]).includes(piece)) {
        const key = piece as (typeof TOMS)[number];
        out[key] = Math.max(out[key], pulse(t - at));
      }
    }
  }
  return out;
}

/** So weit sucht die Hand nach dem letzten und nächsten Schlag (Sechzehntel) */
const SEARCH = 16;

/**
 * Stöcke des Schlagzeugers zur Songzeit t – rein aus dem Raster: rechte Hand Ride (Achtel, ruhig Viertel), linke
 * Snare auf 2 und 4 und Crash auf der Eins jeder Phrase, im letzten Phrasentakt ein Fill über die Toms. Zwischen
 * zwei Schlägen holt die Hand aus und wandert zum nächsten Ziel; im Moment des Schlags liegt die Spitze auf dem Fell
 * (lift 0) – genau dann, wenn auch das Fell aufleuchtet.
 */
/** Besen statt Stöcke: langsame Songs (höchstens so viele BPM), in denen kein Teil voll aufdreht */
export const BRUSH_MAX_BPM = 90;
export const brushesFor = (c: Pick<Choreography, "bpm" | "phrases">) =>
  c.bpm > 0 && c.bpm <= BRUSH_MAX_BPM && c.phrases.every((p) => p.energy < 3);

/** Besen: die linke Hand wischt einen Kreis über die Snare (Radius m, ein Kreis je Takt) */
export const BRUSH_SWEEP = 0.06;
/** Winkel des Besens auf seinem Kreis über der Snare (rad, in der x-z-Ebene: x = cos, z = sin) */
export const brushAngle = (c: Pick<Choreography, "barMs">, t: number, anchorMs: number | null = null) =>
  (2 * Math.PI * (t - (anchorMs ?? 0))) / c.barMs;

export function drumSticks(
  c: Choreography,
  t: number,
  anchorMs: number | null = null,
  heard?: HeardDrums | null,
  /** Beginn des laufenden Breaks (Songzeit) oder null – nach einem Crash greift die Hand dann das Becken */
  pauseFromMs: number | null = null,
  /** Schluss: geht die Band danach in die Reihe (`finalChokeAt`)? null = ohne Schlussbecken */
  finalJoins: boolean | null = null,
): Record<Hand, StickState> {
  // Schlussbecken: links ein letzter Schlag aufs Crash, dann greift die Hand den Rand; rechts wartet über dem Set
  const fin = finalJoins === null ? null : finalChokeAt(c, t, finalJoins);
  if (fin) {
    const [x, y, z] = strikePoint("crash");
    const ready = sticksFor(c, fin.hitAt - FINAL_CRASH_SWING_BEATS * c.beatMs, anchorMs, heard).rechts;
    return {
      links: fin.held ? { at: [x, y, z - CHOKE_GRIP], lift: 0 } : { at: [x, y, z], lift: fin.lift },
      rechts: { at: ready.at, lift: HEARD_READY },
    };
  }
  // nach dem Aufstampfen von Gitarre und Bass: die linke Hand hält das nachhüpfende Crash-Becken kurz fest
  if (crashGrabAt(c, t)) {
    const [x, y, z] = strikePoint("crash");
    return { links: { at: [x, y, z - CHOKE_GRIP], lift: 0 }, rechts: sticksFor(c, t, anchorMs, heard).rechts };
  }
  // … und schüttelt die Hand danach kurz aus: neben dem Becken, etwas tiefer, schnell hin und her
  const shake = crashShakeAt(c, t);
  if (shake !== null) {
    const [x, y, z] = strikePoint("crash");
    return {
      links: { at: [x + HAND_SHAKE_OUT[0] + HAND_SHAKE_AMP * shake, y + HAND_SHAKE_OUT[1], z + HAND_SHAKE_OUT[2]], lift: 0 },
      rechts: sticksFor(c, t, anchorMs, heard).rechts,
    };
  }
  // … und pustet sich danach auf die Finger: die linke Hand ruht dafür neben dem Becken (zum Mund führt sie die Figur)
  if (crashBlowAt(c, t)) {
    const [x, y, z] = strikePoint("crash");
    return {
      links: { at: [x + HAND_SHAKE_OUT[0], y + HAND_SHAKE_OUT[1], z + HAND_SHAKE_OUT[2]], lift: 0 },
      rechts: sticksFor(c, t, anchorMs, heard).rechts,
    };
  }
  // … und nimmt danach den Stock wieder richtig in die Hand: von der Ruhe am Becken zurück ins Spiel, der Stock kippt
  // dabei kurz hoch (in der Hand gedreht) und sitzt zum Ende wieder auf dem Schlagziel
  const regrip = crashRegripAt(c, t);
  if (regrip !== null) {
    const [x, y, z] = strikePoint("crash");
    const play = sticksFor(c, t, anchorMs, heard);
    const k = regrip * regrip * (3 - 2 * regrip);
    const from = [x + HAND_SHAKE_OUT[0], y + HAND_SHAKE_OUT[1], z + HAND_SHAKE_OUT[2]];
    return {
      links: {
        at: [0, 1, 2].map((i) => from[i]! + (play.links.at[i]! - from[i]!) * k) as [number, number, number],
        lift: Math.min(1, play.links.lift * k + HAND_REGRIP_LIFT * Math.sin(Math.PI * regrip)),
      },
      rechts: play.rechts,
    };
  }
  // … und tippt das Becken nach dem prüfenden Blick (`crashCheckAt`) noch einmal sacht an: der linke Stock wandert aus
  // dem Spiel zum Crash, berührt es in der Mitte (lift 0) und kehrt zurück
  const tap = crashTapAt(c, t);
  if (tap !== null) {
    const crash = strikePoint("crash");
    const play = sticksFor(c, t, anchorMs, heard);
    const k = Math.sin(Math.PI * tap);
    return {
      links: {
        at: [0, 1, 2].map((i) => play.links.at[i]! + (crash[i]! - play.links.at[i]!) * k) as [number, number, number],
        // aus dem Spiel und zurück ohne Sprung, dazwischen kurz ausgeholt, beim Berühren (k = 1) auf dem Becken
        lift: (1 - k) * play.links.lift + 4 * k * (1 - k) * CRASH_TAP_LIFT,
      },
      rechts: play.rechts,
    };
  }
  // … und schaut danach auf den Stock: die linke Hand kippt ihn dafür hoch (die Spitze vom Fell weg ins Blickfeld)
  const look = stickLookAt(c, t);
  if (look !== null) {
    const play = sticksFor(c, t, anchorMs, heard);
    return { links: { at: play.links.at, lift: Math.max(play.links.lift, STICK_LOOK_LIFT * look) }, rechts: play.rechts };
  }
  // abgestoppter Crash: wird es direkt nach dem Becken still, greift die Hand an den Rand und hält es fest
  if (chokeAt(c, t, heard, pauseFromMs)) {
    const [x, y, z] = strikePoint("crash");
    const held = sticksFor(c, pauseFromMs!, anchorMs, heard).rechts;
    return { links: { at: [x, y, z - CHOKE_GRIP], lift: 0 }, rechts: { at: held.at, lift: HEARD_READY } };
  }
  // der Wirbel endet auf dem Becken: beide Hände schlagen zusammen das Crash (geht vor – der Wirbel gilt nach seinem
  // letzten Schlag noch kurz als laufend)
  const end = rollCrashSince(heard, t);
  if (end !== null) {
    const [x, y, z] = strikePoint("crash");
    const lift = heardLift(end, c.beatMs);
    return { links: { at: [x - ROLL_SPREAD, y, z], lift }, rechts: { at: [x + ROLL_SPREAD, y, z], lift } };
  }
  // Einsatz nach einem bekannten Break: beide Hände schlagen zusammen das Crash – genau auf den Einsatz
  const entry = entryCrashSince(c, t);
  if (entry !== null) {
    const [x, y, z] = strikePoint("crash");
    const lift = heardLift(entry, c.beatMs);
    return { links: { at: [x - ROLL_SPREAD, y, z], lift }, rechts: { at: [x + ROLL_SPREAD, y, z], lift } };
  }
  // gehörter Snare-Wirbel: beide Stöcke auf der Snare, schnell im Wechsel aus dem Handgelenk
  const roll = rollSince(heard, t);
  if (roll !== null) return rollSticks(roll);
  const out = sticksFor(c, t, anchorMs, heard);
  if (!brushesFor(c)) return out;
  // Besen: links kreist der Besen flach über das Snare-Fell, rechts tippen sie nur leicht an
  const a = brushAngle(c, t, anchorMs);
  const [x, y, z] = strikePoint("snare");
  return {
    links: { at: [x + BRUSH_SWEEP * Math.cos(a), y, z + BRUSH_SWEEP * Math.sin(a)], lift: 0.04 },
    rechts: { at: out.rechts.at, lift: out.rechts.lift * 0.5 },
  };
}

/** Einsatz nach einem Break: so viele Schläge bleiben beide Hände am Crash, bevor wieder das Raster spielt */
export const ENTRY_CRASH_BEATS = 1;

/**
 * Einsatz nach einem bekannten Break (Song-Gedächtnis): ms seit dem Einsatz, solange beide Hände den Crash schlagen,
 * sonst null. Live gehörte Breaks kennen ihr Ende nicht vorher – dort spielt das Schlagzeug, was zu hören ist.
 */
export function entryCrashSince(c: Pick<Choreography, "knownPauses" | "beatMs">, t: number): number | null {
  const p = c.knownPauses?.find((k) => t >= k.endMs && t - k.endMs < ENTRY_CRASH_BEATS * c.beatMs);
  return p ? t - p.endMs : null;
}

/** Sprung zum Einsatz: so lange in der Luft (Schläge, Absprung vor dem Einsatz) und so hoch (m) */
export const ENTRY_JUMP_BEATS = 0.5;
export const ENTRY_JUMP_HEIGHT = 0.3;

/**
 * Gitarrist und Bassist springen zum Einsatz nach einem bekannten Break (Song-Gedächtnis): Absprung einen halben
 * Schlag davor, Landung genau auf der „Eins“ des Einsatzes. Höhe über dem Stand (m), sonst 0. Der Schlagzeuger
 * bleibt sitzen (er schlägt das Crash), live gehörte Breaks kennen ihr Ende nicht vorher.
 */
export function entryJumpAt(c: Pick<Choreography, "knownPauses" | "beatMs">, t: number, role: string): number {
  if (role !== "gitarre" && role !== "bass") return 0;
  const air = ENTRY_JUMP_BEATS * c.beatMs;
  const p = c.knownPauses?.find((k) => k.endMs - k.startMs >= c.beatMs && t > k.endMs - air && t < k.endMs);
  if (!p) return 0;
  const u = (t - (p.endMs - air)) / air;
  return 4 * ENTRY_JUMP_HEIGHT * u * (1 - u);
}

/**
 * Keyboarder zum Einsatz nach einem bekannten Break: im letzten Schlag davor reißt er beide Hände über den Kopf (in
 * einem halben Schlag oben) und schlägt sie genau auf der „Eins“ wieder in die Tasten. 0..1 = wie weit oben.
 */
export function entryHandsUpAt(c: Pick<Choreography, "knownPauses" | "beatMs">, t: number, role: string): number {
  if (role !== "keyboard") return 0;
  const p = c.knownPauses?.find((k) => k.endMs - k.startMs >= c.beatMs && t > k.endMs - c.beatMs && t < k.endMs);
  if (!p) return 0;
  const u = (t - (p.endMs - c.beatMs)) / c.beatMs;
  return Math.min(1, u / 0.5, (1 - u) / 0.2);
}

/**
 * DJ im Countdown eines bekannten Breaks: er hebt die Hand vom Plattenteller und zählt „3, 2, 1“ mit – auf jede Zahl
 * stößt sie höher in die Luft (`level` 0, ½, 1; `punch` 1 auf dem Schlag, klingt ab) und liegt auf der „Eins“ des
 * Einsatzes wieder auf der Platte. `amount` 0..1 = wie weit die Hand oben ist, `count` = die Zahl, die sie mit den
 * Fingern zeigt (`countFingers`).
 */
export function djCountAt(
  c: Pick<Choreography, "knownPauses" | "beatMs">,
  t: number,
): { amount: number; level: number; punch: number; count: 1 | 2 | 3 } | null {
  const count = countdownAt(c.knownPauses, t, c.beatMs);
  if (!count) return null;
  const left = count.count - count.phase; // Schläge bis zum Einsatz (3..0)
  const amount = Math.min(1, (3 - left) / 0.15, left / 0.2);
  return {
    amount: Math.max(0, amount),
    level: (3 - count.count) / 2,
    punch: Math.exp(-count.phase / 0.25),
    count: count.count,
  };
}

export type FingerName = "Thumb" | "Index" | "Middle" | "Ring" | "Little";

/**
 * Zählen mit den Fingern (wie man es von vorn sieht): Zeigefinger für 1, dazu Mittelfinger für 2 und Ringfinger für 3;
 * Daumen und die übrigen Finger zur Faust gebeugt (0 = gestreckt, 1 = gebeugt)
 */
export function countFingers(count: 1 | 2 | 3): Record<FingerName, number> {
  return { Thumb: 1, Index: 0, Middle: count >= 2 ? 0 : 1, Ring: count >= 3 ? 0 : 1, Little: 1 };
}

/** Zeigen: nur der Zeigefinger gestreckt (wie die „1“) */
export const POINT_FINGERS: Readonly<Record<FingerName, number>> = countFingers(1);

/**
 * Griffe der Gitarre (0 = gestreckt, 1 = gebeugt), je Lage einer: die Finger drücken unterschiedlich tief auf die
 * Saiten, freie Finger bleiben angehoben, der Daumen liegt halb gebeugt hinter dem Hals. Der zweite ist ein Barré.
 */
export const GUITAR_CHORDS: ReadonlyArray<Readonly<Record<FingerName, number>>> = [
  { Thumb: 0.5, Index: 0.75, Middle: 0.6, Ring: 0.6, Little: 0.25 },
  { Thumb: 0.5, Index: 0.45, Middle: 0.85, Ring: 0.85, Little: 0.85 },
  { Thumb: 0.5, Index: 0.65, Middle: 0.8, Ring: 0.3, Little: 0.3 },
  { Thumb: 0.5, Index: 0.7, Middle: 0.3, Ring: 0.8, Little: 0.75 },
];
/** Griffwechsel: so lange (ms) gleiten die Finger vom alten in den neuen Griff */
export const CHORD_CHANGE_MS = 140;
/** so viele Schläge hält die Greifhand eine Lage und einen Griff */
export const CHORD_BEATS = 8;

/** Lage am Hals (0..1, Anteil der Halslänge) und Griff (Index in GUITAR_CHORDS) zum Schlag `beats` */
export const chordIndexAt = (beats: number) => (((Math.floor(beats / CHORD_BEATS) % 4) + 4) % 4) as 0 | 1 | 2 | 3;

/** Fingerbeugung der Greifhand zum Schlag `beats` – beim Griffwechsel gleitend vom vorigen Griff */
export function chordFingersAt(beats: number, beatMs: number): Record<FingerName, number> {
  const i = chordIndexAt(beats);
  const to = GUITAR_CHORDS[i]!;
  const sinceMs = (beats - Math.floor(beats / CHORD_BEATS) * CHORD_BEATS) * beatMs;
  const w = Math.min(1, sinceMs / CHORD_CHANGE_MS);
  const from = GUITAR_CHORDS[(i + 3) % 4]!;
  const out = {} as Record<FingerName, number>;
  for (const f of Object.keys(to) as FingerName[]) out[f] = from[f] + (to[f] - from[f]) * w;
  return out;
}

/**
 * Bass zupfen: Zeige- und Mittelfinger schlagen im Wechsel an, einer je Achtel – der zupfende Finger zieht durch die
 * Saite (gestreckt → gebeugt → zurück), der andere wartet leicht gebeugt; Ring- und kleiner Finger eingerollt, der Daumen
 * ruht auf dem Tonabnehmer
 */
export function pluckFingersAt(beats: number): Record<FingerName, number> {
  const eighth = beats * 2;
  const u = eighth - Math.floor(eighth);
  const pull = 0.15 + 0.65 * Math.sin(Math.PI * u);
  const indexPlucks = ((Math.floor(eighth) % 2) + 2) % 2 === 0;
  return {
    Thumb: 0.3,
    Index: indexPlucks ? pull : PLUCK_WAIT,
    Middle: indexPlucks ? PLUCK_WAIT : pull,
    Ring: 0.8,
    Little: 0.85,
  };
}
/** so weit gebeugt wartet der gerade nicht zupfende Finger */
export const PLUCK_WAIT = 0.35;

/** Stock wirbeln: so viele Umdrehungen, so viele Schläge vor dem Finale-Einsatz beginnt es, so lange hebt die Hand an */
export const TWIRL_TURNS = 2;
export const TWIRL_FROM_BEATS = 3;
export const TWIRL_RAMP_BEATS = 0.5;

/**
 * Zum Finale (Einsatz des letzten Refrains, `climaxes`) wirbelt der Schlagzeuger im Takt davor den rechten Stock durch
 * die Finger: ab drei Schlägen vor dem Einsatz hebt er die Hand, der Stock dreht sich zwei Mal um sie, einen halben
 * Schlag vor dem Einsatz ist er wieder gefangen – zum Einsatz schlägt er normal. `angle` Drehung (Rad), `amount` 0..1
 * wie weit die Hand gehoben ist; sonst null.
 */
export function stickTwirlAt(c: Pick<Choreography, "climaxes" | "beatMs">, t: number): { angle: number; amount: number } | null {
  const finale = (c.climaxes ?? []).find((x) => x.finale);
  if (!finale) return null;
  const b = (t - finale.atMs) / c.beatMs + TWIRL_FROM_BEATS;
  const span = TWIRL_FROM_BEATS - TWIRL_RAMP_BEATS;
  if (b <= 0 || b >= span) return null;
  const amount = Math.min(1, b / TWIRL_RAMP_BEATS, (span - b) / TWIRL_RAMP_BEATS);
  return { angle: (b / span) * TWIRL_TURNS * 2 * Math.PI, amount };
}

/**
 * Stockwurf: so viele Schläge vor dem Ende des Abschiedsgrußes lässt die Hand den Stock los, so viele Schläge fliegt er,
 * so oft überschlägt er sich, so hoch (m über der geraden Linie) steigt er
 */
export const THROW_BEFORE_BEATS = 1;
export const THROW_FLIGHT_BEATS = 3;
export const THROW_SPINS = 3;
export const THROW_APEX = 0.5;
/** Hier fängt ihn die Menge (Welt, m): vordere Reihen, etwas seitlich, in Höhe der gereckten Hände */
export const THROW_TARGET: readonly [number, number, number] = [1.4, 1.9, 6.4];

/**
 * Zum Schlussakkord wirft der Schlagzeuger den rechten Stock ins Publikum: aus den über dem Kopf gekreuzten Stöcken
 * des Abschiedsgrußes (`bandSaluteWindow`), einen Schlag bevor er die Arme senkt. `u` 0..1 Flug, `angle` Überschlag
 * (Rad, gelandet wieder aufrecht); `landed` gefangen, `heldMs` seitdem (dann hält ihn ein Fan hoch, `fanStickAt`).
 * Bis zum Songende, sonst null.
 */
export function stickThrowAt(
  c: Choreography,
  t: number,
  joins: boolean,
): { u: number; angle: number; landed: boolean; heldMs: number } | null {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return null;
  const from = win[1] - THROW_BEFORE_BEATS * c.beatMs;
  if (t < from) return null;
  const flight = THROW_FLIGHT_BEATS * c.beatMs;
  const u = Math.min(1, (t - from) / flight);
  return { u, angle: u * THROW_SPINS * 2 * Math.PI, landed: u >= 1, heldMs: Math.max(0, t - from - flight) };
}

/** Gefangener Stock: so schnell (ms) reckt der Fan ihn hoch, so hoch (m über dem Fangpunkt), so weit schwenkt er (Rad) */
export const FAN_RISE_MS = 300;
export const FAN_LIFT = 0.35;
export const FAN_SWAY = 0.35;

/**
 * Ein Fan in der ersten Reihe reckt den gefangenen Stock in die Luft: hebt ihn in 300 ms über den Kopf (`lift` m über
 * dem Fangpunkt) und schwenkt ihn im Takt hin und her (`sway` Rad um die Blickachse, ein Hin und Her über zwei
 * Schläge), aufrecht wie gefangen
 */
export function fanStickAt(heldMs: number, beatMs: number): { lift: number; sway: number } {
  const held = Math.max(0, heldMs);
  const rise = Math.min(1, held / FAN_RISE_MS);
  const eased = rise * rise * (3 - 2 * rise);
  return { lift: FAN_LIFT * eased, sway: FAN_SWAY * eased * Math.sin((Math.PI * held) / beatMs) };
}

/** Plektrum-Wurf: so viele Schläge nach Beginn des Abschiedsgrußes (Gitarre oben), so lange fliegt es, so oft dreht es sich */
export const PICK_AFTER_BEATS = 1;
export const PICK_FLIGHT_BEATS = 2.5;
export const PICK_SPINS = 4;
export const PICK_APEX = 0.3;
/** Hier fängt es die Menge (Welt, m): vordere Reihen links, vor dem Gitarristen */
export const PICK_TARGET: readonly [number, number, number] = [-0.6, 1.8, 6.2];
/** Der Bassist schnippt seins so viele Schläge später hinterher, rechts der Mitte in die vorderen Reihen */
export const BASS_PICK_LATER_BEATS = 1;
export const BASS_PICK_TARGET: readonly [number, number, number] = [0.8, 1.8, 6.2];

/**
 * Zum Schlussakkord schnippt der Gitarrist sein Plektrum ins Publikum: wenn er die Gitarre zum Abschiedsgruß hochreckt
 * (einen Schlag nach Beginn des Grußes), fliegt es aus der Anschlaghand und dreht sich dabei (`angle`, in seiner Ebene);
 * `u` 0..1 Flug. Der Bassist (`bass`) schnippt seins einen Schlag später hinterher. Gefangen oder außerhalb null (dann
 * ist es nicht zu sehen).
 */
export function pickThrowAt(c: Choreography, t: number, joins: boolean, bass = false): { u: number; angle: number } | null {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return null;
  const after = PICK_AFTER_BEATS + (bass ? BASS_PICK_LATER_BEATS : 0);
  const u = (t - win[0] - after * c.beatMs) / (PICK_FLIGHT_BEATS * c.beatMs);
  if (u < 0 || u >= 1) return null;
  return { u, angle: u * PICK_SPINS * 2 * Math.PI };
}

/** Flugbahn des Stocks: gerade von `from` nach `to`, darüber ein Bogen bis `apex` (m) in der Mitte */
export function stickFlight(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  apex: number,
  u: number,
): [number, number, number] {
  return [
    from[0] + (to[0] - from[0]) * u,
    from[1] + (to[1] - from[1]) * u + 4 * apex * u * (1 - u),
    from[2] + (to[2] - from[2]) * u,
  ];
}

/** Abstoppen: so kurz (Schläge) vor dem Break darf der Crash liegen, damit der Schlagzeuger ihn mit der Hand stoppt */
export const CHOKE_BEATS = 1;
/** Abstoppen: die Hand greift so weit vor dem Schlagpunkt an den Beckenrand (m, zum Publikum hin) */
const CHOKE_GRIP = 0.05;

/** Letzter Crash bis `ms`: gehört (Mikrofon) oder nach dem Raster (Phrasenbeginn, im Refrain alle vier Takte) */
export function lastCrashMs(c: Choreography, ms: number, heard?: HeardDrums | null): number | null {
  if (heard) return heard.crash != null && heard.crash <= ms ? heard.crash : null;
  const p = c.phrases[phraseIndexAt(c, ms)];
  if (!p || p.energy <= 0) return null;
  for (let bar = Math.floor((ms - p.startMs) / c.barMs); bar >= 0; bar--)
    if (bar === 0 || (p.section === "chorus" && bar % 4 === 0)) return p.startMs + bar * c.barMs;
  return null;
}

/**
 * Abgestoppter Crash: setzt höchstens einen Schlag nach einem Crash ein Break ein (`pauseFromMs`), greift der
 * Schlagzeuger das Becken mit der linken Hand – es verstummt sofort, solange der Break dauert.
 */
export function chokeAt(
  c: Choreography,
  t: number,
  heard: HeardDrums | null | undefined,
  pauseFromMs: number | null | undefined,
): boolean {
  if (pauseFromMs == null || t < pauseFromMs) return false;
  const crash = lastCrashMs(c, pauseFromMs, heard);
  return crash !== null && pauseFromMs - crash <= CHOKE_BEATS * c.beatMs;
}

/** Schlussbecken: so viele Schläge holt der Stock aus, so lange schwingt das Becken nach dem Schlag, bevor die Hand greift */
export const FINAL_CRASH_SWING_BEATS = 0.5;
export const FINAL_CRASH_RING_BEATS = 0.75;

/**
 * Letzter Ton: der Schlagzeuger schlägt mit links ein letztes Mal das Crash, lässt es kurz schwingen und stoppt es dann
 * mit der Hand ab – während Gitarre (Vibrato, `guitarVibratoAt`) und Bass (Regler, `bassVolumeAt`) verklingen. `hitAt`
 * Songzeit des Schlags; `lift` 0..1 (Stock über dem Becken, 0 = auf dem Becken); `ring` 0..1 (Becken schwingt und
 * leuchtet); `held` die Hand hält den Rand. Bleibt die Band am Platz: nach dem Abschiedsgruß bis zum Hochreißen
 * (`curtainRaiseAt`); geht sie in die Reihe (`joins`): vor dem Gruß. Sonst null.
 */
export function finalChokeAt(
  c: Choreography,
  t: number,
  joins: boolean,
): { hitAt: number; lift: number; ring: number; held: boolean } | null {
  const span = finalChokeSpan(c, joins);
  if (!span || t >= (c.durationMs ?? 0)) return null;
  const b = c.beatMs;
  const { from, until, hitAt } = span;
  if (t < from || t >= until) return null;
  if (t < hitAt) return { hitAt, lift: (hitAt - t) / (FINAL_CRASH_SWING_BEATS * b), ring: 0, held: false };
  const since = t - hitAt;
  const ringMs = FINAL_CRASH_RING_BEATS * b;
  if (since < ringMs) return { hitAt, lift: 0.6 * Math.min(1, since / (0.25 * b)), ring: Math.exp(-since / ringMs), held: false };
  return { hitAt, lift: 0, ring: 0, held: true };
}

/** Zeitraum des Schlussbeckens (`finalChokeAt`): Ausholen ab `from`, Schlag `hitAt`, Hand am Rand bis `until` */
function finalChokeSpan(c: Choreography, joins: boolean): { from: number; until: number; hitAt: number } | null {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs) return null;
  const b = c.beatMs;
  const from = joins ? win[0] - VIBRATO_BEATS * b : win[1];
  return { from, until: joins ? win[0] : c.durationMs - 0.75 * b, hitAt: from + FINAL_CRASH_SWING_BEATS * b };
}

/** Nicken nach dem Abstoppen: so weit (rad) dreht der Schlagzeuger den Kopf, so tief nickt er, so lange je Musiker (Schläge) */
export const DRUMMER_NOD_TURN = 0.6;
export const DRUMMER_NOD_DIP = 0.3;
export const DRUMMER_NOD_BEATS = 0.75;
/** Gitarrist und Bassist nicken zurück: so viel (Anteil eines Nickens) nach dem Schlagzeuger, so weit über die Schulter (rad) */
export const NOD_BACK_DELAY = 0.35;
export const NOD_BACK_TURN = 0.9;
/** … danach bleibt so viel Zeit (Schläge), bis sie wieder Rücken an Rücken stehen */
const NOD_RETURN_BEATS = 0.6;
/** Zum Abschluss des Zurücknickens: den Hals des Instruments kurz anheben – ab diesem Anteil des Nickens, so lange (Anteil) */
export const NECK_LIFT_FROM = 0.55;
export const NECK_LIFT_LEN = 0.7;
/** … so weit (Anteil des Hochreckens beim Abschiedsgruß) */
export const NECK_LIFT = 0.35;
/** Antwort des Schlagzeugers auf den gehobenen Bass: Stöcke gekreuzt hoch – ab diesem Anteil des Nickens, so lange (Anteil) */
export const STICKS_CROSS_FROM = 2.2;
export const STICKS_CROSS_LEN = 1;
/** … dabei leuchtet das abgestoppte Crash noch einmal so hell auf (Anteil des Leuchtens beim Schlag) */
export const CROSS_CRASH_GLOW = 0.8;

/**
 * Zeitraum des Nickens: ab dem Abstoppen (`start`), Länge eines Nickens (`len`, ms), Ende der Antworten (`done`). Das
 * Nicken des Schlagzeugers und das Zurücknicken müssen samt Rückweg vor das Ende des Beckens passen – sonst gestaucht,
 * ohne Zeit dafür null.
 */
function nodSpan(c: Choreography, joins: boolean): { start: number; len: number; done: number } | null {
  const span = finalChokeSpan(c, joins);
  if (!span) return null;
  const b = c.beatMs;
  const start = span.hitAt + FINAL_CRASH_RING_BEATS * b;
  // der Bassist nickt als Letzter (ab 1 + Verzögerung) und hebt danach noch den Hals seines Basses
  const lastNod = 1 + NOD_BACK_DELAY + NECK_LIFT_FROM + NECK_LIFT_LEN;
  // die gekreuzten Stöcke des Schlagzeugers dürfen in den Rückweg der beiden fallen, müssen aber vor dem Ende passen
  const len = Math.min(
    DRUMMER_NOD_BEATS * b,
    (span.until - start - NOD_RETURN_BEATS * b) / lastNod,
    (span.until - start) / (STICKS_CROSS_FROM + STICKS_CROSS_LEN),
  );
  if (len <= 0) return null;
  return { start, len, done: start + lastNod * len };
}

/** Ein Nicken zur Seite `side` über `k` 0..1: Kopf hin und zurück (`look`), in der Mitte kurz nach unten (`nod`) */
function nodShape(k: number, side: number): { look: number; nod: number } {
  if (k < 0 || k >= 1) return { look: 0, nod: 0 };
  const dip = Math.max(0, Math.min(1, (k - 0.3) / 0.4));
  return { look: side * Math.sin(Math.PI * k), nod: Math.sin(Math.PI * dip) };
}

/**
 * Nach dem Abstoppen des Schlussbeckens (`finalChokeAt`, Hand am Rand) nickt der Schlagzeuger erst dem Gitarristen
 * (links, `look` −1), dann dem Bassisten (rechts, `look` +1) kurz zu: Kopf hin, kleines Nicken (`nod` 0..1), zurück.
 * Passt die Zeit bis zum Ende des Beckens nicht, wird beides gestaucht. Sonst 0.
 */
export function drummerNodAt(c: Choreography, t: number, joins: boolean): { look: number; nod: number } {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return { look: 0, nod: 0 };
  const k = (t - span.start) / span.len;
  return k < 1 ? nodShape(k, -1) : nodShape(k - 1, 1);
}

/**
 * Gitarrist und Bassist nicken dem Schlagzeuger zurück, jeder kurz nach seinem Nicken (`drummerNodAt`): Blick über die
 * Schulter nach hinten zum Schlagzeug (`look`: Gitarrist −1 über die rechte, Bassist +1 über die linke Schulter, als
 * Drehung wie `rotation.y`) und ein kleines Nicken. Sonst 0.
 */
export function nodBackAt(c: Choreography, t: number, joins: boolean, role: "gitarre" | "bass"): { look: number; nod: number } {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return { look: 0, nod: 0 };
  const k = (t - span.start) / span.len - NOD_BACK_DELAY - (role === "bass" ? 1 : 0);
  return nodShape(k, role === "gitarre" ? -1 : 1);
}

/**
 * Zum Abschluss des Zurücknickens (`nodBackAt`) heben Gitarrist und Bassist den Hals ihres Instruments kurz zum
 * Schlagzeuger an: 0..1 (hin und zurück), noch bevor sie wieder Rücken an Rücken stehen. Sonst 0.
 */
export function neckLiftAt(c: Choreography, t: number, joins: boolean, role: "gitarre" | "bass"): number {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return 0;
  const k = (t - span.start) / span.len - NOD_BACK_DELAY - (role === "bass" ? 1 : 0) - NECK_LIFT_FROM;
  const u = k / NECK_LIFT_LEN;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/**
 * Antwort auf den gehobenen Hals des Basses (`neckLiftAt`): der Schlagzeuger hält beide Stöcke kurz über dem Kopf
 * gekreuzt hoch – 0..1 (hin und zurück, wie das Kreuzen beim Abschiedsgruß), auf dem Rückweg legt er sie quer über die
 * Snare (`sticksRestAt`), danach greift die Hand wieder das Becken. Sonst 0.
 */
export function sticksCrossAt(c: Choreography, t: number, joins: boolean): number {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return 0;
  const u = ((t - span.start) / span.len - STICKS_CROSS_FROM) / STICKS_CROSS_LEN;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/** Stöcke ablegen: so lange (Anteil eines Nickens) nach dem Kreuzen kehrt die Hand ohne Stock zurück zum Becken */
export const STICKS_REST_RELEASE = 0.6;
/** … auf dem Rückweg klopft die rechte Hand einmal flach auf die liegenden Stöcke (das Schlussbecken klingt nicht lange
 * genug, um erst ganz zurückzukehren): ab so viel (Anteil eines Nickens) nach dem Kreuzen, so lange, die Hand liegt so
 * hoch (m) über der Kreuzung auf */
export const STICKS_REST_TAP_FROM = 0.12;
export const STICKS_REST_TAP_LEN = 0.36;
export const STICKS_REST_TAP_HEIGHT = 0.05;
/** … unter dem Klaps hüpfen die liegenden Stöcke so hoch (m), ab dem Aufliegen der Hand so lange (Anteil eines Nickens) */
export const STICKS_HOP_HEIGHT = 0.025;
export const STICKS_HOP_LEN = 0.16;
/** … so weit (m) liegen Griff und Spitze von der Snare-Mitte entfernt (quer, zum Schlagzeuger hin bzw. von ihm weg) */
const REST_HALF = 0.125;

/**
 * Nach den gekreuzten Stöcken (`sticksCrossAt`): statt sie wieder zum Spielen zu senken, legt der Schlagzeuger sie in der
 * zweiten Hälfte des Kreuzens gekreuzt quer über die Snare (`lay` 0..1) und nimmt danach die Hände ohne Stöcke zurück
 * (`release` 0..1) – die Stöcke bleiben liegen, solange das Schlussbecken gehalten wird. Auf dem Rückweg klopft die
 * rechte Hand einmal flach auf die Kreuzung (`tap` 0..1, aufgelegt bei 1), die Stöcke hüpfen darunter kurz auf dem Fell
 * (`hop` 0..1). Sonst null.
 */
export function sticksRestAt(
  c: Choreography,
  t: number,
  joins: boolean,
): { lay: number; release: number; tap: number; hop: number } | null {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return null;
  const u = ((t - span.start) / span.len - STICKS_CROSS_FROM) / STICKS_CROSS_LEN;
  if (u <= 0.5) return null;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const after = (u - 1) * STICKS_CROSS_LEN;
  const k = (after - STICKS_REST_TAP_FROM) / STICKS_REST_TAP_LEN;
  const h = (after - STICKS_REST_TAP_FROM - STICKS_REST_TAP_LEN / 2) / STICKS_HOP_LEN;
  return {
    lay: ease((u - 0.5) / 0.5),
    release: ease(after / STICKS_REST_RELEASE),
    tap: k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * k),
    hop: h <= 0 || h >= 1 ? 0 : Math.sin(Math.PI * h),
  };
}

/** Klaps auf die liegenden Stöcke: die Snare-Teppiche rasseln mit – das Fell zittert so schnell (Hz), so weit (m), und
 * klingt in so vielen ms ab */
export const SNARE_RATTLE_HZ = 38;
export const SNARE_RATTLE_DEPTH = 0.004;
export const SNARE_RATTLE_DECAY_MS = 45;

/**
 * Unter dem Klaps der flachen Hand (`sticksRestAt`.tap am stärksten) zittert das Snare-Fell kurz, die Teppiche rasseln:
 * Auslenkung −1..1 (Anteil von SNARE_RATTLE_DEPTH, aus der Songzeit), abklingend; nur solange das Schlussbecken klingt,
 * sonst 0.
 */
export function snareRattleAt(c: Choreography, t: number, joins: boolean): number {
  const at = restTapAt(c, t, joins);
  if (at === null) return 0;
  return Math.exp(-(t - at) / SNARE_RATTLE_DECAY_MS) * Math.sin((2 * Math.PI * SNARE_RATTLE_HZ * (t - at)) / 1000 + Math.PI / 2);
}

/** Songzeit des Klapses auf die liegenden Stöcke (Hand aufgelegt), falls er schon war und das Schlussbecken noch gehalten wird */
function restTapAt(c: Choreography, t: number, joins: boolean): number | null {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return null;
  const at = span.start + (STICKS_CROSS_FROM + STICKS_CROSS_LEN + STICKS_REST_TAP_FROM + STICKS_REST_TAP_LEN / 2) * span.len;
  return t < at ? null : at;
}

/** … und das gehaltene Schlussbecken zittert leise nach: so weit (rad), so schnell (Hz), klingt in so vielen ms ab */
export const CRASH_SHIVER_ANGLE = 0.035;
export const CRASH_SHIVER_HZ = 11;
export const CRASH_SHIVER_DECAY_MS = 110;

/**
 * Klaps auf die liegenden Stöcke (wie `snareRattleAt`): das Crash unter der haltenden Hand zittert leise mit – Auslenkung
 * −1..1 (Anteil von CRASH_SHIVER_ANGLE, aus der Songzeit), langsamer und länger als die Teppiche; sonst 0.
 */
export function crashShiverAt(c: Choreography, t: number, joins: boolean): number {
  const at = restTapAt(c, t, joins);
  if (at === null) return 0;
  return Math.exp(-(t - at) / CRASH_SHIVER_DECAY_MS) * Math.sin((2 * Math.PI * CRASH_SHIVER_HZ * (t - at)) / 1000);
}

/** Snare unter den abgelegten Stöcken: so hell glimmt das Fell auf (Anteil eines Treffers), so schnell (ms) verklingt es */
export const SNARE_REST_GLOW = 0.55;
export const SNARE_REST_DECAY_MS = 220;

/**
 * Sobald die Stöcke ganz auf der Snare liegen (`sticksRestAt`, Ende des Kreuzens), glimmt das Fell kurz auf und
 * verklingt: 0..SNARE_REST_GLOW, nur solange das Schlussbecken gehalten wird; sonst 0.
 */
export function snareRestGlowAt(c: Choreography, t: number, joins: boolean): number {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return 0;
  const at = span.start + (STICKS_CROSS_FROM + STICKS_CROSS_LEN) * span.len;
  return t < at ? 0 : SNARE_REST_GLOW * Math.exp(-(t - at) / SNARE_REST_DECAY_MS);
}

/**
 * Abgelegter Stock der Hand auf Seite `side` (Figur-Raum wie `KIT`: −1 die Hand bei −x, +1 bei +x): Griff (`butt`) am
 * Rand der Snare zum Schlagzeuger hin auf seiner Seite, Spitze (`tip`) schräg gegenüber – beide zusammen ein flaches X
 * auf dem Fell, der Stock der +x-Hand eine Stockdicke höher (er liegt oben)
 */
export function snareRestPose(side: number): { butt: [number, number, number]; tip: [number, number, number] } {
  const s = KIT.snare;
  const y = s.y + s.h / 2 + 0.012 + (side > 0 ? 0.014 : 0);
  return {
    butt: [s.x + side * REST_HALF, y, s.z - REST_HALF],
    tip: [s.x - side * REST_HALF, y, s.z + REST_HALF],
  };
}

/** Tom-Ringe beim Kreuzen der Stöcke: so hell glimmen sie auf (Anteil des Leuchtens beim Treffer) … */
export const CROSS_TOM_GLOW = 0.7;
/** … nacheinander Hängetom 1, Hängetom 2, Standtom – jeder so lange (Anteil des Kreuzens), wie ein kleines Echo des Fills */
export const CROSS_TOM_LEN = 0.5;

/**
 * Tom-Ringe glimmen beim Kreuzen der Stöcke mit: einer nach dem anderen (wie ein Fill über die Toms), gleich verteilt
 * über die Zeit des Kreuzens. Werte 0..CROSS_TOM_GLOW für [Hängetom 1, Hängetom 2, Standtom]; ohne Kreuzen null.
 */
export function crossTomsAt(c: Choreography, t: number, joins: boolean): [number, number, number] {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return [0, 0, 0];
  const u = ((t - span.start) / span.len - STICKS_CROSS_FROM) / STICKS_CROSS_LEN;
  if (u <= 0 || u >= 1) return [0, 0, 0];
  const step = (1 - CROSS_TOM_LEN) / 2;
  const glow = (k: number) => {
    const v = (u - k * step) / CROSS_TOM_LEN;
    return v <= 0 || v >= 1 ? 0 : CROSS_TOM_GLOW * Math.sin(Math.PI * v);
  };
  return [glow(0), glow(1), glow(2)];
}

/** Letzter leiser Puls der Bassdrum, wenn die Stöcke ganz gekreuzt sind: so stark (Anteil eines Schlags), so schnell verklingt er (ms) */
export const FINAL_KICK = 0.45;
export const FINAL_KICK_DECAY_MS = 160;

/**
 * Bassdrum zum Abschluss: im Moment, in dem die Stöcke ganz gekreuzt über dem Kopf sind (Mitte von `sticksCrossAt`),
 * tritt der Schlagzeuger ein letztes Mal leise – Fell glimmt auf, Schlägel geht halb ans Fell, dann verklingt beides.
 * 0..FINAL_KICK, nur solange das Schlussbecken gehalten wird; sonst 0.
 */
export function finalKickAt(c: Choreography, t: number, joins: boolean): number {
  const span = nodSpan(c, joins);
  if (!span || !finalChokeAt(c, t, joins)?.held) return 0;
  const at = span.start + (STICKS_CROSS_FROM + STICKS_CROSS_LEN / 2) * span.len;
  return t < at ? 0 : FINAL_KICK * Math.exp(-(t - at) / FINAL_KICK_DECAY_MS);
}

/** Wirbel: ein Schlag je Hand alle so viele ms (die Hände im Wechsel – zusammen doppelt so dicht) */
export const ROLL_STROKE_MS = 110;
/** Wirbel: so hoch holt die Hand aus (nur aus dem Handgelenk) und so weit liegen die Stöcke auf dem Fell auseinander */
export const ROLL_LIFT = 0.22;
const ROLL_SPREAD = 0.035;

/** Stöcke im Snare-Wirbel, `sinceMs` nach seinem Beginn: links auf den Schlag, rechts eine halbe Periode versetzt */
export function rollSticks(sinceMs: number): Record<Hand, StickState> {
  const [x, y, z] = strikePoint("snare");
  const hand = (offset: number, side: number): StickState => {
    const ph = (((sinceMs / ROLL_STROKE_MS + offset) % 1) + 1) % 1;
    return { at: [x + side * ROLL_SPREAD, y, z], lift: ROLL_LIFT * (0.5 - 0.5 * Math.cos(2 * Math.PI * ph)) };
  };
  return { links: hand(0, -1), rechts: hand(0.5, 1) };
}

/** Wirbel: so schnell klingt das Leuchten nach jedem Stockschlag ab (ms) */
const ROLL_GLOW_DECAY_MS = 22;

/**
 * Leuchten des Snare-Fells im Wirbel (0..1), `sinceMs` nach seinem Beginn: flackert mit jedem Stockschlag (alle
 * halbe `ROLL_STROKE_MS`, die Hände im Wechsel) und fällt dazwischen nie ganz ab – das Fell zittert durchgehend.
 */
export function rollGlow(sinceMs: number): number {
  if (sinceMs < 0) return 0;
  const sinceHit = sinceMs % (ROLL_STROKE_MS / 2);
  return 0.45 + 0.55 * Math.exp(-sinceHit / ROLL_GLOW_DECAY_MS);
}

/** Läuft gerade ein gehörter Snare-Wirbel (und endete noch nicht auf dem Becken)? Dann ms seit seinem Beginn, sonst null */
export function rollSince(heard: HeardDrums | null | undefined, t: number): number | null {
  if (!heard?.snareRoll || !snareRollAt({ snareHeardMs: heard.snare, snareRollMs: heard.snareRoll }, t)) return null;
  // ein Crash nach dem letzten Wirbelschlag beendet ihn sofort (das Fell flackert nicht weiter)
  if (rollCrashSince(heard, t) !== null) return null;
  return t - heard.snareRoll;
}

export { ROLL_CRASH_MS };

/** So lange (ms) bleiben danach beide Hände am Crash, bevor wieder die gehörten Einzelschläge zählen */
export const ROLL_CRASH_HOLD_MS = 600;

/** Endete der Wirbel auf dem Becken (gehörter Crash direkt danach)? Dann ms seit dem Crash, sonst null */
export function rollCrashSince(heard: HeardDrums | null | undefined, t: number): number | null {
  if (!heard) return null;
  const crash = rollEndCrash({ snareRollMs: heard.snareRoll, snareHeardMs: heard.snare, crashHeardMs: heard.crash });
  return crash === null || t < crash || t - crash >= ROLL_CRASH_HOLD_MS ? null : t - crash;
}

function sticksFor(
  c: Choreography,
  t: number,
  anchorMs: number | null,
  heard: HeardDrums | null | undefined,
): Record<Hand, StickState> {
  const n0 = Math.floor(((t - (anchorMs ?? 0)) / c.beatMs) * 4 + 1e-9);
  const out = {} as Record<Hand, StickState>;
  for (const hand of ["links", "rechts"] as const) {
    // mit Mikrofon: der jüngste gehörte Schlag dieser Hand, solange welche zu hören sind
    const last = heard ? heardStroke(c, hand, heard, anchorMs) : null;
    if (last && t >= last.ms && t - last.ms < HEARD_FRESH_BARS * c.barMs) {
      out[hand] = { at: strikePoint(last.piece), lift: heardLift(t - last.ms, c.beatMs) };
      continue;
    }
    let prev: { n: number; piece: KitPiece } | null = null;
    let next: { n: number; piece: KitPiece } | null = null;
    for (let k = 0; k <= SEARCH && !prev; k++) {
      const piece = strokeAt(c, hand, n0 - k, anchorMs);
      if (piece) prev = { n: n0 - k, piece };
    }
    for (let k = 1; k <= SEARCH && !next; k++) {
      const piece = strokeAt(c, hand, n0 + k, anchorMs);
      if (piece) next = { n: n0 + k, piece };
    }
    const rest: KitPiece = hand === "rechts" ? "ride" : "snare";
    const a = strikePoint(prev?.piece ?? next?.piece ?? rest);
    const b = strikePoint(next?.piece ?? prev?.piece ?? rest);
    const sixteenth = c.beatMs / 4;
    const tPrev = prev ? (anchorMs ?? 0) + prev.n * sixteenth : null;
    const tNext = next ? (anchorMs ?? 0) + next.n * sixteenth : null;
    if (tPrev === null || tNext === null) {
      out[hand] = { at: tPrev === null ? b : a, lift: 0.5 };
      continue;
    }
    const u = Math.min(1, Math.max(0, (t - tPrev) / (tNext - tPrev)));
    // längere Pause → höher ausholen (Achtel klein, eine halbe Note voll)
    const amp = Math.min(1, 0.35 + (next!.n - prev!.n) / 10);
    const w = smooth(Math.min(1, u * 1.4));
    out[hand] = {
      at: [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w],
      lift: amp * Math.pow(Math.sin(Math.PI * u), 0.8),
    };
  }
  return out;
}

/** Bassdrum-Schlag nach dem Raster auf Schlag n (gezählt ab dem Anker): 1 und 3, laute Teile auf jedem Schlag */
function kickOnBeat(c: Choreography, n: number, anchorMs: number | null): boolean {
  const p = c.phrases[phraseIndexAt(c, (anchorMs ?? 0) + n * c.beatMs + 1)];
  if (!p || p.energy <= 0) return false;
  return p.energy >= 2 || (((n % 4) + 4) % 4) % 2 === 0;
}

/** Hi-Hat-Pedal: Lage des Trittbretts unter dem linken Fuß (Raum des Schlagzeugers) */
export const HAT_PEDAL = { x: 0.2, z: 0.36 } as const;

/**
 * Hi-Hat-Fuß zur Songzeit t: 1 = Pedal getreten (Hi-Hat geschlossen), 0 = Fuß oben (offen). Ohne Mikrofon hält der
 * Fuß das Pedal unten und „chickt“ auf 2 und 4: eine Achtel vorher hoch, im Schlagmoment wieder unten (nur in Teilen
 * mit Schlagzeug). Mit Mikrofon (`heardOpen`: letzte gehörte offene Hi-Hat) ist der Fuß oben, solange sie offen klingt.
 */
export function hihatPedal(c: Choreography, t: number, anchorMs: number | null = null, heardOpen?: number | null): number {
  if (heardOpen !== undefined) return heardOpen === null || t < heardOpen ? 1 : 1 - pulse(t - heardOpen, 400);
  const { phrase } = grid(c, t, anchorMs);
  if (!phrase || phrase.energy < 1) return 1;
  const beats = (t - (anchorMs ?? 0)) / c.beatMs;
  // nächster Schlag 2 bzw. 4 (ungerade Zählzeit ab der Eins) und wie weit davor
  const n = Math.ceil(beats - 1e-9);
  const next = ((n % 2) + 2) % 2 === 1 ? n : n + 1;
  const before = (next - beats) * 2; // in Achteln
  return before >= 1 ? 1 : before <= 0 ? 1 : 1 - Math.sin(Math.PI * (1 - before));
}

/** Rückschwung des Schlägels nach dem Treffer (ms) und längste Ausholzeit vor dem nächsten */
const PEDAL_BACK_MS = 90;
const PEDAL_LEAD_MS = 140;

/**
 * Bassdrum-Pedal zur Songzeit t: 0 = Schlägel in Ruhe (Fuß oben), 1 = Schlägel am Fell (Fuß getreten). Ohne Mikrofon
 * nach dem Raster wie `drumHits` – kurz vor dem Schlag tritt der Fuß beschleunigt durch, im Schlagmoment liegt der
 * Schlägel am Fell, danach federt er zurück. Mit Mikrofon (`heardMs`: letzter gehörter Bassdrum-Schlag) nur der
 * Rückschwung, denn der nächste Schlag ist nicht vorherzusehen.
 */
export function kickPedal(c: Choreography, t: number, anchorMs: number | null = null, heardMs?: number | null): number {
  if (heardMs !== undefined) return heardMs === null || t < heardMs ? 0 : Math.exp(-(t - heardMs) / PEDAL_BACK_MS);
  const base = anchorMs ?? 0;
  const n0 = Math.floor((t - base) / c.beatMs + 1e-9);
  let prev: number | null = null;
  let next: number | null = null;
  for (let k = 0; k <= 8 && prev === null; k++) if (kickOnBeat(c, n0 - k, anchorMs)) prev = n0 - k;
  for (let k = 1; k <= 8 && next === null; k++) if (kickOnBeat(c, n0 + k, anchorMs)) next = n0 + k;
  const back = prev === null ? 0 : Math.exp(-(t - (base + prev * c.beatMs)) / PEDAL_BACK_MS);
  if (next === null) return back;
  const tNext = base + next * c.beatMs;
  const lead = Math.min(PEDAL_LEAD_MS, c.beatMs / 2);
  const u = Math.max(0, 1 - (tNext - t) / lead);
  return Math.max(back, u * u);
}

/**
 * Bassdrum-Pedal im Kit-Raum: Drehpunkt des Schlägels vor dem rechten Fuß des Schlagzeugers (die Figur schaut nach
 * +z, ihr rechter Fuß liegt bei −x), Schlägellänge und Neigung um die x-Achse in Ruhe und am Fell (rad).
 */
export const PEDAL = { x: -0.09, y: 0.06, z: 0.36, len: 0.26, rest: -0.45, hit: 0.3 } as const;
/** Neigung des Schlägels für einen Pedalwert 0..1 */
export const pedalAngle = (p: number) => PEDAL.rest + (PEDAL.hit - PEDAL.rest) * p;

/** Glitzer des Keyboarders: so viele Flitter, so viele Schläge nach Beginn des Abschiedsgrußes geworfen */
export const GLITTER_COUNT = 48;
export const GLITTER_AFTER_BEATS = 1;
/** Bremsweg (s) der Luft: so schnell verliert ein Flitter seinen Schwung; danach sinkt er so schnell (m/s) */
export const GLITTER_DRAG_S = 0.35;
export const GLITTER_FALL = 0.45;

/**
 * Zum Schlussakkord wirft der Keyboarder eine Handvoll Glitzer in die Luft: einen Schlag nach Beginn des
 * Abschiedsgrußes (`bandSaluteWindow`; die Hand ist dann über dem Kopf, `glitterHandAt`). ms seit dem Wurf, bis zum
 * Songende; sonst null.
 */
export function glitterThrowAt(c: Choreography, t: number, joins: boolean): number | null {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return null;
  const since = t - win[0] - GLITTER_AFTER_BEATS * c.beatMs;
  return since < 0 ? null : since;
}

/**
 * Wurfhand des Keyboarders (0..1 = wie weit über dem Kopf): holt im ersten Schlag des Grußes aus, ist zum Wurf oben
 * und sinkt im nächsten Schlag zurück auf die Tasten
 */
export function glitterHandAt(c: Choreography, t: number, joins: boolean): number {
  const win = bandSaluteWindow(c, joins);
  if (!win) return 0;
  const at = win[0] + GLITTER_AFTER_BEATS * c.beatMs;
  const u = t < at ? (t - win[0]) / (at - win[0]) : 1 - (t - at) / c.beatMs;
  if (u <= 0) return 0;
  const k = Math.min(1, u);
  return k * k * (3 - 2 * k);
}

/** fester Zufall je Flitter (0..1) */
const glitterRand = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Ein Flitter `i` `sinceMs` nach dem Wurf, relativ zur Wurfhand (m, Welt): fliegt nach oben, zur Seite und etwas zum
 * Publikum auseinander, wird von der Luft gebremst und sinkt dann langsam (taumelnd) zu Boden. `sparkle` 0..1 =
 * wie hell er gerade glitzert (dreht sich: blitzt kurz auf).
 */
export function glitterFlake(i: number, sinceMs: number): { x: number; y: number; z: number; sparkle: number } {
  const s = Math.max(0, sinceMs) / 1000;
  const a = (glitterRand(i, 1) - 0.5) * 1.8; // seitlicher Winkel (rad) um die Senkrechte
  const speed = 1.6 + 1.0 * glitterRand(i, 2);
  const vx = Math.sin(a) * speed * 0.7;
  const vy = Math.cos(a) * speed;
  const vz = (0.2 + 0.6 * glitterRand(i, 3)) * speed * 0.5;
  const coast = GLITTER_DRAG_S * (1 - Math.exp(-s / GLITTER_DRAG_S));
  const fall = GLITTER_FALL * (0.7 + 0.6 * glitterRand(i, 4)) * Math.max(0, s - GLITTER_DRAG_S);
  const wobble = 0.08 * Math.sin(s * (3 + 3 * glitterRand(i, 5)) + 6.3 * glitterRand(i, 6));
  const spin = Math.sin(s * (9 + 8 * glitterRand(i, 7)) + 6.3 * glitterRand(i, 8));
  return { x: vx * coast + wobble, y: vy * coast - fall, z: vz * coast, sparkle: 0.35 + 0.65 * spin * spin };
}

/** DJ zum Schlussakkord: so viele Schläge des Abschiedsgrußes beide Arme oben, so weit (rad) dreht er den Regler zu */
export const DJ_ARMS_BEATS = 2;
export const DJ_KNOB_TURN = 2.4;
/** Lage des Reglers (m, vom DJ aus: rechts vor ihm auf dem Mischpult, über dem Podest) */
export const DJ_KNOB: readonly [number, number, number] = [0.08, 1.12, 0.56];

/**
 * DJ zum Schlussakkord (im Abschiedsgruß der Band, `bandSaluteWindow`): reißt beide Arme hoch (in einem halben Schlag,
 * `arms` 0..1), legt nach zwei Schlägen die rechte Hand an den Regler am Mischpult (`reach` 0..1) und dreht ihn bis
 * zum Ende des Grußes zu (`turn` 0..1, weich) – der letzte Ton klingt aus, die Front des Pults verlischt. Der Regler
 * bleibt bis zum Songende zu. Außerhalb: alles 0.
 */
export function djFinaleAt(c: Choreography, t: number, joins: boolean): { arms: number; reach: number; turn: number } {
  const none = { arms: 0, reach: 0, turn: 0 };
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t <= win[0] || t >= c.durationMs) return none;
  const [from, to] = win;
  const b = c.beatMs;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const down = from + DJ_ARMS_BEATS * b;
  const arms = t < down ? ease((t - from) / (0.5 * b)) : 1 - ease((t - down) / (0.5 * b));
  const reach = t < to ? ease((t - down) / (0.5 * b)) : 1 - ease((t - to) / (0.5 * b));
  const turn = ease((t - down - 0.5 * b) / (to - down - 0.5 * b));
  return { arms, reach, turn };
}

/**
 * DJ setzt zum Schluss die Kopfhörer ab (in den zwei Schlägen vor dem Abschiedsgruß, `bandSaluteWindow`): beide Hände
 * an die Ohrmuscheln (`hands` 0..1), heben sie vom Kopf und legen sie um den Hals (`lift` 0 = auf dem Kopf, 1 = um den
 * Hals), Hände zurück. Bis zum Songende bleiben sie um den Hals; sonst beides 0.
 */
export function djPhonesAt(c: Choreography, t: number, joins: boolean): { hands: number; lift: number } {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return { hands: 0, lift: 0 };
  const b = c.beatMs;
  const start = win[0] - 2 * b;
  if (t <= start) return { hands: 0, lift: 0 };
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const hands = t < win[0] - 0.5 * b ? ease((t - start) / (0.5 * b)) : 1 - ease((t - (win[0] - 0.5 * b)) / (0.5 * b));
  return { hands, lift: ease((t - start - 0.5 * b) / b) };
}

/**
 * Weg der Kopfhörer vom Kopf zum Hals, in Kopfradien (`lift` 0..1): erst ein Stück hoch (vom Kopf heben), dann hinunter
 * und etwas nach vorn; der Bügel kippt dabei nach hinten (`tilt` rad), damit er um den Nacken liegt
 */
export function phonesPath(lift: number): { up: number; forward: number; tilt: number } {
  const u = Math.max(0, Math.min(1, lift));
  return { up: 0.6 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 1.0 * u * u, forward: 0.5 * u, tilt: (Math.PI / 2) * u };
}

/** Deckel des Keyboards: so weit (rad) steht er offen nach hinten (aufrecht, leicht zurückgelehnt), so lang ist er (m) */
export const LID_OPEN = -1.75;
export const LID_LENGTH = 0.36;
/** Scharnier des Deckels (Keyboard-Raum, m; das Keyboard steht 0,45 m vor dem Musiker): knapp über den Tasten, hinten */
export const LID_HINGE_Y = 0.962;
export const LID_HINGE_Z = 0.175;
/** Keyboard vor dem Musiker (m) */
export const KEYBOARD_AHEAD = 0.45;

/** Vordere Kante des Deckels (Avatar-Raum des Keyboarders, ohne x): dort greift die Hand beim Zuklappen */
export function lidEdge(close: number): { y: number; z: number } {
  const a = -lidAngle(close);
  return {
    y: LID_HINGE_Y + LID_LENGTH * Math.sin(a),
    z: KEYBOARD_AHEAD + LID_HINGE_Z - LID_LENGTH * Math.cos(a),
  };
}

/**
 * Keyboarder zum Schluss (nach dem Glitzer im Abschiedsgruß, `bandSaluteWindow`): greift mit der rechten Hand an die
 * Kante des offenen Deckels (`pull` 0..1), klappt ihn im dritten Schlag über die Tasten (`close` 0 = offen, 1 = zu) und
 * legt dann beide Hände flach darauf (`rest` 0..1). Deckel und Hände bleiben so bis zum Songende; sonst alles 0.
 */
export function keyboardLidAt(c: Choreography, t: number, joins: boolean): { close: number; pull: number; rest: number } {
  const none = { close: 0, pull: 0, rest: 0 };
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return none;
  const b = c.beatMs;
  const from = win[0] + 2 * b;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const rest = ease((t - from - b) / (0.3 * b));
  const pull = Math.min(ease((t - from + 0.3 * b) / (0.3 * b)), 1 - rest);
  return { close: ease((t - from) / b), pull, rest };
}

/** Tippen auf den Deckel: so hoch (m) hebt der Finger ab, so lange (Schläge) blitzt die Leuchtkante nach */
export const LID_TAP_LIFT = 0.08;
export const LID_TAP_FLASH_BEATS = 0.4;

/**
 * Wann der Keyboarder auf den geschlossenen Deckel tippt (Songzeit): zum letzten Ton (einen halben Schlag vor Songende) –
 * geht die Band in die Reihe (`joins`), kurz bevor er losgeht (Ende des Abschiedsgrußes, `bandSaluteWindow`)
 */
export function keyboardTapMs(c: Choreography, joins: boolean): number | null {
  if (!c.durationMs) return null;
  const win = joins ? bandSaluteWindow(c, true) : null;
  return win ? win[1] - 0.25 * c.beatMs : c.durationMs - 0.5 * c.beatMs;
}

/**
 * Der Keyboarder tippt mit einem Finger der rechten Hand auf den geschlossenen Deckel (`keyboardTapMs`): `lift` 0..1
 * (hebt im halben Schlag davor ab und kommt genau zum Tipp auf), danach blitzt die Leuchtkante auf (`flash` 1 → 0).
 * Nur wenn der Deckel dann zu ist (`keyboardLidAt`); sonst beides 0.
 */
export function keyboardTapAt(c: Choreography, t: number, joins: boolean): { lift: number; flash: number } {
  const none = { lift: 0, flash: 0 };
  const at = keyboardTapMs(c, joins);
  if (at === null || !c.durationMs || t >= c.durationMs || keyboardLidAt(c, t, joins).close < 1) return none;
  const b = c.beatMs;
  if (t < at) {
    const u = (t - (at - 0.5 * b)) / (0.5 * b);
    return u <= 0 ? none : { lift: Math.sin(Math.PI * u), flash: 0 };
  }
  return { lift: 0, flash: Math.max(0, 1 - (t - at) / (LID_TAP_FLASH_BEATS * b)) };
}

/** Deckelwinkel (rad um die Scharnierachse hinten am Keyboard): offen `LID_OPEN`, zu 0 */
export const lidAngle = (close: number) => LID_OPEN * (1 - close);

/** Lautstärkeregler am Bass (Korpus-Raum, m): unten an der Kante zum Spieler; so weit (rad) dreht er ihn zu */
export const BASS_KNOB: readonly [number, number, number] = [0.11, -0.16, 0.04];
export const BASS_KNOB_TURN = 2.6;

/**
 * Bassist zum Schluss: greift mit der Anschlaghand an den Lautstärkeregler (`reach` 0..1), dreht ihn langsam auf null
 * (`turn` 0..1, die Saiten hören auf zu leuchten und zu schwingen) und nimmt die Hand wieder an die Saiten. Bleibt die
 * Band am Platz: nach dem Abschiedsgruß, bevor sie zum letzten Schlag die Instrumente hebt (`curtainRaiseAt`); geht sie
 * in die Reihe (`joins`): direkt vor dem Gruß. Danach bleibt der Regler zu bis zum Songende.
 */
export function bassVolumeAt(c: Choreography, t: number, joins: boolean): { reach: number; turn: number } {
  const none = { reach: 0, turn: 0 };
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return none;
  const b = c.beatMs;
  const until = joins ? win[0] : c.durationMs - 0.75 * b;
  const from = until - 2.5 * b;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  return {
    reach: Math.min(ease((t - from) / (0.4 * b)), 1 - ease((t - until + 0.3 * b) / (0.3 * b))),
    turn: ease((t - from - 0.4 * b) / (until - from - 0.7 * b)),
  };
}

/** Vibrato des Gitarristen zum Schluss: so schnell (Hz) bebt die Greifhand, so viele Schläge klingt die Saite höchstens */
export const VIBRATO_HZ = 6;
export const VIBRATO_BEATS = 3.25;
/** so weit (m) wandert die Greifhand quer zur Saite, so weit (rad) bebt die Gitarre mit */
export const VIBRATO_BEND = 0.018;
export const VIBRATO_SHAKE = 0.045;

/**
 * Gitarrist zum Schluss: lässt die letzte Saite mit einem langen Vibrato ausklingen. `hold` 0..1 (Greifhand am Hals,
 * Saite leuchtet), `wobble` −1..1 (Beben im Vibrato-Takt, wird zum Ende hin schwächer), `ring` 0..1 (Leuchten der
 * Saite, verklingt). Bleibt die Band am Platz: nach dem Abschiedsgruß, bis sie zum letzten Schlag die Instrumente hebt
 * (`curtainRaiseAt`); geht sie in die Reihe (`joins`): direkt vor dem Gruß. Nur aus der Songzeit (keine Zufallszahlen).
 */
export function guitarVibratoAt(c: Choreography, t: number, joins: boolean): { hold: number; wobble: number; ring: number } {
  const none = { hold: 0, wobble: 0, ring: 0 };
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return none;
  const b = c.beatMs;
  const until = joins ? win[0] : c.durationMs - 0.75 * b;
  const from = Math.max(joins ? -Infinity : win[1], until - VIBRATO_BEATS * b);
  if (t <= from || t >= until) return none;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const hold = Math.min(ease((t - from) / (0.3 * b)), ease((until - t) / (0.3 * b)));
  const k = (t - from) / (until - from);
  const ring = hold * (1 - 0.6 * k);
  return { hold, wobble: ring * Math.sin(2 * Math.PI * VIBRATO_HZ * ((t - from) / 1000)), ring };
}

/**
 * Gitarrist und Bassist Rücken an Rücken: Treffpunkt auf der Bühne (x, z in m; vor dem Schlagzeug, an der Podestkante),
 * halber Abstand ihrer Mitten (m), so weit (rad) drehen sie sich vom Publikum weg zur Seite, so weit (rad) lehnen sie
 * sich zurück an den anderen, so viele Schläge brauchen sie für den Weg
 */
export const BACK_TO_BACK_AT: readonly [number, number] = [0.35, -1.55];
export const BACK_TO_BACK_GAP = 0.3;
export const BACK_TO_BACK_TURN = 1.15;
export const BACK_TO_BACK_LEAN = 0.12;
export const BACK_TO_BACK_WALK_BEATS = 2;

/**
 * Zum letzten Ton gehen Gitarrist und Bassist aufeinander zu und stellen sich Rücken an Rücken (0..1: 0 am eigenen Platz,
 * 1 am Treffpunkt). Bleibt die Band am Platz: nach dem Abschiedsgruß bis zum Songende – dort klingt die Gitarre im
 * Vibrato aus und der Bassist dreht den Regler zu (`guitarVibratoAt`, `bassVolumeAt`); geht sie in die Reihe (`joins`):
 * vor dem Gruß, rechtzeitig zurück am Platz. Nur aus der Songzeit.
 */
export function backToBackAt(c: Choreography, t: number, joins: boolean): number {
  const win = bandSaluteWindow(c, joins);
  if (!win || !c.durationMs || t >= c.durationMs) return 0;
  const walk = BACK_TO_BACK_WALK_BEATS * c.beatMs;
  const to = joins ? win[0] : c.durationMs;
  const from = joins ? to - 3 * walk : win[1];
  if (t <= from || t >= to) return 0;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  return Math.min(ease((t - from) / walk), joins ? ease((to - t) / walk) : 1);
}

/** Schlussbecken: so weit (m) treten Gitarrist (nach links) und Bassist (nach rechts, am Schlagzeuger vorbei) zur Seite */
export const BACK_TO_BACK_ASIDE: Readonly<Record<"gitarre" | "bass", number>> = { gitarre: -0.3, bass: 0.55 };

/**
 * Zum Schlussbecken (`finalChokeAt`) treten Gitarrist und Bassist einen halben Schritt auseinander, damit man den
 * Schlagzeuger dahinter sieht (0..1): beim Ausholen zur Seite, bis das Becken abgestoppt ist und sie dem Schlagzeuger
 * zurückgenickt haben (`nodBackAt`), dann wieder Rücken an Rücken. Sonst 0.
 */
export function backToBackAsideAt(c: Choreography, t: number, joins: boolean): number {
  const fin = finalChokeAt(c, t, joins);
  if (!fin) return 0;
  const b = c.beatMs;
  const ease = (x: number) => {
    const k = Math.max(0, Math.min(1, x));
    return k * k * (3 - 2 * k);
  };
  const out = fin.hitAt - FINAL_CRASH_SWING_BEATS * b;
  // zurück erst, wenn sie dem Schlagzeuger zurückgenickt haben (`nodBackAt`)
  const back = nodSpan(c, joins)?.done ?? fin.hitAt + FINAL_CRASH_RING_BEATS * b;
  return Math.min(ease((t - out) / (0.4 * b)), 1 - ease((t - back) / (0.5 * b)));
}

/**
 * Platz und Drehung am Treffpunkt: der Gitarrist (links) steht links davon und schaut nach links, der Bassist rechts
 * und schaut nach rechts – die Rücken zueinander, beide noch halb zum Publikum. `turn` wie `rotation.y` (0 = Publikum).
 */
export function backToBackSpot(role: "gitarre" | "bass"): { x: number; z: number; turn: number } {
  const side = role === "gitarre" ? -1 : 1;
  return { x: BACK_TO_BACK_AT[0] + side * BACK_TO_BACK_GAP, z: BACK_TO_BACK_AT[1], turn: side * BACK_TO_BACK_TURN };
}

/**
 * Gemeinsames Mikrofon von Gitarrist und Bassist: Ständer (x, z in m; vorn auf dem Podest, vor dem Schlagzeug), so
 * hoch der Korb (m über dem Podest), so weit (m) stehen beide links und rechts davon, so weit (rad) drehen sie sich zu
 * ihm hin, so weit (rad) beugen sie sich hinein, so viele Schläge brauchen sie für den Weg
 */
export const SHARED_MIC_AT: readonly [number, number] = [0.35, -1.42];
export const SHARED_MIC_HEIGHT = 1.5;
export const SHARED_MIC_GAP = 0.42;
export const SHARED_MIC_TURN = 0.75;
export const SHARED_MIC_LEAN = 0.14;
export const SHARED_MIC_WALK_BEATS = 2;

/**
 * Im Refrain treten Gitarrist und Bassist zusammen ans gemeinsame Mikrofon und singen mit (0..1: 0 am eigenen Platz,
 * 1 am Mikrofon): ab dem Beginn jedes Refrains, zurück zum Ende – nicht im Finale (dort kommen sie an die Podestkante,
 * `bandForwardAt`) und nicht in einem Refrain mit Solo. Zu kurze Refrains (unter zwei Takten am Mikrofon) lassen sie aus.
 */
export function sharedMicAt(c: Choreography, t: number): number {
  const fin = finaleBlock(c);
  const walk = SHARED_MIC_WALK_BEATS * c.beatMs;
  for (const b of blocksOf(c)) {
    if (t < b.startMs || t >= b.endMs) continue;
    if (b.section !== "chorus" || b.solo || (fin && fin.startMs === b.startMs)) return 0;
    if (b.endMs - b.startMs - 2 * walk < 2 * c.barMs) return 0;
    const ease = (x: number) => {
      const k = Math.max(0, Math.min(1, x));
      return k * k * (3 - 2 * k);
    };
    return Math.min(ease((t - b.startMs) / walk), ease((b.endMs - t) / walk));
  }
  return 0;
}

/** Hälse aneinander am Mikrofon: so weit heben beide den Hals (Anteil des Hochreckens), so lange (Schläge) */
export const NECK_BUMP = 0.45;
export const NECK_BUMP_BEATS = 1;

/**
 * Am gemeinsamen Mikrofon (`sharedMicAt`) stoßen Gitarrist und Bassist im Höhepunkt des Refrains kurz die Hälse ihrer
 * Instrumente aneinander – sie stehen einander zugewandt, beide heben den Hals (0..1, hin und zurück). Höhepunkt: der
 * erste geplante Höhepunkt (`climaxes`) in der Zeit am Mikrofon, sonst der Taktanfang in der Mitte des Refrains. Sonst 0.
 */
export function neckBumpAt(c: Choreography, t: number): number {
  if (sharedMicAt(c, t) < 0.999) return 0;
  const at = neckBumpStart(c, t);
  if (at === null) return 0;
  const u = (t - at) / (NECK_BUMP_BEATS * c.beatMs);
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/** Beginn des Hälse-Stoßes im Refrain um t (ms; `neckBumpAt`), null außerhalb eines Blocks */
function neckBumpStart(c: Choreography, t: number): number | null {
  const b = blocksOf(c).find((x) => t >= x.startMs && t < x.endMs);
  if (!b) return null;
  const walk = SHARED_MIC_WALK_BEATS * c.beatMs;
  const len = NECK_BUMP_BEATS * c.beatMs;
  const from = b.startMs + walk;
  const to = b.endMs - walk - len;
  const peak = c.climaxes?.find((k) => k.atMs >= from && k.atMs <= to)?.atMs;
  const mid = from + Math.round((b.endMs - b.startMs) / 2 / c.barMs) * c.barMs - walk;
  return peak ?? Math.min(Math.max(mid, from), to);
}

/** Nach dem Hälse-Stoß grinsen sich Gitarrist und Bassist an: so weit (rad) dreht sich der Kopf zum anderen, so weit
 * (rad) legt er ihn schief, so viele Schläge ab dem Ende des Stoßes */
export const NECK_GRIN_TURN = 0.45;
export const NECK_GRIN_TILT = 0.15;
export const NECK_GRIN_BEATS = 1.5;

/**
 * Gleich nach dem Hälse-Stoß (`neckBumpAt`) schauen sich Gitarrist und Bassist grinsend an: 0..1 (hin und zurück); nur,
 * solange sie am gemeinsamen Mikrofon stehen, sonst 0. Der Gitarrist dreht den Kopf weiter zum Bassisten (+, wie
 * `rotation.y`, der steht bei +x), der Bassist zu ihm zurück (−; `sharedMicSpot`).
 */
export function neckGrinAt(c: Choreography, t: number): number {
  if (sharedMicAt(c, t) < 0.999) return 0;
  const at = neckBumpStart(c, t);
  if (at === null || neckBumpAt(c, at + (NECK_BUMP_BEATS * c.beatMs) / 2) < 0.999) return 0;
  const u = (t - at - NECK_BUMP_BEATS * c.beatMs) / (NECK_GRIN_BEATS * c.beatMs);
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
}

/** Nach dem Grinsen spielen Gitarrist und Bassist einen Takt im Gleichschlag: so viele Takte, so weit (m) holt die
 * Anschlaghand dann aus (sonst 0,05) und hebt sich dabei so weit nach vorn, in diesem Anteil blenden sie ein und aus */
export const SYNC_STRUM_BARS = 1;
export const SYNC_STRUM_SWING = 0.12;
export const SYNC_STRUM_LIFT = 0.05;
export const SYNC_STRUM_EDGE = 0.15;

/** Beginn des Gleichschlags zum Hälse-Stoß vor `t` (nur am gemeinsamen Mikrofon und nach echter Berührung); sonst null */
function syncStrumFrom(c: Choreography, t: number): number | null {
  if (sharedMicAt(c, t) < 0.999) return null;
  const at = neckBumpStart(c, t);
  if (at === null || neckBumpAt(c, at + (NECK_BUMP_BEATS * c.beatMs) / 2) < 0.999) return null;
  return at + (NECK_BUMP_BEATS + NECK_GRIN_BEATS) * c.beatMs;
}

/** Zum letzten Abschlag des Gleichschlags springen beide hoch: Luftzeit (Schläge) und Höhe (m) */
export const SYNC_JUMP_BEATS = 0.6;
export const SYNC_JUMP_HEIGHT = 0.22;

/**
 * Sprung zum letzten Abschlag (`syncStrumAt`): Absprung auf dem letzten Schlag des Takts, Landung nach SYNC_JUMP_BEATS –
 * Höhe in m (Parabel), für beide gleich; sonst 0.
 */
export function syncJumpAt(c: Choreography, t: number): number {
  const from = syncStrumFrom(c, t);
  if (from === null) return 0;
  const u = (t - (from + SYNC_STRUM_BARS * c.barMs - c.beatMs)) / (SYNC_JUMP_BEATS * c.beatMs);
  return u > 0 && u < 1 ? 4 * SYNC_JUMP_HEIGHT * u * (1 - u) : 0;
}

/** Landung nach dem Sprung: beide stampfen auf (so tief in die Knie, m), das Podest bebt (Ausschlag m, Frequenz Hz) */
export const SYNC_STOMP_MS = 400;
export const SYNC_STOMP_DIP = 0.06;
export const SYNC_QUAKE = 0.02;
export const SYNC_QUAKE_HZ = 14;

/** Aufstampfen nach dem Sprung (`syncJumpAt`): 0..1, bei der Landung voll, klingt über SYNC_STOMP_MS ab; sonst 0 */
export function syncStompAt(c: Choreography, t: number): number {
  const since = syncLandSince(c, t);
  return since === null ? 0 : (1 - since / SYNC_STOMP_MS) ** 2;
}

/** … das Podest bebt dabei kurz: Versatz nach oben/unten (m), zittert mit SYNC_QUAKE_HZ und klingt ab; sonst 0 */
export function syncQuakeAt(c: Choreography, t: number): number {
  const since = syncLandSince(c, t);
  if (since === null) return 0;
  return SYNC_QUAKE * (1 - since / SYNC_STOMP_MS) ** 2 * Math.sin((2 * Math.PI * SYNC_QUAKE_HZ * since) / 1000);
}

/** … die Becken des Schlagzeugs hüpfen dabei mit: so hoch (m), wie oft (Hüpfer in SYNC_STOMP_MS), Kippen dabei (rad) */
export const CYMBAL_HOP = 0.025;
export const CYMBAL_HOPS = 3;
export const CYMBAL_HOP_TILT = 0.08;

/**
 * Becken beim Aufstampfen (`syncStompAt`): Höhe über der Ruhelage (m, nie darunter – sie springen vom Ständer ab und
 * fallen zurück), jedes Becken (`i`) etwas versetzt, klingt ab; sonst 0.
 */
export function cymbalHopAt(c: Choreography, t: number, i: number): number {
  const since = syncLandSince(c, t - 25 * i);
  if (since === null) return 0;
  const u = since / SYNC_STOMP_MS;
  return CYMBAL_HOP * (1 - u) ** 2 * Math.abs(Math.sin(Math.PI * CYMBAL_HOPS * u));
}

/** … danach hält der Schlagzeuger das Crash-Becken so viele Schläge mit der Hand fest */
export const CRASH_GRAB_BEATS = 1;

/** Hält der Schlagzeuger gerade das Crash-Becken fest (direkt nach dem Hüpfen der Becken, `cymbalHopAt`)? */
export function crashGrabAt(c: Choreography, t: number): boolean {
  const since = syncLandSince(c, t, SYNC_STOMP_MS + CRASH_GRAB_BEATS * c.beatMs);
  return since !== null && since >= SYNC_STOMP_MS;
}

/** … und schüttelt die Hand danach aus: so viele Schläge, so schnell (Hz), so weit hin und her (m), Lage neben dem Crash (m) */
export const HAND_SHAKE_BEATS = 1;
export const HAND_SHAKE_HZ = 9;
export const HAND_SHAKE_AMP = 0.05;
export const HAND_SHAKE_OUT: readonly [number, number, number] = [0.12, -0.25, -0.2];

/** Ausschütteln nach dem Festhalten (`crashGrabAt`): Auslenkung −1..1 (schnell hin und her, klingt ab); sonst null */
export function crashShakeAt(c: Choreography, t: number): number | null {
  const from = SYNC_STOMP_MS + CRASH_GRAB_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + HAND_SHAKE_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (HAND_SHAKE_BEATS * c.beatMs);
  return (1 - u) * Math.sin((2 * Math.PI * HAND_SHAKE_HZ * (since - from)) / 1000);
}

/** … und verzieht dabei kurz das Gesicht: so weit kneift er die Augen höchstens zu, nach diesem Anteil des Ausschüttelns */
export const HAND_SHAKE_GRIMACE = 0.7;
export const HAND_SHAKE_GRIMACE_RISE = 0.15;

/** Verzogenes Gesicht beim Ausschütteln (`crashShakeAt`): 0..1 – schnell da, klingt mit dem Schütteln ab */
export function crashGrimaceAt(c: Choreography, t: number): number {
  const from = SYNC_STOMP_MS + CRASH_GRAB_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + HAND_SHAKE_BEATS * c.beatMs);
  if (since === null || since < from) return 0;
  const u = (since - from) / (HAND_SHAKE_BEATS * c.beatMs);
  return Math.min(1, u / HAND_SHAKE_GRIMACE_RISE) * (1 - u);
}

/** … und pustet sich danach auf die Finger: so viele Schläge lang, so oft pustet er (die Hand zuckt jedes Mal zum Mund) */
export const HAND_BLOW_BEATS = 1.5;
export const HAND_BLOW_PUFFS = 2;
/**
 * Hand vor dem Mund, von der linken Schulter aus (Figur, +z zum Publikum): x als Anteil der Schulter-x (Mitte = 0),
 * y und z in m darüber bzw. davor; bei jedem Pusten HAND_BLOW_PUFF m näher heran
 */
export const HAND_BLOW_MOUTH: readonly [number, number, number] = [0.1, 0.22, 0.16];
export const HAND_BLOW_PUFF = 0.04;

/**
 * Auf die Finger pusten nach dem Ausschütteln (`crashShakeAt`): `amount` 0..1 (Hand zum Mund, dort, zurück) und `puff`
 * 0..1 (HAND_BLOW_PUFFS-mal kurz näher zum Mund); sonst null.
 */
export function crashBlowAt(c: Choreography, t: number): { amount: number; puff: number } | null {
  const from = SYNC_STOMP_MS + (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + HAND_BLOW_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (HAND_BLOW_BEATS * c.beatMs);
  const amount = u < 0.25 ? Math.sin((Math.PI / 2) * (u / 0.25)) : u > 0.75 ? Math.sin((Math.PI / 2) * ((1 - u) / 0.25)) : 1;
  const w = (u - 0.25) / 0.5;
  return { amount, puff: w > 0 && w < 1 ? Math.abs(Math.sin(Math.PI * HAND_BLOW_PUFFS * w)) : 0 };
}

/** … und nimmt danach den Stock wieder richtig in die Hand: so viele Schläge, so weit kippt der Stock dabei hoch (lift) */
export const HAND_REGRIP_BEATS = 0.75;
export const HAND_REGRIP_LIFT = 0.6;

/** Nachgreifen nach dem Pusten (`crashBlowAt`): 0..1 (von der Ruhe am Becken zurück ins Spiel); sonst null */
export function crashRegripAt(c: Choreography, t: number): number | null {
  const from = SYNC_STOMP_MS + (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS + HAND_BLOW_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + HAND_REGRIP_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  return (since - from) / (HAND_REGRIP_BEATS * c.beatMs);
}

/** … und wirbelt ihn danach einmal zur Probe: so viele Schläge, so viele Umdrehungen, so lange hebt die Hand an */
export const PROBE_TWIRL_BEATS = 1;
export const PROBE_TWIRL_TURNS = 1;
export const PROBE_TWIRL_RAMP = 0.25;

/**
 * Probewirbel nach dem Nachgreifen (`crashRegripAt`): der linke Stock dreht sich PROBE_TWIRL_TURNS-mal in der Hand
 * (wie `stickTwirlAt`): `angle` Drehung (rad), `amount` 0..1 wie weit die Hand gehoben ist; sonst null.
 */
export function crashTwirlAt(c: Choreography, t: number): { angle: number; amount: number } | null {
  const from = SYNC_STOMP_MS + (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS + HAND_BLOW_BEATS + HAND_REGRIP_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + PROBE_TWIRL_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (PROBE_TWIRL_BEATS * c.beatMs);
  const amount = Math.min(1, u / PROBE_TWIRL_RAMP, (1 - u) / PROBE_TWIRL_RAMP);
  return { angle: u * PROBE_TWIRL_TURNS * 2 * Math.PI, amount };
}

/** … und nickt sich danach selbst zufrieden zu: so viele Schläge, so oft, so weit legt er den Kopf dabei schief (rad) */
export const PROBE_NOD_BEATS = 1;
export const PROBE_NOD_TIMES = 2;
export const PROBE_NOD_TILT = 0.12;

/**
 * Zufriedenes Nicken nach dem Probewirbel (`crashTwirlAt`): `nod` 0..1 (PROBE_NOD_TIMES kleine Nicker, der zweite
 * etwas schwächer), `tilt` 0..1 (Kopf leicht schief, hin und zurück); sonst null.
 */
export function crashNodAt(c: Choreography, t: number): { nod: number; tilt: number } | null {
  const from =
    SYNC_STOMP_MS + (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS + HAND_BLOW_BEATS + HAND_REGRIP_BEATS + PROBE_TWIRL_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + PROBE_NOD_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (PROBE_NOD_BEATS * c.beatMs);
  const n = Math.min(PROBE_NOD_TIMES - 1, Math.floor(u * PROBE_NOD_TIMES));
  const nod = Math.sin(Math.PI * (u * PROBE_NOD_TIMES - n)) * (1 - 0.35 * n);
  return { nod, tilt: Math.sin(Math.PI * u) };
}

/**
 * … und schaut danach kurz zum Crash-Becken, ob es wieder ruhig hängt: so viele Schläge, so weit dreht er den Kopf zur
 * Seite des Beckens (rad, links = negativ wie `rotation.y`, Becken bei KIT.crash) und neigt ihn hinunter (rad), in
 * diesem Anteil hin und zurück (dazwischen hält er den Blick)
 */
export const CRASH_CHECK_BEATS = 1;
export const CRASH_CHECK_TURN = 0.7;
export const CRASH_CHECK_DIP = 0.25;
export const CRASH_CHECK_EASE = 0.3;

/** Blick zum Crash-Becken nach dem zufriedenen Nicken (`crashNodAt`): 0..1 (hin, halten, zurück); sonst null */
export function crashCheckAt(c: Choreography, t: number): number | null {
  const from =
    SYNC_STOMP_MS +
    (CRASH_GRAB_BEATS + HAND_SHAKE_BEATS + HAND_BLOW_BEATS + HAND_REGRIP_BEATS + PROBE_TWIRL_BEATS + PROBE_NOD_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + CRASH_CHECK_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (CRASH_CHECK_BEATS * c.beatMs);
  const k = Math.min(1, u / CRASH_CHECK_EASE, (1 - u) / CRASH_CHECK_EASE);
  return k * k * (3 - 2 * k);
}

/** … und tippt es danach noch einmal sacht mit dem linken Stock an: so viele Schläge (hin, Tipp in der Mitte, zurück),
 * so hoch (Anteil wie `lift`) holt der Stock dabei höchstens aus */
export const CRASH_TAP_BEATS = 1;
export const CRASH_TAP_LIFT = 0.35;
/** … das Becken zittert danach leise (wie `crashShiverAt`, Anteil von CRASH_SHIVER_ANGLE) und klingt so schnell ab (ms) */
export const CRASH_TAP_RING = 0.6;
export const CRASH_TAP_DECAY_MS = 140;

function crashTapFrom(c: Choreography): number {
  return (
    SYNC_STOMP_MS +
    (CRASH_GRAB_BEATS +
      HAND_SHAKE_BEATS +
      HAND_BLOW_BEATS +
      HAND_REGRIP_BEATS +
      PROBE_TWIRL_BEATS +
      PROBE_NOD_BEATS +
      CRASH_CHECK_BEATS) *
      c.beatMs
  );
}

/** Antippen nach dem Blick zum Becken (`crashCheckAt`): 0..1 (Stock am Becken bei 0,5); sonst null */
export function crashTapAt(c: Choreography, t: number): number | null {
  const from = crashTapFrom(c);
  const since = syncLandSince(c, t, from + CRASH_TAP_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  return (since - from) / (CRASH_TAP_BEATS * c.beatMs);
}

/** … das angetippte Becken zittert leise nach: Auslenkung −1..1 (Anteil von CRASH_SHIVER_ANGLE), klingt ab; sonst 0 */
export function crashTapRingAt(c: Choreography, t: number): number {
  const touch = crashTapFrom(c) + 0.5 * CRASH_TAP_BEATS * c.beatMs;
  const since = syncLandSince(c, t, touch + 6 * CRASH_TAP_DECAY_MS);
  if (since === null || since < touch) return 0;
  const dt = since - touch;
  return CRASH_TAP_RING * Math.exp(-dt / CRASH_TAP_DECAY_MS) * Math.sin((2 * Math.PI * CRASH_SHIVER_HZ * dt) / 1000);
}

/** … und schaut danach kurz auf den Stock in der linken Hand, als prüfe er ihn: so viele Schläge, Kopf so weit zur
 * linken Hand gedreht und hinunter geneigt (rad), der Stock dabei so weit hochgekippt (Anteil wie `lift`) */
export const STICK_LOOK_BEATS = 1;
export const STICK_LOOK_TURN = 0.4;
export const STICK_LOOK_DIP = 0.4;
export const STICK_LOOK_LIFT = 0.8;

/** Blick auf den Stock nach dem Antippen (`crashTapAt`): 0..1 (hin, halten, zurück); sonst null */
export function stickLookAt(c: Choreography, t: number): number | null {
  const from = crashTapFrom(c) + CRASH_TAP_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + STICK_LOOK_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (STICK_LOOK_BEATS * c.beatMs);
  const k = Math.min(1, u / CRASH_CHECK_EASE, (1 - u) / CRASH_CHECK_EASE);
  return k * k * (3 - 2 * k);
}

/** … und nickt danach dem Bassisten zu (der steht am gemeinsamen Mikrofon direkt vor ihm): alles in Ordnung – so viele
 * Schläge; der Bassist nickt so viel (Anteil des Nickens) später zurück, mit einem Blick über die Schulter nach hinten */
export const OK_NOD_BEATS = 1;
export const OK_NOD_BACK_DELAY = 0.4;

function okNodFrom(c: Choreography): number {
  return crashTapFrom(c) + (CRASH_TAP_BEATS + STICK_LOOK_BEATS) * c.beatMs;
}

/**
 * Nicken nach dem Blick auf den Stock (`stickLookAt`): der Schlagzeuger nickt dem Bassisten geradeaus zu (`look` 0,
 * `nod` 0..1 wie `drummerNodAt`); sonst null.
 */
export function okNodAt(c: Choreography, t: number): { look: number; nod: number } | null {
  const from = okNodFrom(c);
  const since = syncLandSince(c, t, from + OK_NOD_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  return nodShape((since - from) / (OK_NOD_BEATS * c.beatMs), 0);
}

/**
 * … der Bassist nickt zurück: am gemeinsamen Mikrofon steht er dem Gitarristen zugewandt mit dem Rücken zum
 * Schlagzeug – Blick über die rechte Schulter nach hinten (`look` −1 wie `rotation.y`) und ein kleines Nicken; sonst null.
 */
export function okNodBackAt(c: Choreography, t: number): { look: number; nod: number } | null {
  const len = OK_NOD_BEATS * c.beatMs;
  const from = okNodFrom(c) + OK_NOD_BACK_DELAY * len;
  const since = syncLandSince(c, t, from + len);
  if (since === null || since < from) return null;
  return nodShape((since - from) / len, -1);
}

/** … und zwinkert ihm zu, während der Bassist zurücknickt (der Schlagzeuger schaut dabei zur Kamera – der Bassist nicht):
 * ab so vielen Schlägen nach Beginn seines Nickens, so lange, in diesem Anteil zu und wieder auf */
export const OK_WINK_FROM = 0.8;
export const OK_WINK_BEATS = 0.6;
export const OK_WINK_EASE = 0.25;

/** Zwinkern des Schlagzeugers zum zurücknickenden Bassisten (`okNodBackAt`): 0..1 (ein Auge zu); sonst 0 */
export function okWinkAt(c: Choreography, t: number): number {
  const from = okNodFrom(c) + OK_WINK_FROM * c.beatMs;
  const since = syncLandSince(c, t, from + OK_WINK_BEATS * c.beatMs);
  if (since === null || since < from) return 0;
  const u = (since - from) / (OK_WINK_BEATS * c.beatMs);
  return Math.max(0, Math.min(1, u / OK_WINK_EASE, (1 - u) / OK_WINK_EASE));
}

/** … und der Bassist grinst dabei zurück: ab so vielen Schlägen nach Beginn des Nickens des Schlagzeugers (mitten im
 * Zwinkern), so lange (Schläge), Blick über die Schulter dabei mindestens (Anteil von NOD_BACK_TURN) */
export const OK_GRIN_FROM = 1;
export const OK_GRIN_BEATS = 0.8;
export const OK_GRIN_LOOK = 0.6;

/**
 * Zum Zwinkern (`okWinkAt`) grinst der Bassist dem Schlagzeuger zurück: Kopf schief gelegt wie nach dem Hälse-Stoß
 * (`neckGrinAt`) und noch über die Schulter, auch wenn er schon zu seinem Platz zurückgeht – 0..1 (hin und zurück); sonst 0.
 */
export function okGrinBackAt(c: Choreography, t: number): number {
  const from = okNodFrom(c) + OK_GRIN_FROM * c.beatMs;
  const len = OK_GRIN_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + len);
  if (since === null || since < from) return 0;
  return Math.sin((Math.PI * (since - from)) / len);
}

/** … und grüßt den Bassisten danach mit dem Stock: so viele Schläge; Hand an der Stirn (Figur-Raum ab der Schulter:
 * Anteil der Schulterbreite, m hoch, m vor), Spitze nach oben außen (m), und so weit (m) schnippt sie zum Ende nach vorn */
export const STICK_SALUTE_BEATS = 1.2;
export const STICK_SALUTE_HAND: readonly [number, number, number] = [0.35, 0.3, 0.14];
export const STICK_SALUTE_TIP: readonly [number, number, number] = [0.18, 0.36, 0.04];
export const STICK_SALUTE_FLICK = 0.22;

/**
 * Nach dem Zwinkern (`okWinkAt`) tippt der Schlagzeuger mit dem linken Stock kurz an die Stirn, ein Gruß an den Bassisten:
 * `amount` 0..1 (Hand hin, halten, zurück), `flick` 0..1 (zum Ende schnippt der Stock nach vorn weg); sonst null.
 */
export function stickSaluteAt(c: Choreography, t: number): { amount: number; flick: number } | null {
  const from = okNodFrom(c) + (OK_WINK_FROM + OK_WINK_BEATS) * c.beatMs;
  const since = syncLandSince(c, t, from + STICK_SALUTE_BEATS * c.beatMs);
  if (since === null || since < from) return null;
  const u = (since - from) / (STICK_SALUTE_BEATS * c.beatMs);
  const k = Math.max(0, Math.min(1, u / 0.3, (1 - u) / 0.3));
  const w = (u - 0.5) / 0.35;
  return { amount: k * k * (3 - 2 * k), flick: w > 0 && w < 1 ? Math.sin(Math.PI * w) : 0 };
}

/** … und der Bassist antwortet auf den Gruß: so viele Schläge nach Beginn des Stock-Grußes (wenn der Stock nach vorn
 * schnippt) hebt er auf dem Rückweg kurz den Hals seines Basses (wie `neckLiftAt`), so lange (Schläge) */
export const OK_NECK_FROM = 0.6;
export const OK_NECK_BEATS = 1;

/** Gruß des Bassisten mit dem Hals des Basses als Antwort auf den Stock-Gruß (`stickSaluteAt`): 0..1 (hoch und wieder
 * runter); sonst 0 */
export function okNeckLiftAt(c: Choreography, t: number): number {
  const from = okNodFrom(c) + (OK_WINK_FROM + OK_WINK_BEATS + OK_NECK_FROM * STICK_SALUTE_BEATS) * c.beatMs;
  const len = OK_NECK_BEATS * c.beatMs;
  const since = syncLandSince(c, t, from + len);
  if (since === null || since < from) return 0;
  return Math.sin((Math.PI * (since - from)) / len);
}

/** ms seit der Landung nach dem Sprung, solange sie weniger als `window` ms zurückliegt; sonst null */
function syncLandSince(c: Choreography, t: number, window = SYNC_STOMP_MS): number | null {
  // die Landung kann schon hinter dem gemeinsamen Mikrofon liegen: den Gleichschlag rückwärts in kleinen Schritten suchen
  for (let back = 0; back <= window + c.beatMs; back += 200) {
    const from = syncStrumFrom(c, t - back);
    if (from === null) continue;
    const since = t - (from + SYNC_STRUM_BARS * c.barMs - c.beatMs + SYNC_JUMP_BEATS * c.beatMs);
    return since >= 0 && since < window ? since : null;
  }
  return null;
}

/**
 * Nach dem Grinsen (`neckGrinAt`) schlagen Gitarrist und Bassist einen Takt lang im Gleichschlag an: beide dieselbe
 * große Abschlagbewegung auf jeden Schlag – 0..1 (wie stark die gemeinsame Bewegung die normale ersetzt); nur am
 * gemeinsamen Mikrofon, sonst 0.
 */
export function syncStrumAt(c: Choreography, t: number): number {
  const from = syncStrumFrom(c, t);
  if (from === null) return 0;
  const u = (t - from) / (SYNC_STRUM_BARS * c.barMs);
  if (u <= 0 || u >= 1) return 0;
  const k = Math.min(u, 1 - u) / SYNC_STRUM_EDGE;
  return k >= 1 ? 1 : k * k * (3 - 2 * k);
}

/**
 * Gleichschlag (`syncStrumAt`): Lage der Anschlaghand zur Schlagphase – `x` quer über die Saiten (−1..1, oben vor dem
 * Schlag, auf dem Schlag unten durch), `lift` 0..1 (vor dem Abschlag nach vorn ausgeholt). Für beide gleich.
 */
export function syncStrokeAt(beats: number): { x: number; lift: number } {
  const ph = beats - Math.floor(beats);
  // schnell durch die Saiten (erstes Fünftel), dann langsam zurück nach oben
  const x = ph < 0.2 ? Math.cos((Math.PI * ph) / 0.2) : -Math.cos((Math.PI * (ph - 0.2)) / 0.8);
  return { x, lift: ph < 0.2 ? 0 : Math.sin((Math.PI * (ph - 0.2)) / 0.8) };
}

/** … und wippen dabei beide im selben Takt in den Knien (m, am tiefsten, wenn der Abschlag unten durch ist) */
export const SYNC_KNEE_DIP = 0.035;

/** Kniewippen zum Gleichschlag: 0..1 zur Schlagphase, am tiefsten am Ende des Abschlags (`syncStrokeAt`), für beide gleich */
export function syncKneeAt(beats: number): number {
  const ph = beats - Math.floor(beats);
  return 0.5 + 0.5 * Math.cos(2 * Math.PI * (ph - 0.2));
}

/** Jubel des Publikums zum Hälse-Stoß: so viele Schläge ab der Berührung, in diesem Anteil davon ganz oben */
export const NECK_CHEER_BEATS = 2;
export const NECK_CHEER_RISE = 0.15;

/**
 * Berühren sich die Hälse (Mitte von `neckBumpAt`), jubelt das Publikum kurz auf: 0..1, rasch oben, dann über
 * NECK_CHEER_BEATS abklingend; sonst 0.
 */
export function neckCheerAt(c: Choreography, t: number): number {
  const at = neckBumpStart(c, t);
  if (at === null) return 0;
  const touch = at + (NECK_BUMP_BEATS * c.beatMs) / 2;
  if (neckBumpAt(c, touch) < 0.999) return 0;
  const u = (t - touch) / (NECK_CHEER_BEATS * c.beatMs);
  if (u <= 0 || u >= 1) return 0;
  return Math.min(1, u / NECK_CHEER_RISE) * (1 - Math.max(0, (u - NECK_CHEER_RISE) / (1 - NECK_CHEER_RISE))) ** 2;
}

/** Lichtblitz zum Hälse-Stoß: so viel heller leuchtet die Kante des Bandpodests auf, so deckend der Lichthof über dem
 * Mikrofon (kurz, spitzer als der Stoß selbst: Potenz NECK_FLASH_SHARP) */
export const NECK_FLASH_EDGE = 2.5;
export const NECK_FLASH_HALO = 0.55;
export const NECK_FLASH_SHARP = 3;

/**
 * Zum Hälse-Stoß (`neckBumpAt`) blitzt das Licht über dem Bandpodest kurz auf: 0..1, am hellsten, wenn die Hälse sich
 * berühren; sonst 0.
 */
export function neckFlashAt(c: Choreography, t: number): number {
  return neckBumpAt(c, t) ** NECK_FLASH_SHARP;
}

/** Platz und Drehung am gemeinsamen Mikrofon: der Gitarrist links davon, der Bassist rechts, beide ihm zugewandt */
export function sharedMicSpot(role: "gitarre" | "bass"): { x: number; z: number; turn: number } {
  const side = role === "gitarre" ? -1 : 1;
  return { x: SHARED_MIC_AT[0] + side * SHARED_MIC_GAP, z: SHARED_MIC_AT[1] - 0.12, turn: -side * SHARED_MIC_TURN };
}

/** Saiten des Basses: wie hell sie leuchten und wie weit sie schwingen (0..1) – mit dem Regler zugedreht verklingen sie */
export const bassStringsAt = (turn: number) => 1 - turn;
