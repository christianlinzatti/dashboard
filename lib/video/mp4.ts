/**
 * Kleiner MP4-Schreiber für das Kurzvideo: eine Videospur, feste Bildrate, kein Ton, keine B-Bilder. Die Angaben
 * (`moov`) stehen vorn, damit Handys sofort abspielen. Bewusst selbst geschrieben statt einer Bibliothek: mehr braucht es nicht.
 */
export type Mp4Bild = { daten: Uint8Array; schluessel: boolean };
export type Mp4Spur = {
  breite: number;
  hoehe: number;
  fps: number;
  codec: "avc1" | "vp09";
  /** Decoder-Angaben: bei H.264 der avcC-Block des Kodierers, bei VP9 der Inhalt von vpcC (`vpcC`) */
  config: Uint8Array;
};

const ZEITBASIS = 1000; // Einheiten je Bild

const text = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const u16 = (...v: number[]) => Uint8Array.from(v.flatMap((n) => [(n >> 8) & 255, n & 255]));
const u32 = (...v: number[]) => Uint8Array.from(v.flatMap((n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]));

function verbinde(teile: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(teile.reduce((n, t) => n + t.length, 0));
  let o = 0;
  for (const t of teile) {
    out.set(t, o);
    o += t.length;
  }
  return out;
}
const box = (art: string, ...inhalt: Uint8Array[]) => {
  const i = verbinde(inhalt);
  return verbinde([u32(i.length + 8), text(art), i]);
};
/** Box mit Version und Merkern */
const voll = (art: string, merker: number, ...inhalt: Uint8Array[]) => box(art, u32(merker), ...inhalt);

const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** VP9-Angaben (Profil 0, 8 Bit, 4:2:0, BT.709) */
export const vpcC = (level: number) => Uint8Array.from([1, 0, 0, 0, 0, level, (8 << 4) | (1 << 1), 1, 1, 1, 0, 0]);

export function schreibeMp4(spur: Mp4Spur, bilder: readonly Mp4Bild[]): Uint8Array<ArrayBuffer> {
  const { breite, hoehe, fps, codec, config } = spur;
  const takt = fps * ZEITBASIS;
  const dauer = bilder.length * ZEITBASIS;
  const eintrag = box(
    codec,
    new Uint8Array(6),
    u16(1),
    new Uint8Array(16),
    u16(breite, hoehe),
    u32(0x480000, 0x480000, 0),
    u16(1),
    new Uint8Array(32),
    u16(24, 0xffff),
    box(codec === "avc1" ? "avcC" : "vpcC", config),
  );
  const schluessel = bilder.flatMap((b, i) => (b.schluessel ? [i + 1] : []));
  const ftyp = box("ftyp", text("isom"), u32(512), text("isomiso2mp41"), ...(codec === "avc1" ? [text("avc1")] : []));
  // die Länge von moov hängt nicht vom Wert in stco ab: einmal bauen, messen, mit der richtigen Stelle noch einmal
  const moov = (ab: number) =>
    box(
      "moov",
      voll("mvhd", 0, u32(0, 0, takt, dauer, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, new Uint8Array(24), u32(2)),
      box(
        "trak",
        voll("tkhd", 3, u32(0, 0, 1, 0, dauer, 0, 0), u16(0, 0, 0, 0), MATRIX, u32(breite << 16, hoehe << 16)),
        box(
          "mdia",
          voll("mdhd", 0, u32(0, 0, takt, dauer), u16(0x55c4, 0)),
          voll("hdlr", 0, u32(0), text("vide"), new Uint8Array(12), text("Video\0")),
          box(
            "minf",
            voll("vmhd", 1, new Uint8Array(8)),
            box("dinf", voll("dref", 0, u32(1), voll("url ", 1))),
            box(
              "stbl",
              voll("stsd", 0, u32(1), eintrag),
              voll("stts", 0, u32(1, bilder.length, ZEITBASIS)),
              voll("stss", 0, u32(schluessel.length, ...schluessel)),
              voll("stsc", 0, u32(1, 1, bilder.length, 1)),
              voll("stsz", 0, u32(0, bilder.length, ...bilder.map((b) => b.daten.length))),
              voll("stco", 0, u32(1, ab)),
            ),
          ),
        ),
      ),
    );
  const vorn = ftyp.length + moov(0).length;
  return verbinde([ftyp, moov(vorn + 8), box("mdat", ...bilder.map((b) => b.daten))]);
}
