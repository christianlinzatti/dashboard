import { Material, type WebGLRenderer } from "three";

/**
 * Fertige Shader über Songwechsel behalten. three löscht einen Shader, sobald das letzte Material verschwindet, das ihn
 * benutzt, und übersetzt ihn neu, wenn das nächste Bühnenbild ihn wieder braucht. Gemessen über zwölf Songwechsel: 10 bis
 * 40 Shader je Wechsel, später am Abend fast alle schon einmal da gewesen – und die Bühne wartet im ersten Bild auf jeden.
 *
 * Darum zählt hier ein Benutzer mehr, bevor das letzte Material geht: der Shader bleibt, das Material wird normal gelöscht.
 * Bei eigenen Shadern (`ShaderMaterial`) reicht das nicht, three vergibt für denselben Text sonst eine neue Nummer; dort
 * bleibt das letzte Material selbst liegen. Texturen und Formen gibt die Bühne in jedem Fall selbst frei.
 */

/** Darüber wird wieder gelöscht: so viele verschiedene Shader hat die Bühne nicht (gemessen rund 120), es wäre ein Fehler */
export const HOECHSTENS = 300;

type Shader = { usedTimes: number };
type Zeichner = Pick<WebGLRenderer, "properties">;

/** Ab jetzt behält `gl` seine Shader; zurück kommt, womit man es wieder abschaltet */
export function behalteShader(gl: Zeichner): () => void {
  let behalten = 0;
  const liegen = new Set<Material>();
  const loeschen = Material.prototype.dispose;
  function dispose(this: Material) {
    if (liegen.has(this)) return;
    const { programs } = gl.properties.has(this) ? (gl.properties.get(this) as { programs?: Map<string, Shader> }) : {};
    const letzte = [...(programs?.values() ?? [])].filter((s) => s.usedTimes === 1);
    if (letzte.length && behalten + letzte.length <= HOECHSTENS) {
      behalten += letzte.length;
      if ("isShaderMaterial" in this) {
        liegen.add(this);
        return;
      }
      for (const s of letzte) s.usedTimes++;
    }
    loeschen.call(this);
  }
  Material.prototype.dispose = dispose;
  return () => {
    // nur zurücksetzen, was noch das eigene ist; die Shader selbst gehen mit dem Grafikkontext
    if (Material.prototype.dispose === dispose) Material.prototype.dispose = loeschen;
    for (const m of liegen) loeschen.call(m);
    liegen.clear();
  };
}
