import { wirbelAt } from "@/lib/stage/uebergabe";
import type { Choreography, Phrase } from "@/lib/dance/typen";
import { grid, pulse, smooth, type HeardDrums } from "@/lib/stage/musiker/raster";
import { rollEndCrash, snareRollAt } from "@/lib/dance/evaluate";
import { duellAt } from "@/lib/stage/duell";
import { szeneAt } from "@/lib/stage/dj-modus";
import { phraseIndexAt, taktVon } from "@/lib/dance/zeit";
import { strikePoint, type KitPiece } from "@/lib/stage/musiker/schlagzeug-teile";
import {
  crashGrabAt,
  crashShakeAt,
  HAND_SHAKE_OUT,
  HAND_SHAKE_AMP,
  crashBlowAt,
  crashRegripAt,
  HAND_REGRIP_LIFT,
  crashTapAt,
  CRASH_TAP_LIFT,
  stickLookAt,
  STICK_LOOK_LIFT,
} from "@/lib/stage/musiker/becken-probe";
import { finalChokeAt, FINAL_CRASH_SWING_BEATS, CHOKE_GRIP, chokeAt } from "@/lib/stage/musiker/schlussakkord";

/**
 * Was das Schlagzeug spielt: Treffer (Impulse 0..1), Stockhaltung je Hand, Wirbel, Einsatz nach einem Break und Pedale.
 */

/** `hatOpen`: wie weit die Hi-Hat gerade offen ist (0..1; offen geschlagen, klingt länger) */
type DrumHits = { kick: number; snare: number; hat: number; hatOpen: number; ride: number; crash: number };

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
  // Trommelwirbel in den Techno (lib/stage/uebergabe.ts): das Fell zittert zu den Stöcken, auch mit Mikrofon
  const wirbel = wirbelAt(c, t);
  if (wirbel)
    return {
      kick: pulse(since),
      snare: pulse(((beats * 4) % (wirbel / 2)) * (c.beatMs / 4)),
      hat: 0,
      hatOpen: 0,
      ride: 0,
      crash: 0,
    };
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
  const walzer = taktVon(c) === 3;
  // Bassdrum auf 1 und 3 (laut: auf jedem Schlag), Snare auf 2 und 4, Hi-Hat in Achteln; im Walzer „hm-ta-ta“
  const kick = (walzer ? beatInBar === 0 : loud || beatInBar % 2 === 0) ? pulse(since) : 0;
  const snare = (walzer ? beatInBar > 0 : beatInBar % 2 === 1) ? pulse(since) : 0;
  const eighth = (beats * 2 - Math.floor(beats * 2)) * (c.beatMs / 2);
  const ride = pulse(walzer ? since : eighth, 200) * (loud ? 0.8 : 0.5);
  // Becken: auf der Eins jeder Phrase, im Refrain alle vier Takte; klingt lange nach
  // (gezählt ab Phrasenbeginn – Phrasen beginnen auf ihrer eigenen Eins)
  const crashBar = barInPhrase === 0 || (phrase.section === "chorus" && barInPhrase % 4 === 0);
  const sinceBar = t - phrase.startMs - barInPhrase * c.barMs;
  // Einsatz nach einem bekannten Break: der Crash beider Hände
  const entry = c.knownPauses?.find((k) => t >= k.endMs && t - k.endMs < c.barMs);
  const crash = Math.max(crashBar ? pulse(sinceBar, 600) : 0, entry ? pulse(t - entry.endMs, 600) : 0);
  return { kick, snare, hat: 0, hatOpen: 0, ride, crash };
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
    return { role: szene.wer ?? "dj", w: Math.max(0, w) };
  }
  // mit Mikrofon gehörtes Solo (lib/stage/dynamik.ts): der Musiker tritt vor, auch wenn der Plan ihn nicht kannte
  const live = c.gehoert?.solo;
  if (live) return { role: live.role, w: live.w };
  const p = c.phrases[phraseIndexAt(c, t)];
  if (!p?.solo) return null;
  const w = Math.min(1, (t - p.startMs) / c.beatMs, (p.endMs - t) / c.beatMs);
  return { role: p.solo, w: Math.max(0, w) };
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
  // Trommelwirbel in den Techno: erst Achtel, dann Sechzehntel, beide Hände auf der Snare
  const wirbel = wirbelAt(c, t + 1);
  if (wirbel) return n % wirbel === (hand === "rechts" ? 0 : wirbel / 2) ? "snare" : null;
  const walzer = taktVon(c) === 3;
  const je = walzer ? 12 : 16;
  const s = ((n % je) + je) % je;
  // Fill in den letzten zwei Schlägen der Phrase: Sechzehntel im Wechsel über die Toms
  const fillFrom = phrase.endMs - 2 * c.beatMs;
  if (phrase.energy >= 1 && phrase.endMs - phrase.startMs >= 2 * c.barMs && t >= fillFrom) {
    const piece = Math.min(3, Math.floor((t - fillFrom) / (2 * sixteenth)));
    if (hand === "rechts") return n % 2 === 0 ? FILL_R[piece]! : null;
    return n % 2 !== 0 ? FILL_L[piece]! : null;
  }
  if (hand === "rechts") {
    // Ride: in ruhigen Teilen und im Walzer Viertel, sonst Achtel
    if (phrase.energy <= 0 || walzer) return s % 4 === 0 ? "ride" : null;
    return s % 2 === 0 ? "ride" : null;
  }
  // Crash: erste Sechzehntel der Phrase, im Refrain alle vier Takte
  const since = t - phrase.startMs;
  const every = phrase.section === "chorus" ? 4 * c.barMs : Infinity;
  if (phrase.energy >= 1 && since >= 0 && (since < sixteenth || since % every < sixteenth)) return "crash";
  return phrase.energy >= 1 && (s === 4 || s === (walzer ? 8 : 12)) ? "snare" : null;
}

type StickState = {
  /** Schlagpunkt, auf den die Hand gerade zielt (zwischen zwei Schlägen weich von einem zum nächsten) */
  at: [number, number, number];
  /** 0 = Stock auf dem Fell (Treffer), 1 = ganz ausgeholt */
  lift: number;
};

/** Gehörte Schläge gelten so viele Takte; danach (z. B. Strophe ohne Schlagzeug) spielt die Hand wieder das Raster */
export const HEARD_FRESH_BARS = 2;

/** Ausholhöhe, auf der die Hand nach einem gehörten Schlag auf den nächsten wartet */
export const HEARD_READY = 0.6;

/**
 * Hand nach einem gehörten Schlag: im Moment der Erkennung auf dem Fell (lift 0), federt in einem Viertelschlag hoch und
 * wartet ausgeholt – der nächste Schlag ist nicht vorherzusehen, er zieht die Spitze dann sofort aufs Fell.
 */
function heardLift(sinceMs: number, beatMs: number): number {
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

type TomHits = { tom1: number; tom2: number; floor: number };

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

/** Besen statt Stöcke: langsame Songs (höchstens so viele BPM), in denen kein Teil voll aufdreht */
const BRUSH_MAX_BPM = 90;

export const brushesFor = (c: Pick<Choreography, "bpm" | "phrases">) =>
  c.bpm > 0 && c.bpm <= BRUSH_MAX_BPM && c.phrases.every((p) => p.energy < 3);

/** Besen: die linke Hand wischt einen Kreis über die Snare (Radius m, ein Kreis je Takt) */
export const BRUSH_SWEEP = 0.06;

/** Winkel des Besens auf seinem Kreis über der Snare (rad, in der x-z-Ebene: x = cos, z = sin) */
export const brushAngle = (c: Pick<Choreography, "barMs">, t: number, anchorMs: number | null = null) =>
  (2 * Math.PI * (t - (anchorMs ?? 0))) / c.barMs;

/**
 * Stöcke des Schlagzeugers zur Songzeit t – rein aus dem Raster: rechte Hand Ride (Achtel, ruhig Viertel), linke
 * Snare auf 2 und 4 und Crash auf der Eins jeder Phrase, im letzten Phrasentakt ein Fill über die Toms. Zwischen
 * zwei Schlägen holt die Hand aus und wandert zum nächsten Ziel; im Moment des Schlags liegt die Spitze auf dem Fell
 * (lift 0) – genau dann, wenn auch das Fell aufleuchtet.
 */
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
    const last = heard && !wirbelAt(c, t) ? heardStroke(c, hand, heard, anchorMs) : null;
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

/**
 * Bassdrum-Schlag nach dem Raster auf Schlag n (gezählt ab dem Anker): 1 und 3, laute Teile auf jedem Schlag; im Walzer nur
 * auf der Eins
 */
function kickOnBeat(c: Choreography, n: number, anchorMs: number | null): boolean {
  const p = c.phrases[phraseIndexAt(c, (anchorMs ?? 0) + n * c.beatMs + 1)];
  if (!p || p.energy <= 0) return false;
  if (taktVon(c) === 3) return n % 3 === 0;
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
  // (im Walzer 2 und 3)
  const next = (taktVon(c) === 3 ? n % 3 !== 0 : ((n % 2) + 2) % 2 === 1) ? n : n + 1;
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
