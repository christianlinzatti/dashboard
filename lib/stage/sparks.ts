/**
 * Funken, die auf dem Boden abprallen (Effekt „funken“, components/stage/effects/ParticleFx.tsx).
 *
 * Flug mit Luftwiderstand k und Schwerkraft g, wie im Partikel-Shader: x(t) = v·(1 − e^{−kt})/k, y zusätzlich − g·t²/2.
 * Die Aufprallzeit hat keine geschlossene Form – Newton ab der Flugzeit ohne Luftwiderstand (2·vy/g) läuft von oben
 * monoton auf die Nullstelle zu (die Bahn ist dort fallend und konkav), vier Schritte genügen. Danach ein kurzer Hüpfer
 * ohne Luftwiderstand: senkrecht mit SPARK_BOUNCE der Aufprallgeschwindigkeit, waagrecht gebremst (SPARK_SKID); nach
 * der zweiten Landung bleibt der Funke liegen und verglüht.
 *
 * Reine Funktionen: der Shader rechnet dasselbe (gleiche Songzeit, gleiches Bild). Höhen relativ zum Startpunkt
 * (die Funken-Kanonen stehen auf dem Boden).
 */
export const SPARK_BOUNCE = 0.35;
export const SPARK_SKID = 0.55;
export const SPARK_NEWTON_STEPS = 4;

/** Höhe über dem Startpunkt nach t s (ohne Boden) */
export function sparkHeight(vy: number, k: number, g: number, t: number): number {
  return (vy * (1 - Math.exp(-k * t))) / k - 0.5 * g * t * t;
}

/** Zeitpunkt, an dem der Funke wieder auf Starthöhe ankommt */
export function sparkImpact(vy: number, k: number, g: number): number {
  let t = (2 * vy) / g;
  for (let i = 0; i < SPARK_NEWTON_STEPS; i++) {
    const e = Math.exp(-k * t);
    t -= ((vy * (1 - e)) / k - 0.5 * g * t * t) / (vy * e - g * t);
  }
  return t;
}

export type SparkState = { x: number; y: number; z: number; bounces: 0 | 1 | 2 };

/** Ort (relativ zum Start) nach t s bei Startgeschwindigkeit v = [vx, vy, vz] */
export function sparkAt(v: readonly [number, number, number], k: number, g: number, t: number): SparkState {
  const [vx, vy, vz] = v;
  const ti = sparkImpact(vy, k, g);
  if (t <= ti) {
    const f = (1 - Math.exp(-k * t)) / k;
    return { x: vx * f, y: sparkHeight(vy, k, g, t), z: vz * f, bounces: 0 };
  }
  const e = Math.exp(-k * ti);
  const f = (1 - e) / k;
  const up = -(vy * e - g * ti) * SPARK_BOUNCE;
  const hop = (2 * up) / g;
  const s = Math.min(t - ti, hop);
  const skid = e * SPARK_SKID;
  return {
    x: vx * f + vx * skid * s,
    y: up * s - 0.5 * g * s * s,
    z: vz * f + vz * skid * s,
    bounces: t - ti < hop ? 1 : 2,
  };
}

/** Glut beim Aufschlag: so schnell (s) klingt das Aufglimmen ab, so viel größer und heller wird der Funke dabei */
export const SPARK_EMBER_TAU = 0.12;
export const SPARK_EMBER_GROW = 1.6;
export const SPARK_EMBER_GLOW = 0.9;
/** … beim zweiten, schwächeren Aufschlag (nach dem Hüpfer) nur so stark */
export const SPARK_EMBER_SECOND = 0.55;

/**
 * Aufglimmen am Boden (0..1): im Moment jedes Aufschlags (`sparkAt`) glüht der Funke als kleine Glut auf und klingt
 * schnell ab – beim zweiten Aufschlag schwächer. Der Shader rechnet dasselbe (ParticleFx.tsx).
 */
export function sparkEmber(vy: number, k: number, g: number, t: number): number {
  const ti = sparkImpact(vy, k, g);
  if (t < ti) return 0;
  const e = Math.exp(-k * ti);
  const up = -(vy * e - g * ti) * SPARK_BOUNCE;
  const hop = (2 * up) / g;
  const flash = (s: number) => (s < 0 ? 0 : Math.exp(-s / SPARK_EMBER_TAU));
  return Math.min(1, flash(t - ti) + SPARK_EMBER_SECOND * flash(t - ti - hop));
}

/** Nachglühen liegengebliebener Funken: so rot (Farbe), so viel ihrer Farbe nehmen sie an, so viel langsamer verglühen sie */
export const SPARK_REST_RED: readonly [number, number, number] = [1, 0.16, 0.04];
export const SPARK_REST_TINT = 0.8;
export const SPARK_REST_SLOW = 0.5;

/**
 * Liegt der Funke nach dem zweiten Aufschlag (`sparkAt`, bounces 2) am Boden, glimmt er rot nach: 0..1 (setzt mit dem
 * Liegenbleiben ein). Der Shader färbt ihn danach zur roten Glut und lässt ihn langsamer verglühen (Exponent
 * SPARK_REST_SLOW auf das Ausblenden).
 */
export function sparkRestGlow(vy: number, k: number, g: number, t: number): number {
  const ti = sparkImpact(vy, k, g);
  const e = Math.exp(-k * ti);
  const up = -(vy * e - g * ti) * SPARK_BOUNCE;
  const lie = ti + (2 * up) / g;
  return t <= lie ? 0 : Math.min(1, (t - lie) / SPARK_EMBER_TAU);
}

/** Ausweichen vor den Funkenbrunnen: wer so nah (m) an einer Funken-Kanone steht, tritt beim ersten Aufprall der Funken so
 * weit (m) von ihr weg – ab so viel s vor dem Aufprall, insgesamt so lange (s) hin und zurück */
export const FOUNTAIN_FLINCH_RADIUS = 1.8;
export const FOUNTAIN_FLINCH_STEP = 0.3;
export const FOUNTAIN_FLINCH_LEAD = 0.1;
export const FOUNTAIN_FLINCH_LEN = 0.7;

/** Kopfschütteln danach (s), wie oft hin und her und wie weit (Rad, um den Hals) – „als wäre nichts gewesen“ */
export const FOUNTAIN_SHAKE_LEN = 0.6;
export const FOUNTAIN_SHAKE_TIMES = 2;
export const FOUNTAIN_SHAKE_TURN = 0.3;
/** … und wischen sich dann mit dem Handrücken über die Stirn (s) */
export const FOUNTAIN_WIPE_LEN = 0.8;
/** … die Hand dabei (Figur-Raum: Anteil der Körpergröße, nach vorn in m; quer von der Seite der Kanone zur anderen in m) */
export const WIPE_HAND: readonly [number, number] = [0.95, 0.13];
export const WIPE_ACROSS: readonly [number, number] = [0.12, -0.06];
/** … danach klopft ihm ein Nachbar (höchstens so weit weg, m) kurz auf die Schulter: Dauer (s) und wie oft */
export const PAT_REACH = 2.4;
export const PAT_LEN = 0.9;
export const PAT_TAPS = 3;
/** … und der Geklopfte nickt dem Nachbarn danach dankbar zu: Dauer (s), Kopfdrehung zu ihm höchstens (rad), Nicken (rad) */
export const THANK_NOD_LEN = 0.7;
export const THANK_NOD_TURN = 0.6;
export const THANK_NOD_DIP = 0.25;
/** … und danach klatschen beide kurz ab (s) */
export const THANK_FIVE_LEN = 0.6;
/** … und stoßen danach kurz die Fäuste in die Luft: Dauer (s), wie oft gestoßen wird */
export const FIST_PUMP_LEN = 0.8;
export const FIST_PUMPS = 2;
/** … die Faust dabei (Figur-Raum: zur Seite in m, Anteil der Körpergröße, nach vorn in m) und wie weit sie stößt (m) */
export const FIST_HAND: readonly [number, number, number] = [0.18, 1.12, 0.08];
export const FIST_PUMP = 0.1;
/**
 * … und das Publikum davor jubelt mit: vorderste Reihe, so weit seitlich (m, |x|) wie die vorderen Fontänen
 * (`EMITTERS.funken` in components/stage/effects/emitters.ts), bis zu FOUNTAIN_CHEER_RADIUS m daneben
 */
export const FOUNTAIN_CHEER_X = 2.9;
export const FOUNTAIN_CHEER_RADIUS = 1.5;
/** … danach klatscht es den Tänzern zu: so lange (s), so schnell (Klatscher je s) */
export const FOUNTAIN_CLAP_LEN = 1.4;
export const FOUNTAIN_CLAP_HZ = 3.5;
/** … und die Tänzer, die zurückgewinkt haben, verbeugen sich danach kurz zum Publikum: Dauer (s), Oberkörper (rad) */
export const FOUNTAIN_BOW_LEN = 0.8;
export const FOUNTAIN_BOW_ANGLE = 0.35;
/**
 * … und werfen danach eine Kusshand: so lange (s); die rechte Hand erst am Mund, dann nach vorn oben geworfen (Figur-Raum:
 * zur Seite in m, Anteil der Körpergröße, nach vorn in m)
 */
export const FOUNTAIN_KISS_LEN = 0.9;
export const FOUNTAIN_KISS_MOUTH: readonly [number, number, number] = [0.04, 0.9, 0.12];
export const FOUNTAIN_KISS_THROWN: readonly [number, number, number] = [0.22, 1.0, 0.45];
/**
 * … und formen danach mit beiden Händen ein Herz zum Publikum: so lange (s); die Hände vor der Brust (Figur-Raum: Abstand
 * jeder Hand zur Mitte in m, Anteil der Körpergröße, nach vorn in m)
 */
export const FOUNTAIN_HEART_LEN = 1.0;
export const FOUNTAIN_HEART_HANDS: readonly [number, number, number] = [0.04, 0.72, 0.3];
/**
 * … und die vorderste Reihe davor fängt sie: dieser Anteil der Leute legt beide Hände vor die Brust (Armwinkel nach vorn
 * und zur Mitte geschwenkt, rad, wie im Publikums-Shader)
 */
export const FOUNTAIN_CATCH_SHARE = 0.6;
export const FOUNTAIN_CATCH_ANGLE = 1.45;
export const FOUNTAIN_CATCH_ROLL = 0.5;
/**
 * … und antwortet auf das Hände-Herz der Tänzer: dieser Anteil der Leute (andere als beim Fangen) hebt beide Hände vor
 * das Gesicht und formt selbst ein Herz (Armwinkel nach vorn oben und zur Mitte geschwenkt, rad); setzt etwas später
 * ein als das Herz der Tänzer (`fountainHeartReply`)
 */
export const FOUNTAIN_HEART_REPLY_SHARE = 0.5;
export const FOUNTAIN_HEART_REPLY_ANGLE = 2.35;
export const FOUNTAIN_HEART_REPLY_ROLL = 0.55;

/** Antwort der vordersten Reihe auf das Hände-Herz (`fountainHeartAt`, 0..1): setzt verzögert ein, endet mit ihm */
export function fountainHeartReply(heart: number): number {
  return heart * heart;
}
/**
 * … ein paar pfeifen dabei auf den Fingern statt zu klatschen: dieser Anteil der Leute, rechte Hand vor dem Mund
 * (Armwinkel nach vorn oben und zur Mitte geschwenkt, rad, wie im Publikums-Shader), die linke hängt
 */
export const FOUNTAIN_WHISTLE_SHARE = 0.2;
export const FOUNTAIN_WHISTLE_ANGLE = 2.05;
export const FOUNTAIN_WHISTLE_ROLL = 0.5;
/**
 * … und die Tänzer winken dem Beifall zurück: rechte Hand über dem Kopf (x, y als Anteil der Figurhöhe, z in m, wie
 * FIST_HAND), schwingt mit FOUNTAIN_WAVE_HZ so weit (m) hin und her
 */
export const FOUNTAIN_WAVE_HAND: readonly [number, number, number] = [0.25, 1.15, 0.15];
export const FOUNTAIN_WAVE_HZ = 2.2;
export const FOUNTAIN_WAVE_SWING = 0.14;
/** … die Hand dabei: Schulterhöhe (Anteil der Körpergröße), wie weit sie sich zwischen den Klopfern hebt (m), und wie weit
 * vor der Mitte des Geklopften sie aufliegt (m, Schulter statt Brust) */
export const PAT_HAND: readonly [number, number, number] = [0.8, 0.07, 0.2];

/**
 * Wie weit die Leute nah an den Funkenbrunnen gerade zurückweichen: 0..1 (hin und zurück), um den ersten Aufprall der
 * Funken (`sparkImpact` des senkrechten Strahls) nach dem Start eines Funken-Einsatzes, sonst 0. `starts` sind die
 * Startzeiten (ms) der Einsätze, `speed`, `drag` und `gravity` die des Emitters.
 */
export function fountainFlinchAt(starts: readonly number[], t: number, speed: number, drag: number, gravity: number): number {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  let best = 0;
  for (const s of starts) {
    const u = ((t - s) / 1000 - impact + FOUNTAIN_FLINCH_LEAD) / FOUNTAIN_FLINCH_LEN;
    if (u > 0 && u < 1) best = Math.max(best, Math.sin(Math.PI * u));
  }
  return best;
}

/**
 * … und schütteln danach kurz den Kopf: -1..1 (Seite und Stärke der Drehung, klingt ab), direkt nach dem Ausweichen
 * (`fountainFlinchAt`) für FOUNTAIN_SHAKE_LEN Sekunden; sonst 0.
 */
export function fountainShakeAt(starts: readonly number[], t: number, speed: number, drag: number, gravity: number): number {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  for (const s of starts) {
    const v = ((t - s) / 1000 - impact + FOUNTAIN_FLINCH_LEAD - FOUNTAIN_FLINCH_LEN) / FOUNTAIN_SHAKE_LEN;
    if (v > 0 && v < 1) return Math.sin(2 * Math.PI * FOUNTAIN_SHAKE_TIMES * v) * (1 - v);
  }
  return 0;
}

/**
 * … und wischen sich danach über die Stirn: `amount` 0..1 (Hand hin, wischen, wieder weg) und `across` 0..1 (wie weit
 * die Hand quer über die Stirn ist), direkt nach dem Kopfschütteln (`fountainShakeAt`); sonst null.
 */
export function fountainWipeAt(
  starts: readonly number[],
  t: number,
  speed: number,
  drag: number,
  gravity: number,
): { amount: number; across: number } | null {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  for (const s of starts) {
    const v = ((t - s) / 1000 - impact + FOUNTAIN_FLINCH_LEAD - FOUNTAIN_FLINCH_LEN - FOUNTAIN_SHAKE_LEN) / FOUNTAIN_WIPE_LEN;
    if (v <= 0 || v >= 1) continue;
    // hin (erstes Viertel), quer über die Stirn (Mitte), wieder runter (letztes Viertel)
    const amount = v < 0.25 ? Math.sin((Math.PI / 2) * (v / 0.25)) : v > 0.75 ? Math.sin((Math.PI / 2) * ((1 - v) / 0.25)) : 1;
    const w = Math.min(1, Math.max(0, (v - 0.25) / 0.5));
    return { amount, across: w * w * (3 - 2 * w) };
  }
  return null;
}

/**
 * … und danach klopft ihm ein Nachbar auf die Schulter: `amount` 0..1 (Hand hin, klopfen, zurück) und `tap` 0..1 (die
 * Hand hebt sich zwischen den PAT_TAPS Klopfern kurz an), direkt nach dem Stirnwischen (`fountainWipeAt`); sonst null.
 */
export function fountainPatAt(
  starts: readonly number[],
  t: number,
  speed: number,
  drag: number,
  gravity: number,
): { amount: number; tap: number } | null {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  for (const s of starts) {
    const v =
      ((t - s) / 1000 - impact + FOUNTAIN_FLINCH_LEAD - FOUNTAIN_FLINCH_LEN - FOUNTAIN_SHAKE_LEN - FOUNTAIN_WIPE_LEN) / PAT_LEN;
    if (v <= 0 || v >= 1) continue;
    const amount = v < 0.2 ? Math.sin((Math.PI / 2) * (v / 0.2)) : v > 0.8 ? Math.sin((Math.PI / 2) * ((1 - v) / 0.2)) : 1;
    // geklopft wird in der Mitte: die Hand hebt sich zwischen den Klopfern und fällt auf die Schulter
    const w = Math.min(1, Math.max(0, (v - 0.2) / 0.6));
    const tap = w > 0 && w < 1 ? Math.abs(Math.sin(Math.PI * PAT_TAPS * w)) : 0;
    return { amount, tap };
  }
  return null;
}

/**
 * … danach dreht der Geklopfte den Kopf zum Nachbarn und nickt ihm dankbar zu: `turn` 0..1 (Kopf hin und zurück) und
 * `nod` 0..1 (einmal nicken, in der Mitte), direkt nach dem Schulterklopfen (`fountainPatAt`); sonst null.
 */
export function fountainThanksAt(
  starts: readonly number[],
  t: number,
  speed: number,
  drag: number,
  gravity: number,
): { turn: number; nod: number } | null {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  for (const s of starts) {
    const v =
      ((t - s) / 1000 - impact + FOUNTAIN_FLINCH_LEAD - FOUNTAIN_FLINCH_LEN - FOUNTAIN_SHAKE_LEN - FOUNTAIN_WIPE_LEN - PAT_LEN) /
      THANK_NOD_LEN;
    if (v <= 0 || v >= 1) continue;
    const turn = v < 0.25 ? Math.sin((Math.PI / 2) * (v / 0.25)) : v > 0.75 ? Math.sin((Math.PI / 2) * ((1 - v) / 0.25)) : 1;
    const w = (v - 0.3) / 0.4;
    return { turn, nod: w > 0 && w < 1 ? Math.sin(Math.PI * w) : 0 };
  }
  return null;
}

/**
 * … und danach klatschen beide kurz ab: 0..1 (Arme hoch, in der Mitte treffen sich die Hände, wieder runter), direkt nach
 * dem Nicken (`fountainThanksAt`); sonst 0.
 */
export function fountainFiveAt(starts: readonly number[], t: number, speed: number, drag: number, gravity: number): number {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  const lead = FOUNTAIN_FLINCH_LEAD - FOUNTAIN_FLINCH_LEN - FOUNTAIN_SHAKE_LEN - FOUNTAIN_WIPE_LEN - PAT_LEN - THANK_NOD_LEN;
  for (const s of starts) {
    const v = ((t - s) / 1000 - impact + lead) / THANK_FIVE_LEN;
    if (v > 0 && v < 1) return Math.sin(Math.PI * v);
  }
  return 0;
}

/**
 * … und danach stoßen beide die Faust in die Luft: `amount` 0..1 (Arm hoch, oben, wieder runter) und `pump` 0..1 (die
 * Faust stößt FIST_PUMPS-mal nach oben), direkt nach dem Abklatschen (`fountainFiveAt`); sonst null.
 */
export function fountainFistAt(
  starts: readonly number[],
  t: number,
  speed: number,
  drag: number,
  gravity: number,
): { amount: number; pump: number } | null {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  const lead =
    FOUNTAIN_FLINCH_LEAD -
    FOUNTAIN_FLINCH_LEN -
    FOUNTAIN_SHAKE_LEN -
    FOUNTAIN_WIPE_LEN -
    PAT_LEN -
    THANK_NOD_LEN -
    THANK_FIVE_LEN;
  for (const s of starts) {
    const v = ((t - s) / 1000 - impact + lead) / FIST_PUMP_LEN;
    if (v <= 0 || v >= 1) continue;
    const amount = v < 0.2 ? Math.sin((Math.PI / 2) * (v / 0.2)) : v > 0.8 ? Math.sin((Math.PI / 2) * ((1 - v) / 0.2)) : 1;
    const w = (v - 0.2) / 0.6;
    return { amount, pump: w > 0 && w < 1 ? Math.abs(Math.sin(Math.PI * FIST_PUMPS * w)) : 0 };
  }
  return null;
}

/**
 * … und das Publikum vor den Fontänen klatscht den Tänzern danach zu (direkt nach den Fäusten, `fountainFistAt`):
 * 0..1 (Hände hoch, klatschen, wieder runter); sonst 0.
 */
export function fountainClapAt(starts: readonly number[], t: number, speed: number, drag: number, gravity: number): number {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  const lead =
    FOUNTAIN_FLINCH_LEAD -
    FOUNTAIN_FLINCH_LEN -
    FOUNTAIN_SHAKE_LEN -
    FOUNTAIN_WIPE_LEN -
    PAT_LEN -
    THANK_NOD_LEN -
    THANK_FIVE_LEN -
    FIST_PUMP_LEN;
  for (const s of starts) {
    const v = ((t - s) / 1000 - impact + lead) / FOUNTAIN_CLAP_LEN;
    if (v <= 0 || v >= 1) continue;
    return v < 0.15 ? Math.sin((Math.PI / 2) * (v / 0.15)) : v > 0.85 ? Math.sin((Math.PI / 2) * ((1 - v) / 0.15)) : 1;
  }
  return 0;
}

/** … danach verbeugen sich die Tänzer dort kurz zum Publikum (0..1, sanft hin und zurück; 0 außerhalb) */
export function fountainBowAt(starts: readonly number[], t: number, speed: number, drag: number, gravity: number): number {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  const lead =
    FOUNTAIN_FLINCH_LEAD -
    FOUNTAIN_FLINCH_LEN -
    FOUNTAIN_SHAKE_LEN -
    FOUNTAIN_WIPE_LEN -
    PAT_LEN -
    THANK_NOD_LEN -
    THANK_FIVE_LEN -
    FIST_PUMP_LEN -
    FOUNTAIN_CLAP_LEN;
  for (const s of starts) {
    const v = ((t - s) / 1000 - impact + lead) / FOUNTAIN_BOW_LEN;
    if (v <= 0 || v >= 1) continue;
    return Math.sin(Math.PI * v) ** 2;
  }
  return 0;
}

/**
 * … und werfen dem Publikum danach eine Kusshand zu: `amount` 0..1 (Hand hoch und wieder runter), `toss` 0..1 (vom Mund
 * nach vorn geworfen); null außerhalb
 */
export function fountainKissAt(
  starts: readonly number[],
  t: number,
  speed: number,
  drag: number,
  gravity: number,
): { amount: number; toss: number } | null {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  const lead =
    FOUNTAIN_FLINCH_LEAD -
    FOUNTAIN_FLINCH_LEN -
    FOUNTAIN_SHAKE_LEN -
    FOUNTAIN_WIPE_LEN -
    PAT_LEN -
    THANK_NOD_LEN -
    THANK_FIVE_LEN -
    FIST_PUMP_LEN -
    FOUNTAIN_CLAP_LEN -
    FOUNTAIN_BOW_LEN;
  for (const s of starts) {
    const v = ((t - s) / 1000 - impact + lead) / FOUNTAIN_KISS_LEN;
    if (v <= 0 || v >= 1) continue;
    const k = Math.min(1, v / 0.25, (1 - v) / 0.25);
    const w = Math.max(0, Math.min(1, (v - 0.4) / 0.3));
    return { amount: k * k * (3 - 2 * k), toss: w * w * (3 - 2 * w) };
  }
  return null;
}

/** … und formen danach mit beiden Händen ein Herz zum Publikum: 0..1 (Hände hin, halten, zurück); 0 außerhalb */
export function fountainHeartAt(starts: readonly number[], t: number, speed: number, drag: number, gravity: number): number {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  const lead =
    FOUNTAIN_FLINCH_LEAD -
    FOUNTAIN_FLINCH_LEN -
    FOUNTAIN_SHAKE_LEN -
    FOUNTAIN_WIPE_LEN -
    PAT_LEN -
    THANK_NOD_LEN -
    THANK_FIVE_LEN -
    FIST_PUMP_LEN -
    FOUNTAIN_CLAP_LEN -
    FOUNTAIN_BOW_LEN -
    FOUNTAIN_KISS_LEN;
  for (const s of starts) {
    const v = ((t - s) / 1000 - impact + lead) / FOUNTAIN_HEART_LEN;
    if (v <= 0 || v >= 1) continue;
    const k = Math.min(1, v / 0.25, (1 - v) / 0.25);
    return k * k * (3 - 2 * k);
  }
  return 0;
}

/** Dauer (s) der ganzen Fontänen-Kette, vom Zurückweichen bis zum Ende des Hände-Herz */
export const FOUNTAIN_CHAIN_LEN =
  FOUNTAIN_FLINCH_LEN +
  FOUNTAIN_SHAKE_LEN +
  FOUNTAIN_WIPE_LEN +
  PAT_LEN +
  THANK_NOD_LEN +
  THANK_FIVE_LEN +
  FIST_PUMP_LEN +
  FOUNTAIN_CLAP_LEN +
  FOUNTAIN_BOW_LEN +
  FOUNTAIN_KISS_LEN +
  FOUNTAIN_HEART_LEN;

/**
 * Die Funken-Einsätze, nach denen die Fontänen-Kette (Schulterklopfen bis Hände-Herz) läuft: ein Einsatz während einer
 * laufenden Kette startet keine neue (Einsätze folgen oft im Abstand weniger Sekunden, die Kette dauert länger) –
 * sonst überlagern sich die Gesten zweier Ketten und keine kommt bis zum Herz.
 */
export function fountainChainStarts(starts: readonly number[]): number[] {
  const out: number[] = [];
  for (const s of [...starts].sort((a, b) => a - b))
    if (!out.length || s >= out[out.length - 1]! + FOUNTAIN_CHAIN_LEN * 1000) out.push(s);
  return out;
}

/**
 * Beginn (ms) des Zurückweichens (`fountainFlinchAt`) des Funken-Einsatzes aus `starts`, dessen Fontänen-Kette gerade
 * läuft; sonst null. Die Paare der Kette (`patPairs`) werden einmal zu diesem Zeitpunkt bestimmt und bis zum Herz
 * behalten – sonst lösen sich die Paare auf, sobald die Tänzer weitergehen.
 */
export function fountainChainFlinchMs(
  starts: readonly number[],
  t: number,
  speed: number,
  drag: number,
  gravity: number,
): number | null {
  const impact = sparkImpact(speed, Math.max(drag, 0.001), gravity);
  let best: number | null = null;
  for (const s of starts) {
    const from = s + (impact - FOUNTAIN_FLINCH_LEAD) * 1000;
    if (t >= from && t < from + FOUNTAIN_CHAIN_LEN * 1000 && (best === null || from > best)) best = from;
  }
  return best;
}

/**
 * Wer wem auf die Schulter klopft: zu jedem, der nah an einer Funken-Kanone stand (`fountainShield`), der nächste
 * Nachbar innerhalb von PAT_REACH, der selbst nicht ausweichen musste – Klopfender → Geklopfter (jeder klopft nur einmal).
 */
export function patPairs(
  positions: Readonly<Record<string, readonly [number, number]>>,
  ids: readonly string[],
  origins: readonly (readonly [number, number, number])[],
): Record<string, string> {
  const near = new Set(ids.filter((id) => positions[id] && fountainShield(positions[id]!, origins, 1)));
  const out: Record<string, string> = {};
  for (const id of ids) {
    if (!near.has(id)) continue;
    const p = positions[id]!;
    let best: string | null = null;
    let bd = PAT_REACH;
    for (const o of ids) {
      const q = positions[o];
      if (!q || near.has(o) || o in out) continue;
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < bd) [best, bd] = [o, d];
    }
    if (best) out[best] = id;
  }
  return out;
}

/**
 * Versatz (m, x/z) für jemanden an `pos`, der vor der nächsten Funken-Kanone (`origins`, x/y/z) zurückweicht: von ihr weg,
 * umso weiter, je näher er steht (am Rand von FOUNTAIN_FLINCH_RADIUS nichts), mal `amount` (0..1, `fountainFlinchAt`).
 */
export function fountainPush(
  pos: readonly [number, number],
  origins: readonly (readonly [number, number, number])[],
  amount: number,
): [number, number] {
  if (amount <= 0) return [0, 0];
  let near: readonly [number, number, number] | null = null;
  let nd = FOUNTAIN_FLINCH_RADIUS;
  for (const o of origins) {
    const d = Math.hypot(pos[0] - o[0], pos[1] - o[2]);
    if (d < nd) {
      nd = d;
      near = o;
    }
  }
  if (!near) return [0, 0];
  const dx = pos[0] - near[0];
  const dz = pos[1] - near[2];
  const len = Math.hypot(dx, dz);
  // genau auf der Kanone: zur Bühnenmitte hin
  const [ux, uz] = len > 1e-6 ? [dx / len, dz / len] : [-Math.sign(near[0]) || 1, 0];
  const k = FOUNTAIN_FLINCH_STEP * amount * (1 - nd / FOUNTAIN_FLINCH_RADIUS);
  return [ux * k, uz * k];
}

/**
 * Schützender Arm beim Zurückweichen (`fountainPush`): wer nah an einer Funken-Kanone steht, hebt den Arm auf ihrer Seite
 * kurz vors Gesicht – `amount` 0..1 (`fountainFlinchAt`, wer näher steht, ganz; am Rand des Umkreises nichts) und die
 * Kanone (x/z), vor der er sich schützt; sonst null.
 */
export function fountainShield(
  pos: readonly [number, number],
  origins: readonly (readonly [number, number, number])[],
  amount: number,
): { amount: number; from: [number, number] } | null {
  if (amount <= 0) return null;
  let near: readonly [number, number, number] | null = null;
  let nd = FOUNTAIN_FLINCH_RADIUS;
  for (const o of origins) {
    const d = Math.hypot(pos[0] - o[0], pos[1] - o[2]);
    if (d < nd) {
      nd = d;
      near = o;
    }
  }
  if (!near) return null;
  return { amount: amount * Math.min(1, 2 * (1 - nd / FOUNTAIN_FLINCH_RADIUS)), from: [near[0], near[2]] };
}

/** … die Hand dabei (Figur-Raum: zur Seite der Kanone, Anteil der Körpergröße, nach vorn in m) knapp vor dem Gesicht */
export const SHIELD_HAND: readonly [number, number, number] = [0.08, 0.9, 0.24];
/** … und kneift dabei die Augen zu (Anteil, um den die gemalten Augen flacher werden, bei vollem Ausweichen) */
export const SHIELD_SQUINT = 0.85;
