/**
 * Ausstehende Befehle der Fernbedienung: sofort sichtbar („gesendet …“), dann bestätigt, wenn die Quittung des
 * Bildschirms im Live-Stand auftaucht, oder als Fehler (Ablehnung des Servers, Fehler auf dem Bildschirm, keine
 * Antwort). Rein und testbar.
 */
type PendingState = "sendet" | "gesendet" | "ok" | "fehler";
export type Pending = {
  key: string;
  label: string;
  state: PendingState;
  detail?: string;
  id?: string;
  at: number;
  wartenMs?: number;
};

/** So lange wartet die Fernbedienung auf die Quittung des Bildschirms */
export const ACK_TIMEOUT_MS = 15_000;
/** … und auf ein Konzert: Der Bildschirm schlägt erst Songs und Musikrichtungen nach (lib/playlists/planen.ts) */
export const KONZERT_WARTEN_MS = 90_000;
/** So lange bleibt eine erledigte Meldung stehen */
export const DONE_VISIBLE_MS = 3500;

export type Ack = { id: string; ok: boolean; detail?: string };

/** Quittungen und Zeitablauf einarbeiten; erledigte Meldungen nach einer Weile entfernen */
export function settle(list: readonly Pending[], acks: readonly Ack[] | undefined, now: number): Pending[] {
  const byId = new Map((acks ?? []).map((a) => [a.id, a]));
  return list
    .map((p): Pending => {
      if (p.state !== "gesendet") return p;
      const a = p.id ? byId.get(p.id) : undefined;
      if (a) return { ...p, state: a.ok ? "ok" : "fehler", detail: a.detail, at: now };
      if (now - p.at > (p.wartenMs ?? ACK_TIMEOUT_MS))
        return { ...p, state: "fehler", detail: "Der Bildschirm hat nicht reagiert – ist er an und online?", at: now };
      return p;
    })
    .filter((p) =>
      p.state === "ok" || p.state === "fehler" ? now - p.at < DONE_VISIBLE_MS + (p.state === "fehler" ? 2500 : 0) : true,
    );
}

/** Text einer Meldung */
export function pendingText(p: Pending): string {
  switch (p.state) {
    case "sendet":
      return `${p.label} …`;
    case "gesendet":
      return `${p.label} – unterwegs zum Bildschirm …`;
    case "ok":
      return `✓ ${p.label}${p.detail ? ` – ${p.detail}` : ""}`;
    case "fehler":
      return `✕ ${p.label}: ${p.detail ?? "fehlgeschlagen"}`;
  }
}
