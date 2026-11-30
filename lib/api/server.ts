import "server-only";
import type { z } from "zod";
import { json } from "@/lib/server/spotify-route";
import { describeIssue } from "@/lib/net/validated";
import type { Contract, ResponseInput } from "./contracts";

type Read<T> = { ok: true; data: T } | { ok: false; response: Response };

/** Suchparameter gegen den Vertrag prüfen (400 mit Hinweis auf das erste falsche Feld) */
export function readQuery<C extends Contract & { query: z.ZodType }>(c: C, req: Request): Read<z.output<C["query"]>> {
  const r = c.query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  return r.success
    ? { ok: true, data: r.data as z.output<C["query"]> }
    : { ok: false, response: json({ error: "Ungültige Anfrage.", detail: describeIssue(r.error) }, 400) };
}

/** Körper gegen den Vertrag prüfen */
export async function readBody<C extends Contract & { body: z.ZodType }>(c: C, req: Request): Promise<Read<z.output<C["body"]>>> {
  const r = c.body.safeParse(await req.json().catch(() => null));
  return r.success
    ? { ok: true, data: r.data as z.output<C["body"]> }
    : { ok: false, response: json({ error: "Ungültige Anfrage.", detail: describeIssue(r.error) }, 400) };
}

/**
 * Antwort einer Route – zur Übersetzungszeit gegen den Vertrag typisiert. Außerhalb der Produktion zusätzlich zur
 * Laufzeit geprüft: Weicht die Route vom Vertrag ab, steht das im Server-Protokoll (und E2E-Tests fallen auf),
 * bevor ein Browser eine „ungültige Antwort“ meldet.
 */
export function respond<C extends Contract>(c: C, data: ResponseInput<C>, status = 200): Response {
  if (process.env.NODE_ENV !== "production") {
    const r = c.response.safeParse(data);
    if (!r.success) console.error(`[api] ${c.method} ${c.path} weicht vom Vertrag ab: ${describeIssue(r.error)}`);
  }
  return json(data, status);
}
