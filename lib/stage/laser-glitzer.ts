import { SPARK_HEART_CENTER, sparkRand, smooth } from "@/lib/stage/laser-funken";

/**
 * Der Funke aus der hochgehaltenen Hand platzt als Stern, sein Glitzer regnet auf die Menge.
 */

/** Ein Funke steigt aus den Händen-Schalen (Höhe der Hände, m) senkrecht auf, ab diesem Anteil des Fensters (die Hände
 * leuchten dann, `heartRainAt`) */
export const CUP_SPARK_FROM_Y = 1.5;

const CUP_SPARK_AT = 0.39;

/** … bis zu diesem Anteil steigt er, dann zerplatzt er in einen Stern aus so vielen Strahlen, so lang (m) */
const CUP_SPARK_RISE = 0.47;

export const STAR_BURST_RAYS = 8;

export const STAR_BURST_LEN = 0.35;

/**
 * Zum letzten Ton steigt aus den zur Schale gelegten Händen unter dem Herz (`heartRainAt`) ein einzelner Funke senkrecht
 * nach oben – bis dorthin, wo das Herz war, zuerst schnell, dann langsamer – und zerplatzt oben in einen kleinen Stern
 * (`burst` 0..1: wie weit die Strahlen gewachsen sind, `starBurstRays`). Lage (Welt, m) und Leuchten 0..1, sonst null.
 * `w` Anteil des Fensters bis Songende (`leadCollapseAt`).
 */
export function cupSparkAt(w: number): { x: number; y: number; z: number; glow: number; burst: number } | null {
  if (w <= CUP_SPARK_AT || w >= 1) return null;
  const u = (w - CUP_SPARK_AT) / (1 - CUP_SPARK_AT);
  const r = Math.min(1, (w - CUP_SPARK_AT) / (CUP_SPARK_RISE - CUP_SPARK_AT));
  const rise = 1 - (1 - r) * (1 - r);
  const burst = w <= CUP_SPARK_RISE ? 0 : (w - CUP_SPARK_RISE) / (1 - CUP_SPARK_RISE);
  return {
    x: SPARK_HEART_CENTER[0],
    y: CUP_SPARK_FROM_Y + (SPARK_HEART_CENTER[1] - CUP_SPARK_FROM_Y) * rise,
    z: SPARK_HEART_CENTER[2],
    // beim Zerplatzen hell, dann verglühen die Strahlen
    glow: Math.min(1, u * 6) * (burst > 0 ? 1 - 0.7 * burst * burst : 1 - 0.3 * r),
    burst,
  };
}

/**
 * Strahlen des zerplatzten Funkens (`cupSparkAt`), `burst` 0..1: je Strahl Richtung (rad, in der Ebene quer zur Bühne,
 * 0 = nach oben) und Länge (m) – gleichmäßig rundum, schnell herausgeschossen, dann langsamer; dazu die Farbe
 * (`starRayTint`)
 */
export function starBurstRays(burst: number): Array<{ angle: number; length: number; tint: number; band: number }> {
  if (burst <= 0) return [];
  const grow = 1 - (1 - burst) ** 3;
  return Array.from({ length: STAR_BURST_RAYS }, (_, i) => ({
    angle: (i / STAR_BURST_RAYS) * Math.PI * 2,
    length: STAR_BURST_LEN * grow,
    ...starRayTint(i, burst),
  }));
}

/** Welcher Strahl über einer Person steht: so hoch (m) wirkt der Stern über der Menge – weiter seitlich, flacher */
export const STAR_RAY_HEIGHT = 0.6;

/**
 * Index des Sternstrahls über einer Person, die `dx` m (quer zur Bühne) neben der Mitte des Sterns steht: direkt darunter
 * der senkrechte (0), rechts die im Uhrzeigersinn folgenden, links die letzten. Das Publikum rechnet dasselbe im Shader
 * (Armbänder blitzen in der Farbe dieses Strahls, Crowd.tsx).
 */
export function starRayAbove(dx: number): number {
  const i = Math.floor(Math.atan2(dx, STAR_RAY_HEIGHT) / ((2 * Math.PI) / STAR_BURST_RAYS) + 0.5);
  return ((i % STAR_BURST_RAYS) + STAR_BURST_RAYS) % STAR_BURST_RAYS;
}

/** Sternstrahlen färben sich reihum ein: der letzte beginnt bei diesem Anteil des Zerplatzens … */
export const STAR_TINT_SPREAD = 0.55;

/** … und jeder braucht so lange (Anteil), bis er ganz in seiner Farbe leuchtet */
export const STAR_TINT_LEN = 0.3;

/** Farben der LED-Armbänder im Publikum (Crowd.tsx: uA, uB, uC) – die Strahlen nehmen sie der Reihe nach an */
export const STAR_TINT_BANDS = 3;

/**
 * Farbe eines Sternstrahls: aus dem Weiß des Funkens (tint 0) reihum im Uhrzeigersinn in die Farbe eines Armbands
 * (`band`: 0 = uA, 1 = uB, 2 = uC wie im Publikum) – der Stern trägt die Farben der Menge, die ihn hochgeschickt hat
 */
export function starRayTint(i: number, burst: number): { tint: number; band: number } {
  const from = (i / Math.max(STAR_BURST_RAYS - 1, 1)) * STAR_TINT_SPREAD;
  const u = Math.min(Math.max((burst - from) / STAR_TINT_LEN, 0), 1);
  return { tint: u * u * (3 - 2 * u), band: i % STAR_TINT_BANDS };
}

/** Glitzer aus dem Stern: so viele Flitter je Strahl, ab diesem Anteil des Zerplatzens lösen sie sich von den Spitzen … */
export const STAR_GLITTER_PER_RAY = 5;

export const STAR_GLITTER_FROM = 0.12;

/** … und rieseln so tief (m; vom Stern bis auf die Köpfe der Menge), in so viel ihrer Zeit bis Songende sind sie unten
 * (danach liegen sie dort), so weit treiben sie zur Seite */
export const STAR_GLITTER_DROP = 3.4;

const STAR_GLITTER_FALL = 0.55;

const STAR_GLITTER_DRIFT = 0.25;

/**
 * Flitter des zerplatzten Sterns (`cupSparkAt`, `burst` 0..1): jeder löst sich (etwas versetzt) von einer Strahlspitze,
 * fliegt noch ein Stück nach außen und rieselt dann flatternd auf die Köpfe – in der Farbe seines Strahls (`band`,
 * `tint` wie `starRayTint`). Lage relativ zur Sternmitte (m, x quer, y hoch), `sparkle` 0..1 funkelt (aus `burst`, also
 * aus der Songzeit), `fade` 0..1. Vor dem Ablösen leer.
 */
export function starGlitter(
  burst: number,
): Array<{ dx: number; dy: number; band: number; tint: number; sparkle: number; fade: number }> {
  if (burst <= STAR_GLITTER_FROM) return [];
  const out: Array<{ dx: number; dy: number; band: number; tint: number; sparkle: number; fade: number }> = [];
  for (let i = 0; i < STAR_BURST_RAYS * STAR_GLITTER_PER_RAY; i++) {
    const ray = i % STAR_BURST_RAYS;
    const from = STAR_GLITTER_FROM + 0.15 * sparkRand(i, 11);
    const u = (burst - from) / (1 - from);
    if (u <= 0) continue;
    const angle = (ray / STAR_BURST_RAYS) * Math.PI * 2;
    // Ablösepunkt: auf dem Strahl, eher außen
    const r0 = STAR_BURST_LEN * (0.55 + 0.45 * sparkRand(i, 12));
    const out1 = r0 + 0.25 * Math.sqrt(u) * (0.5 + 0.5 * sparkRand(i, 13));
    const v = Math.min(1, u / STAR_GLITTER_FALL);
    const fall = STAR_GLITTER_DROP * (0.75 + 0.25 * sparkRand(i, 14)) * v * v;
    const flutter = STAR_GLITTER_DRIFT * v * Math.sin(v * 9 + sparkRand(i, 15) * 6.28);
    const { tint, band } = starRayTint(ray, burst);
    out.push({
      dx: Math.sin(angle) * out1 + flutter,
      dy: Math.cos(angle) * out1 - fall,
      band,
      tint,
      sparkle: 0.5 + 0.5 * Math.sin(burst * 60 + sparkRand(i, 16) * 6.28),
      fade: Math.min(1, u * 5) * (1 - 0.5 * u * u),
    });
  }
  return out;
}

/** Glitzer auf den Köpfen: in diesem Umkreis (m, waagerecht um die Sternmitte) landen die Flitter */
export const STAR_GLITTER_HEAD_RADIUS = 1.2;

/** … ab diesem Anteil des Zerplatzens kommen die ersten auf Kopfhöhe an, hier sind alle unten */
const STAR_GLITTER_LAND_FROM = 0.5;

const STAR_GLITTER_LAND_TO = 0.68;

/** … ab diesem Anteil lassen alle die Hände wieder sinken und schauen geradeaus (bis Songende) */
const STAR_GLITTER_DOWN_FROM = 0.9;

/** Wer Glitzer abbekommt, legt den Kopf so weit (rad) in den Nacken und schaut kurz zum Stern hoch, schon nach so viel
 * Anteil des Zerplatzens ab den ersten Flocken ganz oben (rascher als der Glitzer selbst: man schaut beim ersten auf) */
export const STAR_GLITTER_LOOK = 0.5;

const STAR_GLITTER_LOOK_RISE = 0.06;

/** … und streckt dabei eine Hand nach den Flittern aus (Armwinkel, fast senkrecht nach oben) */
export const STAR_GLITTER_REACH = 2.75;

/** … fängt eine Flocke: ab diesem Anteil des Zerplatzens (kurz nach dem Hochgreifen) in so viel Anteil die Hand
 * geschlossen zur Brust gezogen (Armwinkel nach vorn, zur Mitte geschwenkt) */
export const STAR_GLITTER_CATCH_FROM = 0.6;

const STAR_GLITTER_CATCH_RISE = 0.06;

export const STAR_GLITTER_CATCH_ANGLE = 1.7;

export const STAR_GLITTER_CATCH_ROLL = 0.55;

/**
 * Flocke gefangen: die hochgestreckte Hand (`STAR_GLITTER_REACH`) schließt sich und wird zur Brust gezogen – 0..1, bis
 * der Glitzer liegt (`STAR_GLITTER_LAND_TO`), dann wieder herunter; sonst 0.
 */
export function starGlitterCatchAt(burst: number): number {
  const pull = smooth(STAR_GLITTER_CATCH_FROM, STAR_GLITTER_CATCH_FROM + STAR_GLITTER_CATCH_RISE, burst);
  return pull * (1 - smooth(STAR_GLITTER_DOWN_FROM, 1, burst));
}

/** … und zeigt die Flocke dem Nachbarn: ab diesem Anteil des Zerplatzens (die Hand ist an der Brust) in so viel Anteil
 * die offene Hand zur Seite geschwenkt (Armwinkel, nach außen gedreht), den Kopf so weit (rad) mit zur Hand gedreht */
export const STAR_GLITTER_SHOW_FROM = 0.74;

const STAR_GLITTER_SHOW_RISE = 0.06;

export const STAR_GLITTER_SHOW_ANGLE = 1.45;

export const STAR_GLITTER_SHOW_ROLL = 0.6;

export const STAR_GLITTER_SHOW_LOOK = 0.5;

/**
 * Flocke zeigen: die gefangene Hand (`starGlitterCatchAt`) öffnet sich und schwenkt zur Seite, zum Nachbarn – 0..1, bis
 * der Glitzer liegt (wie das Fangen), dann wieder herunter; sonst 0.
 */
export function starGlitterShowAt(burst: number): number {
  const open = smooth(STAR_GLITTER_SHOW_FROM, STAR_GLITTER_SHOW_FROM + STAR_GLITTER_SHOW_RISE, burst);
  return open * (1 - smooth(STAR_GLITTER_DOWN_FROM, 1, burst));
}

/** … und wer selbst keine Flocke zeigt (Handy in der Hand), beugt sich kurz danach zur gezeigten Flocke: so viel Anteil des
 * Zerplatzens später, in so viel Anteil vorgebeugt, so weit (m je m Höhe über der Hüfte) zur Mitte des Glitzers, dabei
 * so viel tiefer (Anteil davon) */
export const STAR_GLITTER_LEAN_LAG = 0.03;

const STAR_GLITTER_LEAN_RISE = 0.06;

export const STAR_GLITTER_LEAN = 0.28;

export const STAR_GLITTER_LEAN_DIP = 0.35;

/**
 * Zur gezeigten Flocke beugen: die Nachbarn ohne Flocke (`starGlitterShowAt`) neigen sich kurz nach dem Zeigen zur Mitte
 * des Glitzers – 0..1, wieder zurück, wenn die Hände sinken; sonst 0.
 */
export function starGlitterLeanAt(burst: number): number {
  const from = STAR_GLITTER_SHOW_FROM + STAR_GLITTER_LEAN_LAG;
  return smooth(from, from + STAR_GLITTER_LEAN_RISE, burst) * (1 - smooth(STAR_GLITTER_DOWN_FROM, 1, burst));
}

/** … und fotografieren die Flocke dabei: in diesem Abschnitt des Zerplatzens blitzt jedes Display einmal auf – je Person
 * zu einem eigenen Zeitpunkt (Versatz bis STAR_GLITTER_SNAP_SPREAD des Abschnitts), so lange (Anteil des Abschnitts) */
const STAR_GLITTER_SNAP_FROM = 0.8;

const STAR_GLITTER_SNAP_TO = 0.95;

export const STAR_GLITTER_SNAP_SPREAD = 0.55;

export const STAR_GLITTER_SNAP_LEN = 0.45;

/**
 * Fortschritt des Fotografierens (als Uniform an den Shader): 0..1 im Abschnitt STAR_GLITTER_SNAP_FROM..TO, danach weiter
 * über 1 bis zum Ende des Zerplatzens (für den Blick aufs Display, `glitterSnapLook`), vorher 0
 */
export function starGlitterSnapAt(burst: number): number {
  if (burst <= STAR_GLITTER_SNAP_FROM || burst >= 1) return 0;
  return (burst - STAR_GLITTER_SNAP_FROM) / (STAR_GLITTER_SNAP_TO - STAR_GLITTER_SNAP_FROM);
}

/**
 * Blitz eines Displays (wie im Shader der Handys): `snap` aus `starGlitterSnapAt`, `own` 0..1 je Person – 0..1, sofort
 * hell und dann gleichmäßig abklingend, einmal je Person; sonst 0.
 */
export function glitterSnapFlash(snap: number, own: number): number {
  if (snap <= 0) return 0;
  const d = (snap - own * STAR_GLITTER_SNAP_SPREAD) / STAR_GLITTER_SNAP_LEN;
  return d <= 0 || d >= 1 ? 0 : 1 - d;
}

/** … nach dem eigenen Blitz schaut jeder aufs Display: in so viel (Anteil eines Blitzes) gesenkt, so weit (rad) nickt der
 * Kopf dafür nach vorn */
export const STAR_GLITTER_PEEK_RISE = 0.4;

export const STAR_GLITTER_PEEK = 0.35;

/**
 * Blick aufs Display nach dem eigenen Fotoblitz (`glitterSnapFlash`): 0..1, steigt nach dem Blitz an und bleibt, bis
 * das Vorbeugen endet (mit `lean` aus `starGlitterLeanAt` multipliziert, dort klingt er weich aus); sonst 0.
 */
export function glitterSnapLook(snap: number, own: number, lean: number): number {
  if (snap <= 0) return 0;
  const d = (snap - own * STAR_GLITTER_SNAP_SPREAD) / STAR_GLITTER_SNAP_LEN;
  const k = Math.max(0, Math.min(1, (d - 1) / STAR_GLITTER_PEEK_RISE));
  return k * k * (3 - 2 * k) * lean;
}

/**
 * Blick zum Stern: 0..1, ab den ersten Glitzerflocken auf Kopfhöhe hoch, nach den letzten wieder hinunter (kurz, mit
 * dem Glitzer verbunden, `starGlitterHeadsAt`).
 */
export function starGlitterLookAt(burst: number): number {
  const up = smooth(STAR_GLITTER_LAND_FROM, STAR_GLITTER_LAND_FROM + STAR_GLITTER_LOOK_RISE, burst);
  const down = smooth(STAR_GLITTER_DOWN_FROM, 1, burst);
  return up * (1 - down);
}

/**
 * Wie sehr die Haare und Kappen unter dem Stern glitzern (0..1): setzt ein, wenn die Flitter (`starGlitter`) auf
 * Kopfhöhe ankommen, und bleibt bis zum Songende. Das Publikum funkelt dort in den Farben der Strahlen (Crowd.tsx).
 */
export function starGlitterHeadsAt(burst: number): number {
  return smooth(STAR_GLITTER_LAND_FROM, STAR_GLITTER_LAND_TO, burst);
}
