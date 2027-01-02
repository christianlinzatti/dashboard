import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, IcosahedronGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { B_STAGE_R, B_STAGE_Z, RUNWAY_HALF_W } from "@/lib/stage/staging";
import { DUELL_CROWD_GAIN, DUELL_CROWD_LOOK } from "@/lib/stage/duell";
import {
  FRONT_LEAP_HEIGHT,
  FRONT_ROW_RADIUS,
  PAT_ANGLE,
  PAT_BACK_DROP,
  PAT_BACK_TILT,
  PAT_DIP,
  PAT_SHRUG,
  PAT_ROLL,
  PAT_TAP,
  THUMBS_ANGLE,
} from "@/lib/stage/name-calls";
import { CHORUS_LEAP_HEIGHT, CHORUS_LEAP_ROWS, CROWD_GROUP_SHARE } from "@/lib/stage/crowd";
import {
  FOUNTAIN_CHEER_RADIUS,
  FOUNTAIN_CHEER_X,
  FOUNTAIN_CLAP_HZ,
  FOUNTAIN_WHISTLE_ANGLE,
  FOUNTAIN_CATCH_SHARE,
  FOUNTAIN_CATCH_ANGLE,
  FOUNTAIN_CATCH_ROLL,
  FOUNTAIN_HEART_REPLY_SHARE,
  FOUNTAIN_HEART_REPLY_ANGLE,
  FOUNTAIN_HEART_REPLY_ROLL,
  FOUNTAIN_WHISTLE_ROLL,
  FOUNTAIN_WHISTLE_SHARE,
} from "@/lib/stage/sparks";
import {
  STAR_GLITTER_CATCH_ANGLE,
  STAR_GLITTER_CATCH_ROLL,
  STAR_GLITTER_SHOW_ANGLE,
  STAR_GLITTER_SHOW_ROLL,
  STAR_GLITTER_LEAN,
  STAR_GLITTER_LEAN_DIP,
  STAR_GLITTER_SNAP_SPREAD,
  STAR_GLITTER_SNAP_LEN,
  STAR_GLITTER_PEEK_RISE,
  STAR_GLITTER_HEAD_RADIUS,
  STAR_GLITTER_REACH,
} from "@/lib/stage/laser-glitzer";
import { HEART_RAIN_RADIUS, SPARK_HEART_CENTER } from "@/lib/stage/laser-funken";
/** so viele Fans halten höchstens ein Schild hoch (Crowd.tsx); so nah (m) steht ein Nachbar, so hoch (Armwinkel) greift er */
export const SIGN_HOLDERS_MAX = 12;
const ELBOW_REACH = 1.3;
const ELBOW_ANGLE = 1.75;
export const MAX = 520;
/** Die Menge steht tiefer als die Bühne (Bühnenkante ≈ 1 m hoch): Köpfe knapp unter Podesthöhe, Hände darüber */
export const BASE_Y = -1.1;

/** Gemeinsame Bewegungslogik für Silhouetten und Lichter (gleiche Person → gleiche Armhaltung). */
export const MOTION = /* glsl */ `
  uniform float uBeats, uTakt, uTime, uHands, uJump, uPhones, uSway, uBaseY, uMosh, uClap, uWave, uSing, uArme, uCircle, uRunway, uExitAge, uSwing, uFist, uPunch, uLeap, uRaise, uFrontLeap, uFrontHold, uFrontUp, uHolderCount, uSignBow, uRain, uThumbs, uPat, uPatTap, uPatSide, uPatBack, uPatBackTap, uClapRate, uSprung, uClapThrow, uChorusLeap, uCheer, uFountCheer, uFountPump, uFountClap, uFountCatch, uFountHeart, uGlitterLook, uGlitterCatch, uGlitterShow, uGlitterLean, uGlitterSnap, uClapKind, uJumpKind, uHandsKind, uSchirme;
  /** Plätze der Schilderträger (x, z), die ersten uHolderCount gelten */
  uniform vec2 uHolders[${SIGN_HOLDERS_MAX}];
  uniform vec3 uCam;
  uniform vec3 uKreis;
  /** Rap: x = wie weit alle in der Hocke sind („Alle runter!“), y = Geldregen, alle greifen nach den Scheinen (je 0..1) */
  uniform vec2 uRap;
  /** Rudern (lib/stage/rudern.ts), je 0..1: x = jeder rückt an seinen Platz in der Reihe, y = alle sitzen, z = Oberkörper vor (1) und zurück (−1), w = Hände am Bauch */
  uniform vec4 uRudern;
  /** Sitzplatz (x, z) und ob er in einer Reihe liegt (1) oder der eigene Platz an der Seite ist (0) – jede Geometrie der Menge braucht ihn */
  attribute vec3 aSitz;
  /** Rufe (menge-rufe.ts), je 0..1: x = „Ohoho“, alle schwenken beide Arme; y = vor dem Drop zappeln die Hände; z = Doubletime, alle nicken */
  uniform vec3 uRufe;
  /** nach der Punchline: Arme oben, Hüpfer (je 0..1) und die Zahl, die die Leute auslost */
  uniform vec3 uReakt;
  uniform vec2 uDuelFrom, uDuelTo; uniform float uDuelBeats, uDuelLook;
  /** Zuschauergruppen (gruppenAt): wie weit der Moment läuft; wie sehr die linke bzw. rechte Hälfte im Bild dran ist */
  uniform float uTeam; uniform vec2 uTeamSides;
  const float PI = 3.14159265;
  const float ARM = 0.58;
  /** Arm mit Regenschirm: Hand vor dem Gesicht */
  const float SCHIRM_ARM = 2.05;
  const vec2 SHOULDER = vec2(0.26, 1.38);

  /** Schwenken und Wiegen je Schlag (Anteil von PI): in vier Schlägen hin und her, im Walzer je Takt zu einer Seite */
  float wiege() { return uTakt < 3.5 ? 1.0 / 3.0 : 0.5; }

  /** La-Ola dieser Person (je Vertex in main() gesetzt): die Welle läuft alle zwei Takte von links nach rechts */
  float gOla = 0.0;
  float ola(vec3 spot) {
    if (uWave <= 0.001) return 0.0;
    float across = atan(spot.x, spot.y) / 4.0 + 0.5;
    float ph = fract(uBeats / (2.0 * uTakt) - across);
    return uWave * smoothstep(0.0, 0.05, ph) * smoothstep(0.17, 0.06, ph);
  }
  /**
   * Wie sehr diese Person mitgeht (prep() setzt es): vorne voll, nach hinten bis 45 %, an den Rändern bis 60 % – und
   * jedes Grüppchen (Zellen von 2,2 m) hat seine eigene Laune (×0,75…1,25). So entstehen Cluster statt eines Musters.
   */
  float gZeal = 1.0;
  /** Verzögerung dieser Person gegenüber dem Schlag (Schläge): je Grüppchen bis ¼, dazu ein wenig je Person */
  float gLag = 0.0;
  /** Applaus im Abgang: setzt vorne zuerst ein und läuft nach hinten durch (je Grüppchen etwas versetzt), 0..1 */
  float gStart = 1.0;
  /** vorderste Reihe (1) bis gut 6 m vor der Bühne, dahinter 0: springt zum letzten Namensruf und fasst sich an den Händen */
  float gFront = 0.0;
  /** trägt diese Person ein Schild (1)? Nur die Silhouetten wissen es (Attribut aSign), sonst 0 */
  float gSign = 0.0;
  /** Nachbar eines Schilderträgers in der vordersten Reihe: auf dieser Seite (−1 links, 1 rechts) fasst er den Ellbogen */
  float gElbow = 0.0;
  /** … überhaupt Nachbar eines Schilderträgers der vordersten Reihe (1): klatscht zur Verbeugung des Schilds über dem Kopf */
  float gNear = 0.0;
  /** Hände mit Funken des zerfallenen Herzens (0..1, unter dem Herz): zur Schale zusammengelegt hochgehalten */
  float gCup = 0.0;
  /** Glitzer aus dem Stern auf dem Kopf (0..1, unter dem Stern): schaut kurz hoch und greift mit einer Hand danach */
  float gGlit = 0.0;
  /** vorderste Reihe vor einer Fontäne, während die Tänzer dort die Faust stoßen (0..1): jubelt mit */
  float gFount = 0.0;
  /** … dieselben Leute klatschen den Tänzern danach zu (0..1) */
  float gFountClap = 0.0;
  /** … und fangen danach die Kusshand der Tänzer (0..1, nur ein Teil der Leute): beide Hände vor die Brust */
  float gFountCatch = 0.0;
  /** … und antworten auf das Hände-Herz der Tänzer mit einem eigenen (0..1, die anderen Leute): Herz vor dem Gesicht */
  float gFountHeart = 0.0;
  /**
   * Fassungen dieser Person (crowdKindsAt): Klatschen 0 über dem Kopf, 1 vor der Brust, 2 doppelt auf 2 und 4; Springen
   * 0 Hüpfen, 1 Pogo, 2 Wippen, 3 Stampfen; Hände 0 hoch, 1 Faust pumpen, 2 Wellen, 3 Herz, 4 Armwippen – manche Grüppchen tanzen die nächste
   */
  /** Zuschauergruppen: diese Person ist gerade dran (0..1, sonst wartet sie) */
  float gTeam = 0.0;
  /** hält einen offenen Regenschirm (0..1): main() setzt es aus dem Attribut aSchirm */
  float gSchirm = 0.0;
  /** wie weit der Schirm auf ist; a: Platz in der Reihe des Öffnens (0 = hat keinen, schirmTraeger) */
  float schirmAuf(float a) { return a > 0.0 ? smoothstep(a * 0.85, a * 0.85 + 0.15, uSchirme) : 0.0; }
  float gClapK = 0.0;
  float gJumpK = 0.0;
  float gHandsK = 0.0;
  /** Grüppchen für Arm in Arm: Abstand ihrer Reihe von der Bühnenmitte, Winkel ihrer Mitte und wo darin man steht (−1..1) */
  vec3 gruppe(vec2 s) {
    float reihe = (floor(length(s) / 0.95) + 0.5) * 0.95;
    float bogen = 2.6 / reihe;
    float a = atan(s.x, s.y) / bogen;
    return vec3(reihe, (floor(a) + 0.5) * bogen, fract(a) * 2.0 - 1.0);
  }
  float gRand = 0.0;
  /** die vorderen Reihen (1 bis gut 7 m, bei 10 m 0) */
  float gVorn = 0.0;
  /** 1, wenn k die Fassung n ist */
  float isKind(float k, float n) { return 1.0 - step(0.5, abs(k - n)); }
  float hc(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
  void prep(vec3 spot, vec4 r) {
    gOla = ola(spot);
    gVorn = smoothstep(10.0, 7.0, length(spot.xy));
    if (uArme > 0.001) gRand = gruppe(spot.xy).z;
    vec2 cell = floor(spot.xy / 2.2);
    float alt = step(${(1 - CROWD_GROUP_SHARE).toFixed(2)}, hc(cell + 31.0));
    gClapK = mod(uClapKind + alt, 3.0);
    // Stampfen (Techno) und Armwippen (Rap) wechseln nicht reihum: dort stampfen alle, und ein paar Grüppchen pumpen die Faust
    gJumpK = uJumpKind > 2.5 ? 3.0 : mod(uJumpKind + alt, 3.0);
    gHandsK = uHandsKind > 3.5 ? mix(4.0, 1.0, alt) : mod(uHandsKind + alt, 4.0);
    // Zuschauergruppen: die Grenze läuft durch die Mitte; geklatscht wird über dem Kopf, damit man es von hinten sieht
    gTeam = uTeam * (spot.x < 0.0 ? uTeamSides.x : uTeamSides.y);
    gClapK = uTeam > 0.5 ? 0.0 : gClapK;
    float depth = mix(1.0, 0.45, smoothstep(5.5, 12.5, length(spot.xy)));
    float edge = mix(1.0, 0.6, smoothstep(1.1, 2.0, abs(atan(spot.x, spot.y))));
    gZeal = depth * edge * (0.75 + 0.5 * hc(cell));
    gLag = 0.25 * hc(cell + 17.0) + 0.06 * r.z;
    float late = 0.1 * max(length(spot.xy) - 4.9, 0.0) + 0.3 * hc(cell + 5.0) + 0.15 * r.w;
    gStart = uExitAge < 0.0 ? 1.0 : smoothstep(late, late + 0.35, uExitAge);
    gFront = smoothstep(${(FRONT_ROW_RADIUS + 0.4).toFixed(2)}, ${(FRONT_ROW_RADIUS - 0.4).toFixed(2)}, length(spot.xy));
    gElbow = 0.0;
    gNear = 0.0;
    float atFount = uFountCheer > 0.001 || uFountClap > 0.001 || uFountCatch > 0.001 || uFountHeart > 0.001
      ? gFront * smoothstep(${FOUNTAIN_CHEER_RADIUS.toFixed(2)}, ${(FOUNTAIN_CHEER_RADIUS * 0.4).toFixed(2)}, abs(abs(spot.x) - ${FOUNTAIN_CHEER_X.toFixed(2)}))
      : 0.0;
    gFount = uFountCheer * atFount;
    gFountClap = uFountClap * atFount;
    gFountCatch = uFountCatch * atFount * step(${(1 - FOUNTAIN_CATCH_SHARE).toFixed(2)}, r.y);
    gFountHeart = uFountHeart * atFount * step(${(1 - FOUNTAIN_HEART_REPLY_SHARE).toFixed(2)}, r.x);
    gCup = uRain > 0.001
      ? uRain * smoothstep(${HEART_RAIN_RADIUS.toFixed(2)}, ${(HEART_RAIN_RADIUS * 0.6).toFixed(2)}, distance(spot.xy, vec2(${SPARK_HEART_CENTER[0].toFixed(3)}, ${SPARK_HEART_CENTER[2].toFixed(3)})))
      : 0.0;
    gGlit = uGlitterLook > 0.001
      ? uGlitterLook * smoothstep(${STAR_GLITTER_HEAD_RADIUS.toFixed(2)}, 0.3, distance(spot.xy, vec2(${SPARK_HEART_CENTER[0].toFixed(3)}, ${SPARK_HEART_CENTER[2].toFixed(3)})))
      : 0.0;
    if ((uFrontHold > 0.001 || uSignBow > 0.001 || uThumbs > 0.001 || uPat > 0.001 || uPatBack > 0.001) && gFront > 0.01) {
      // rechts der Person (Blick zur Bühne) liegt in der Welt (f.y, -f.x), wie in toWorld
      vec2 f = normalize(-spot.xy);
      vec2 right = vec2(f.y, -f.x);
      for (int i = 0; i < ${SIGN_HOLDERS_MAX}; i++) {
        if (float(i) >= uHolderCount) break;
        vec2 d = uHolders[i] - spot.xy;
        float l = length(d);
        if (l > 0.05 && l < ${ELBOW_REACH.toFixed(2)} && length(uHolders[i]) < ${(FRONT_ROW_RADIUS + 0.4).toFixed(2)})
          { gElbow = sign(dot(d, right)); gNear = 1.0; }
      }
    }
  }
  /** jubelt nach dieser Punchline (0 oder 1): vorne jeder Dritte, jedes Mal andere */
  float gelost(vec4 r) { return step(fract(r.x * 7.31 + r.z * 3.7 + uReakt.z), 0.34 * gVorn); }
  /** vorne gehen mehr Hände hoch als hinten */
  float handsUp(vec4 r) { return step(r.x, uHands * clamp(gZeal * 1.1, 0.35, 1.15)); }
  float hasPhone(vec4 r) { return step(r.y, uPhones); }
  /** Klatscher sind andere Leute als die mit erhobenen Händen (vom anderen Ende der Zufallswerte) */
  float clapper(vec4 r) {
    return max(step(1.0 - uClap, r.x) * (1.0 - handsUp(r)) * gStart, gTeam * step(0.08, r.x));
  }
  /** Klatschen über dem Kopf der Nachbarn eines Schilderträgers (0..1: wie weit die Arme oben sind) */
  /** Daumen hoch zum Schild: nur die Nachbarn der Schildhalter in der ersten Reihe (rechte Hand mit Daumen) */
  float thumbShow() { return uThumbs * gFront * gNear * (1.0 - gSign); }
  /**
   * Schulterklopfen (shoulderPatAt): nur der Nachbar, dem der Schilderträger gerade zunickt (Schilderträger auf Seite
   * uPatSide), mit dem Arm auf dessen Seite
   */
  float pat(float side) { return uPat * gFront * gNear * (1.0 - gSign) * step(0.5, gElbow * uPatSide) * step(0.5, side * gElbow); }
  /** … der Schilderträger federt bei jedem Klopfer in den Knien ein (m, nach unten; Silhouette und Schild) */
  float patDip() { return ${PAT_DIP.toFixed(3)} * uPat * uPatTap * gFront; }
  /** … danach klopft der Schilderträger einmal zurück, mit dem Arm zum Nachbarn (der hat ihn auf Seite uPatSide) */
  float patBack(float side) { return uPatBack * gFront * gSign * step(0.5, -side * uPatSide); }
  /** … das Schild hält er dabei nur mit der anderen Hand: es kippt zur freien Seite und sinkt etwas */
  float patBackTilt() { return ${PAT_BACK_TILT.toFixed(3)} * uPatBack * uPatSide * gFront; }
  /** … und der Nachbar zuckt unter dem Klaps mit der Schulter auf der Seite des Schilderträgers */
  float shrug(float side) {
    return ${PAT_SHRUG.toFixed(3)} * uPatBackTap * gFront * gNear * (1.0 - gSign) * step(0.5, gElbow * uPatSide) * step(0.5, side * gElbow);
  }
  float patBackDrop() { return ${PAT_BACK_DROP.toFixed(3)} * uPatBack * gFront; }
  float overheadClap() { return smoothstep(0.0, 0.35, uSignBow) * gFront * gNear * (1.0 - gSign); }
  /** Beifall an den Fontänen: ein paar pfeifen auf den Fingern statt zu klatschen (0..1) */
  float whistler(vec4 r) {
    return gFountClap * step(${(1 - FOUNTAIN_WHISTLE_SHARE).toFixed(2)}, r.w) * (1.0 - gSign) * (1.0 - hasPhone(r));
  }
  /** Flocke gefangen und gezeigt (0..1): wer gegriffen hat, öffnet die Hand zur Seite (zum Nachbarn) */
  float glitShow(vec4 r) { return gGlit * uGlitterShow * (1.0 - gSign) * (1.0 - hasPhone(r)); }
  /**
   * … wer selbst keine zeigt (Handy in der Hand), beugt sich danach zur gezeigten Flocke (0..1) – für alle Teile der
   * Person gleich (Handy, Armband, Schild gehen mit): darum ohne gSign und mit eigenem Bereich statt gGlit (das gilt nur
   * für Leute ohne Handy)
   */
  float glitLean(vec4 r, vec2 spot) {
    if (uGlitterLean < 0.001) return 0.0;
    float d = distance(spot, vec2(${SPARK_HEART_CENTER[0].toFixed(3)}, ${SPARK_HEART_CENTER[2].toFixed(3)}));
    return uGlitterLean * smoothstep(${STAR_GLITTER_HEAD_RADIUS.toFixed(2)}, 0.3, d) * hasPhone(r);
  }
  /** eigener Zeitpunkt des Fotoblitzes je Person 0..1 (wie own in glitterSnapFlash) */
  float glitOwn(vec4 r) { return fract(sin(r.y * 53.1 + r.w * 7.7) * 43758.5453); }
  /** Abstand zum eigenen Fotoblitz in Blitzlängen (0..1 während des Blitzes, danach größer) */
  float glitSnapD(vec4 r) {
    return (uGlitterSnap - glitOwn(r) * ${STAR_GLITTER_SNAP_SPREAD.toFixed(3)}) / ${STAR_GLITTER_SNAP_LEN.toFixed(3)};
  }
  /** … nach dem Blitz schaut jeder aufs Display (wie glitterSnapLook, mal glitLean: klingt mit dem Vorbeugen aus) */
  float glitPeek(vec4 r, vec2 spot) {
    if (uGlitterSnap <= 0.0) return 0.0;
    return smoothstep(0.0, 1.0, clamp((glitSnapD(r) - 1.0) / ${STAR_GLITTER_PEEK_RISE.toFixed(3)}, 0.0, 1.0)) * glitLean(r, spot);
  }
  /**
   * Arm in Arm: wie weit dieser Arm um den Nachbarn liegt. Am Rand des Grüppchens hängt der äußere, und wer ein Handy hochhält oder
   * ein Schild trägt, behält es
   */
  float arme(vec4 r, float side) { return uArme * (1.0 - gSign) * (1.0 - step(0.0, side) * hasPhone(r)) * step(-0.45, side * gRand); }
  /** „Alle runter!“: einer nach dem anderen geht in die Hocke, hinten kommen nicht alle ganz hinunter; hoch springen alle zugleich */
  float hocke(vec4 r) { return (0.75 + 0.25 * r.y) * smoothstep(r.x * 0.45, r.x * 0.45 + 0.55, uRap.x); }
  /** Rudern: wie weit diese Person sitzt – vorne zuerst, nach hinten läuft es durch; auf springen alle fast zugleich */
  float sitzt(vec4 r) {
    float ab = 0.45 * clamp((length(aSitz.xy) - 4.8) / 8.0, 0.0, 1.0) + 0.15 * r.x;
    return smoothstep(ab, ab + 0.4, uRudern.y);
  }
  /** tiefste Lage eines einzelnen erhobenen Arms: steil nach oben, nie schräg nach vorn gestreckt (sähe in der Menge nach einem Gruß aus) */
  const float ARM_STEIL = 2.7;
  /** Hüpfer und Armstöße dieser Person seit Songbeginn: einer je Schlag, in sehr schnellen Songs auf jeden zweiten (menge-tempo.ts) */
  float huepfer() { return (uBeats - gLag) * uSprung; }
  /** 1 genau auf dem Schlag, dazwischen 0 */
  float stoss() { return pow(1.0 - abs(sin(PI * huepfer())), 3.0); }
  /** 1, wenn die Hände zusammenkommen (clapRateAt): auf jeden Schlag, im Anlauf doppelt so oft, in schnellen Songs auf 2 und 4 */
  float klatscher() { return pow(1.0 - abs(sin(PI * (uBeats * uClapRate + 0.5 * step(uClapRate, 0.75)))), 3.0); }
  /** einzelne Faust zwischen den Stößen angezogen (0..1): der Arm knickt ein und wird kürzer, statt sich nach vorn zu strecken */
  float faustZug(vec4 r, float side) {
    float faust = step(0.0, side) * isKind(gHandsK, 1.0) * (1.0 - stoss());
    float wippen = max(step(0.0, side), step(0.66, r.z)) * isKind(gHandsK, 4.0) * stoss();
    float zug = max(faust, wippen) * (1.0 - max(uRufe.x, uRufe.y)) * (1.0 - clapper(r));
    zug = mix(zug, 1.0 - uPunch, uFist * step(0.0, side));
    return zug * handsUp(r) * (1.0 - gSign) * (1.0 - step(0.0, side) * hasPhone(r));
  }
  /** Armwinkel: 0 = hängt, ~2,75 = gestreckt nach oben (leicht nach vorn) */
  float armAngle(vec4 r, float side) {
    float pump = 2.6 + 0.32 * min(gZeal, 1.1) * sin(huepfer() * 2.0 * PI + r.z * 1.7);
    // Faust pumpen: die rechte stößt auf jeden Schlag hoch, die linke hängt; Wellen: beide Arme ruhig oben (armRoll)
    float punch = stoss();
    pump = mix(pump, side > 0.0 ? ARM_STEIL + 0.2 * punch : 0.45, isKind(gHandsK, 1.0));
    pump = mix(pump, 2.72, isKind(gHandsK, 2.0));
    // Herz: beide Hände vor dem Gesicht (wie die Antwort an den Fontänen)
    pump = mix(pump, ${FOUNTAIN_HEART_REPLY_ANGLE.toFixed(2)}, isKind(gHandsK, 3.0));
    // Armwippen: ein Arm (bei jedem Dritten beide) schräg oben, auf jeden Schlag drückt die flache Hand nach unten
    pump = mix(pump, side > 0.0 || r.z > 0.66 ? ARM_STEIL + 0.2 * (1.0 - punch) : 0.5, isKind(gHandsK, 4.0));
    // „Ohoho“: beide Arme ruhig oben
    pump = mix(pump, 2.72, uRufe.x);
    // vor dem Drop: gestreckt nach oben statt im Takt
    pump = mix(pump, 2.8, uRufe.y);
    float up = handsUp(r) * pump;
    // Klatschen über dem Kopf, vor der Brust oder doppelt vor dem Gesicht
    up = mix(up, mix(mix(2.45, 1.3, isKind(gClapK, 1.0)), 1.9, isKind(gClapK, 2.0)), clapper(r));
    // „Zugabe!“: wer die Hände oben hat, stößt die rechte Faust zu jeder Silbe in die Luft
    if (side > 0.0) up = mix(up, ARM_STEIL + 0.2 * uPunch, uFist * handsUp(r));
    if (side > 0.0) up = mix(up, 2.78 + 0.06 * sin(uTime * 1.3 + r.z * 6.0), hasPhone(r));
    up = mix(up, 2.95, gOla);
    // Sprung zur Zugabe: alle recken das linke Handgelenk mit dem Armband hoch
    if (side < 0.0) up = mix(up, 2.8 + 0.08 * sin(r.z * 9.0), uRaise);
    // Schluss: die vorderste Reihe fasst sich an den Händen (Arme schräg nach unten zu den Nachbarn) und reißt sie hoch
    // neben einem Schilderträger: auf seiner Seite nur bis zu seinem Ellbogen (er reckt die Arme zum Stiel)
    float reachUp = side * gElbow > 0.5 ? ${ELBOW_ANGLE.toFixed(2)} : 2.5;
    up = mix(up, mix(0.75, reachUp, uFrontUp), uFrontHold * gFront * (1.0 - gSign));
    // … wer dort ein Schild trägt, hält es stattdessen mit beiden Händen gerade über den Kopf
    up = mix(up, 2.9, uFrontHold * gFront * gSign);
    // Verbeugung des Schilds zur Band: die Nachbarn reißen beide Arme hoch und klatschen einmal über dem Kopf
    up = mix(up, 2.7, overheadClap());
    // … nach dem Wippen des Schilds: rechter Arm kurz schräg nach vorn oben, Daumen hoch zum Schilderträger
    if (side > 0.0) up = mix(up, ${THUMBS_ANGLE.toFixed(2)}, thumbShow());
    // Funken in den Händen: beide Hände vor dem Gesicht zur Schale zusammengelegt hochgehalten (lassen die Nachbarn los)
    up = mix(up, 2.3, gCup * (1.0 - gSign));
    // Refrain-Einsatz nach dem Anlauf: alle Klatscher reißen die Arme hoch (nicht die Schilderträger)
    up = mix(up, 2.85 + 0.08 * sin(r.y * 11.0), uClapThrow * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // Hälse-Stoß der Band: die meisten reißen kurz beide Arme hoch und jubeln
    up = mix(up, 2.8 + 0.1 * sin(r.w * 13.0), uCheer * step(0.3, r.x) * gZeal * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // Fäuste der Tänzer an den Funkenfontänen: die vorderste Reihe davor reißt die Arme hoch und stößt im selben Takt mit
    up = mix(up, 2.55 + 0.3 * uFountPump + 0.06 * sin(r.w * 11.0), gFount * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // … und klatscht ihnen danach zu: Hände vor dem Gesicht, schneller als im Takt
    up = mix(up, 2.2, gFountClap * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // … ein paar pfeifen dabei auf den Fingern: rechte Hand vor den Mund, die linke hängt
    up = mix(up, side > 0.0 ? ${FOUNTAIN_WHISTLE_ANGLE.toFixed(2)} : 0.25, whistler(r));
    // … und fangen die Kusshand der Tänzer: beide Hände vor die Brust
    up = mix(up, ${FOUNTAIN_CATCH_ANGLE.toFixed(2)}, gFountCatch * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // … und antworten auf das Hände-Herz der Tänzer: beide Hände vor dem Gesicht zum Herz
    up = mix(up, ${FOUNTAIN_HEART_REPLY_ANGLE.toFixed(2)}, gFountHeart * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // Glitzer aus dem Stern: wer hochschaut, streckt eine Hand danach (je Person die linke oder die rechte) …
    float grab = gGlit * step(0.0, side * (r.z - 0.5)) * (1.0 - gSign) * (1.0 - hasPhone(r));
    up = mix(up, ${STAR_GLITTER_REACH.toFixed(2)}, grab);
    // … fängt eine Flocke und zieht die geschlossene Hand zur Brust
    up = mix(up, ${STAR_GLITTER_CATCH_ANGLE.toFixed(2)}, grab * uGlitterCatch);
    // … und zeigt sie dem Nachbarn: die offene Hand vor dem Körper zur Seite
    up = mix(up, ${STAR_GLITTER_SHOW_ANGLE.toFixed(2)}, grab * uGlitterShow);
    // Schulterklopfen: der Arm zum Schilderträger geht los vom Ellbogen, nur wenig nach vorn (seitlich hoch in armRoll)
    up = mix(up, ${PAT_ANGLE.toFixed(2)}, pat(side));
    // … und der Schilderträger klopft zurück: eine Hand vom Stiel, seitlich hoch zur Schulter des Nachbarn
    up = mix(up, ${PAT_ANGLE.toFixed(2)}, patBack(side));
    // Arm in Arm: beide Arme um die Schultern der Nachbarn
    up = mix(up, ${PAT_ANGLE.toFixed(2)}, arme(r, side));
    // Hocke: die Arme liegen vorn auf den Knien; Geldregen: vier von fünf greifen abwechselnd mit beiden Händen in die Luft
    float frei = (1.0 - gSign) * (1.0 - step(0.0, side) * hasPhone(r));
    up = mix(up, 0.95, hocke(r) * frei);
    up = mix(up, 2.62 + 0.26 * side * sin(PI * uBeats * 0.5 + r.z * 6.3), uRap.y * step(r.w, 0.8) * frei);
    // Rudern: beide Hände vorn am Riemen, zum Zug an den Bauch
    up = mix(up, mix(1.25, 1.05, uRudern.w), sitzt(r) * frei);
    // Punchline: beide Arme hoch
    up = mix(up, 2.8 + 0.1 * sin(r.w * 13.0), uReakt.x * gelost(r) * frei);
    // Regenschirm in der rechten Hand: sonst nichts
    if (side > 0.0) up = mix(up, SCHIRM_ARM, gSchirm);
    return max(up, 0.12);
  }
  /** Klatschen: beide Arme schwingen zur Mitte, die Hände treffen sich auf jedem Schlag */
  float armRoll(vec4 r, float side) {
    float hit = klatscher();
    // doppelt auf 2 und 4: zwei kurze Klatscher kurz hintereinander (nicht im schnellen Anlauf-Takt)
    float f2 = fract((uBeats - gLag) * 0.5);
    float twice = max(exp(-pow((f2 - 0.5) / 0.035, 2.0)), exp(-pow((f2 - 0.62) / 0.035, 2.0)));
    hit = mix(hit, twice, isKind(gClapK, 2.0) * step(uClapRate, 1.5) * step(3.5, uTakt));
    // Walzer: auf der Eins wiegen, geklatscht wird auf Zwei und Drei
    if (uTakt < 3.5 && uClapRate < 1.5) hit *= step(0.5, mod(floor(uBeats + 0.5), 3.0));
    float clap = side * clapper(r) * (1.0 - hasPhone(r)) * (0.12 + 0.5 * hit) * (1.0 - gOla);
    // Wellen: wer die Hände oben hat, schwenkt beide Arme gemeinsam von Seite zu Seite (über zwei Schläge)
    float waveArms = handsUp(r) * max(isKind(gHandsK, 2.0), uRufe.x) * (1.0 - hasPhone(r)) * mix(0.38, 0.5, uRufe.x) * sin(PI * wiege() * (uBeats - gLag));
    // Beifall für die Tänzer an den Funkenfontänen: schnelles Klatschen, unabhängig vom Takt (Songzeit, je Person versetzt)
    float fastHit = pow(1.0 - abs(sin(PI * (uTime * ${FOUNTAIN_CLAP_HZ.toFixed(2)} + r.z))), 3.0);
    clap = mix(clap, side * (0.12 + 0.5 * fastHit), gFountClap * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // Ballade: Feuerzeuge und Handy-Taschenlampen schwenken gemeinsam im Takt (links auf 1, rechts auf 3)
    float swing = step(0.0, side) * hasPhone(r) * uSwing * 0.38 * sin(PI * wiege() * (uBeats - 0.3 * gLag));
    // gefasste Hände der vordersten Reihe: beide Arme zur Seite, zu den Nachbarn
    float hold = mix(-side * mix(0.95, 0.55, uFrontUp), side * 0.16, gSign);
    // über dem Kopf: die Hände treffen sich genau, wenn das Schild am tiefsten verneigt ist
    float over = side * (0.05 + 0.32 * pow(uSignBow, 3.0));
    // vor dem Drop zappeln die erhobenen Hände, immer stärker
    waveArms += handsUp(r) * uRufe.y * uRufe.y * 0.2 * sin(uTime * 21.0 + r.z * 40.0 + side);
    float heart = handsUp(r) * isKind(gHandsK, 3.0) * (1.0 - uRufe.x) * (1.0 - hasPhone(r)) * side * ${FOUNTAIN_HEART_REPLY_ROLL.toFixed(2)};
    float roll = mix(mix(mix(clap + swing + waveArms + heart, hold, uFrontHold * gFront), over, overheadClap()), side * 0.42, gCup * (1.0 - gSign));
    // … zum V gespreizt
    roll = mix(roll, -side * 0.32, uClapThrow * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // Kusshand gefangen: beide Hände vor der Brust, zur Mitte geschwenkt
    roll = mix(roll, side * ${FOUNTAIN_CATCH_ROLL.toFixed(2)}, gFountCatch * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // Herz-Antwort: beide Hände vor dem Gesicht zur Mitte, bis sie sich berühren
    roll = mix(roll, side * ${FOUNTAIN_HEART_REPLY_ROLL.toFixed(2)}, gFountHeart * (1.0 - gSign) * (1.0 - hasPhone(r)));
    // Flocke gefangen: die Hand vor die Brust, zur Mitte geschwenkt
    float caught = gGlit * uGlitterCatch * step(0.0, side * (r.z - 0.5)) * (1.0 - gSign) * (1.0 - hasPhone(r));
    roll = mix(roll, side * ${STAR_GLITTER_CATCH_ROLL.toFixed(2)}, caught);
    // … und die Hand zum Zeigen nach außen geschwenkt
    roll = mix(roll, -side * ${STAR_GLITTER_SHOW_ROLL.toFixed(2)}, step(0.0, side * (r.z - 0.5)) * glitShow(r));
    // Daumen hoch: der rechte Arm zeigt gerade nach vorn
    roll = side > 0.0 ? mix(roll, 0.0, thumbShow()) : roll;
    // Pfeifen auf den Fingern: die rechte Hand zur Mitte vor den Mund, die linke ruhig
    roll = mix(roll, side > 0.0 ? side * ${FOUNTAIN_WHISTLE_ROLL.toFixed(2)} : 0.0, whistler(r));
    // Schulterklopfen: Arm seitlich hoch zur Schulter des Schilderträgers, die Hand federt zu jedem Klopfen herunter
    roll = mix(roll, side * (${PAT_ROLL.toFixed(2)} - ${PAT_TAP.toFixed(2)} * uPatTap), pat(side));
    roll = mix(roll, side * (${PAT_ROLL.toFixed(2)} - ${PAT_TAP.toFixed(2)} * uPatBackTap), patBack(side));
    roll = mix(roll, side * ${PAT_ROLL.toFixed(2)}, arme(r, side));
    // Rudern: die Hände liegen vorn zusammen, die Ellbogen gehen beim Zug nach außen
    roll = mix(roll, side * mix(0.34, 0.2, uRudern.w), sitzt(r) * (1.0 - gSign));
    // Punchline: zum V gespreizt
    roll = mix(roll, -side * 0.3, uReakt.x * gelost(r) * (1.0 - gSign) * (1.0 - hasPhone(r)));
    return mix(roll, side * 0.2, gSchirm * step(0.0, side));
  }
  /** Armpunkt (Grundhaltung: hängend) an die aktuelle Armhaltung: erst heben (um x), dann zur Mitte schwingen (um z) */
  vec3 armXform(vec3 p, float side, vec4 r) {
    float a = -armAngle(r, side);
    vec3 pivot = vec3(side * SHOULDER.x, SHOULDER.y, 0.0);
    vec3 q = p - pivot;
    q.y *= 1.0 - 0.36 * faustZug(r, side);
    // beim Rudern zieht der gebeugte Arm die Hände an den Bauch
    q.y *= 1.0 - (0.1 + 0.45 * uRudern.w) * sitzt(r) * (1.0 - gSign);
    q = vec3(q.x, q.y * cos(a) - q.z * sin(a), q.y * sin(a) + q.z * cos(a));
    float th = armRoll(r, side);
    q = vec3(q.x * cos(th) - q.y * sin(th), q.x * sin(th) + q.y * cos(th), q.z);
    // Schulterzucken: der ganze Arm geht mit der Schulter kurz hoch
    return pivot + q + vec3(0.0, shrug(side), 0.0);
  }
  /** Mitte von Circle Pit, Moshkreis und Wall of Death (links vor der Bühne, neben dem Laufsteg) */
  const vec2 PIT = vec2(-3.0, 8.4);
  /** Moshpit: nur vor der Bühnenmitte (vorne, nicht zu weit seitlich) */
  float pit(vec3 spot) {
    float vorn = uMosh * smoothstep(9.5, 6.5, length(spot.xy)) * smoothstep(3.6, 1.8, abs(spot.x));
    vec2 d = abs(spot.xy - PIT);
    float gasse = smoothstep(2.2, 1.3, d.x) * smoothstep(4.2, 3.2, d.y);
    return max(vorn, uKreis.y * mix(smoothstep(3.2, 2.2, length(d)), gasse, uKreis.z));
  }
  /** Springen: versetzt je Grüppchen; wer nicht springt (vor allem hinten), wippt in den Knien */
  float hop(vec4 r) {
    float beat = abs(sin(PI * huepfer()));
    // Pogo: mehr Leute, höher; Wippen: niemand hebt ab, alle federn tiefer in den Knien
    float pogo = isKind(gJumpK, 1.0);
    float jumps = step(r.w, (0.25 + 0.75 * uJump) * min(gZeal, 1.0) * (1.0 + 0.4 * pogo)) * (1.0 - isKind(gJumpK, 2.0));
    // Stampfen: gesprungen wird nur beim Drop
    float stampf = isKind(gJumpK, 3.0);
    jumps *= mix(1.0, smoothstep(0.85, 1.0, uJump), stampf);
    float bob = mix(0.035, 0.07, max(isKind(gJumpK, 2.0), stampf)) * beat * max(uJump, uHands * 0.5) * (1.0 - jumps);
    float height = mix(0.2, 0.3, pogo);
    // Zuschauergruppen: die Hälfte, die dran ist, federt mit
    bob += 0.09 * beat * gTeam;
    // letztes „be!“ der Zugabe-Rufe: alle springen gemeinsam einmal hoch (statt im eigenen Takt)
    return mix(uJump * jumps * beat * height * min(gZeal, 1.1) + bob, 0.3 * uLeap, step(0.001, uLeap)) + 0.2 * uReakt.y * gelost(r) - hocke(r) * (0.62 + 0.03 * beat) - 0.2 * sitzt(r);
  }
  /** letzter Namensruf: die vorderste Reihe springt einmal gemeinsam hoch */
  /** Refrain-Einsatz nach dem Anlauf: die vorderen Reihen springen mit hochgerissenen Armen (nach hinten weniger) */
  float chorusLeap(vec3 spot) {
    return ${CHORUS_LEAP_HEIGHT.toFixed(3)} * uChorusLeap * smoothstep(${CHORUS_LEAP_ROWS.toFixed(2)}, ${(CHORUS_LEAP_ROWS - 2.5).toFixed(2)}, length(spot.xy));
  }
  float frontLeap(vec3 spot) {
    return ${FRONT_LEAP_HEIGHT.toFixed(3)} * uFrontLeap * smoothstep(${(FRONT_ROW_RADIUS + 0.4).toFixed(2)}, ${(FRONT_ROW_RADIUS - 0.4).toFixed(2)}, length(spot.xy));
  }
  /** Nicken im Takt (Rad, nach vorn): vorne kräftiger, alle etwas versetzt */
  float nod(vec4 r) {
    float e = clamp(uHands * 0.6 + uJump + uClap * 0.5 + uRufe.z, 0.0, 1.0) * (1.0 - gOla);
    return 0.16 * e * gZeal * pow(abs(sin(PI * (huepfer() - r.w * 0.08))), 3.0);
  }
  float swayX(vec4 r, vec3 spot, float y) {
    // Mitsingen: alle schwenken gemeinsam im Takt (ein Schwung über zwei Schläge), weiter ausholend
    float own = uTime * 1.25 + r.z * 2.0 + spot.x * 0.3;
    float together = uBeats * PI * wiege();
    // Stampfen: auf jeden Schlag das Gewicht aufs andere Bein, der ganze Körper geht mit
    float tritt = 0.09 * isKind(gJumpK, 3.0) * uJump * cos(PI * (uBeats - gLag)) * smoothstep(0.75, 1.3, y);
    return tritt + sin(mix(own, together, uSing)) * (0.07 + 0.08 * uSing + 0.07 * uArme) * uSway * max(y - 0.8, 0.0);
  }
  /** Blickrichtung der Person (in place() gesetzt): zur Bühne, im Circle-Pit in Laufrichtung */
  vec2 gFace = vec2(0.0, -1.0);
  /**
   * Platz einer Person: Laufsteg und B-Bühne bleiben frei (wer dort stünde, rückt zur Seite); im Circle-Pit rennen
   * alle in gleichem Tempo um eine leere Mitte
   */
  vec2 place(vec2 s) {
    vec2 runDir = vec2(0.0);
    float running = 0.0;
    if (uRunway > 0.5) {
      vec2 d = s - vec2(0.0, ${B_STAGE_Z.toFixed(2)});
      float r = length(d);
      float keep = ${(B_STAGE_R + 0.35).toFixed(2)};
      float halfW = ${(RUNWAY_HALF_W + 0.3).toFixed(2)};
      if (r < keep) s = vec2(0.0, ${B_STAGE_Z.toFixed(2)}) + d / max(r, 0.001) * (keep + (keep - r) * 0.5);
      else if (s.y < ${B_STAGE_Z.toFixed(2)} && abs(s.x) < halfW) s.x = (s.x < 0.0 ? -1.0 : 1.0) * (halfW + (halfW - abs(s.x)) * 0.5);
    }
    // Arm in Arm: Grüppchen rücken zu kurzen Reihen zusammen, Schulter an Schulter
    if (uArme > 0.001) {
      vec3 g = gruppe(s);
      float r2 = mix(length(s), g.x, 0.85);
      float a2 = mix(atan(s.x, s.y), g.y, 0.6);
      s = mix(s, r2 * vec2(sin(a2), cos(a2)), uArme);
    }
    if (uCircle > 0.001) {
      vec2 d = s - PIT;
      float r = length(d);
      float w = uCircle * smoothstep(3.2, 2.5, r);
      if (w > 0.0) {
        // die Mitte bleibt leer: alle rücken in den Ring
        float rr = 1.6 + 0.5 * r;
        float a = atan(d.y, d.x) - uTime * 2.4 / rr;
        s = mix(s, PIT + rr * vec2(cos(a), sin(a)), w);
        // im Uhrzeigersinn: die Läufer schauen tangential nach vorn
        runDir = vec2(sin(a), -cos(a));
        running = w;
      }
    }
    vec2 toStage = normalize(-s);
    // Wall of Death: die Menge teilt sich, zwischen beiden Hälften steht eine Gasse zur Bühne hin offen; dann rennen sie aufeinander zu
    if (uKreis.z > 0.5) {
      vec2 d = s - PIT;
      float seite = d.x < 0.0 ? -1.0 : 1.0;
      // rechts endet der Platz am Laufsteg
      float weit = seite > 0.0 ? mix(3.0, 2.0, uRunway) : 3.2;
      float q = min(abs(d.x) / weit, 1.0);
      float enden = smoothstep(4.4, 3.6, abs(d.y));
      float w = enden * smoothstep(1.0, 0.8, q);
      float ziel = mix(q * mix(1.0, 0.35 + 0.65 * q, uKreis.y), mix(1.35 / weit, 1.0, q), uKreis.x);
      if (q < 1.0) s.x = PIT.x + seite * weit * mix(q, ziel, enden);
      toStage = normalize(mix(toStage, vec2(-seite, 0.0), 0.95 * w * max(uKreis.x, 0.7 * uKreis.y)) + vec2(0.0, -0.0001));
    }
    // Moshkreis: wer im Kreis steht, weicht an den Rand und schaut hinein; dann rücken alle zur Mitte auf
    if (uKreis.z < 0.5 && uKreis.x + uKreis.y > 0.001) {
      vec2 d = s - PIT;
      float r = length(d);
      float w = smoothstep(4.0, 3.2, r);
      vec2 dir = d / max(r, 0.001);
      if (r < 4.0) s = PIT + dir * mix(r * mix(1.0, 0.4 + 0.15 * r, uKreis.y), max(r, 2.1 + 0.3 * r), uKreis.x);
      toStage = normalize(mix(toStage, -dir, 0.9 * w * max(uKreis.x, 0.7 * uKreis.y)) + vec2(0.0001, 0.0));
    }
    // Rudern: in langen Reihen hintereinander, alle schauen zur Bühne
    if (uRudern.x > 0.001) {
      // wer keinen Platz in einer Reihe hat, setzt sich dort hin, wo er steht (neben den Laufsteg, nicht darauf)
      float reihe = aSitz.z * uRudern.x;
      s = mix(s, aSitz.xy, reihe);
      toStage = normalize(mix(normalize(-s), vec2(0.0, -1.0), reihe));
    }
    gFace = running > 0.0 ? normalize(mix(toStage, runDir, smoothstep(0.0, 0.6, running))) : toStage;
    return s;
  }
  /** Personen-Koordinaten → Welt: zur Bühnenmitte gedreht, in den Graben gestellt, nahe an der Kamera eingezogen */
  /**
   * Duell im Instrumentalteil: Blickrichtung f zu dem gedreht, der gerade dran ist (jeder etwas später, verstärkt und
   * begrenzt, damit man es auch von hinten sieht)
   */
  vec2 duelFace(vec2 f, vec2 me, vec4 r) {
    vec2 tgt = mix(uDuelFrom, uDuelTo, smoothstep(0.0, 1.0, uDuelBeats - r.x * 0.8));
    vec2 d = normalize(tgt - me);
    float a = clamp(atan(dot(d, vec2(f.y, -f.x)), dot(d, f)) * ${DUELL_CROWD_GAIN.toFixed(2)}, -${DUELL_CROWD_LOOK.toFixed(2)}, ${DUELL_CROWD_LOOK.toFixed(2)}) * uDuelLook;
    // rechts der Person liegt (f.y, -f.x)
    return sin(a) * vec2(f.y, -f.x) + cos(a) * f;
  }
  vec3 toWorld(vec3 p, vec3 spot, vec4 r) {
    spot = vec3(place(spot.xy), spot.z);
    if (uDuelLook > 0.001) gFace = duelFace(gFace, spot.xy, r);
    vec2 f = gFace;
    float near = smoothstep(1.2, 2.1, distance(spot.xy, uCam.xz));
    p.x += swayX(r, spot, p.y);
    // zur gezeigten Glitzer-Flocke vorbeugen: oberhalb der Hüfte zur Mitte des Glitzers, dabei etwas tiefer
    float lean = glitLean(r, spot.xy);
    if (lean > 0.001) {
      vec2 d = vec2(${SPARK_HEART_CENTER[0].toFixed(3)}, ${SPARK_HEART_CENTER[2].toFixed(3)}) - spot.xy;
      float l = length(d);
      vec2 dir = d / max(l, 0.001) * smoothstep(0.1, 0.4, l);
      float k = ${STAR_GLITTER_LEAN.toFixed(3)} * lean * max(p.y - 0.8, 0.0);
      // rechts der Person liegt (f.y, -f.x), vorn f – wie unten beim Umrechnen in die Welt
      p.x += k * dot(dir, vec2(f.y, -f.x));
      p.z += k * dot(dir, f);
      p.y -= ${STAR_GLITTER_LEAN_DIP.toFixed(3)} * k * length(dir);
    }
    // Rudern: im Sitzen aus der Hüfte vor und zurück (der Hallenboden liegt dann auf dieser Höhe der Person)
    float sz = sitzt(r);
    if (sz > 0.001) {
      float a = sz * uRudern.z * mix(0.52, 0.64, r.y) * (uRudern.z > 0.0 ? 1.0 : 0.8);
      vec2 q = p.yz - vec2(1.02, 0.0);
      p.yz = vec2(1.02, 0.0) + vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
    }
    p *= spot.z * near;
    // Moshpit: Leute rempeln sich (seitlich und vor/zurück), höher und wilder springen
    float m = pit(spot);
    vec2 shove = m * vec2(sin(uTime * 5.3 + r.z * 23.0) * 0.32, cos(uTime * 4.1 + r.x * 17.0) * 0.22);
    float extra = m * abs(sin(PI * (uBeats * 1.5 * uSprung + r.w * 3.0))) * 0.22;
    return vec3(
      spot.x + shove.x + p.x * f.y + p.z * f.x,
      uBaseY + p.y + (hop(r) + extra + gOla * 0.24 + frontLeap(spot) + chorusLeap(spot)) * near,
      spot.y + shove.y - p.x * f.x + p.z * f.y
    );
  }
`;

/** Daumen: Größe (m) und Ansatz an der Hand (Personen-Koordinaten, rechter Arm hängend) */
const THUMB_SIZE = [0.035, 0.035, 0.1] as const;
export const THUMB_AT = [0.26, 0.84, 0.02] as const;

/** Person aus Rumpf, Kopf und Armen; mit `thumb` (nur das Publikum, Crowd.tsx) dazu der Daumen der rechten Hand */
export function personGeometry({ thumb = false } = {}) {
  const part = (g: BufferGeometry, id: number) => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.deleteAttribute("uv");
    flat.setAttribute("aPart", new BufferAttribute(new Float32Array(flat.getAttribute("position").count).fill(id), 1));
    return flat;
  };
  const arm = (side: number) => new CylinderGeometry(0.04, 0.032, 0.58, 5).translate(side * 0.26, 1.38 - 0.29, 0);
  return mergeGeometries([
    // Rumpf als flacher Sechskant (rundere Silhouette als ein Quader)
    part(new CylinderGeometry(0.2, 0.16, 0.62, 6).scale(1, 1, 0.6).translate(0, 1.13, 0), 0),
    part(new IcosahedronGeometry(0.115, 1).translate(0, 1.57, 0), 0),
    part(arm(-1), 1),
    part(arm(1), 2),
    // Daumen der rechten Hand: hängt der Arm, zeigt er nach vorn – beim Daumen-hoch-Winkel (THUMBS_ANGLE) nach oben.
    // Sonst auf einen Punkt in der Hand zusammengezogen (Crowd.tsx, thumbShow)
    ...(thumb
      ? [part(new BoxGeometry(...THUMB_SIZE).translate(THUMB_AT[0], THUMB_AT[1], THUMB_AT[2] + THUMB_SIZE[2] / 2), 3)]
      : []),
  ]);
}
