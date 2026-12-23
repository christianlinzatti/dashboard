import { z } from "zod";
import { fetchValidated, type Fetched } from "@/lib/net/validated";
import { sourceSignal, sourceUrl } from "@/lib/setup/sources";
import type { EchtesWetter } from "./schema";

/**
 * Aktuelles Wetter von Open-Meteo (kostenlos für private Nutzung, ohne Schlüssel, Daten unter CC BY 4.0). Gefragt wird
 * nur mit gerundeten Koordinaten – auf etwa 10 km genau, das reicht für Regen oder Schnee.
 *
 * Der Browser fragt selbst, nicht der Server: Open-Meteo zählt Anfragen je IP-Adresse, und die Adressen von Vercel und
 * anderen Clouds teilen sich viele Projekte – dort ist das Tageskontingent oft schon verbraucht (HTTP 429).
 */
export const gerundet = (grad: number) => Math.round(grad * 10) / 10;

const antwort = z.object({ current: z.object({ weather_code: z.number().int() }) });

/** Wettercode der WMO (Tabelle 4677, wie Open-Meteo sie nutzt) → was auf der Bühne fällt */
const REGEN: Record<number, EchtesWetter["staerke"]> = {
  // Niesel, gefrierender Niesel
  51: "leicht",
  53: "leicht",
  55: "mittel",
  56: "leicht",
  57: "mittel",
  // Regen, gefrierender Regen
  61: "leicht",
  63: "mittel",
  65: "stark",
  66: "leicht",
  67: "stark",
  // Schauer
  80: "leicht",
  81: "mittel",
  82: "stark",
  // Gewitter, mit Hagel
  95: "stark",
  96: "stark",
  99: "stark",
};
const SCHNEE: Record<number, EchtesWetter["staerke"]> = {
  71: "leicht",
  73: "mittel",
  75: "stark",
  77: "leicht",
  85: "leicht",
  86: "stark",
};

export function wetterAusCode(code: number): EchtesWetter {
  if (REGEN[code]) return { art: "regen", staerke: REGEN[code] };
  if (SCHNEE[code]) return { art: "schnee", staerke: SCHNEE[code] };
  return { art: "trocken" };
}

/** so lange gilt eine Antwort (der Dienst rechnet alle 15 Minuten neu) */
export const WETTER_GILT_MS = 20 * 60_000;

let gemerkt: { url: string; bis: number; wetter: EchtesWetter } | undefined;

/** Wetter am Ort; Fehler wirft es nicht und merkt es sich nicht */
export async function openMeteo(
  ort: { lat: number; lon: number },
  opts: { signal?: AbortSignal; fetch?: typeof fetch; jetzt?: number } = {},
): Promise<Fetched<EchtesWetter>> {
  const url = sourceUrl("openMeteo", "/forecast", {
    latitude: gerundet(ort.lat),
    longitude: gerundet(ort.lon),
    current: "weather_code",
  });
  const jetzt = opts.jetzt ?? Date.now();
  if (gemerkt?.url === url && jetzt < gemerkt.bis) return { ok: true, data: gemerkt.wetter, status: 200 };
  const r = await fetchValidated(url, antwort, {
    source: "wetter",
    fetch: opts.fetch,
    init: { signal: sourceSignal("openMeteo", opts.signal), credentials: "omit", referrerPolicy: "no-referrer" },
  });
  if (!r.ok) return r;
  const wetter = wetterAusCode(r.data.current.weather_code);
  gemerkt = { url, bis: jetzt + WETTER_GILT_MS, wetter };
  return { ok: true, data: wetter, status: r.status };
}
