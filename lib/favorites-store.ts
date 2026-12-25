import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import { z } from "zod";
import { fehlerText, statusText } from "./net/fehlertext";
import { applyFavorite, emptyFavorites, favoritesSchema, type FavoriteChange, type Favorites } from "./favorites";
import { holen } from "@/lib/net/holen";

/**
 * Favoriten im Browser: vom Konto geladen (/api/prefs), Änderungen sofort sichtbar (optimistisch) und dann
 * gespeichert; scheitert das Speichern, gilt wieder der vorige Stand. Eine Kopie liegt im Browser, damit
 * Benachrichtigungen auch ohne Netz wissen, welche Konzerte gemerkt sind.
 */
const STORAGE_KEY = "ss_favoriten";

const areaSchema = z.object({ name: z.string(), lat: z.number(), lon: z.number(), radiusKm: z.number() });
const prefsView = z.object({
  favorites: favoritesSchema.optional(),
  area: areaSchema.optional(),
  calendarToken: z.string().nullable().optional(),
});
export type Area = z.infer<typeof areaSchema>;

type State = {
  fav: Favorites;
  area: Area | null;
  status: "neu" | "laedt" | "ok" | "abgemeldet" | "fehler";
  error: string | null;
  /** geheimer Abo-Link des Kalender-Exports (null = aus) */
  calendarToken: string | null;
  load: () => Promise<void>;
  /** nur die im Browser gemerkte Kopie (ohne Netz, z. B. in Demos ohne Anmeldung) */
  loadLocal: () => void;
  /** Kalender-Abo einschalten, neuen Link erzeugen oder ausschalten */
  setFeed: (mode: "an" | "neu" | "aus") => Promise<void>;
  change: (c: FavoriteChange) => Promise<boolean>;
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function readLocal(): Favorites {
  try {
    const r = favoritesSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
    return r.success ? r.data : emptyFavorites();
  } catch {
    return emptyFavorites();
  }
}
function writeLocal(f: Favorites) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(f));
  } catch {
    /* privater Modus */
  }
}

export const favoritesStore = createStore<State>()((set, get) => ({
  fav: emptyFavorites(),
  area: null,
  status: "neu",
  error: null,
  calendarToken: null,
  load: async () => {
    if (get().status === "neu") set({ fav: readLocal() });
    set({ status: "laedt" });
    try {
      const res = await holen("/api/prefs", { cache: "no-store" });
      if (res.status === 401) return set({ status: "abgemeldet" });
      if (!res.ok) throw new Error(statusText(res.status));
      const v = prefsView.parse(await res.json());
      const fav = v.favorites ?? emptyFavorites();
      writeLocal(fav);
      set({ fav, area: v.area ?? null, calendarToken: v.calendarToken ?? null, status: "ok", error: null });
    } catch (e) {
      set({ status: "fehler", error: fehlerText(e) });
    }
  },
  loadLocal: () => {
    if (get().status === "neu") set({ fav: readLocal() });
  },
  setFeed: async (mode) => {
    try {
      const res = await holen("/api/prefs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calendarFeed: mode }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? statusText(res.status));
      set({ calendarToken: prefsView.parse(body).calendarToken ?? null, error: null });
    } catch (e) {
      set({ error: `Kalender-Abo: ${fehlerText(e)}` });
    }
  },
  change: async (c) => {
    const before = get().fav;
    try {
      set({ fav: applyFavorite(before, c, today()), error: null });
    } catch (e) {
      set({ error: fehlerText(e) });
      return false;
    }
    try {
      const res = await holen("/api/prefs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ favorite: c }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? statusText(res.status));
      const v = prefsView.parse(body);
      const fav = v.favorites ?? emptyFavorites();
      writeLocal(fav);
      set({ fav });
      return true;
    } catch (e) {
      set({ fav: before, error: `Nicht gespeichert: ${fehlerText(e)}` });
      return false;
    }
  },
}));

export const useFavorites = <T>(pick: (s: State) => T) => useStore(favoritesStore, pick);
/** gemerkte Konzerte ohne Laden (z. B. für Benachrichtigungen im Kiosk) */
export const localFavoriteEvents = () => readLocal().events;
