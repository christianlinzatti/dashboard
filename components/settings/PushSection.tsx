"use client";

import { fehlerText } from "@/lib/net/fehlertext";
import { useEffect, useState } from "react";

type Server = { enabled: boolean; publicKey: string | null; devices: number };
type State = "laedt" | "nicht-verfuegbar" | "aus" | "an" | "blockiert" | "arbeitet";

/** VAPID-Schlüssel (base64url) → Bytes für pushManager.subscribe */
function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const registration = () =>
  "serviceWorker" in navigator ? navigator.serviceWorker.getRegistration("/").then((r) => r ?? null) : Promise.resolve(null);

/**
 * Push auf diesem Gerät: Konzert-Erinnerungen kommen auch bei geschlossener App (Server schickt sie, README:
 * Push-Benachrichtigungen). Braucht einen Service Worker (nur in der installierten bzw. über https geladenen App).
 */
export function PushSection() {
  const [server, setServer] = useState<Server | null>(null);
  const [state, setState] = useState<State>("laedt");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const s = (await fetch("/api/push", { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => null)) as Server | null;
      if (!alive) return;
      setServer(s);
      const reg = await registration().catch(() => null);
      if (!alive) return;
      if (!s?.enabled || !reg || !("PushManager" in window)) return setState("nicht-verfuegbar");
      if (typeof Notification !== "undefined" && Notification.permission === "denied") return setState("blockiert");
      setState((await reg.pushManager.getSubscription()) ? "an" : "aus");
    })();
    return () => {
      alive = false;
    };
  }, []);

  const enable = async () => {
    setState("arbeitet");
    setMessage(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "blockiert" : "aus");
      const reg = await registration();
      if (!reg || !server?.publicKey) throw new Error("Service Worker nicht bereit – Seite neu laden.");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(server.publicKey) });
      const r = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      const b = (await r.json().catch(() => ({}))) as { error?: string; devices?: number };
      if (!r.ok) {
        await sub.unsubscribe().catch(() => undefined);
        throw new Error(b.error ?? `Server ${r.status}`);
      }
      setServer((s) => (s ? { ...s, devices: b.devices ?? s.devices } : s));
      setState("an");
    } catch (e) {
      setMessage(fehlerText(e));
      setState("aus");
    }
  };

  const disable = async () => {
    setState("arbeitet");
    setMessage(null);
    try {
      const sub = await (await registration())?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setState("aus");
    } catch (e) {
      setMessage(fehlerText(e));
      setState("an");
    }
  };

  const test = async () => {
    setMessage(null);
    const r = await fetch("/api/push/test", { method: "POST" }).catch(() => null);
    const b = (await r?.json().catch(() => ({}))) as { error?: string; sent?: number } | undefined;
    setMessage(r?.ok ? `Gesendet an ${b?.sent ?? 0} Gerät(e).` : (b?.error ?? "Test fehlgeschlagen."));
  };

  const text: Record<State, string> = {
    laedt: "Wird geprüft …",
    "nicht-verfuegbar": server?.enabled
      ? "Dieser Browser kann hier keine Push-Nachrichten empfangen (auf dem iPhone erst zum Home-Bildschirm hinzufügen)."
      : "Auf dem Server nicht eingerichtet (VAPID-Schlüssel und CRON_SECRET, siehe README).",
    aus: "Aus – Konzert-Erinnerungen kommen nur, solange das Dashboard offen ist.",
    an: `An – Erinnerung am Vortag und rund 3 Stunden vor gemerkten Konzerten, auch bei geschlossener App${
      server?.devices ? ` (${server.devices} Gerät${server.devices === 1 ? "" : "e"})` : ""
    }.`,
    blockiert: "Im Browser blockiert – über das Schloss-Symbol in der Adresszeile wieder erlauben.",
    arbeitet: "Einen Moment …",
  };
  const btn = "min-h-12 self-start rounded-full px-5 text-lg font-semibold";
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-5" aria-labelledby="push" data-testid="push-settings">
      <h2 id="push" className="text-xl font-bold">
        Konzert-Erinnerungen per Push
      </h2>
      <p className="text-lg" data-testid="push-state" data-state={state}>
        {text[state]}
      </p>
      <div className="flex flex-wrap gap-2">
        {state === "aus" && (
          <button type="button" className={`${btn} bg-white text-black`} onClick={() => void enable()} data-testid="push-on">
            Push auf diesem Gerät einschalten
          </button>
        )}
        {state === "an" && (
          <>
            <button type="button" className={`${btn} bg-white/10`} onClick={() => void test()} data-testid="push-test">
              Test senden
            </button>
            <button type="button" className={`${btn} bg-white/10`} onClick={() => void disable()} data-testid="push-off">
              Ausschalten
            </button>
          </>
        )}
      </div>
      {message && (
        <p className="text-sm text-white/80" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
