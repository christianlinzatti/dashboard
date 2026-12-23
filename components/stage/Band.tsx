"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  Vector3,
} from "three";
import type { Band as BandPlan } from "@/lib/stage/band";
import {
  deckAngle,
  DJ_KNOB,
  DJ_KNOB_TURN,
  djFinaleAt,
  drumHits,
  BRUSH_SWEEP,
  brushAngle,
  brushesFor,
  chokeAt,
  finalChokeAt,
  CROSS_CRASH_GLOW,
  sticksCrossAt,
  HAT_PEDAL,
  hihatPedal,
  KIT,
  RISER,
  SHARED_MIC_AT,
  SHARED_MIC_HEIGHT,
  BASS_KNOB,
  KEYBOARD_AHEAD,
  keyboardLidAt,
  keyboardTapAt,
  keysAt,
  kickPedal,
  LID_HINGE_Y,
  LID_HINGE_Z,
  LID_LENGTH,
  lidAngle,
  PEDAL,
  pedalAngle,
  rollGlow,
  rollSince,
  tomHits,
  crossTomsAt,
  finalKickAt,
  snareRestGlowAt,
  snareRattleAt,
  crashShiverAt,
  crashTapRingAt,
  cymbalHopAt,
  crashGrabAt,
  CYMBAL_HOP,
  CYMBAL_HOP_TILT,
  CRASH_SHIVER_ANGLE,
  SNARE_RATTLE_DEPTH,
  neckFlashAt,
  NECK_FLASH_EDGE,
  NECK_FLASH_HALO,
  syncQuakeAt,
} from "@/lib/stage/musicians";
import { songContext } from "@/lib/song-context/store";
import type { Choreography } from "@/lib/dance/plan";
import type { CastMember, SongStatic } from "@/lib/song-context/schema";
import { Avatar } from "./Avatar";
import { BAND_PUT_DOWN, bandReturnSteps } from "@/lib/dance/gestures";
import type { Frame } from "./types";
import { NeonOutline } from "./NeonOutline";
import { NEON_DJ, NEON_KEYS, NEON_KIT, neonGuitar } from "@/lib/stage/neon-props";

const NEON_GUITAR = neonGuitar(false);
const NEON_BASS = neonGuitar(true);

/**
 * Band hinter den Tänzern: Instrumente aus einfachen Formen (wie die übrige Bühne) und die Musiker als Avatare,
 * die im Songtakt spielen. Leuchtakzente in der Akzentfarbe des Covers.
 */
export function Band({
  band,
  song,
  choreo,
  frameRef,
  accent,
}: {
  band: NonNullable<BandPlan>;
  song: SongStatic;
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  accent: string;
}) {
  // Musiker tragen den Look der Crew (Outfit und Leuchtstreifen des Leads)
  const lead = song.cast[0];
  const xs = band.members.map((m) => m.position[0]);
  const zs = band.members.map((m) => m.position[1]);
  const [x0, x1] = [Math.min(...xs) - 0.9, Math.max(...xs) + 0.9];
  const [z0, z1] = [Math.min(...zs) - 0.55, Math.max(...zs) + 0.85];
  // Landung nach dem gemeinsamen Sprung von Gitarre und Bass: das Podest bebt kurz (mit allem, was darauf steht)
  const riser = useRef<Group>(null);
  useFrame(() => {
    const f = frameRef.current;
    if (riser.current) riser.current.position.y = f.playing ? syncQuakeAt(choreo, f.t) : 0;
  });
  return (
    <group ref={riser}>
      {/* Podest mit Leuchtkante */}
      <mesh position={[(x0 + x1) / 2, RISER / 2, (z0 + z1) / 2]}>
        <boxGeometry args={[x1 - x0, RISER, z1 - z0]} />
        <meshStandardMaterial color="#141418" metalness={0.5} roughness={0.4} />
      </mesh>
      <RiserEdge
        x={(x0 + x1) / 2}
        z={z1 + 0.001}
        width={x1 - x0}
        accent={accent}
        choreo={choreo}
        frameRef={frameRef}
        flash={hasMicPair(band)}
      />
      {band.members.map((m) => {
        const member: CastMember = { avatarId: m.avatarId, role: "backup", position: 0, outfit: lead?.outfit, trim: lead?.trim };
        const [x, z] = m.position;
        return (
          <group key={m.avatarId}>
            <Avatar
              member={member}
              song={song}
              choreo={choreo}
              frameRef={frameRef}
              band={{
                clip: m.clip,
                position: m.position,
                lift: RISER,
                role: m.role,
                offset: m.role === "bass" ? 1.3 : 0,
                rock: band.kind === "rock",
                stage: [x0, x1],
              }}
            />
            <group position-y={RISER}>
              {m.role === "dj" && <DjBooth x={x} z={z} accent={accent} choreo={choreo} frameRef={frameRef} />}
              {m.role === "schlagzeug" && <DrumKit x={x} z={z} accent={accent} choreo={choreo} frameRef={frameRef} />}
              {(m.role === "gitarre" || m.role === "bass") && (
                <GuitarStand
                  x={x}
                  z={z}
                  bass={m.role === "bass"}
                  id={m.avatarId}
                  frameRef={frameRef}
                  neon={choreo.leuchtanzug ? m.avatarId : undefined}
                />
              )}
              {m.role === "keyboard" && (
                <Keyboard x={x} z={z} klavier={m.klavier} accent={accent} choreo={choreo} frameRef={frameRef} />
              )}
              {/* Leuchtanzug-Moment: Neon-Umrisse der Instrumente (Gitarre und Bass tragen ihre selbst) */}
              {choreo.leuchtanzug && neonKit(m.role) && (
                <group position={[x, 0, z + (m.role === "dj" ? 0.5 : m.role === "keyboard" ? KEYBOARD_AHEAD : 0)]}>
                  <NeonOutline owner={m.avatarId} shapes={neonKit(m.role)!} />
                </group>
              )}
            </group>
          </group>
        );
      })}
      {/* gemeinsames Mikrofon von Gitarrist und Bassist (sharedMicAt) */}
      {hasMicPair(band) && (
        <group position-y={RISER}>
          <SharedMic accent={accent} choreo={choreo} frameRef={frameRef} />
        </group>
      )}
    </group>
  );
}

const METAL = { color: "#2a2a30", metalness: 0.7, roughness: 0.35 } as const;

/** Gitarre und Bass zusammen in der Band: nur dann gibt es das gemeinsame Mikrofon (und den Hälse-Stoß davor) */
/** Umrisse der fest stehenden Instrumente je Rolle (Gitarre und Bass: an der <Guitar>) */
function neonKit(role: string) {
  return role === "schlagzeug" ? NEON_KIT : role === "keyboard" ? NEON_KEYS : role === "dj" ? NEON_DJ : undefined;
}

function hasMicPair(band: NonNullable<BandPlan>): boolean {
  return band.members.some((m) => m.role === "gitarre") && band.members.some((m) => m.role === "bass");
}

/** Leuchtkante vorn am Podest – blitzt zum Hälse-Stoß von Gitarre und Bass kurz auf (`neckFlashAt`) */
function RiserEdge({
  x,
  z,
  width,
  accent,
  choreo,
  frameRef,
  flash,
}: { x: number; z: number; width: number; accent: string; flash: boolean } & Live) {
  const mat = useRef<MeshBasicMaterial>(null);
  const base = useMemo(() => new Color(accent), [accent]);
  useFrame(() => {
    const m = mat.current;
    if (!m || !flash) return;
    const f = frameRef.current;
    const k = f.playing ? neckFlashAt(choreo, f.t) : 0;
    m.color.copy(base).multiplyScalar(1 + NECK_FLASH_EDGE * k);
  });
  return (
    <mesh position={[x, RISER - 0.03, z]}>
      <planeGeometry args={[width, 0.03]} />
      <meshBasicMaterial ref={mat} color={accent} toneMapped={false} />
    </mesh>
  );
}

function Glow({ color, opacity = 1 }: { color: string; opacity?: number }) {
  return <meshBasicMaterial color={color} toneMapped={false} transparent={opacity < 1} opacity={opacity} />;
}

type Live = { choreo: Choreography; frameRef: React.RefObject<Frame> };

/** Mikrofonständer vorn auf dem Podest: Fuß, Stange, schwarzer Korb mit Leuchtring – dort singen Gitarre und Bass im Refrain */
function SharedMic({ accent, choreo, frameRef }: { accent: string } & Live) {
  const [x, z] = SHARED_MIC_AT;
  const halo = useRef<Mesh>(null);
  // zum Hälse-Stoß: ein Lichthof über dem Mikrofon blitzt kurz auf (farbig, kein weißer Riesenfleck im Nachglühen)
  useFrame(() => {
    const h = halo.current;
    if (!h) return;
    const f = frameRef.current;
    const k = f.playing ? neckFlashAt(choreo, f.t) : 0;
    h.visible = k > 0.001;
    (h.material as MeshBasicMaterial).opacity = NECK_FLASH_HALO * k;
  });
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.01, 0]}>
        <cylinderGeometry args={[0.13, 0.15, 0.02, 12]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      <mesh position={[0, SHARED_MIC_HEIGHT / 2, 0]}>
        <cylinderGeometry args={[0.012, 0.012, SHARED_MIC_HEIGHT, 6]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      <mesh position={[0, SHARED_MIC_HEIGHT + 0.04, 0]}>
        <sphereGeometry args={[0.04, 12, 8]} />
        <meshStandardMaterial color="#1b1b20" metalness={0.4} roughness={0.6} />
      </mesh>
      <mesh position={[0, SHARED_MIC_HEIGHT + 0.005, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.03, 0.006, 6, 16]} />
        <Glow color={accent} />
      </mesh>
      <mesh ref={halo} position={[0, SHARED_MIC_HEIGHT + 0.45, 0]} visible={false}>
        <sphereGeometry args={[0.3, 16, 12]} />
        <meshBasicMaterial
          color={accent}
          toneMapped={false}
          transparent
          opacity={0}
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

/** DJ-Pult: Tisch mit leuchtender Front, zwei Plattenteller (drehen sich mit 33⅓), Mischpult */
function DjBooth({ x, z, accent, choreo, frameRef }: { x: number; z: number; accent: string } & Live) {
  const decks = useRef<(Group | null)[]>([]);
  const front = useRef<MeshBasicMaterial>(null);
  const knob = useRef<Group>(null);
  useFrame(() => {
    const f = frameRef.current;
    if (!f.playing) return;
    const a = deckAngle(f.t);
    decks.current.forEach((d) => d && (d.rotation.y = -a));
    // Schlussakkord: der DJ dreht den Regler zu (im Uhrzeigersinn von oben), der letzte Ton klingt aus
    const { turn } = djFinaleAt(choreo, f.t, !!f.bandJoins);
    if (knob.current) knob.current.rotation.y = -turn * DJ_KNOB_TURN;
    // Front pulsiert mit der Bassdrum – und verlischt mit dem zugedrehten Regler
    const heard = f.micActive ? songContext.getState().live.drums : null;
    if (front.current) front.current.opacity = (0.55 + 0.45 * drumHits(choreo, f.t, f.anchorMs, heard).kick) * (1 - 0.85 * turn);
  });
  return (
    <group position={[x, 0, z + 0.5]}>
      <mesh position-y={0.52}>
        <boxGeometry args={[1.7, 1.04, 0.62]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      {/* Leuchtstreifen an der Front */}
      <mesh position={[0, 0.55, 0.315]}>
        <planeGeometry args={[1.5, 0.08]} />
        <meshBasicMaterial ref={front} color={accent} toneMapped={false} transparent />
      </mesh>
      <mesh position={[0, 0.3, 0.315]}>
        <planeGeometry args={[1.5, 0.04]} />
        <Glow color={accent} opacity={0.6} />
      </mesh>
      {[-0.5, 0.5].map((dx, i) => (
        <group key={dx} position={[dx, 1.06, 0]} ref={(g) => void (decks.current[i] = g)}>
          <mesh>
            <cylinderGeometry args={[0.2, 0.2, 0.03, 32]} />
            <meshStandardMaterial color="#111" roughness={0.3} />
          </mesh>
          <mesh position-y={0.02}>
            <cylinderGeometry args={[0.05, 0.05, 0.02, 16]} />
            <Glow color={accent} />
          </mesh>
          {/* Markierung auf der Platte: macht die Drehung sichtbar */}
          <mesh position={[0.13, 0.018, 0]}>
            <boxGeometry args={[0.07, 0.004, 0.012]} />
            <Glow color="#ffffff" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.08, 0]}>
        <boxGeometry args={[0.36, 0.05, 0.4]} />
        <meshStandardMaterial color="#18181c" />
      </mesh>
      {/* Lautstärkeregler: dreht der DJ zum Schlussakkord zu; der leuchtende Strich zeigt die Stellung */}
      <group ref={knob} position={[DJ_KNOB[0], DJ_KNOB[1] - 0.005, DJ_KNOB[2] - 0.5]}>
        <mesh>
          <cylinderGeometry args={[0.035, 0.04, 0.04, 16]} />
          <meshStandardMaterial color="#2c2c33" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.021, 0.018]}>
          <boxGeometry args={[0.01, 0.004, 0.036]} />
          <Glow color={accent} />
        </mesh>
      </group>
    </group>
  );
}

/** Höhe der Besen-Spur über dem Fell (m) */
const TRAIL_H = 0.07;

/**
 * Spur des Besens: eine niedrige, leuchtende Wand auf seinem Kreis über der Snare, ein Viertel lang – flach auf dem Fell
 * sähe man sie aus der Bühnenkamera kaum. Am Besen (Winkel 0) hell, nach hinten und nach oben auslaufend; Farben
 * additiv, Schwarz ist unsichtbar. Zylinder-Winkel θ liegt bei (x, z) = (sin θ, cos θ).
 */
function brushTrail() {
  const g = new CylinderGeometry(BRUSH_SWEEP, BRUSH_SWEEP, TRAIL_H, 24, 1, true, 0, Math.PI / 2);
  const pos = g.getAttribute("position");
  const glow = new Color("#ffd27a");
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const along = Math.atan2(pos.getX(i), pos.getZ(i)) / (Math.PI / 2);
    const k = Math.pow(Math.max(0, 1 - along), 2) * (0.5 - pos.getY(i) / TRAIL_H);
    colors.set([glow.r * k, glow.g * k, glow.b * k], i * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return g;
}

/** Schlagzeug: Bassdrum, Snare, Toms, Standtom, zwei Becken, Hocker – Felle leuchten bei Treffern, Becken schwingen */
function DrumKit({ x, z, accent, choreo, frameRef }: { x: number; z: number; accent: string } & Live) {
  const kick = useRef<MeshBasicMaterial>(null);
  const kickShell = useRef<MeshStandardMaterial>(null);
  const snare = useRef<MeshStandardMaterial>(null);
  const snareHead = useRef<Mesh>(null);
  const toms = useRef<(MeshStandardMaterial | null)[]>([]);
  const cymbals = useRef<(Mesh | null)[]>([]);
  const beater = useRef<Group>(null);
  const hatPedal = useRef<Mesh>(null);
  const trail = useRef<Mesh>(null);
  // ruhige Ballade: der Schlagzeuger spielt Besen – ihre Spur glimmt auf dem Snare-Fell nach
  const brushes = brushesFor(choreo);
  const trailGeometry = useMemo(() => brushTrail(), []);
  useEffect(() => () => trailGeometry.dispose(), [trailGeometry]);
  useFrame(() => {
    const f = frameRef.current;
    // mit Mikrofon spielt das Schlagzeug die gehörten Schläge, sonst nach dem Raster
    const heard = f.micActive ? songContext.getState().live.drums : null;
    const h = f.playing ? drumHits(choreo, f.t, f.anchorMs, heard) : { kick: 0, snare: 0, hat: 0, hatOpen: 0, ride: 0, crash: 0 };
    // zum Abschluss (Stöcke gekreuzt) ein letzter leiser Tritt auf die Bassdrum
    const lastKick = f.playing ? finalKickAt(choreo, f.t, !!f.bandJoins) : 0;
    if (kick.current) kick.current.opacity = 0.25 + 0.75 * Math.max(h.kick, lastKick);
    if (kickShell.current) kickShell.current.emissiveIntensity = lastKick;
    // Pedal: der Schlägel liegt im Schlagmoment am Fell (mit Mikrofon beim gehörten Schlag)
    if (beater.current)
      beater.current.rotation.x = pedalAngle(
        f.playing ? Math.max(kickPedal(choreo, f.t, f.anchorMs, heard ? heard.kick : undefined), lastKick) : 0,
      );
    // im gehörten Wirbel flackert das Fell mit jedem Stockschlag (zittert), sonst leuchtet es beim Schlag auf
    const roll = f.playing ? rollSince(heard, f.t) : null;
    // … und kurz, wenn die gekreuzten Stöcke zum Schluss darauf liegen
    const laid = f.playing ? snareRestGlowAt(choreo, f.t, !!f.bandJoins) : 0;
    // Klaps auf die liegenden Stöcke: das Fell zittert kurz, die Teppiche rasseln (und es flackert ein wenig)
    const rattle = f.playing ? snareRattleAt(choreo, f.t, !!f.bandJoins) : 0;
    if (snareHead.current) snareHead.current.position.y = KIT.snare.h / 2 + 0.001 + SNARE_RATTLE_DEPTH * rattle;
    if (snare.current)
      snare.current.emissiveIntensity = 0.6 * Math.max(roll === null ? h.snare : rollGlow(roll), laid) + 0.25 * Math.abs(rattle);
    // Besen-Spur: hinter dem Besen auf seinem Kreis – gedreht, bis ihr Anfang (θ = 0, bei Winkel π/2) am Besen liegt
    if (trail.current) {
      trail.current.visible = f.playing;
      trail.current.rotation.y = Math.PI / 2 - brushAngle(choreo, f.t, f.anchorMs);
    }
    // Toms leuchten beim Fill bzw. beim gehörten Tom
    const th = f.playing ? tomHits(choreo, f.t, f.anchorMs, heard) : null;
    // … und beim Kreuzen der Stöcke zum Schluss glimmen sie nacheinander mit
    const crossToms = f.playing ? crossTomsAt(choreo, f.t, !!f.bandJoins) : null;
    (["tom1", "tom2", "floor"] as const).forEach((k, i) => {
      const m = toms.current[i];
      if (m) m.emissiveIntensity = 0.6 * Math.max(th?.[k] ?? 0, crossToms?.[i] ?? 0);
    });
    // Hi-Hat-Pedal: der linke Fuß hält es unten und chickt auf 2 und 4 – dann öffnet sich die Hi-Hat einen Spalt
    const press = f.playing ? hihatPedal(choreo, f.t, f.anchorMs, heard ? heard.hatOpen : undefined) : 1;
    if (hatPedal.current) hatPedal.current.rotation.x = -0.25 + 0.2 * press;
    // Becken: Crash schwingt kräftig, Ride mit jedem Ride-Schlag leicht, die Hi-Hat zuckt nur kurz (geschlossen)
    // abgestoppter Crash: im Break direkt nach dem Becken hält die Hand es fest – es schwingt und leuchtet nicht mehr
    const choked = f.playing && chokeAt(choreo, f.t, heard, f.pause?.fromMs);
    // Schlussbecken: ein letzter Schlag, kurz schwingen lassen, dann mit der Hand abgestoppt
    const fin = f.playing ? finalChokeAt(choreo, f.t, !!f.bandJoins) : null;
    // … und während der Schlagzeuger die Stöcke gekreuzt hochhält, leuchtet es noch einmal kurz auf (ohne zu schwingen)
    const crossGlow = f.playing ? CROSS_CRASH_GLOW * sticksCrossAt(choreo, f.t, !!f.bandJoins) : 0;
    // … und beim Klaps auf die liegenden Stöcke zittert es unter der Hand leise nach
    // … nach dem Aufstampfen tippt er es zum Schluss noch einmal sacht an (`crashTapAt`): auch dann zittert es leise
    const shiver = f.playing ? crashShiverAt(choreo, f.t, !!f.bandJoins) + crashTapRingAt(choreo, f.t) : 0;
    // … nach dem Hüpfen hält der Schlagzeuger das Crash-Becken kurz fest: es schwingt und leuchtet nicht
    const grabbed = f.playing && crashGrabAt(choreo, f.t);
    cymbals.current.forEach((c, i) => {
      if (!c) return;
      const hit =
        i === 0
          ? fin
            ? fin.ring
            : choked || grabbed
              ? 0
              : h.crash
          : i === 1
            ? Math.max(h.crash * 0.6, h.ride * 0.5)
            : Math.max(h.hat * 0.5, h.hatOpen * 0.8);
      // Aufstampfen von Gitarre und Bass auf dem Podest: die Becken hüpfen kurz auf ihren Ständern mit
      const hop = f.playing ? cymbalHopAt(choreo, f.t, i) : 0;
      c.rotation.x =
        0.15 +
        hit * 0.22 * Math.sin(f.t / 45) +
        (i === 0 ? CRASH_SHIVER_ANGLE * shiver : 0) +
        (CYMBAL_HOP_TILT * hop) / CYMBAL_HOP;
      // offene Hi-Hat: das obere Becken hebt sich vom unteren ab
      c.position.y = (i === 0 ? KIT.crash.y : i === 1 ? KIT.ride.y : KIT.hihat.y) + hop;
      if (i === 2) c.position.y += 0.035 * Math.max(h.hatOpen, (1 - press) * 0.6);
      (c.material as MeshStandardMaterial).emissiveIntensity =
        Math.max(hit, i === 0 ? Math.max(crossGlow, 0.2 * Math.abs(shiver)) : 0) * 1.2;
    });
  });
  const shell = { color: accent, metalness: 0.4, roughness: 0.35 } as const;
  const drum = (pos: [number, number, number], r: number, h: number, isSnare = false, tom?: number) => (
    <group position={pos}>
      <mesh>
        <cylinderGeometry args={[r, r, h, 24]} />
        <meshStandardMaterial {...shell} />
      </mesh>
      <mesh position-y={h / 2 + 0.001} ref={isSnare ? snareHead : undefined}>
        <cylinderGeometry args={[r * 0.97, r * 0.97, 0.004, 24]} />
        <meshStandardMaterial
          ref={isSnare ? snare : tom !== undefined ? (m) => void (toms.current[tom] = m) : undefined}
          color="#e8e4dc"
          roughness={0.8}
          emissive={accent}
          emissiveIntensity={0}
        />
      </mesh>
    </group>
  );
  const cymbal = (cx: number, cz: number, y: number, i: number, r = 0.24) => (
    <group position={[cx, 0, cz]}>
      <mesh position-y={y / 2}>
        <cylinderGeometry args={[0.012, 0.012, y, 8]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      <mesh position-y={y} rotation-x={0.15} ref={(m) => void (cymbals.current[i] = m)}>
        <cylinderGeometry args={[r, r, 0.008, 32]} />
        <meshStandardMaterial color="#c9a84a" metalness={0.9} roughness={0.25} emissive="#ffe9a8" emissiveIntensity={0} />
      </mesh>
    </group>
  );
  return (
    <group position={[x, 0, z]}>
      {/* Hocker */}
      <mesh position={[0, 0.26, -0.05]}>
        <cylinderGeometry args={[0.17, 0.15, 0.52, 16]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      {/* Bassdrum liegt quer, Fell nach vorn */}
      <group position={[0, 0.3, 0.62]} rotation-x={Math.PI / 2}>
        <mesh>
          <cylinderGeometry args={[0.3, 0.3, 0.36, 32]} />
          {/* Kessel glimmt nur beim letzten leisen Puls (finalKickAt) – das Fell mit dem Ring zeigt zum Schlagzeuger */}
          <meshStandardMaterial ref={kickShell} {...shell} emissive={accent} emissiveIntensity={0} />
        </mesh>
        <mesh position-y={-0.181}>
          <cylinderGeometry args={[0.28, 0.28, 0.002, 32]} />
          <meshBasicMaterial ref={kick} color={accent} toneMapped={false} transparent opacity={0.5} />
        </mesh>
      </group>
      {/* Bassdrum-Pedal: Trittbrett und Schlägel (Maße aus PEDAL) */}
      <mesh position={[PEDAL.x, 0.03, PEDAL.z - 0.12]} rotation-x={-0.25}>
        <boxGeometry args={[0.09, 0.015, 0.26]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      <group ref={beater} position={[PEDAL.x, PEDAL.y, PEDAL.z]} rotation-x={PEDAL.rest}>
        <mesh position-y={PEDAL.len / 2}>
          <cylinderGeometry args={[0.007, 0.007, PEDAL.len, 6]} />
          <meshStandardMaterial {...METAL} />
        </mesh>
        <mesh position-y={PEDAL.len}>
          <sphereGeometry args={[0.035, 12, 8]} />
          <meshStandardMaterial color="#e8e4dc" roughness={0.7} />
        </mesh>
      </group>
      {/* Maße aus KIT (lib/stage/musicians.ts) – dort zielen auch die Stöcke des Schlagzeugers hin */}
      {drum([KIT.snare.x, KIT.snare.y, KIT.snare.z], KIT.snare.r, KIT.snare.h, true)}
      {brushes && (
        // Funkenspur des Besens: leuchtend statt beleuchtet (kein Licht)
        <mesh
          ref={trail}
          geometry={trailGeometry}
          position={[KIT.snare.x, KIT.snare.y + KIT.snare.h / 2 + TRAIL_H / 2, KIT.snare.z]}
        >
          <meshBasicMaterial
            vertexColors
            toneMapped={false}
            transparent
            blending={AdditiveBlending}
            depthWrite={false}
            side={DoubleSide}
          />
        </mesh>
      )}
      {drum([KIT.tom1.x, KIT.tom1.y, KIT.tom1.z], KIT.tom1.r, KIT.tom1.h, false, 0)}
      {drum([KIT.tom2.x, KIT.tom2.y, KIT.tom2.z], KIT.tom2.r, KIT.tom2.h, false, 1)}
      {drum([KIT.floor.x, KIT.floor.y, KIT.floor.z], KIT.floor.r, KIT.floor.h, false, 2)}
      {cymbal(KIT.crash.x, KIT.crash.z, KIT.crash.y, 0)}
      {cymbal(KIT.ride.x, KIT.ride.z, KIT.ride.y, 1)}
      {/* Hi-Hat-Pedal unter dem linken Fuß */}
      <mesh ref={hatPedal} position={[HAT_PEDAL.x, 0.03, HAT_PEDAL.z - 0.12]} rotation-x={-0.25}>
        <boxGeometry args={[0.09, 0.015, 0.26]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      {/* Hi-Hat: zwei geschlossene Becken übereinander */}
      {cymbal(KIT.hihat.x, KIT.hihat.z, KIT.hihat.y, 2, KIT.hihat.r)}
      <mesh position={[KIT.hihat.x, KIT.hihat.y - 0.02, KIT.hihat.z]} rotation-x={0.15}>
        <cylinderGeometry args={[KIT.hihat.r, KIT.hihat.r, 0.008, 32]} />
        <meshStandardMaterial color="#c9a84a" metalness={0.9} roughness={0.25} />
      </mesh>
    </group>
  );
}

const WHITE = new Color("#ffffff");

/** Keyboard auf X-Ständer (oder im Klaviergehäuse) mit leuchtender Tastatur-Kante; gedrückte Tastengruppen leuchten im Anschlag */
function Keyboard({
  x,
  z,
  klavier,
  accent,
  choreo,
  frameRef,
}: { x: number; z: number; klavier?: boolean; accent: string } & Live) {
  const zones = useRef<(MeshBasicMaterial | null)[]>([]);
  const lid = useRef<Group>(null);
  const lidEdgeMesh = useRef<Mesh>(null);
  const lidGlow = useRef<MeshBasicMaterial>(null);
  // die Leuchtleiste vorn (zum Publikum) blitzt beim Tipp mit – die Kante des Deckels zeigt zum Spieler
  const frontEdge = useRef<Mesh>(null);
  const frontGlow = useRef<MeshBasicMaterial>(null);
  const edgeColor = useMemo(() => new Color(accent), [accent]);
  useFrame(() => {
    const f = frameRef.current;
    const k = f.playing ? keysAt(choreo, f.t, f.anchorMs) : { zones: [false, false, false, false], press: 0 };
    const l = f.playing ? keyboardLidAt(choreo, f.t, !!f.bandJoins) : null;
    // Deckel: nur zum Schluss da (offen stünde er zwischen Publikum und Tasten), klappt um die Kante hinten
    if (lid.current) {
      lid.current.visible = !!l && (l.pull > 0 || l.close > 0);
      lid.current.rotation.x = -lidAngle(l?.close ?? 0);
    }
    const tap = l && l.close >= 1 ? keyboardTapAt(choreo, f.t, !!f.bandJoins).flash : 0;
    lidGlow.current?.color.copy(edgeColor).lerp(WHITE, 0.7 * tap);
    lidEdgeMesh.current?.scale.set(1, 1 + 2.5 * tap, 1);
    frontGlow.current?.color.copy(edgeColor).lerp(WHITE, 0.7 * tap);
    frontEdge.current?.scale.set(1, 1 + 2 * tap, 1);
    const shut = !!l && l.close > 0.5;
    zones.current.forEach((m, i) => {
      if (!m) return;
      m.opacity = k.zones[i] && !shut ? 0.35 + 0.65 * k.press : 0;
      // dunkle Tastengruppen gar nicht erst zeichnen (durchsichtig kostet trotzdem einen Zeichenaufruf)
      m.visible = m.opacity > 0.005;
    });
  });
  return (
    <group position={[x, 0, z + KEYBOARD_AHEAD]}>
      {klavier && <Klaviergehaeuse accent={accent} />}
      {(klavier ? [] : [-0.45, 0.45]).map((dx) =>
        [0.5, -0.5].map((tilt) => (
          <mesh key={`${dx}${tilt}`} position={[dx, 0.43, 0]} rotation-x={tilt}>
            <boxGeometry args={[0.03, 0.95, 0.03]} />
            <meshStandardMaterial {...METAL} />
          </mesh>
        )),
      )}
      <mesh position-y={0.9}>
        <boxGeometry args={[1.25, 0.09, 0.36]} />
        <meshStandardMaterial color="#141418" roughness={0.4} />
      </mesh>
      {/* weiße Tasten */}
      <mesh position={[0, 0.946, 0.06]}>
        <boxGeometry args={[1.16, 0.012, 0.16]} />
        <meshStandardMaterial color="#f2f0ea" roughness={0.5} />
      </mesh>
      <mesh ref={frontEdge} position={[0, 0.91, 0.181]}>
        <planeGeometry args={[1.2, 0.03]} />
        <meshBasicMaterial ref={frontGlow} color={accent} toneMapped={false} />
      </mesh>
      {/* Deckel (Scharnier an der Kante hinten, zum Publikum): klappt zum Schluss über die Tasten */}
      <group ref={lid} position={[0, LID_HINGE_Y, LID_HINGE_Z]} visible={false}>
        <mesh position-z={-LID_LENGTH / 2}>
          <boxGeometry args={[1.22, 0.012, LID_LENGTH]} />
          <meshStandardMaterial color="#141418" roughness={0.35} />
        </mesh>
        {/* Leuchtkante am vorderen Rand, wie an der Tastatur – blitzt zum letzten Ton auf, wenn der Finger tippt */}
        <mesh ref={lidEdgeMesh} position={[0, 0.007, -LID_LENGTH + 0.012]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.2, 0.02]} />
          <meshBasicMaterial ref={lidGlow} color={accent} toneMapped={false} />
        </mesh>
      </group>
      {/* Tastengruppen (vier Lagen), leuchten beim Anschlag */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[-0.435 + i * 0.29, 0.954, 0.06]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.27, 0.15]} />
          <meshBasicMaterial
            ref={(m) => void (zones.current[i] = m)}
            color={accent}
            toneMapped={false}
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Klavier: schwarz glänzendes Gehäuse zum Publikum, Wangen neben den Tasten. Es endet knapp über den Tasten, damit die
 * Hände zu sehen bleiben.
 */
function Klaviergehaeuse({ accent }: { accent: string }) {
  const lack = <meshStandardMaterial color="#0d0d11" metalness={0.35} roughness={0.12} />;
  return (
    <group>
      <mesh position={[0, 0.49, 0.29]}>
        <boxGeometry args={[1.46, 0.98, 0.2]} />
        {lack}
      </mesh>
      {[-0.68, 0.68].map((dx) => (
        <mesh key={dx} position={[dx, 0.49, 0]}>
          <boxGeometry args={[0.1, 0.98, 0.4]} />
          {lack}
        </mesh>
      ))}
      {/* Leuchtkante oben, zwei Zierleisten auf der Front */}
      {[0.955, 0.8, 0.12].map((y, i) => (
        <mesh key={y} position={[0, y, 0.392]}>
          <planeGeometry args={[i ? 1.2 : 1.42, i ? 0.01 : 0.025]} />
          <Glow color={accent} opacity={i ? 0.45 : 1} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Gitarrenständer: zum Abgang legt der Musiker sein Instrument hier ab (am Platz, aufrecht, leicht nach hinten gelehnt) –
 * sichtbar, sobald er es aus der Hand gegeben hat (`Frame.bandWalk`, siehe `bandLayers` im Avatar), und zur Zugabe,
 * bis er zurück ist und es aufnimmt (`Frame.bandReturn`).
 */
function GuitarStand({
  x,
  z,
  bass,
  id,
  frameRef,
  neon,
}: {
  x: number;
  z: number;
  bass: boolean;
  id: string;
  frameRef: React.RefObject<Frame>;
  /** Leuchtanzug-Moment: Neon-Umriss in der Farbe dieses Musikers */
  neon?: string;
}) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const f = frameRef.current;
    const laid = !!f.bandRow?.[id] && (f.bandWalk ?? 0) >= BAND_PUT_DOWN * 0.6;
    // Zugabe: das Instrument wartet im Ständer, bis der Musiker zurück ist und es aufnimmt
    const waiting = f.bandReturn != null && f.bandReturn < 1 && bandReturnSteps(f.bandReturn).pick < 0.4;
    if (ref.current) ref.current.visible = !!f.playing && (laid || waiting);
  });
  return (
    <group ref={ref} position={[x, 0, z]} visible={false}>
      {/* Ständer: Fuß und Hals */}
      <mesh position-y={0.04}>
        <cylinderGeometry args={[0.16, 0.18, 0.03, 12]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      <mesh position={[0, 0.4, -0.06]} rotation-x={-0.18}>
        <cylinderGeometry args={[0.012, 0.012, 0.75, 6]} />
        <meshStandardMaterial {...METAL} />
      </mesh>
      {/* Instrument aufrecht im Ständer (der Korpus steht im Fuß) */}
      <group position={[0, 0.27, 0.02]} rotation-x={-0.18}>
        <Guitar bass={bass} held={false} neon={neon} />
      </group>
    </group>
  );
}

/** Saiten des Basses: von hier (Korpus-Raum, m) bis zum Kopf */
const BASS_STRINGS_FROM = -0.12;

/**
 * E-Gitarre (oder Bass: dunkler, längerer Hals) vor dem Körper des Musikers (im Avatar-Raum, schräg gehalten);
 * `held={false}`: aufrecht, Korpus um den Ursprung (für den Ständer). Der gehaltene Bass hat leuchtende Saiten und einen
 * Lautstärkeregler (`knob`, `strings`: der Avatar dreht ihn zum Schluss zu, `bassVolumeAt`); die gehaltene Gitarre hat
 * eine letzte Saite (`strings`), die zum Schluss im Vibrato leuchtet (`guitarVibratoAt`).
 */
export function Guitar({
  bass = false,
  held = true,
  knob,
  strings,
  neon,
  gurt,
}: {
  /** Gurt in der festen Farbe des Künstlers (lib/stage/identitaet.ts) */
  gurt?: string;
  bass?: boolean;
  held?: boolean;
  knob?: React.Ref<Group>;
  strings?: React.Ref<Mesh>;
  /** Leuchtanzug-Moment: Musiker, in dessen Farbe der Umriss leuchtet */
  neon?: string;
}) {
  const neck = bass ? 0.7 : 0.55;
  return (
    <>
      {held && gurt && <Gurt farbe={gurt} />}
      <group position={held ? [0.02, 0.98, 0.2] : [0, 0, 0]} rotation={held ? [0.1, 0, 0.95] : [0, 0, 0]}>
        {neon && <NeonOutline owner={neon} shapes={bass ? NEON_BASS : NEON_GUITAR} />}
        {/* Korpus */}
        <mesh>
          <boxGeometry args={[bass ? 0.38 : 0.36, bass ? 0.46 : 0.42, 0.06]} />
          <meshStandardMaterial color={bass ? "#1b2a4a" : "#b3122e"} metalness={0.3} roughness={0.35} />
        </mesh>
        {/* Hals und Kopf */}
        <mesh position-y={0.2 + neck / 2}>
          <boxGeometry args={[0.06, neck, 0.035]} />
          <meshStandardMaterial color="#3b2416" roughness={0.6} />
        </mesh>
        <mesh position-y={0.26 + neck}>
          <boxGeometry args={[0.09, 0.12, 0.03]} />
          <meshStandardMaterial color="#111" />
        </mesh>
        {!bass && held && (
          // letzte Saite: leuchtet und bebt, wenn der Gitarrist sie zum Schluss mit Vibrato ausklingen lässt
          <mesh ref={strings} position={[0.018, (BASS_STRINGS_FROM + 0.2 + neck) / 2, 0.034]} visible={false}>
            <planeGeometry args={[0.008, 0.2 + neck - BASS_STRINGS_FROM]} />
            <meshBasicMaterial color="#ffc27a" toneMapped={false} transparent depthWrite={false} blending={AdditiveBlending} />
          </mesh>
        )}
        {bass && held && (
          <>
            {/* Saiten: leuchten und schwingen, solange der Bass klingt */}
            <mesh ref={strings} position={[0, (BASS_STRINGS_FROM + 0.2 + neck) / 2, 0.034]}>
              <planeGeometry args={[0.035, 0.2 + neck - BASS_STRINGS_FROM]} />
              <meshBasicMaterial color="#7fd6ff" toneMapped={false} transparent depthWrite={false} blending={AdditiveBlending} />
            </mesh>
            {/* Lautstärkeregler unten am Korpus */}
            <group ref={knob} position={BASS_KNOB as [number, number, number]}>
              <mesh rotation-x={Math.PI / 2}>
                <cylinderGeometry args={[0.028, 0.03, 0.025, 16]} />
                <meshStandardMaterial color="#d9d9d9" metalness={0.8} roughness={0.25} />
              </mesh>
              {/* Strich zeigt die Stellung */}
              <mesh position={[0, 0.014, 0.014]}>
                <boxGeometry args={[0.006, 0.026, 0.004]} />
                <meshBasicMaterial color="#111" />
              </mesh>
            </group>
          </>
        )}
      </group>
    </>
  );
}

/** Gurt: vom Hals-Ende des Korpus über die Schulter, hinten herum zur Hüfte (Avatar-Raum) */
const GURT_KURVE = new CatmullRomCurve3(
  (
    [
      [-0.13, 1.1, 0.2],
      [-0.17, 1.28, 0.19],
      [-0.17, 1.44, 0.08],
      [-0.1, 1.4, -0.12],
      [0.08, 1.2, -0.19],
      [0.24, 1.0, -0.06],
      [0.2, 0.9, 0.18],
    ] as const
  ).map((p) => new Vector3(...p)),
);

function Gurt({ farbe }: { farbe: string }) {
  return (
    <mesh>
      <tubeGeometry args={[GURT_KURVE, 28, 0.024, 6, false]} />
      <meshStandardMaterial color={farbe} roughness={0.75} emissive={farbe} emissiveIntensity={0.15} />
    </mesh>
  );
}
