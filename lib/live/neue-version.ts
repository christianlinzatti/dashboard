/**
 * Neue Fassung des Dashboards: Der Bildschirm im Wohnzimmer wird nie von Hand neu geladen – ohne diese Regel liefe dort
 * monatelang der alte Stand, und nachgeladene Programmteile der alten Fassung fehlen nach einer Veröffentlichung auf
 * dem Server. Jede Antwort von /api/now-playing nennt die Fassung des Servers; weicht sie ab, lädt sich die Seite in
 * der nächsten längeren Pause selbst neu. Abendbogen, Einstellungen und Anmeldung überstehen das (Browser-Speicher).
 */
export const VERSION_HEADER = "x-ss-version";

/** Fassung dieses Programmteils (Commit; next.config.ts setzt sie beim Bauen) */
export const VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "lokal";

/** so lange muss Ruhe sein (keine Musik, niemand tippt), bevor sich die Seite neu lädt */
export const PAUSE_MS = 10 * 60_000;
/** nächster Versuch für dieselbe Fassung (z. B. kam bei schlechtem Netz noch einmal die alte Seite aus dem Speicher) */
export const NEUER_VERSUCH_MS = 60 * 60_000;

const KEY = "ss_fassung";
type Versuch = { v: string; at: number };

/** Fassung des Servers, wenn sie von der eigenen abweicht */
export function neueVersion(headers: Pick<Headers, "get">, eigene = VERSION): string | null {
  const v = headers.get(VERSION_HEADER);
  return v && v !== eigene ? v : null;
}

/** Jetzt neu laden? Nur in einer langen Pause, nie im Vollbild (den verlöre ein Tablet) oder bei „Bildschirm aus“. */
export function darfNeuLaden(
  s: { neu: string | null; ruhigSeit: number; vollbild: boolean; bildschirmAus: boolean },
  letzter: Versuch | null,
  now: number,
): boolean {
  if (s.vollbild || now - s.ruhigSeit < PAUSE_MS) return false;
  return darfSofortNeuLaden(s, letzter, now);
}

/**
 * Ein unentbehrlicher Programmteil (die Bühne) fehlt: neu laden, auch bei laufender Musik und im Vollbild – ohne Bühne
 * gibt es nichts zu schonen. Bei „Bildschirm aus“ trotzdem nicht: das Neuladen machte ihn wieder an.
 */
export function darfSofortNeuLaden(
  s: { neu: string | null; bildschirmAus: boolean },
  letzter: Versuch | null,
  now: number,
): boolean {
  if (!s.neu || s.bildschirmAus) return false;
  return !(letzter?.v === s.neu && now - letzter.at < NEUER_VERSUCH_MS);
}

/** letzter Versuch dieses Fensters (Schutz vor einer Neulade-Schleife) */
export function letzterVersuch(speicher: Pick<Storage, "getItem"> | null): Versuch | null {
  try {
    const v = JSON.parse(speicher?.getItem(KEY) ?? "null") as Partial<Versuch> | null;
    return typeof v?.v === "string" && typeof v.at === "number" ? { v: v.v, at: v.at } : null;
  } catch {
    return null;
  }
}

/** Versuch merken; `false` heißt: nicht merkbar – dann lieber nicht neu laden (sonst droht eine Schleife) */
export function merkeVersuch(speicher: Pick<Storage, "setItem"> | null, v: string, at: number): boolean {
  try {
    if (!speicher) return false;
    speicher.setItem(KEY, JSON.stringify({ v, at } satisfies Versuch));
    return true;
  } catch {
    return false;
  }
}
