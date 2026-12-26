import { schreibeMp4, vpcC, type Mp4Bild } from "./mp4";

/** Maße und Bildrate des Kurzvideos */
export const VIDEO_BREITE = 1280;
export const VIDEO_HOEHE = 720;
export const VIDEO_FPS = 30;
/** knapp genug, dass 15 Sekunden sicher unter die Grenze des Servers passen (lib/video/grenzen.ts) */
const BITRATE = 1_700_000;
/** so viele Bilder dürfen auf den Kodierer warten (jedes belegt gut 3 MB) */
const STAU = 4;

const basis = { width: VIDEO_BREITE, height: VIDEO_HOEHE, framerate: VIDEO_FPS, bitrate: BITRATE } as const;
/** in dieser Reihenfolge: H.264 spielt jedes Handy ab; VP9 nur, wenn der Browser kein H.264 schreiben kann */
const WAHL: VideoEncoderConfig[] = [
  ...["avc1.4d401f", "avc1.42e01f"].map((codec) => ({ ...basis, codec, avc: { format: "avc" as const } })),
  { ...basis, codec: "vp09.00.31.08" },
];

/** Einstellung, mit der dieser Browser Videos schreiben kann; null: gar nicht */
export async function kodiererWahl(): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined") return null;
  for (const c of WAHL) {
    const r = await VideoEncoder.isConfigSupported(c).catch(() => null);
    if (r?.supported) return c;
  }
  return null;
}

/** Nimmt Bild für Bild entgegen (so langsam, wie die Bühne sie zeichnet) und gibt am Ende die MP4-Datei zurück */
export function kodierer(wahl: VideoEncoderConfig) {
  const bilder: Mp4Bild[] = [];
  let config: Uint8Array | null = wahl.codec.startsWith("vp09") ? vpcC(31) : null;
  let fehler: Error | null = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      const daten = new Uint8Array(chunk.byteLength);
      chunk.copyTo(daten);
      bilder.push({ daten, schluessel: chunk.type === "key" });
      const d = meta?.decoderConfig?.description;
      if (d && wahl.codec.startsWith("avc1"))
        config ??= ArrayBuffer.isView(d)
          ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice()
          : new Uint8Array(d).slice();
    },
    error: (e) => (fehler = e),
  });
  enc.configure(wahl);
  let nr = 0;
  return {
    async bild(canvas: HTMLCanvasElement) {
      while (enc.encodeQueueSize > STAU && !fehler) await new Promise((r) => setTimeout(r, 5));
      if (fehler) throw fehler;
      const f = new VideoFrame(canvas, { timestamp: Math.round((nr * 1e6) / VIDEO_FPS), duration: Math.round(1e6 / VIDEO_FPS) });
      enc.encode(f, { keyFrame: nr % (2 * VIDEO_FPS) === 0 });
      f.close();
      nr++;
    },
    async fertig() {
      await enc.flush();
      enc.close();
      if (fehler) throw fehler;
      if (!config) throw new Error("Der Browser hat keine Angaben zum Video geliefert.");
      const codec = wahl.codec.startsWith("avc1") ? "avc1" : "vp09";
      return schreibeMp4({ breite: VIDEO_BREITE, hoehe: VIDEO_HOEHE, fps: VIDEO_FPS, codec, config }, bilder);
    },
    ab() {
      if (enc.state !== "closed") enc.close();
    },
  };
}
