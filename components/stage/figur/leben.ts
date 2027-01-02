import { CircleGeometry, MeshBasicMaterial, Mesh, Object3D } from "three";
import { umgebungMs, type Frame } from "@/components/stage/types";
import type { Reaction } from "@/lib/dance/reactions";
import { postureOf, blinkAt, expressionAt, breathAt, microAt, gazeAt, GAZE_MAX } from "@/lib/dance/life";
import { SHIELD_SQUINT } from "@/lib/stage/sparks";
import { HAND_SHAKE_GRIMACE } from "@/lib/stage/musiker/becken-probe";
import { bend } from "@/components/stage/figur/haltung";
import { facingEachOther } from "@/lib/dance/duet";

/**
 * Kleine Lebenszeichen über dem Tanz: Atmen, Blinzeln, Blicke, Mundform.
 */

/** Mund zum Singen (in Knochen-Einheiten des Modells: Kopf ≈ 0,13 breit) */
export const MOUTH_GEOMETRY = new CircleGeometry(0.026, 24);

export const MOUTH_MATERIAL = new MeshBasicMaterial({ color: "#3a0d18" });

/** Comic-Mund formen: runder Mund schmaler, breiter flacher; das gemalte Lächeln weicht dem offenen Mund. */
export function shapeMouth(mouth: Mesh, smile: Object3D, open: number, round: number) {
  mouth.visible = open > 0;
  mouth.scale.set(1 - 0.4 * round, Math.max(0.12, open), 1);
  smile.scale.setScalar(open > 0 ? 0.001 : 1);
}

type Life = { eyes: Object3D[]; chest: Object3D[]; shoulders: Object3D[]; smile?: Object3D };

/**
 * Lebendigkeit über dem Clip (lib/dance/life.ts): blinzeln, atmen, kleine Mikrobewegungen (ruhige Musik deutlicher) und –
 * als Tänzer neben dem Lead – ab und zu der Blick zum Sänger statt starr nach vorn.
 */
export function liveliness(o: {
  root: Object3D;
  life: Life;
  neck: Object3D[];
  seed: number;
  f: Frame;
  mirror: boolean;
  band: boolean;
  id: string;
  lead: string | undefined;
  /** Reaktion (lib/dance/reactions.ts): Augen beim Jubeln, Zuwenden zum Sänger */
  reaction: Reaction;
  /** verzogenes Gesicht 0..1 (Schlagzeuger schüttelt die Hand aus, `crashGrimaceAt`): Augen zugekniffen */
  grimace?: number;
  /** Zwinkern 0..1 (Schlagzeuger zum Bassisten, `okWinkAt`): nur das linke Auge zu */
  wink?: number;
  /** Luftholen vor dem Gesangseinsatz 0..1 (lib/dance/blicke.ts) */
  atem?: number;
  /** hört jemandem zu, der doppelt so schnell rappt 0..1 (lib/stage/doubletime.ts): Blick fest zu ihm */
  lauscht?: number;
}) {
  const { root, life, neck, seed, f } = o;
  // eigene Haltung je Figur (lib/dance/life.ts): Oberkörper vor/zurück, Kopf schief, Schultern
  const posture = postureOf(seed);
  // Umbaupause: Songstelle + Pausenzeit, damit Atmen und Blicke eingefroren (?pause=…) stillstehen
  const t = f.playing ? f.t : f.umbau ? umgebungMs(f) : performance.now();
  const energy = f.playing ? f.energy : 0;
  const closed = blinkAt(seed, t);
  const expression = expressionAt(seed, t, energy, o.reaction.jubeln, f.pause?.hold ?? 0);
  // Comic-Augen: beim Jubeln vor Freude zusammengekniffen – und wer vor den Funken zurückweicht, kneift sie zu
  const wince = f.playing && !f.pause ? (f.shield?.[o.id]?.amount ?? 0) : 0;
  const squint = Math.min(
    0.95,
    Math.max(0.55 * o.reaction.jubeln, expression.squint, SHIELD_SQUINT * wince, HAND_SHAKE_GRIMACE * (o.grimace ?? 0)),
  );
  if (closed > 0 || squint > 0) for (const e of life.eyes) e.scale.y *= (1 - 0.92 * closed) * (1 - squint);
  if (o.wink) for (const e of life.eyes) if (e.name.includes("Left")) e.scale.y *= 1 - 0.92 * o.wink;
  if (life.smile) life.smile.scale.y = 0.86 + expression.smile * 0.28;
  if (life.chest.length) bend(root, life.chest, "x", -0.03 * breathAt(seed, t, energy) + (o.band ? 0 : posture.lean));
  const m = microAt(seed, t, energy);
  if (life.shoulders.length) bend(root, life.shoulders, "z", (m.shoulder + posture.shoulders) * (o.mirror ? -1 : 1));
  // Luftholen vor dem Einsatz: Brust auf, Kinn leicht hoch
  if (o.atem) {
    if (life.chest.length) bend(root, life.chest, "x", -ATEM_BRUST * o.atem);
    bend(root, neck.slice(-1), "x", -ATEM_KINN * o.atem);
  }
  let turn = m.turn;
  // Blick zum Sänger (oder Lead): nur Tänzer, nicht der Sänger selbst und nicht die Band
  // im Duett-Dialog singen sich die beiden an: der Sänger schaut zum Partner
  const d = f.duet;
  const partner = d && facingEachOther(d) > 0.3 ? (o.id === d.a ? d.b : o.id === d.b ? d.a : undefined) : undefined;
  const target = partner ?? (f.focus && f.focus !== o.id ? f.focus : o.lead);
  const me = f.positions[o.id];
  const them = target && target !== o.id ? f.positions[target] : undefined;
  if (!o.band && me && them && f.playing) {
    const facing = f.stageAngle + (f.headings[o.id] ?? 0);
    const raw = Math.atan2(them[0] - me[0], them[1] - me[1]) - facing;
    const toLead = Math.atan2(Math.sin(raw), Math.cos(raw));
    if (Math.abs(toLead) < 1.6) {
      const gaze = gazeAt(seed, t, toLead);
      // Zuwenden: zum Einsatz ganz zum Sänger drehen (statt nur ab und zu hinzuschauen)
      const full = Math.max(-GAZE_MAX, Math.min(GAZE_MAX, toLead));
      // … im Duett-Dialog halten die beiden Blickkontakt, statt nur ab und zu hinzuschauen
      const kontakt = partner && d ? facingEachOther(d) : 0;
      turn += gaze + (full - gaze) * Math.max(o.reaction.zuwenden, kontakt, o.lauscht ?? 0);
    }
  }
  // Nahaufnahme: die Figur im Fokus bemerkt die Kamera und schaut hinein (mit Pausen, nicht starr)
  const cam = f.camPos;
  if (!o.band && f.playing && cam && me && f.focus === o.id && CAMERA_SHOTS.has(f.shot ?? "")) {
    const facing = f.stageAngle + (f.headings[o.id] ?? 0);
    const raw = Math.atan2(cam[0] - me[0], cam[2] - me[1]) - facing;
    const toCam = Math.max(-GAZE_MAX, Math.min(GAZE_MAX, Math.atan2(Math.sin(raw), Math.cos(raw))));
    const w = 0.5 + 0.5 * Math.sin(t / 2300 + seed * 9);
    turn += (toCam - turn) * Math.min(1, w * 1.3);
  }
  if (neck.length) {
    bend(root, neck, "y", turn);
    bend(root, neck.slice(-1), "z", m.tilt + posture.tilt);
  }
}

/** Luftholen vor dem Gesangseinsatz (Rad): Brust und Kinn */
const ATEM_BRUST = 0.16;

const ATEM_KINN = 0.14;

export const NO_REACTION: Reaction = { jubeln: 0, zuwenden: 0 };

/** Einstellungen, in denen die Figur im Fokus in die Kamera schaut */
const CAMERA_SHOTS = new Set(["nah", "halbnah", "zoom", "aufbau"]);
