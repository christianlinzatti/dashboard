import type { Vec2 } from "@/lib/dance/formations";
import type { BandRole } from "@/lib/stage/band";
import type { CastMember, SongStatic } from "@/lib/song-context/schema";
import type { Choreography } from "@/lib/dance/typen";
import type { Frame } from "@/components/stage/types";
import type { HandForm } from "@/components/stage/griff";

/**
 * Gemeinsame Typen der Figuren.
 */

/** Bandmitglied: fester Platz hinten, eine Animation im Songtakt, ggf. Instrument in der Hand */
export type BandPart = {
  clip: string;
  position: Vec2;
  lift?: number;
  role: BandRole;
  /** Clip-Versatz (s), damit zwei Musiker mit demselben Clip nicht im Gleichschritt spielen */
  offset?: number;
  /** Gitarre aus Holz statt E-Gitarre */
  konzertgitarre?: boolean;
  /** Rock-Band: im Refrain wird geheadbangt */
  rock?: boolean;
  /** Podest von x bis x (Zugabe: hier steigt der Musiker hinauf) */
  stage?: readonly [number, number];
};

export type AvatarProps = {
  member: CastMember;
  song: SongStatic;
  choreo: Choreography;
  frameRef: React.RefObject<Frame>;
  band?: BandPart;
  /** Gastauftritt (lib/stage/gastauftritt.ts): tanzt im letzten Refrain synchron mit dem Lead an seiner Seite */
  /** Gast im letzten Refrain – oder (`fan`) der Fan aus der Geschichte im Publikum, der zur Zugabe von links kommt */
  guest?: { leadId: string; name: string; color: string; fan?: boolean };
  /** Fußkontakt halten (Bein-IK, components/stage/feet.ts) – ab mittlerer Qualität */
  feet?: boolean;
};

/** Hände mit gemessener Form (griff.ts) – null, wenn der Figur Finger fehlen */
export type Griffe = { left: HandForm | null; right: HandForm | null };
