import { describe, expect, it, vi } from "vitest";
import { memoryCache } from "@/lib/lyrics/cache";
import { isPushEndpoint, pushSubscriptionSchema } from "@/lib/push/subscription";
import { addSub, createPushStore, MAX_PUSH_DEVICES, pushConfig, runConcertPush, type Sender } from "@/lib/server/push";
import { createPrefsStore, setCalendarToken, uidForCalendarToken } from "@/lib/server/prefs-store";

const sub = (n: string, host = "fcm.googleapis.com") => ({
  endpoint: `https://${host}/fcm/send/${n}`,
  keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
});

describe("Push-Abos", () => {
  it("nur bekannte Push-Dienste über https", () => {
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/x")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isPushEndpoint("https://wns2-am3p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isPushEndpoint("http://fcm.googleapis.com/x")).toBe(false);
    expect(isPushEndpoint("https://evil.example/fcm.googleapis.com")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com.evil.example/x")).toBe(false);
    expect(isPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isPushEndpoint("https://169.254.169.254/latest")).toBe(false);
    expect(pushSubscriptionSchema.safeParse(sub("x")).success).toBe(true);
    expect(pushSubscriptionSchema.safeParse({ ...sub("x"), keys: { p256dh: "kurz", auth: "x" } }).success).toBe(false);
  });

  it("höchstens 5 Geräte, gleiches Gerät ersetzt sich", () => {
    let s = { subs: [], sent: [] } as Parameters<typeof addSub>[0];
    for (let i = 0; i < 7; i++) s = addSub(s, sub(String(i)), i);
    expect(s.subs).toHaveLength(MAX_PUSH_DEVICES);
    expect(s.subs[0]!.endpoint).toContain("/2");
    s = addSub(s, sub("6"), 99);
    expect(s.subs.filter((x) => x.endpoint.endsWith("/6"))).toHaveLength(1);
  });

  it("ohne beide VAPID-Schlüssel aus", () => {
    expect(pushConfig({ VAPID_PUBLIC_KEY: "a" })).toBeNull();
    expect(pushConfig({ VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b" })?.subject).toMatch(/^mailto:/);
  });
});

describe("Geplanter Lauf: Konzert-Benachrichtigungen per Push", () => {
  it("fällige Termine je Stufe einmal, abgelaufene Abos fallen weg", async () => {
    const cache = memoryCache();
    const prefs = createPrefsStore(cache);
    await prefs.set("u1", {
      favorites: {
        artists: [],
        genres: [],
        events: [{ artistName: "Wanda", date: "2026-12-19", time: "20:00", venue: "Stadthalle", city: "Wien" }],
      },
    });
    const store = createPushStore(cache);
    await store.set("u1", {
      subs: [
        { ...sub("ok"), at: 1 },
        { ...sub("weg"), at: 2 },
      ],
      sent: [],
    });
    expect(await store.users()).toEqual(["u1"]);
    const send = vi.fn<Sender>(async (s) => (s.endpoint.endsWith("/weg") ? "weg" : "ok"));

    // 10:30 Wien am Vortag
    const r = await runConcertPush({ cache, send, now: Date.parse("2026-12-18T09:30:00Z"), tz: "Europe/Vienna" });
    expect(r).toEqual({ users: 1, notified: 1, removed: 1 });
    expect(send.mock.calls[0]![1]).toMatchObject({ title: "Morgen live: Wanda", url: "/konzerte" });
    expect((await store.get("u1")).subs).toHaveLength(1);

    // gleicher Tag noch einmal: nichts Neues
    await runConcertPush({ cache, send, now: Date.parse("2026-12-18T15:00:00Z"), tz: "Europe/Vienna" });
    expect(send).toHaveBeenCalledTimes(2);
    // 2 h vor Beginn (20 Uhr Wien = 19 Uhr UTC)
    await runConcertPush({ cache, send, now: Date.parse("2026-12-19T17:00:00Z"), tz: "Europe/Vienna" });
    expect(send.mock.calls.at(-1)![1].title).toBe("Gleich live: Wanda");
  });

  it("automatische Erinnerungen (Umkreis, gefolgt) kommen auch per Push", async () => {
    const cache = memoryCache();
    await createPrefsStore(cache).set("u1", {
      autoEvents: [{ artistName: "Bilderbuch", date: "2026-12-19", time: "20:00", venue: "Gasometer", city: "Wien" }],
    });
    await createPushStore(cache).set("u1", { subs: [{ ...sub("ok"), at: 1 }], sent: [] });
    const send = vi.fn<Sender>(async () => "ok");
    await runConcertPush({ cache, send, now: Date.parse("2026-12-18T09:30:00Z"), tz: "Europe/Vienna" });
    expect(send.mock.calls[0]![1].title).toBe("Morgen live: Bilderbuch");
  });

  it("Konto ohne Abo verschwindet aus der Liste", async () => {
    const cache = memoryCache();
    const store = createPushStore(cache);
    await store.set("u1", { subs: [{ ...sub("a"), at: 1 }], sent: [] });
    await store.set("u1", { subs: [], sent: [] });
    expect(await store.users()).toEqual([]);
  });
});

describe("Kalender-Abo-Link", () => {
  it("neuer Link macht den alten ungültig; aus = kein Zugriff", async () => {
    const cache = memoryCache();
    const prefs = createPrefsStore(cache);
    const p = await prefs.get("u1");
    const t1 = "a".repeat(32);
    const t2 = "b".repeat(32);
    await setCalendarToken("u1", p, t1, cache);
    await prefs.set("u1", p);
    expect(await uidForCalendarToken(t1, cache)).toBe("u1");
    await setCalendarToken("u1", p, t2, cache);
    await prefs.set("u1", p);
    expect(await uidForCalendarToken(t1, cache)).toBeNull();
    expect(await uidForCalendarToken(t2, cache)).toBe("u1");
    await setCalendarToken("u1", p, null, cache);
    await prefs.set("u1", p);
    expect(await uidForCalendarToken(t2, cache)).toBeNull();
    expect(await uidForCalendarToken("../../etc", cache)).toBeNull();
  });
});
