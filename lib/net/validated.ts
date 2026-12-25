import type { z } from "zod";
import { createStore } from "zustand/vanilla";

/**
 * Zentrale Prüfung von JSON-Antworten (eigene API-Routen im Browser, externe Dienste auf dem Server): Eine Antwort,
 * die nicht zum Zod-Schema passt, wird nicht stillschweigend als Typ behandelt, sondern als Fehler „ungültig“
 * gemeldet – mit dem ersten Feld, das nicht passt. So fällt eine kaputte oder unvollständige Antwort an einer
 * Stelle auf (Kurzdiagnose im Debug-Panel), statt später irgendwo als `undefined` aufzuschlagen.
 */
export type FetchFailure = {
  ok: false;
  /** netz = keine Verbindung, http = Statuscode ≠ 2xx, ungueltig = JSON kaputt oder passt nicht zum Schema */
  kind: "netz" | "http" | "ungueltig" | "abgebrochen";
  status?: number;
  detail: string;
};
export type Fetched<T> = { ok: true; data: T; status: number } | FetchFailure;

/** Erstes Problem eines Zod-Fehlers lesbar: „lyrics.lines.3.startMs: Invalid input: expected number“ */
export function describeIssue(error: z.ZodError): string {
  const i = error.issues[0];
  if (!i) return "passt nicht zum Schema";
  const path = i.path.map(String).join(".");
  const more = error.issues.length > 1 ? ` (+${error.issues.length - 1} weitere)` : "";
  return `${path || "(Wurzel)"}: ${i.message}${more}`;
}

/** Daten gegen ein Schema prüfen (z. B. bereits gelesenes JSON); Fehler wird für die Kurzdiagnose vermerkt */
export function validate<S extends z.ZodType>(
  schema: S,
  data: unknown,
  source: string,
): { ok: true; data: z.infer<S> } | { ok: false; detail: string } {
  const r = schema.safeParse(data);
  if (r.success) {
    netHealth.getState().ok(source);
    return { ok: true, data: r.data };
  }
  const detail = `ungültige Antwort – ${describeIssue(r.error)}`;
  netHealth.getState().fail(source, "ungueltig", detail);
  return { ok: false, detail };
}

/**
 * JSON abrufen und prüfen. Wirft nie (außer der Aufrufer bricht ab: dann kind „abgebrochen“) – das Ergebnis sagt,
 * was schiefging. `accept` erlaubt Statuscodes außer 2xx, deren Körper trotzdem gelesen werden soll.
 */
export async function fetchValidated<S extends z.ZodType>(
  url: string,
  schema: S,
  opts: { source: string; init?: RequestInit; fetch?: typeof fetch; accept?: readonly number[] },
): Promise<Fetched<z.infer<S>>> {
  const doFetch = opts.fetch ?? fetch;
  let res: Response;
  try {
    res = await doFetch(url, opts.init);
  } catch (e) {
    if ((e as Error).name === "AbortError") return { ok: false, kind: "abgebrochen", detail: "abgebrochen" };
    const detail = (e as Error).name === "TimeoutError" ? "Zeitüberschreitung" : "keine Verbindung";
    netHealth.getState().fail(opts.source, "netz", detail);
    return { ok: false, kind: "netz", detail };
  }
  if (!res.ok && !opts.accept?.includes(res.status)) {
    const detail = `HTTP ${res.status}`;
    netHealth.getState().fail(opts.source, "http", detail, res.status);
    return { ok: false, kind: "http", status: res.status, detail };
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch (e) {
    if ((e as Error).name === "AbortError") return { ok: false, kind: "abgebrochen", detail: "abgebrochen" };
    // Verbindung mitten in der Antwort abgerissen (Frist, lib/net/holen.ts): Netzfehler, keine kaputte Antwort
    if ((e as Error).name === "TimeoutError") {
      netHealth.getState().fail(opts.source, "netz", "Zeitüberschreitung", res.status);
      return { ok: false, kind: "netz", detail: "Zeitüberschreitung" };
    }
    const detail = "ungültige Antwort – kein JSON";
    netHealth.getState().fail(opts.source, "ungueltig", detail, res.status);
    return { ok: false, kind: "ungueltig", status: res.status, detail };
  }
  const v = validate(schema, body, opts.source);
  return v.ok
    ? { ok: true, data: v.data, status: res.status }
    : { ok: false, kind: "ungueltig", status: res.status, detail: v.detail };
}

export type SourceHealth = {
  /** letzter Fehler (bleibt stehen, bis die Quelle wieder sauber antwortet) */
  error: { kind: FetchFailure["kind"]; detail: string; status?: number; at: number } | null;
  /** Fehler in Folge */
  failures: number;
  lastOkAt: number | null;
};

/** Zustand je Quelle (im Browser je Sitzung, auf dem Server je Instanz) – für die Kurzdiagnose */
export const netHealth = createStore<{
  sources: Record<string, SourceHealth>;
  ok: (source: string) => void;
  fail: (source: string, kind: FetchFailure["kind"], detail: string, status?: number) => void;
}>()((set) => ({
  sources: {},
  ok: (source) =>
    set((s) => {
      const prev = s.sources[source];
      if (prev && !prev.error && prev.lastOkAt && Date.now() - prev.lastOkAt < 1000) return s;
      return { sources: { ...s.sources, [source]: { error: null, failures: 0, lastOkAt: Date.now() } } };
    }),
  fail: (source, kind, detail, status) =>
    set((s) => {
      const prev = s.sources[source];
      return {
        sources: {
          ...s.sources,
          [source]: {
            error: { kind, detail, status, at: Date.now() },
            failures: (prev?.failures ?? 0) + 1,
            lastOkAt: prev?.lastOkAt ?? null,
          },
        },
      };
    }),
}));
