import { z } from "zod";
import { secondLineModes } from "@/lib/lyrics/second-line";
import { themeIds } from "@/lib/show/auswahl";
import { tickerKinds } from "@/lib/info/ticker";
import { istKontoName } from "@/lib/personal/konto-name";
import { bildmodi, showProfile } from "@/lib/show/profil";

/**
 * Geräte-Einstellungen im Konto: Was man am Pi, Handy oder Laptop einstellt, gilt überall – bis auf die Qualitätsstufe,
 * die zur Hardware gehört (der Pi braucht „niedrig“, der Laptop kann „hoch“). Es gilt die zuletzt gemachte Änderung.
 */
const SHARED_SETTINGS = [
  "strobe",
  "lamps",
  "secondLine",
  "stage",
  "canvas",
  "crowdSound",
  "djSound",
  "ai",
  "daytime",
  "echtesWetter",
  "ticker",
  "discover",
  "profil",
  "bildmodus",
  "lernen",
  "listenbrainz",
] as const;

const sharedSettingsSchema = z.object({
  strobe: z.boolean(),
  lamps: z.boolean(),
  secondLine: z.enum(secondLineModes),
  stage: z.enum(["auto", ...themeIds]),
  canvas: z.enum(["aus", "buehne", "vollbild"]),
  crowdSound: z.boolean(),
  djSound: z.boolean().default(false),
  // später dazugekommen: ältere Stände im Konto haben es nicht – dann wie bisher an
  ai: z.boolean().default(true),
  daytime: z.boolean().default(true),
  echtesWetter: z.boolean().default(true),
  ticker: z
    .array(z.enum(tickerKinds))
    .max(tickerKinds.length)
    .default([...tickerKinds]),
  discover: z.boolean().default(true),
  profil: z.enum(showProfile).default("standard"),
  bildmodus: z.enum(bildmodi).default("standard"),
  lernen: z.boolean().default(true),
  listenbrainz: z.string().refine(istKontoName).default(""),
});
export type SharedSettings = z.infer<typeof sharedSettingsSchema>;

/** Stand im Konto: die Einstellungen und wann sie (auf irgendeinem Gerät) zuletzt geändert wurden */
export const deviceSettingsSchema = z.object({
  settings: sharedSettingsSchema,
  at: z.number().int().nonnegative(),
});
type DeviceSettings = z.infer<typeof deviceSettingsSchema>;

export function sharedOf(s: SharedSettings): SharedSettings {
  return Object.fromEntries(SHARED_SETTINGS.map((k) => [k, s[k]])) as SharedSettings;
}

/** Unterscheiden sich zwei Stände in einer geteilten Einstellung? */
export const sharedDiffers = (a: SharedSettings, b: SharedSettings) =>
  SHARED_SETTINGS.some((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));

/**
 * Neuer Stand im Konto: nur, wenn er jünger ist als der gespeicherte. Zeitstempel aus der Zukunft (falsch gehende
 * Uhr) werden auf „jetzt“ begrenzt, sonst könnte ein Gerät alle späteren Änderungen der anderen blockieren.
 */
export function mergeDeviceSettings(
  stored: DeviceSettings | undefined,
  incoming: DeviceSettings,
  now: number,
): DeviceSettings | null {
  const at = Math.min(incoming.at, now);
  if (stored && stored.at >= at) return null;
  return { settings: incoming.settings, at };
}
