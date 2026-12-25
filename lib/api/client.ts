import type { z } from "zod";
import { holen } from "@/lib/net/holen";
import { fetchValidated, type Fetched } from "@/lib/net/validated";
import type { Contract, QueryOf } from "./contracts";

/** Adresse einer Route aus typisierten Parametern (undefinierte Werte fallen weg) */
export function apiUrl<C extends Contract>(c: C, query?: QueryOf<C>): string {
  if (!query) return c.path;
  const p = new URLSearchParams(
    Object.entries(query as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [k, String(v)]),
  );
  const qs = p.toString();
  return qs ? `${c.path}?${qs}` : c.path;
}

/**
 * Route aufrufen und die Antwort gegen den Vertrag prüfen. `source` erscheint in der Kurzdiagnose; das Ergebnis sagt,
 * was schiefging (netz, http, ungueltig, abgebrochen) – geworfen wird nicht.
 */
export function callApi<C extends Contract>(
  c: C,
  opts: {
    source: string;
    query?: QueryOf<C>;
    body?: C["body"] extends z.ZodType ? z.input<C["body"]> : never;
    init?: RequestInit;
    fetch?: typeof fetch;
  },
): Promise<Fetched<z.output<C["response"]>>> {
  const init: RequestInit = {
    method: c.method,
    ...opts.init,
    ...(opts.body !== undefined
      ? { body: JSON.stringify(opts.body), headers: { "Content-Type": "application/json", ...opts.init?.headers } }
      : {}),
  };
  return fetchValidated(apiUrl(c, opts.query), c.response, { source: opts.source, init, fetch: opts.fetch ?? holen }) as Promise<
    Fetched<z.output<C["response"]>>
  >;
}
