import { statusText } from "@/lib/net/fehlertext";
import { holen } from "@/lib/net/holen";
import { TEIL_BYTES, VIDEO_MAX_BYTES } from "./grenzen";

/** Video in Teilen hochladen (Grenze des Speichers je Eintrag); gibt die Adresse zurück */
export async function ladeHoch(daten: ArrayBuffer, hole: typeof holen = holen): Promise<string> {
  if (daten.byteLength > VIDEO_MAX_BYTES) throw new Error("Das Video ist zu groß geworden.");
  const teile = Math.ceil(daten.byteLength / TEIL_BYTES);
  let id = "";
  for (let i = 0; i < teile; i++) {
    const r = await hole(`/api/kurzvideo?teil=${i}&teile=${teile}${id && `&id=${id}`}`, {
      method: "POST",
      headers: { "Content-Type": "video/mp4" },
      body: daten.slice(i * TEIL_BYTES, (i + 1) * TEIL_BYTES),
    });
    if (!r.ok) throw new Error(r.status === 401 ? "Nur angemeldet möglich" : statusText(r.status));
    id = ((await r.json()) as { id: string }).id;
  }
  return id;
}
