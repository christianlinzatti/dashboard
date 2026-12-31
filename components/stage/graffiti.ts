import { Color } from "three";
import type { rng } from "@/lib/dance/rng";

export const graffitiSchrift = (px: number) => `italic 900 ${px}px "Arial Black", Impact, system-ui, sans-serif`;

/**
 * Ein Wort in dicken, verrückten Buchstaben mit Schatten, Kontur, Glanz und Farbnasen, `x`/`y` = Mitte – auf den Containern im
 * Hinterhof und bei den Rufen im Rap auf der LED-Wand. Dieselbe Zufallsfolge ergibt dasselbe Bild.
 */
export function spruehen(
  g: CanvasRenderingContext2D,
  text: string,
  [mitteX, y]: readonly [number, number],
  px: number,
  farbe: string,
  r: ReturnType<typeof rng>,
  /** so viele Buchstaben sind schon gesprüht – sie stehen von Anfang an da, wo sie am Ende stehen */
  fertig = Infinity,
) {
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.font = graffitiSchrift(px);
  const breiten = [...text].map((b) => g.measureText(b).width * 0.94);
  let x = mitteX - breiten.reduce((a, b) => a + b, 0) / 2;
  const fuellung = g.createLinearGradient(0, -px * 0.45, 0, px * 0.45);
  fuellung.addColorStop(0, "#ffffff");
  fuellung.addColorStop(0.45, farbe);
  fuellung.addColorStop(1, new Color(farbe).multiplyScalar(0.45).getStyle());
  [...text].slice(0, fertig).forEach((b, i) => {
    g.save();
    g.translate(x + breiten[i]! / 2, y + (r.next() - 0.5) * px * 0.16);
    g.rotate((r.next() - 0.5) * 0.24);
    g.scale(1, 1.12 + r.next() * 0.2);
    // Schlagschatten, schwarze Kontur, Füllung, Glanzlicht
    g.fillStyle = "#08080c";
    for (let k = 14; k > 0; k -= 2) g.fillText(b, k, k);
    g.strokeStyle = "#08080c";
    g.lineWidth = px * 0.1;
    g.strokeText(b, 0, 0);
    g.fillStyle = fuellung;
    g.fillText(b, 0, 0);
    g.restore();
    // Farbnase
    if (r.next() < 0.45) {
      g.fillStyle = farbe;
      g.fillRect(x + breiten[i]! * 0.5, y + px * 0.4, 5, 24 + r.next() * 60);
    }
    x += breiten[i]!;
  });
}
