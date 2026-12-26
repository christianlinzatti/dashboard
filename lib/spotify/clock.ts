/**
 * Abgleich der lokal interpolierten Songzeit mit einem neuen Spotify-Stand.
 * Kleine Abweichungen werden sanft korrigiert (kein sichtbares Springen der Lyrics),
 * große (Spulen, Songwechsel, Pause) sofort übernommen.
 */
export function reconcilePosition(predictedMs: number, measuredMs: number, opts = { hardJumpMs: 1500, gain: 0.35 }) {
  const diff = measuredMs - predictedMs;
  if (Math.abs(diff) >= opts.hardJumpMs) return measuredMs;
  if (Math.abs(diff) < 40) return predictedMs; // Rauschen ignorieren
  return predictedMs + diff * opts.gain;
}

/** Gemessene Position: Spotify-Wert + halbe Round-Trip-Zeit (Netzwerklatenz). */
export function measuredPosition(progressMs: number, rttMs: number) {
  return progressMs + Math.max(0, rttMs) / 2;
}

/** ab hier gilt eine Pause als lang (dann fragt der Bildschirm seltener) */
export const RUHE_MS = 10 * 60_000;
const LANGE_RUHE_MS = 2 * 3600_000;

/**
 * Abfrageintervall: häufiger kurz vor Songende, damit der Wechsel schnell erkannt wird. Ohne Musik mit der Zeit seltener:
 * Alle 4 s rund um die Uhr verbrauchte ein einzelner Bildschirm drei Viertel des kostenlosen Vercel-Kontingents
 * (1 Mio. Aufrufe im Monat). Nach langer Pause erscheint ein neuer Song dafür bis zu 20 s später; Antippen fragt sofort.
 */
export function pollDelay(state: { isPlaying: boolean; remainingMs: number; ruheMs?: number; gespraech?: boolean }) {
  if (!state.isPlaying) {
    const ruhe = state.ruheMs ?? 0;
    return ruhe >= LANGE_RUHE_MS ? 20_000 : ruhe >= RUHE_MS ? 10_000 : 4000;
  }
  // Podcast, Hörbuch: nichts läuft im Takt mit, und Folgen dauern Stunden
  if (state.gespraech) return state.remainingMs < 15_000 ? 3000 : 8000;
  if (state.remainingMs < 6000) return 1000;
  return 3000;
}
