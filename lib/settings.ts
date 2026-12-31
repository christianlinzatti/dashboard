import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import { secondLineModes, type SecondLineMode } from "@/lib/lyrics/second-line";
import { qualities, type Quality } from "@/lib/stage/quality";
import { isThemeChoice, type ThemeChoice } from "@/lib/stage/themes";
import { sharedDiffers, sharedOf, type SharedSettings } from "./settings-sync";
import { tickerKindsFrom, type TickerKind } from "@/lib/info/ticker";
import { istKontoName } from "@/lib/personal/konto-name";
import { isBildmodus, isShowProfil, type Bildmodus, type ShowProfil } from "@/lib/show/profil";

export const canvasModes = ["aus", "buehne", "vollbild"] as const;
export type CanvasMode = (typeof canvasModes)[number];

/** frühere Einstellung (an/aus) übernehmen: „an“ hieß Vollbild */
export function canvasModeFrom(raw: unknown): CanvasMode {
  if (raw === true) return "vollbild";
  return canvasModes.includes(raw as CanvasMode) ? (raw as CanvasMode) : "aus";
}

/** Geräte-Einstellungen (pro Dashboard im Browser gespeichert). */
export type Settings = {
  /** "auto" passt sich der gemessenen Bildrate an */
  quality: Quality | "auto";
  /** Stroboskop-Blitze bei Drops (Fotosensitivität) */
  strobe: boolean;
  /** Externe Lampen (Govee über die Pi-Bridge) ansteuern */
  lamps: boolean;
  /** Zweite Lyrics-Zeile: Umschrift/Übersetzung */
  secondLine: SecondLineMode;
  /** Bühne: "auto" wählt nach Genre (sonst wechselnd pro Song) */
  stage: ThemeChoice;
  /**
   * Spotify Canvas (Loop-Video des Künstlers), wenn vorhanden: "vollbild" statt der 3D-Bühne,
   * "buehne" auf der LED-Wand der Bühne (Club, Festival, Stadion), "aus" gar nicht
   */
  canvas: CanvasMode;
  /** Publikumsgeräusche (Applaus am Songende, Zugabe-Klatschen) aus dem Browser – leise, Standard aus */
  crowdSound: boolean;
  /** DJ-Geräusche beim Wechsel der Musikrichtung (lib/live/pult-ton.ts) – leise, Standard aus */
  djSound: boolean;
  /** KI verwenden (Show-Regie, Übersetzung der Lyrics); aus = nur Regeln, keine KI-Anfragen */
  ai: boolean;
  /** Lichttemperatur und – bei automatischer Bühne – Bühnenstil folgen der Tageszeit */
  daytime: boolean;
  /** Regen und Schnee auf Freiluftbühnen nach dem echten Wetter am Heimatort (Open-Meteo) */
  echtesWetter: boolean;
  /** welche Kategorien der Fakten-Ticker zeigt */
  ticker: TickerKind[];
  /** „Neu für dich“: verwandte Künstler am Songende (Deezer) */
  discover: boolean;
  /** Show-Profil (lib/show/profil.ts): Regeln für Kamera, Effekte und Publikum – Club, Festival, Wohnzimmer … */
  profil: ShowProfil;
  /** Bildmodus: Lyrics oder Bühne im Vordergrund, ruhige Hintergrundshow; „standard“ folgt dem Profil */
  bildmodus: Bildmodus;
  /** Regie lernt aus Likes, Überspringen und Fernbedienung (lib/show/geschmack.ts) */
  lernen: boolean;
  /** ListenBrainz-Benutzername für Hörzahlen, Herzen und Verlauf; leer = aus (lib/personal/listenbrainz-konto.ts) */
  listenbrainz: string;
};

export const SETTINGS_KEY = "ss_settings";
const defaults: Settings = {
  quality: "auto",
  strobe: true,
  lamps: true,
  secondLine: "auto",
  stage: "auto",
  canvas: "aus",
  crowdSound: false,
  djSound: false,
  ai: true,
  daytime: true,
  echtesWetter: true,
  ticker: ["trivia", "songwriting", "samples", "charts"],
  discover: true,
  profil: "standard",
  bildmodus: "standard",
  lernen: true,
  listenbrainz: "",
};

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>;
    return {
      quality:
        raw.quality === "auto" || qualities.includes(raw.quality as Quality)
          ? (raw.quality as Settings["quality"])
          : defaults.quality,
      strobe: typeof raw.strobe === "boolean" ? raw.strobe : defaults.strobe,
      lamps: typeof raw.lamps === "boolean" ? raw.lamps : defaults.lamps,
      secondLine: secondLineModes.includes(raw.secondLine as SecondLineMode)
        ? (raw.secondLine as SecondLineMode)
        : defaults.secondLine,
      stage: isThemeChoice(raw.stage) ? raw.stage : defaults.stage,
      canvas: canvasModeFrom(raw.canvas),
      crowdSound: typeof raw.crowdSound === "boolean" ? raw.crowdSound : defaults.crowdSound,
      djSound: typeof raw.djSound === "boolean" ? raw.djSound : defaults.djSound,
      ai: typeof raw.ai === "boolean" ? raw.ai : defaults.ai,
      daytime: typeof raw.daytime === "boolean" ? raw.daytime : defaults.daytime,
      echtesWetter: typeof raw.echtesWetter === "boolean" ? raw.echtesWetter : defaults.echtesWetter,
      ticker: raw.ticker === undefined ? defaults.ticker : tickerKindsFrom(raw.ticker),
      discover: typeof raw.discover === "boolean" ? raw.discover : defaults.discover,
      profil: isShowProfil(raw.profil) ? raw.profil : defaults.profil,
      bildmodus: isBildmodus(raw.bildmodus) ? raw.bildmodus : defaults.bildmodus,
      lernen: typeof raw.lernen === "boolean" ? raw.lernen : defaults.lernen,
      listenbrainz: istKontoName(raw.listenbrainz) ? raw.listenbrainz : defaults.listenbrainz,
    };
  } catch {
    return defaults;
  }
}

type Store = Settings & {
  /** wann eine geteilte Einstellung (alles außer Qualität) zuletzt auf diesem Gerät geändert wurde (0 = nie) */
  changedAt: number;
  set(p: Partial<Settings>): void;
  /** Stand aus dem Konto übernehmen, wenn er jünger ist als der eigene (zählt nicht als eigene Änderung) */
  applyRemote(shared: SharedSettings, at: number): void;
  hydrate(): void;
};

function loadChangedAt(): number {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as { changedAt?: unknown };
    return typeof raw.changedAt === "number" ? raw.changedAt : 0;
  } catch {
    return 0;
  }
}

export const settings = createStore<Store>()((set, get) => {
  const persist = () => {
    try {
      const {
        quality,
        strobe,
        lamps,
        secondLine,
        stage,
        canvas,
        crowdSound,
        djSound,
        ai,
        daytime,
        echtesWetter,
        ticker,
        discover,
        profil,
        bildmodus,
        lernen,
        listenbrainz,
        changedAt,
      } = get();
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({
          quality,
          strobe,
          lamps,
          secondLine,
          stage,
          canvas,
          crowdSound,
          djSound,
          ai,
          daytime,
          echtesWetter,
          ticker,
          discover,
          profil,
          bildmodus,
          lernen,
          listenbrainz,
          changedAt,
        }),
      );
    } catch {
      /* privater Modus */
    }
  };
  return {
    ...defaults,
    changedAt: 0,
    set(p) {
      const before = sharedOf(get());
      set(p);
      if (sharedDiffers(before, sharedOf(get()))) set({ changedAt: Date.now() });
      persist();
    },
    applyRemote(shared, at) {
      if (at <= get().changedAt) return;
      set({ ...shared, changedAt: at });
      persist();
    },
    hydrate() {
      set({ ...load(), changedAt: loadChangedAt() });
    },
  };
});

export function useSettings<T>(sel: (s: Store) => T): T {
  return useStore(settings, sel);
}
