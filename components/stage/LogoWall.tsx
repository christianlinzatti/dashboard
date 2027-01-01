"use client";

import { planuhr } from "@/lib/dance/planuhr";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, Color, SRGBColorSpace, type ShaderMaterial, type Texture } from "three";
import type { Choreography } from "@/lib/dance/typen";
import type { SongStatic } from "@/lib/song-context/schema";
import { songContext } from "@/lib/song-context/store";
import { displayUrl } from "@/lib/info/photos";
import type { LightFrame, LightScene } from "@/lib/stage/typen";
import { wandTafelAt } from "@/lib/stage/albumabend";
import { wandFrei, zeilen, type SchriftStil, type WandLogo } from "@/lib/stage/logo";
import { TRUSS_Z } from "./layout";
import { useShaderArgs } from "./shader-args";
import { useReleaseTexture } from "./release-texture";

/** Wann das Logo zu sehen ist: ruhige Teile ja, Strophe/Refrain nicht (Lyrics haben Vorrang). */
const VISIBILITY: Record<LightScene, number> = {
  intro: 0.9,
  outro: 0.9,
  instrumental: 0.7,
  bridge: 0.35,
  strophe: 0,
  refrain: 0,
  drop: 0,
  // Applaus: das Logo leuchtet zum Dank
  applaus: 0.95,
  aufbau: 0.3,
};

/** Höhe der Mitte: über den Köpfen, aber unter Titel und Plaketten der Kopfzeile */
const LOGO_Y = 2.1;
/** dunkler Hof ringsum (m) */
const HOF = [0.9, 0.4] as const;

type Props = {
  accent: string;
  lightsRef: React.RefObject<LightFrame | null>;
  choreo: Choreography | null;
  song: SongStatic;
  /** die Wand zeigt gerade ein Booklet-Foto: das Logo tritt zurück */
  belegt: boolean;
};

/** Künstlerlogo vor der LED-Wand: echtes Logo (transparentes PNG, TheAudioDB) oder Schriftzug aus dem Namen */
export function LogoWall({ logo, ...rest }: Props & { logo: NonNullable<WandLogo> }) {
  return "url" in logo ? (
    <BildLogo url={displayUrl(logo.url, 640)} {...rest} />
  ) : (
    <SchriftLogo name={logo.name} stil={logo.stil} {...rest} />
  );
}

function BildLogo({ url, ...rest }: Props & { url: string }) {
  const tex = useTexture(url, (t) => {
    t.colorSpace = SRGBColorSpace;
  });
  useReleaseTexture(tex, url);
  return <LogoFlaeche tex={tex} {...rest} />;
}

function SchriftLogo({ name, stil, ...rest }: Props & { name: string; stil: SchriftStil }) {
  const tex = useMemo(() => {
    const t = new CanvasTexture(drawSchriftzug(name, stil));
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [name, stil]);
  useEffect(() => () => tex.dispose(), [tex]);
  return <LogoFlaeche tex={tex} {...rest} />;
}

/** Schriftzug weiß auf durchsichtig (die Farbe kommt im Shader), Leinwand genau so groß wie die Schrift */
function drawSchriftzug(name: string, stil: SchriftStil): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  const rows = zeilen(stil === "schwung" ? name : name.toLocaleUpperCase("de-DE"));
  const size = rows.length > 1 ? 150 : 220;
  const font = `${stil === "schwung" ? "italic 800" : "900"} ${size}px "Inter Variable", system-ui, sans-serif`;
  const spacing = stil === "schwung" ? "-4px" : stil === "kontur" ? "14px" : "4px";
  const setzen = () => {
    g.font = font;
    g.letterSpacing = spacing;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
  };
  setzen();
  const rand = 40;
  const unten = stil === "kontur" ? 0 : 46;
  c.width = Math.ceil(Math.max(...rows.map((r) => g.measureText(r).width))) + 2 * rand;
  c.height = Math.ceil(rows.length * size * 1.02) + unten + rand;
  // die neue Größe setzt den Zustand der Leinwand zurück
  setzen();
  g.fillStyle = g.strokeStyle = "#fff";
  rows.forEach((r, i) => {
    const y = rand / 2 + (i + 0.5) * size * 1.02;
    if (stil === "kontur") {
      // Umriss außen, das Innere wieder ausstanzen: die Schrift setzt R und A aus überlappenden Teilen zusammen
      g.lineWidth = size * 0.09;
      g.strokeText(r, c.width / 2, y);
      g.globalCompositeOperation = "destination-out";
      g.fillText(r, c.width / 2, y);
      g.globalCompositeOperation = "source-over";
    } else g.fillText(r, c.width / 2, y);
  });
  if (stil === "block") g.fillRect(rand, c.height - 34, c.width - 2 * rand, 14);
  if (stil === "schwung") {
    // auslaufender Strich unter dem Namen
    g.beginPath();
    g.moveTo(rand, c.height - 16);
    g.quadraticCurveTo(c.width * 0.55, c.height - 62, c.width - rand, c.height - 44);
    g.quadraticCurveTo(c.width * 0.55, c.height - 44, rand, c.height - 16);
    g.fill();
  }
  return c;
}

function LogoFlaeche({ tex, accent, lightsRef, choreo, song, belegt }: Props & { tex: Texture }) {
  // Logo „contain“ in einen Bereich von 4,6 × 1 einpassen (über den Köpfen, unter der Kopfzeile)
  const img = tex.image as { width?: number; height?: number } | undefined;
  const aspect = img?.width && img?.height ? img.width / img.height : 3;
  const [w, h] = aspect > 4.6 ? [4.6, 4.6 / aspect] : [aspect, 1];

  const mat = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTex: { value: tex },
      uColor: { value: new Color(accent) },
      uOpacity: { value: 0 },
      uHof: { value: [(w + 2 * HOF[0]) / w, (h + 2 * HOF[1]) / h] },
    }),
    [tex, accent, w, h],
  );
  useFrame(() => {
    const f = lightsRef.current;
    const u = mat.current?.uniforms;
    if (!u || !f) return;
    const { positionMs, playback, frozen } = songContext.getState();
    const tafel = choreo ? wandTafelAt(choreo, song, positionMs - planuhr.weg, playback.offsetMs, planuhr.weg) : null;
    const target = !belegt && wandFrei(f.lasers, tafel) ? VISIBILITY[f.scene] * (0.75 + 0.25 * f.signal.pulse) : 0;
    // steht die Zeit (Demo mit ?t=), gleich ganz: zum Einblenden liefen dort zu wenige Bilder
    const schritt = frozen ? 1 : 0.06;
    u.uOpacity!.value += (target - (u.uOpacity!.value as number)) * schritt;
  });

  const shaderArgs1 = useShaderArgs({
    uniforms,
    vertexShader: /* glsl */ `
              varying vec2 vUv;
              void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
            `,
    fragmentShader: /* glsl */ `
              uniform sampler2D uTex; uniform vec3 uColor; uniform float uOpacity; uniform vec2 uHof;
              varying vec2 vUv;
              void main() {
                // die Fläche ist größer als das Logo: ringsum ein weicher dunkler Hof, der Wandmuster und Foto zurücknimmt
                vec2 p = (vUv - 0.5) * uHof;
                vec2 q = p + 0.5;
                vec4 c = texture2D(uTex, clamp(q, 0.0, 1.0));
                float innen = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
                float a = c.a * innen;
                vec2 e = abs(vUv - 0.5) * 2.0;
                float hof = 0.72 * (1.0 - smoothstep(0.55, 1.0, e.x)) * (1.0 - smoothstep(0.3, 1.0, e.y));
                // Form aus dem Alpha-Kanal: heller Kern mit einem Hauch Cover-Farbe, dunkle Logo-Teile farbiger
                float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
                vec3 farbe = mix(uColor, vec3(1.0), 0.35 + 0.45 * l) * 1.1;
                gl_FragColor = vec4(farbe * a, max(a, hof) * uOpacity);
              }
            `,
  });
  return (
    <mesh position={[0, LOGO_Y, TRUSS_Z - 0.4]} renderOrder={1}>
      <planeGeometry args={[w + 2 * HOF[0], h + 2 * HOF[1]]} />
      <shaderMaterial ref={mat} transparent depthWrite={false} toneMapped={false} args={shaderArgs1} />
    </mesh>
  );
}
