"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { KONZERT_WARTEN_MS, settle, type Ack, type Pending } from "@/lib/remote/pending";
import type { CommandInput } from "@/lib/song-context/snapshot";
import { holen } from "@/lib/net/holen";

type Result = { ok: true; id?: string } | { ok: false; error: string };

async function post(url: string, body: unknown, headers: Record<string, string>): Promise<Result & { status?: number }> {
  try {
    const r = await holen(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const b = (await r.json().catch(() => ({}))) as { error?: string; id?: string };
    if (!r.ok) return { ok: false, error: b.error ?? `Fehler ${r.status}`, status: r.status };
    return { ok: true, id: b.id };
  } catch {
    return { ok: false, error: "Keine Verbindung – bist du online?" };
  }
}

let seq = 0;

/**
 * Aktionen der Fernbedienung mit sofortigem Feedback: Jede Aktion erscheint gleich als Meldung („Konfetti …“), wird
 * nach der Antwort des Servers „unterwegs“ und mit der Quittung des Bildschirms „✓“ – oder zeigt den Fehler.
 * Spotify-Aktionen mit Konto gehen direkt an Spotify (Ergebnis sofort), alles andere über den Bildschirm.
 */
export function useRemoteActions(headers: () => Record<string, string>, acks: readonly Ack[] | undefined) {
  const [pending, setPending] = useState<Pending[]>([]);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);

  // Quittungen einarbeiten, sobald sie im Live-Stand auftauchen, und Zeitablauf prüfen
  useEffect(() => {
    const apply = () => setPending((list) => (list.length ? settle(list, acks, Date.now()) : list));
    const first = setTimeout(apply, 0);
    timer.current = setInterval(apply, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer.current);
    };
  }, [acks]);

  const update = (key: string, patch: Partial<Pending>) =>
    setPending((list) => list.map((p) => (p.key === key ? { ...p, ...patch, at: Date.now() } : p)));

  const begin = (label: string, group?: string) => {
    const key = `${group ?? "a"}-${++seq}`;
    // gleiche Gruppe (z. B. Lautstärke): nur die letzte Meldung zeigen
    setPending((list) => [
      ...list.filter((p) => !group || !p.key.startsWith(`${group}-`)).slice(-3),
      { key, label, state: "sendet", at: Date.now() },
    ]);
    return key;
  };

  /** Befehl an den Bildschirm (Quittung kommt über den Live-Stand) */
  const command = useCallback(
    async (cmd: CommandInput, label: string, group?: string) => {
      const key = begin(label, group);
      const r = await post("/api/remote", { command: cmd }, headers());
      if (!r.ok) return update(key, { state: "fehler", detail: r.status === 403 ? "als Gast nicht erlaubt" : r.error });
      const plant = cmd.type === "konzert" || (cmd.type === "playlist" && cmd.konzert);
      // ältere Server ohne ID: als bestätigt werten
      update(key, r.id ? { state: "gesendet", id: r.id, ...(plant ? { wartenMs: KONZERT_WARTEN_MS } : {}) } : { state: "ok" });
    },
    [headers],
  );

  /** direkt an Spotify (nur mit Konto) – Ergebnis sofort */
  const spotify = useCallback(async (path: string, body: unknown, label: string, group?: string) => {
    const key = begin(label, group);
    const r = await post(path, body, {});
    update(key, r.ok ? { state: "ok" } : { state: "fehler", detail: r.error });
    return r.ok;
  }, []);

  return { pending, command, spotify };
}
