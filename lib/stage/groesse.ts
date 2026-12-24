/**
 * Bühne nach Größe des Künstlers: Newcomer spielen im Club, Weltstars im Stadion. Die Hörerzahl des Leads auf Last.fm
 * (`info.reach`) bestimmt, wie viele Leute kommen und wie tief die Menge vor der Bühne steht – innerhalb der
 * Genre-Bühne (das Thema bleibt). Nie mehr Leute als bisher (Leistungsbudget): das Stadion ist der heutige Stand.
 * Ohne Last.fm-Key zählen die Fans auf Deezer (eigene Schwellen: kleine Künstler haben dort deutlich weniger Fans als
 * Last.fm-Hörer); kennt Deezer ihn nicht oder antwortet nicht, die Hörer auf ListenBrainz. Steht der Song gerade in den Charts, füllt er mindestens die Halle. Ohne alles (Demos) bleibt alles
 * wie bisher.
 */
export const groessen = ["club", "halle", "stadion"] as const;
export type Groesse = (typeof groessen)[number];

/** unter so vielen Hörern: Club; unter `HALLE_BELOW`: Halle; darüber Stadion */
export const CLUB_BELOW = 150_000;
export const HALLE_BELOW = 1_500_000;
/** dasselbe für Fans auf Deezer (Faber ≈ 23 000: Club; AnnenMayKantereit ≈ 220 000: Halle; Radiohead ≈ 4 Mio.) */
export const CLUB_FANS_BELOW = 50_000;
export const HALLE_FANS_BELOW = 800_000;
/**
 * dasselbe für Hörer auf ListenBrainz: viel kleinere Gemeinde, deutschsprachige Künstler kommen dort besonders schlecht weg
 * (gemessen: Bilderbuch ≈ 3300, AnnenMayKantereit ≈ 4900, Rammstein ≈ 234 000, Coldplay ≈ 452 000)
 */
export const CLUB_LB_BELOW = 4000;
export const HALLE_LB_BELOW = 100_000;

export const GROESSE: Record<Groesse, { share: number; depth: number }> = {
  // Anteil der Menge und Tiefe des Publikumsbereichs (1 = bis ganz hinten): im Club dicht an der Bühne
  club: { share: 0.3, depth: 0.4 },
  halle: { share: 0.65, depth: 0.72 },
  stadion: { share: 1, depth: 1 },
};

/**
 * Größe aus der Reichweite. Chart-Aufsteiger (`chartRank`: der Song steht gerade in den weltweiten Deezer-Charts)
 * füllen die Halle, auch wenn der Künstler sonst im Club spielen würde; ins Stadion bringt es ihn nicht. Ohne Hörer
 * und Fans bleibt es beim Stand ohne Reichweite (null) – die Charts allein verkleinern nichts.
 */
export function groesseFor(
  reach: { listeners?: number; fans?: number; listenbrainz?: number; chartRank?: number } | null | undefined,
): Groesse | null {
  const step = (n: number, club: number, halle: number): Groesse => (n < club ? "club" : n < halle ? "halle" : "stadion");
  const base =
    reach?.listeners != null && Number.isFinite(reach.listeners)
      ? step(reach.listeners, CLUB_BELOW, HALLE_BELOW)
      : reach?.fans != null && Number.isFinite(reach.fans)
        ? step(reach.fans, CLUB_FANS_BELOW, HALLE_FANS_BELOW)
        : reach?.listenbrainz != null && Number.isFinite(reach.listenbrainz)
          ? step(reach.listenbrainz, CLUB_LB_BELOW, HALLE_LB_BELOW)
          : null;
  return base === "club" && reach?.chartRank != null ? "halle" : base;
}

/** Demo und Sichtprüfung: ?groesse=club|halle|stadion */
export function forcedGroesse(search: string | undefined = typeof location === "undefined" ? undefined : location.search) {
  const v = search ? new URLSearchParams(search).get("groesse") : null;
  return (groessen as readonly string[]).includes(v ?? "") ? (v as Groesse) : null;
}

/** vorderster und hinterster Abstand der Menge zur Bühnenmitte (wie `crowdSpots`) */
const R1 = 4.9;

/**
 * Plätze der Menge (x, z je Person in `spot`, Schritt 3) näher an die Bühne rücken: der Abstand hinter der ersten
 * Reihe schrumpft auf `depth`. Zufallsreihenfolge bleibt – jeder Anfangsteil ist weiter gleichmäßig verteilt.
 */
export function squeezeSpots(spot: Float32Array, depth: number): void {
  if (depth >= 1) return;
  for (let i = 0; i < spot.length; i += 3) {
    const [x, z] = squeezePoint(spot[i]!, spot[i + 1]!, depth);
    spot[i] = x;
    spot[i + 1] = z;
  }
}

/** Ein Punkt in der Menge (x, z), genauso nach vorn gerückt (Fahnen u. a., die zwischen den Leuten stehen) */
export function squeezePoint(x: number, z: number, depth: number): [number, number] {
  const r = Math.hypot(x, z);
  if (depth >= 1 || r <= R1) return [x, z];
  const k = (R1 + (r - R1) * depth) / r;
  return [x * k, z * k];
}
