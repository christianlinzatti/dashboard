import "server-only";
import { CACHE_TTL } from "@/lib/cache-policy";
import { randomUUID } from "node:crypto";
import { getCache, type Cache } from "@/lib/lyrics/cache";
import type { Command, CommandInput, Snapshot } from "@/lib/song-context/snapshot";

const SNAPSHOT_TTL = CACHE_TTL.snapshot;
const COMMAND_TTL = CACHE_TTL.commands;
const MAX_COMMANDS = 20;
/** die Generation der Gäste-Links lange merken (sonst gälten zurückgesetzte Links nach Ablauf wieder) */
const GUEST_EPOCH_TTL = 365 * 24 * 3600;

/**
 * Warteschlange je Nutzer; `remoteUntil`: so lange ist eine Fernbedienung offen – der Kiosk fragt dann schnell.
 * `seiteUntil`: dasselbe für die Einstellungsseite (sie zählt nicht als Fernbedienung, startet also keine Abstimmung).
 * `remotes`: offene Fernbedienungen je Gerät (zuletzt gesehen, Konto oder Gast) – für „3 Geräte verbunden“.
 */
type RemoteDevice = { id: string; at: number; role: "konto" | "gast" };
type Queue = { list: Command[]; remoteUntil?: number; remotes?: RemoteDevice[]; seiteUntil?: number };
/** höchstens so viele Fernbedienungen merken (Gäste-Links können viele Handys öffnen) */
const MAX_REMOTES = 50;
/** Geräte-IDs: kurze Zufallskennung des Handys; gespeichert als Liste (nie als Objektschlüssel) */
export const isDeviceId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9]{6,40}$/i.test(id);
/** ältere Stände speicherten ein Objekt je Gerät – dann neu anfangen */
const devicesOf = (q: Queue): RemoteDevice[] => (Array.isArray(q.remotes) ? q.remotes : []);
/** So lange hält ein Lebenszeichen der Fernbedienung den schnellen Abruf an */
export const REMOTE_ALIVE_MS = 90_000;

/**
 * Serverseitiger Live-Stand pro Spotify-Nutzer: Schnappschuss des Song-Kontexts und Befehlswarteschlange.
 * Mit Upstash über alle Serverless-Instanzen geteilt, sonst nur im Speicher der Instanz.
 */
export function createLiveStore(cache: Cache = getCache()) {
  const snapKey = (uid: string) => `now:v1:${uid}`;
  const cmdKey = (uid: string) => `cmd:v2:${uid}`;
  const guestKey = (uid: string) => `gast:v1:${uid}`;
  const read = async (uid: string): Promise<Queue> => (await cache.get<Queue>(cmdKey(uid))) ?? { list: [] };
  return {
    saveSnapshot: (uid: string, s: Snapshot) => cache.set(snapKey(uid), s, SNAPSHOT_TTL),
    getSnapshot: (uid: string) => cache.get<Snapshot>(snapKey(uid)),
    /** Befehl einreihen; `remote`: kommt von der Fernbedienung (hält den schnellen Abruf an) */
    async pushCommand(uid: string, c: CommandInput, opts: { remote?: boolean; from?: Command["from"] } = {}) {
      const q = await read(uid);
      const cmd: Command = { ...c, id: randomUUID(), createdAt: Date.now(), ...(opts.from ? { from: opts.from } : {}) };
      const remoteUntil = opts.remote ? Date.now() + REMOTE_ALIVE_MS : q.remoteUntil;
      await cache.set(cmdKey(uid), { ...q, list: [...q.list, cmd].slice(-MAX_COMMANDS), remoteUntil }, COMMAND_TTL);
      return cmd;
    },
    /** Einstellungsseite offen (der Kiosk fragt schnell) bzw. dort etwas geändert (er holt den Stand neu) */
    async markEinstellungen(uid: string, geaendert: boolean) {
      const q = await read(uid);
      const neu = geaendert && !q.list.some((c) => c.type === "einstellungen");
      const list: Command[] = neu ? [...q.list, { type: "einstellungen", id: randomUUID(), createdAt: Date.now() }] : q.list;
      await cache.set(
        cmdKey(uid),
        { ...q, list: list.slice(-MAX_COMMANDS), seiteUntil: Date.now() + REMOTE_ALIVE_MS },
        COMMAND_TTL,
      );
    },
    /** Lebenszeichen der Fernbedienung (Seite offen); `device`: welches Gerät (für die Anzeige verbundener Geräte) */
    async markRemote(uid: string, device?: { id: string; role: "konto" | "gast" }) {
      const q = await read(uid);
      const now = Date.now();
      const others = devicesOf(q).filter((d) => now - d.at < REMOTE_ALIVE_MS && d.id !== device?.id);
      const remotes = [
        ...others,
        ...(device && isDeviceId(device.id) ? [{ id: device.id, at: now, role: device.role }] : []),
      ].slice(-MAX_REMOTES);
      await cache.set(cmdKey(uid), { ...q, remoteUntil: now + REMOTE_ALIVE_MS, remotes }, COMMAND_TTL);
    },
    /** Offene Fernbedienungen (in den letzten 90 s gesehen) */
    async remotes(uid: string): Promise<{ konto: number; gast: number }> {
      const q = await read(uid);
      const live = devicesOf(q).filter((d) => Date.now() - d.at < REMOTE_ALIVE_MS);
      return { konto: live.filter((d) => d.role === "konto").length, gast: live.filter((d) => d.role === "gast").length };
    },
    /** „Generation“ der Gäste-Links: zurücksetzen macht alle bisherigen Links ungültig */
    guestEpoch: async (uid: string) => (await cache.get<number>(guestKey(uid))) ?? 0,
    async rotateGuests(uid: string) {
      const next = ((await cache.get<number>(guestKey(uid))) ?? 0) + 1;
      await cache.set(guestKey(uid), next, GUEST_EPOCH_TTL);
      return next;
    },
    /** Holt alle offenen Befehle ab (und leert die Warteschlange); `remote`: Fernbedienung offen; `schnell`: weiterfragen */
    async takeCommands(uid: string): Promise<{ commands: Command[]; remote: boolean; schnell: boolean }> {
      const q = await read(uid);
      if (q.list.length) await cache.set(cmdKey(uid), { ...q, list: [] }, COMMAND_TTL);
      const remote = (q.remoteUntil ?? 0) > Date.now();
      return {
        commands: q.list.filter((c) => Date.now() - c.createdAt < COMMAND_TTL * 1000),
        remote,
        schnell: remote || (q.seiteUntil ?? 0) > Date.now(),
      };
    },
  };
}

let shared: ReturnType<typeof createLiveStore> | undefined;
export const liveStore = () => (shared ??= createLiveStore());
