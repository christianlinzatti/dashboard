import { SOURCES, type SourceId } from "./registry";

/**
 * Einheitliche Adresse eines externen Dienstes: Basis aus dem Register, Pfad, Suchparameter. Provider bauen ihre URLs
 * nur noch hierüber – so stehen alle Adressen an einer Stelle (Register, Anleitung, Diagnose) und lassen sich in
 * Tests prüfen.
 */
export function sourceUrl(
  id: SourceId,
  path = "",
  query?: Record<string, string | number | boolean | undefined> | URLSearchParams,
): string {
  const base = SOURCES[id].base;
  const p = !path ? "" : path.startsWith("/") || path.startsWith("?") ? path : `/${path}`;
  const qs =
    query instanceof URLSearchParams
      ? query.toString()
      : query
        ? new URLSearchParams(
            Object.entries(query)
              .filter(([, v]) => v !== undefined)
              .map(([k, v]) => [k, String(v)]),
          ).toString()
        : "";
  return `${base}${p}${qs ? (p.includes("?") ? "&" : "?") + qs : ""}`;
}

/** Zeitlimit eines Dienstes als AbortSignal (kombiniert mit einem vorhandenen Signal) */
export function sourceSignal(id: SourceId, signal?: AbortSignal): AbortSignal {
  const t = AbortSignal.timeout(SOURCES[id].timeoutMs);
  return signal ? AbortSignal.any([signal, t]) : t;
}

export const sourceLabel = (id: SourceId) => SOURCES[id].label;
