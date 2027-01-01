"use client";

import { planuhr } from "@/lib/dance/planuhr";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, type Color, type MeshBasicMaterial, SRGBColorSpace } from "three";
import type { Choreography } from "@/lib/dance/typen";
import { programmStore } from "@/lib/playlists/programm";
import { songContext } from "@/lib/song-context/store";
import type { SongStatic } from "@/lib/song-context/schema";
import { wandTafelAt } from "@/lib/stage/albumabend";
import type { Tafel } from "@/lib/stage/tafel";
import { forcedWerbung, werbungAt } from "@/lib/stage/werbung";
import { hash } from "@/lib/avatars/casting";
import { rng } from "@/lib/dance/rng";
import { graffitiSchrift, spruehen } from "./graffiti";
import { TRUSS_Z } from "./layout";

/** Farbe der Antwort (wie in der Leuchtschrift) */
const ANSWER_COLOR = "#ffc94d";

/**
 * Songzeile: ohne Rahmen, die Wand schimmert durch. Ein bis zwei Zeilen; alle Wörter haben ihren festen Platz, die noch
 * nicht gesungenen stehen nur als schwacher Schatten da.
 */
function drawZeile(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  words: readonly string[],
  lit: number,
  /** zwischen den Wörtern; Silben tragen ihren Bindestrich selbst */
  trenner = " ",
  /** Mitte des Texts (Anteil der Höhe) */
  mitte = 0.5,
) {
  const veil = g.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, w * 0.5);
  veil.addColorStop(0, "rgba(4,4,10,0.8)");
  veil.addColorStop(1, "rgba(4,4,10,0)");
  g.fillStyle = veil;
  g.fillRect(0, 0, w, h);
  // zweizeilig ab 16 Zeichen: Umbruch dort, wo beide Hälften am ähnlichsten lang sind
  const len = (a: readonly string[]) => a.join(trenner).length;
  let cut = words.length;
  if (len(words) > 16 && words.length > 1) {
    const diff = (i: number) => Math.abs(len(words.slice(0, i)) - len(words.slice(i)));
    cut = words.slice(1).reduce((best, _, i) => (diff(i + 1) < diff(best) ? i + 1 : best), 1);
  }
  const rows = [words.slice(0, cut), words.slice(cut)].filter((r) => r.length);
  const font = (size: number) => (g.font = `900 ${size}px system-ui, sans-serif`);
  font(130);
  const widest = Math.max(...rows.map((r) => g.measureText(r.join(trenner)).width));
  const size = Math.min(130, Math.floor((130 * w * 0.56) / widest));
  font(size);
  g.textAlign = "left";
  g.textBaseline = "middle";
  const space = g.measureText(trenner).width;
  let k = 0;
  rows.forEach((r, row) => {
    let x = (w - g.measureText(r.join(trenner)).width) / 2;
    const y = h * mitte + (row - (rows.length - 1) / 2) * size * 1.15;
    for (const word of r) {
      g.fillStyle = k++ < lit ? "#fff" : "rgba(255,255,255,0.14)";
      g.fillText(word, x, y);
      x += g.measureText(word).width + space;
    }
  });
}

/** Balken bis zum Drop: je Schlag einer, jeder höher als der vorige; die gefüllten von der Akzentfarbe nach Weiß */
function drawBalken(g: CanvasRenderingContext2D, w: number, h: number, voll: number, von: number, accent: string) {
  const [x, breite, unten] = [w * 0.2, w * 0.6, h * 0.86];
  const schritt = breite / von;
  for (let i = 0; i < von; i++) {
    const u = (i + 1) / von;
    const hoehe = h * (0.12 + 0.6 * u * u);
    const an = i < voll;
    g.globalAlpha = an ? 1 : 0.16;
    g.fillStyle = accent;
    g.fillRect(x + i * schritt, unten - hoehe, schritt * 0.72, hoehe);
    if (!an) continue;
    g.globalAlpha = 0.75 * u * u;
    g.fillStyle = "#fff";
    g.fillRect(x + i * schritt, unten - hoehe, schritt * 0.72, hoehe);
  }
  g.globalAlpha = 1;
}

/** Rufe im Rap: gesprüht wie auf den Containern im Hinterhof, die Wand schimmert ringsum durch */
function drawGraffiti(g: CanvasRenderingContext2D, w: number, h: number, text: string, kippt: number, accent: string) {
  g.save();
  g.translate(w / 2, h * 0.34);
  g.rotate(kippt * 0.07);
  spruehen(g, text, [0, 0], 190, accent, rng(`ruf-${text}-${kippt}`));
  g.restore();
}

const mischen = (von: readonly number[], nach: readonly number[], u: number) =>
  `rgb(${von.map((x, i) => Math.round(x + (nach[i]! - x) * u)).join(",")})`;

/**
 * Name des Abends in zwei Zeilen (lib/stage/eroeffnung.ts): im Hinterhof entsteht er Buchstabe für Buchstabe aus der Dose, in der Zeche
 * wird kalter Stahl glühend heiß
 */
function drawAbend(g: CanvasRenderingContext2D, w: number, h: number, abend: NonNullable<Tafel["abend"]>, accent: string) {
  const { art, zeilen, stand, kopf } = abend;
  g.fillStyle = "rgba(4,4,10,0.9)";
  g.fillRect(0, 0, w, h);
  // nur die Mitte: links und rechts hängen die Live-Bildschirme davor
  const schrift =
    art === "graffiti" ? graffitiSchrift : (px: number) => `900 ${px}px "Arial Black", Impact, system-ui, sans-serif`;
  if (kopf) {
    g.font = "800 44px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.fillText(kopf, w / 2, h * 0.09);
  }
  let offen = Math.round(stand * zeilen.join("").length);
  zeilen.forEach((text, i) => {
    g.font = schrift(180);
    const px = Math.min(i ? 130 : 180, (180 * w * 0.47) / g.measureText(text).width);
    const y = h * ((i ? 0.56 : 0.26) + (kopf ? 0.03 : 0));
    if (art === "graffiti") {
      spruehen(g, text, [w / 2, y], px, i ? "#ffffff" : accent, rng(`abend-${text}`), offen);
      offen = Math.max(0, offen - text.length);
      return;
    }
    // von unten her heiß: erst dunkelrot, dann orange, zuletzt fast weiß
    const heiss = g.createLinearGradient(0, y - px * 0.4, 0, y + px * 0.4);
    heiss.addColorStop(0, mischen([46, 48, 56], [255, 120, 24], stand));
    heiss.addColorStop(1, mischen([46, 48, 56], [255, 226, 150], Math.min(1, 1.6 * stand)));
    g.font = schrift(px);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = "#ff5a14";
    g.shadowBlur = 70 * stand;
    g.fillStyle = heiss;
    g.fillText(text, w / 2, y);
    g.shadowBlur = 0;
    g.strokeStyle = mischen([90, 94, 106], [255, 240, 200], stand);
    g.lineWidth = 3;
    g.strokeText(text, w / 2, y);
  });
}

/** Text mit Auslassungspunkten, damit er in die Breite passt */
function kuerzen(g: CanvasRenderingContext2D, text: string, max: number) {
  if (g.measureText(text).width <= max) return text;
  let n = text.length;
  while (n > 1 && g.measureText(`${text.slice(0, n).trimEnd()}…`).width > max) n--;
  return `${text.slice(0, n).trimEnd()}…`;
}

/** Titelliste des Albums: gespielte Titel mit Haken und gedämpft, der laufende hell, danach die kommenden */
function drawAlbum(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  name: string,
  liste: NonNullable<Tafel["liste"]>,
  accent: string,
) {
  const [x, breite] = [w * 0.225, w * 0.55];
  g.textAlign = "left";
  g.font = "900 34px system-ui, sans-serif";
  g.fillStyle = accent;
  g.fillText(kuerzen(g, name.toLocaleUpperCase("de-DE"), breite), x, h * 0.19);
  const hoehe = (h * 0.62) / Math.max(liste.length, 1);
  liste.forEach((z, i) => {
    const y = h * 0.27 + (i + 0.5) * hoehe;
    g.fillStyle = z.stand === "jetzt" ? "#fff" : z.stand === "fertig" ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.8)";
    g.font = `${z.stand === "jetzt" ? 900 : 700} 42px system-ui, sans-serif`;
    if (z.stand !== "fertig") g.fillText(String(z.nr), x, y);
    g.fillText(kuerzen(g, z.titel, breite - 66), x + 66, y);
    if (z.stand !== "fertig") return;
    g.strokeStyle = accent;
    g.lineWidth = 8;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    g.moveTo(x + 2, y);
    g.lineTo(x + 14, y + 13);
    g.lineTo(x + 38, y - 15);
    g.stroke();
  });
}

/** Halbzeit: wie viel gespielt ist und was als Nächstes kommt – alles oben, unten tanzt die Crew davor */
function drawHalbzeit(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  stand: string,
  { anteil, danach }: NonNullable<Tafel["halbzeit"]>,
  accent: string,
) {
  const [x, breite] = [w * 0.24, w * 0.52];
  // in der Mitte: links und rechts hängen Scheinwerfer davor
  g.font = "900 36px system-ui, sans-serif";
  g.textAlign = "center";
  g.fillStyle = "#fff";
  g.fillText(`HALBZEIT · ${stand}`, w / 2, h * 0.115, w * 0.38);
  g.fillStyle = accent;
  g.globalAlpha = 0.25;
  g.fillRect(x, h * 0.185, breite, 20);
  g.globalAlpha = 1;
  g.fillRect(x, h * 0.185, breite * anteil, 20);
  if (!danach.length) return;
  g.textAlign = "left";
  g.font = "800 24px system-ui, sans-serif";
  g.fillStyle = "rgba(255,255,255,0.6)";
  g.fillText("ALS NÄCHSTES", x, h * 0.3);
  danach.forEach(({ titel, kuenstler }, i) => {
    const y = h * (0.39 + i * 0.105);
    g.font = "900 38px system-ui, sans-serif";
    g.fillStyle = "#fff";
    const text = kuerzen(g, titel, breite * 0.8);
    g.fillText(text, x, y);
    const ab = g.measureText(text).width + 16;
    g.font = "700 26px system-ui, sans-serif";
    g.fillStyle = "rgba(255,255,255,0.7)";
    g.fillText(kuerzen(g, kuenstler, breite - ab), x + ab, y + 3);
  });
}

/** Zeichnet die Tafel: dunkle Fläche mit Rahmen in der Akzentfarbe, große Schrift in der Mitte (dort, wo jeder Bildschirm sie zeigt) */
function drawTafel(canvas: HTMLCanvasElement, t: Tafel, accent: string) {
  const g = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  // „Ohoho“ steht weiter oben: unten verdecken es Köpfe und Namensschilder
  const rufend = t.kind === "ohoho";
  if (t.abend) return drawAbend(g, w, h, t.abend, accent);
  if (t.words) return drawZeile(g, w, h, t.words, t.lit ?? 0, rufend ? "" : " ", rufend ? 0.24 : 0.5);
  if (t.kippt) return drawGraffiti(g, w, h, t.text, t.kippt, accent);
  g.fillStyle = "rgba(4,4,10,0.93)";
  g.fillRect(0, 0, w, h);
  if (t.balken) return drawBalken(g, w, h, t.balken.voll, t.balken.von, accent);
  g.textBaseline = "middle";
  if (t.halbzeit) return drawHalbzeit(g, w, h, t.text, t.halbzeit, accent);
  g.strokeStyle = accent;
  g.lineWidth = 10;
  g.strokeRect(w * 0.2, h * 0.1, w * 0.6, h * 0.8);
  if (t.liste) return drawAlbum(g, w, h, t.text, t.liste, accent);
  g.textAlign = "center";
  const fit = (text: string, start: number, maxW: number) => {
    let size = start;
    g.font = `900 ${size}px system-ui, sans-serif`;
    const tw = g.measureText(text).width;
    if (tw > maxW) size = Math.floor((size * maxW) / tw);
    g.font = `900 ${size}px system-ui, sans-serif`;
    return size;
  };
  const color = t.kind === "ruf" ? ANSWER_COLOR : t.kind === "countdown" ? accent : "#fff";
  if (t.sub) {
    fit(t.sub, 56, w * 0.5);
    g.fillStyle = accent;
    // mit Fußzeile rückt alles nach oben: unten stehen die Figuren davor
    g.fillText(t.sub, w / 2, h * (t.fuss ? 0.23 : 0.3));
    fit(t.text, 130, w * 0.52);
    g.fillStyle = color;
    g.fillText(t.text, w / 2, h * (t.fuss ? 0.44 : 0.58));
    if (t.fuss) {
      fit(t.fuss, 52, w * 0.5);
      g.fillStyle = "rgba(255,255,255,0.75)";
      g.fillText(t.fuss, w / 2, h * 0.63);
    }
  } else {
    fit(t.text, t.kind === "countdown" ? 300 : 170, w * 0.52);
    g.fillStyle = color;
    g.fillText(t.text, w / 2, h / 2);
  }
}

/**
 * Stadion-Tafel vor dem Wandbild (Foto, Logo, Canvas): Sprechchor, Titel, Countdown, Antworten und Rufe groß auf der
 * LED-Wand (lib/stage/tafel.ts). Ein Canvas, neu gezeichnet nur, wenn sich der Text ändert.
 */
export function StadionTafel({
  choreo,
  song,
  accent,
}: {
  choreo: Choreography | null;
  song: Pick<SongStatic, "artists" | "track" | "lyrics" | "original">;
  accent: string;
}) {
  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 450;
    return c;
  }, []);
  const tex = useMemo(() => {
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [canvas]);
  useEffect(() => () => tex.dispose(), [tex]);
  // eingefrorene Demo: das Programm (Titelliste des Albums) kommt erst nach dem ersten Bild
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => programmStore.subscribe(() => invalidate()), [invalidate]);
  const mat = useRef<MeshBasicMaterial>(null);
  const drawn = useRef("");
  const pausedAt = useRef<number | null>(null);
  const forcedAd = useMemo(() => forcedWerbung(), []);
  useFrame(() => {
    const m = mat.current;
    if (!m) return;
    const { positionMs, playback, frozen } = songContext.getState();
    // steht die Musik länger, läuft Werbung wie in der Umbaupause (lib/stage/werbung.ts)
    if (playback.isPlaying || frozen) pausedAt.current = null;
    else pausedAt.current ??= performance.now();
    const ad =
      forcedAd ??
      (pausedAt.current === null ? null : werbungAt(performance.now() - pausedAt.current, hash(choreo?.trackKey ?? "")));
    const t: Tafel | null = ad
      ? { kind: "werbung", pulse: 0, ...ad }
      : choreo
        ? wandTafelAt(choreo, song, positionMs - planuhr.weg, playback.offsetMs, planuhr.weg)
        : null;
    m.visible = !!t && t.amount > 0;
    if (!t || !m.visible) return;
    const key = `${t.kind}|${t.text}|${t.sub ?? ""}|${t.fuss ?? ""}|${t.lit ?? ""}|${t.balken?.voll ?? ""}|${t.kippt ?? ""}|${t.abend?.stand ?? ""}|${t.halbzeit ? JSON.stringify(t.halbzeit) : ""}|${t.liste?.map((z) => z.nr + z.stand).join() ?? ""}|${accent}`;
    if (key !== drawn.current) {
      drawn.current = key;
      drawTafel(canvas, t, accent);
      if (m.map) m.map.needsUpdate = true;
    }
    m.opacity = t.amount;
    // auf dem Schlag heller (über 1 → leuchtet im Nachglühen)
    (m.color as Color).setScalar(1 + 0.6 * t.pulse);
  });
  return (
    <mesh position={[0, 2.3, TRUSS_Z - 0.46]} renderOrder={2}>
      <planeGeometry args={[10, 4.4]} />
      <meshBasicMaterial ref={mat} map={tex} transparent depthWrite={false} toneMapped={false} fog={false} visible={false} />
    </mesh>
  );
}
