import { Group, type Loader } from "three";

/**
 * Avatar-Modelle sicher laden: Scheitert eine Datei (Netz, 404), meldet der Lader ein leeres Modell mit
 * `userData.missing` statt eines Fehlers. So wirft React beim Rendern nichts – sonst meldet React den Fehler je nach
 * Zeitpunkt zusätzlich als „wiederhergestellt“ (#520) und das ganze Bild wird einmal neu aufgebaut. Der Tänzer fehlt
 * dann einfach, die anderen tanzen weiter.
 *
 * Der Lader ist pro Klasse ein einziges Objekt (R3F merkt ihn sich) – deshalb nur einmal umbauen.
 */
const PATCHED = Symbol.for("sonic-stage.sicherer-lader");

type GltfLike = { scene: Group; scenes: Group[]; animations: unknown[]; cameras: unknown[]; asset: object; userData: Record<string, unknown> };

export function missingGltf(url: string): GltfLike {
  const scene = new Group();
  scene.userData = { missing: true, url };
  return { scene, scenes: [scene], animations: [], cameras: [], asset: {}, userData: { missing: true, url } };
}

export const isMissing = (gltf: { userData?: Record<string, unknown> } | undefined) => !!gltf?.userData?.missing;

type Load = (url: string, onLoad: (data: unknown) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) => void;

export function safeLoader(loader: Loader) {
  const l = loader as Loader & { [PATCHED]?: boolean; load: Load };
  if (l[PATCHED]) return;
  l[PATCHED] = true;
  const load = l.load.bind(l) as Load;
  l.load = (url, onLoad, onProgress) =>
    load(url, onLoad, onProgress, (e) => {
      console.warn(`Avatar-Modell ${url} nicht geladen:`, (e as Error | undefined)?.message ?? e);
      onLoad(missingGltf(url));
    });
}
