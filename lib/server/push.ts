import "server-only";
import { z } from "zod";
import { sendNotification, WebPushError } from "web-push";
import { dueNotifications, pruneSent } from "@/lib/concerts/calendar";
import { notifyEvents } from "@/lib/favorites";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import { pushSubscriptionSchema, type PushPayload, type PushSub } from "@/lib/push/subscription";
import { createPrefsStore } from "./prefs-store";

/**
 * Web-Push für Konzert-Erinnerungen: Abos je Konto (höchstens 5 Geräte), dazu eine Liste aller Konten mit Abo für den
 * geplanten Lauf. Der Lauf (/api/cron/konzerte) prüft die gemerkten Konzerte jedes Kontos und schickt fällige
 * Benachrichtigungen – auch wenn kein Dashboard offen ist. Jede Stufe je Termin einmal (gemerkt auf dem Server).
 */
export const MAX_PUSH_DEVICES = 5;
const MAX_USERS = 1000;
const TTL = 400 * 24 * 3600;
const USERS_KEY = "push:users:v1";
const userKey = (uid: string) => `push:v1:${uid}`;

const stateSchema = z.object({
  subs: z
    .array(pushSubscriptionSchema.extend({ at: z.number() }))
    .max(MAX_PUSH_DEVICES)
    .default([]),
  sent: z.array(z.string().max(400)).max(500).default([]),
});
export type PushState = z.infer<typeof stateSchema>;

export type PushConfig = { publicKey: string; privateKey: string; subject: string };

/** VAPID-Schlüssel aus der Umgebung; ohne beide Schlüssel ist Push aus */
export function pushConfig(env: Record<string, string | undefined> = process.env): PushConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: env.VAPID_SUBJECT?.trim() || "mailto:sonic-stage@example.invalid" };
}

export function createPushStore(cache: Cache = getCache()) {
  const users = async () => ((await cache.get<string[]>(USERS_KEY)) ?? []).filter((u) => typeof u === "string");
  const setUsers = (list: string[]) => cache.set(USERS_KEY, [...new Set(list)].slice(-MAX_USERS), TTL);
  return {
    users,
    async get(uid: string): Promise<PushState> {
      const r = stateSchema.safeParse((await cache.get(userKey(uid))) ?? {});
      return r.success ? r.data : { subs: [], sent: [] };
    },
    async set(uid: string, s: PushState) {
      await cache.set(userKey(uid), stateSchema.parse(s), TTL);
      const list = await users();
      if (s.subs.length && !list.includes(uid)) await setUsers([...list, uid]);
      if (!s.subs.length && list.includes(uid)) await setUsers(list.filter((u) => u !== uid));
    },
  };
}

/** Abo hinzufügen (gleiches Gerät ersetzt sich, ältestes fällt bei mehr als 5 heraus) */
export function addSub(s: PushState, sub: PushSub, now: number): PushState {
  const rest = s.subs.filter((x) => x.endpoint !== sub.endpoint);
  return { ...s, subs: [...rest, { ...sub, at: now }].slice(-MAX_PUSH_DEVICES) };
}
export const removeSub = (s: PushState, endpoint: string): PushState => ({
  ...s,
  subs: s.subs.filter((x) => x.endpoint !== endpoint),
});

export type SendResult = "ok" | "weg" | "fehler";
export type Sender = (sub: PushSub, payload: PushPayload) => Promise<SendResult>;

/** Versand mit VAPID; 404/410 = Abo gibt es nicht mehr (z. B. App deinstalliert) */
export function webPushSender(cfg: PushConfig): Sender {
  return async (sub, payload) => {
    try {
      await sendNotification(sub, JSON.stringify(payload), {
        vapidDetails: { subject: cfg.subject, publicKey: cfg.publicKey, privateKey: cfg.privateKey },
        TTL: 6 * 3600,
        urgency: "normal",
        topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined,
        timeout: 8000,
      });
      return "ok";
    } catch (e) {
      if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return "weg";
      console.warn("Push fehlgeschlagen:", (e as Error).message.slice(0, 200));
      return "fehler";
    }
  };
}

/** An alle Geräte eines Kontos; nicht mehr gültige Abos fallen weg */
export async function sendToUser(state: PushState, payload: PushPayload, send: Sender) {
  let ok = 0;
  const gone: string[] = [];
  for (const sub of state.subs) {
    const r = await send(sub, payload);
    if (r === "ok") ok++;
    if (r === "weg") gone.push(sub.endpoint);
  }
  return { ok, state: gone.reduce(removeSub, state) };
}

/**
 * Geplanter Lauf: für jedes Konto mit Abo die fälligen Konzert-Benachrichtigungen schicken (Zeitzone der Termine:
 * `tz`, Standard Wien). Gibt eine kleine Zusammenfassung zurück.
 */
export async function runConcertPush(deps: { cache?: Cache; send: Sender; now?: number; tz: string }) {
  const cache = deps.cache ?? getCache();
  const store = createPushStore(cache);
  const prefsStore = createPrefsStore(cache);
  const now = deps.now ?? Date.now();
  let notified = 0;
  let removed = 0;
  const uids = await store.users();
  for (const uid of uids) {
    let state = await store.get(uid);
    if (!state.subs.length) {
      await store.set(uid, state);
      continue;
    }
    const prefs = await prefsStore.get(uid);
    const events = notifyEvents(prefs.favorites, prefs.autoEvents, new Date(now).toISOString().slice(0, 10));
    const sent = new Set(state.sent);
    const before = state.subs.length;
    for (const n of dueNotifications(events, now, sent, deps.tz)) {
      const r = await sendToUser(state, { title: n.title, body: n.body, tag: n.tag, url: "/konzerte" }, deps.send);
      state = r.state;
      if (r.ok) {
        sent.add(n.key);
        notified++;
      }
    }
    removed += before - state.subs.length;
    await store.set(uid, { ...state, sent: pruneSent(sent, events) });
  }
  return { users: uids.length, notified, removed };
}
