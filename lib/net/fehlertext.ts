/**
 * Fehlertexte für Menschen: Browser melden Verbindungsfehler auf Englisch („Failed to fetch“, „Load failed“), kaputte
 * Antworten als langes JSON. Hier wird daraus ein deutscher Satz, der sagt, was los ist.
 */
export const OFFLINE_TEXT = "Kein Internet – dieses Gerät ist offline.";

const istOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

/** Text zu einem Statuscode; ohne Code kam gar keine Antwort */
export function statusText(status: number | undefined, online = istOnline()): string {
  // offline geht vor: der Service Worker antwortet dann selbst mit 503
  if (!online) return OFFLINE_TEXT;
  if (status === undefined) return "Der Server ist gerade nicht erreichbar.";
  if (status === 401) return "Nicht angemeldet.";
  if (status === 429) return "Zu viele Anfragen – bitte kurz warten.";
  if (status >= 500) return `Der Server hat gerade ein Problem (${status}).`;
  return `Der Server antwortet mit einem Fehler (${status}).`;
}

/** Text zu einem geworfenen Fehler; eigene Meldungen (deutsch) bleiben, wie sie sind */
export function fehlerText(e: unknown, online = istOnline()): string {
  if (!(e instanceof Error)) return "Etwas ist schiefgegangen.";
  // fetch wirft TypeError, wenn keine Verbindung zustande kommt
  if (e.name === "TypeError") return statusText(undefined, online);
  if (e.name === "TimeoutError") return online ? "Der Server antwortet nicht rechtzeitig." : OFFLINE_TEXT;
  if (e.name === "SyntaxError" || e.name === "ZodError" || e.name === "$ZodError") return "Unerwartete Antwort vom Server.";
  return e.message || "Etwas ist schiefgegangen.";
}
