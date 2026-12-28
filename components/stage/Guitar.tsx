import { neonGuitar } from "@/lib/stage/neon-props";
import { AdditiveBlending, CatmullRomCurve3, Shape, Vector3, type Group, type Mesh } from "three";
import { NeonOutline } from "@/components/stage/NeonOutline";
import { BASS_KNOB } from "@/lib/stage/musiker/saiten";

const NEON_GUITAR = neonGuitar(false);

const NEON_BASS = neonGuitar(true);

/** Saiten des Basses: von hier (Korpus-Raum, m) bis zum Kopf */
const BASS_STRINGS_FROM = -0.12;

/** Korpus der Konzertgitarre: unten breit, tailliert, oben schmaler (Ursprung wie bei der E-Gitarre in der Mitte) */
const KORPUS = new Shape()
  .moveTo(0, -0.24)
  .bezierCurveTo(0.13, -0.24, 0.2, -0.18, 0.2, -0.08)
  .bezierCurveTo(0.2, 0.0, 0.125, 0.02, 0.125, 0.07)
  .bezierCurveTo(0.125, 0.11, 0.155, 0.12, 0.155, 0.17)
  .bezierCurveTo(0.155, 0.22, 0.1, 0.24, 0, 0.24)
  .bezierCurveTo(-0.1, 0.24, -0.155, 0.22, -0.155, 0.17)
  .bezierCurveTo(-0.155, 0.12, -0.125, 0.11, -0.125, 0.07)
  .bezierCurveTo(-0.125, 0.02, -0.2, 0.0, -0.2, -0.08)
  .bezierCurveTo(-0.2, -0.18, -0.13, -0.24, 0, -0.24);
const KORPUS_FORM = { depth: 0.07, bevelEnabled: false, curveSegments: 10 };

/** Konzertgitarre: helle Decke, dunkle Zargen, Schallloch mit Ring und Steg; vorn auf derselben Ebene wie die E-Gitarre */
function Konzertkorpus() {
  return (
    <>
      <mesh position-z={-0.042}>
        <extrudeGeometry args={[KORPUS, KORPUS_FORM]} />
        <meshStandardMaterial attach="material-0" color="#d9923f" roughness={0.45} />
        <meshStandardMaterial attach="material-1" color="#5a2d14" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.07, 0.029]}>
        <circleGeometry args={[0.062, 24]} />
        <meshStandardMaterial color="#6b2f14" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.07, 0.03]}>
        <circleGeometry args={[0.048, 24]} />
        <meshStandardMaterial color="#120a06" roughness={0.9} />
      </mesh>
      <mesh position={[0, -0.12, 0.032]}>
        <boxGeometry args={[0.13, 0.022, 0.01]} />
        <meshStandardMaterial color="#2b1509" roughness={0.6} />
      </mesh>
    </>
  );
}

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
  holz = false,
}: {
  /** Konzertgitarre aus Holz statt E-Gitarre (Flamenco, Akustik) */
  holz?: boolean;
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
        {holz ? (
          <Konzertkorpus />
        ) : (
          <mesh>
            <boxGeometry args={[bass ? 0.38 : 0.36, bass ? 0.46 : 0.42, 0.06]} />
            <meshStandardMaterial color={bass ? "#1b2a4a" : "#b3122e"} metalness={0.3} roughness={0.35} />
          </mesh>
        )}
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
