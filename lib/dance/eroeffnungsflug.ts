import { showTime } from "@/lib/stage/vorspann";
import { easeInOut, mix3 } from "./formations";
import type { Cam, Choreography } from "./typen";

/** Eröffnung: so viele Takte (höchstens 8 s) fliegt die Kamera zum Songstart über das Publikum auf die Bühne */
export const OPENING_BARS = 3;
/** Startpunkt der Drohne: hoch und seitlich hinter dem Publikum */
const OPENING_START: Cam = { pos: [-5.5, 7.5, 21], target: [0, 1.4, 0], fov: 34 };

/** Abend in einer Musikrichtung: von hier sieht man seinen Namen auf der Rückwand groß und ganz (weiter hinten verschluckt ihn der Nebel) */
const ABEND_CAM: Cam = { pos: [0, 3, 10.4], target: [0, 2.3, -1.5], fov: 40 };
/** Anflug dorthin: so viele Takte vor dem dunklen Takt beginnt er, so weit in ihm (Takte) ist er da */
const ABEND_VOR_BARS = 0.75;
const ABEND_IN_BARS = 0.5;
/** Danach in so vielen Takten weiter in die normale Einstellung – fertig, bevor die erste Phrase schneidet */
const ABEND_WEITER_BARS = 1;

const mischen = (a: Cam, b: Cam, w: number): Cam => ({
  pos: mix3(a.pos, b.pos, w),
  target: mix3(a.target, b.target, w),
  fov: a.fov + (b.fov - a.fov) * w,
});

/** Eröffnung des Abends (lib/stage/eroeffnung.ts): die Drohne fliegt vor die Wand, bleibt auf dem Namen und schiebt langsam heran */
function abendFahrt(c: Choreography, t: number, cam: Cam): Cam | null {
  const e = c.staging?.eroeffnung;
  if (!e) return null;
  const ab = Math.max(0, e.startMs - ABEND_VOR_BARS * c.barMs);
  const ende = e.endMs + ABEND_WEITER_BARS * c.barMs;
  if (t < ab || t >= ende) return null;
  const heran = Math.min(1, (t - ab) / (e.endMs - ab));
  const vorn: Cam = { ...ABEND_CAM, pos: [ABEND_CAM.pos[0], ABEND_CAM.pos[1], ABEND_CAM.pos[2] - 0.8 * heran] };
  // ohne Vorspann beginnt der Song gleich vor der Wand
  const da = e.startMs + ABEND_IN_BARS * c.barMs;
  if (c.vorspann && t < da) return mischen(wartend(ab), vorn, easeInOut((t - ab) / (da - ab)));
  return t < e.endMs ? vorn : mischen(vorn, cam, easeInOut((t - e.endMs) / (ende - e.endMs)));
}

/** Hierhin fliegt die Drohne zur letzten Verbeugung zurück: über die Menge, den Namen noch im Bild */
const ABSCHIED_CAM: Cam = { pos: [0, 4.8, 14.2], target: [0, 2.2, -1.5], fov: 38 };

/** Finale des Abends (lib/stage/abendfinale.ts): Schnitt vor die Wand, langsam heran, zur Verbeugung zurück über die Menge */
export function abschiedsFahrt(c: Choreography, t: number, cam: Cam): Cam {
  const e = c.staging?.finale;
  if (!e || t < e.startMs || t >= e.endMs) return cam;
  const verbeugung = e.endMs - c.barMs;
  const heran = Math.min(1, (t - e.startMs) / (verbeugung - e.startMs));
  const vorn: Cam = { ...ABEND_CAM, pos: [ABEND_CAM.pos[0], ABEND_CAM.pos[1], ABEND_CAM.pos[2] + 0.4 - 0.6 * heran] };
  return mischen(vorn, ABSCHIED_CAM, easeInOut(Math.max(0, (t - verbeugung) / c.barMs)));
}

/** Halbzeit (lib/stage/halbzeit.ts): Schnitt vor die Wand, langsam heran, danach in einem Takt weiter in die normale Einstellung */
export function halbzeitFahrt(c: Choreography, t: number, cam: Cam): Cam {
  const h = c.staging?.halbzeit;
  if (!h || t < h.startMs || t >= h.endMs + c.barMs) return cam;
  const heran = Math.min(1, (t - h.startMs) / (h.endMs - h.startMs));
  const vorn: Cam = { ...ABEND_CAM, pos: [ABEND_CAM.pos[0], ABEND_CAM.pos[1], ABEND_CAM.pos[2] + 0.4 - 0.8 * heran] };
  return t < h.endMs ? vorn : mischen(vorn, cam, easeInOut((t - h.endMs) / c.barMs));
}

/** Vorspann: die Drohne schwebt über der wartenden Menge */
const wartend = (t: number): Cam => ({
  ...OPENING_START,
  pos: [OPENING_START.pos[0] + Math.sin(t / 3000) * 0.6, OPENING_START.pos[1], OPENING_START.pos[2]],
});

/**
 * Songstart wie im Konzertfilm: Drohnenflug im Bogen über die Menge, während die Band die Bühne betritt (beim Opener erst
 * nach dem Vorspann).
 */
export function openingFlight(c: Choreography, t: number, cam: Cam): Cam {
  const len = Math.min(OPENING_BARS * c.barMs, 8000);
  // der Flug auf die Bühne beginnt mit dem Einsatz
  const s = showTime(c, t);
  const abend = abendFahrt(c, t, cam);
  if (abend) return abend;
  if (c.vorspann && t >= 0 && s < 0) return wartend(t);
  // im Mix des DJs steht die Kamera schon bei ihm
  if (s < 0 || s >= len || c.anschluss === "mix" || c.uebergabe?.rein) return cam;
  const u = s / len;
  const w = easeInOut(u);
  // Bogen: seitlich hereinschwenken, nicht geradeaus
  const arc = Math.sin(Math.PI * u) * 2.5;
  const pos = mix3(OPENING_START.pos, cam.pos, w);
  return {
    pos: [pos[0] + arc * (1 - w), pos[1], pos[2]],
    target: mix3(OPENING_START.target, cam.target, w),
    fov: OPENING_START.fov + (cam.fov - OPENING_START.fov) * w,
  };
}
