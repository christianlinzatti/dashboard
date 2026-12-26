import type { EffectKind } from "@/lib/show/auswahl";

/** Effekte in Worten (Fernbedienung, Debug-Panel) */
export const EFFECT_LABEL: Record<EffectKind, string> = {
  konfetti: "Konfetti",
  feuerwerk: "Feuerwerk",
  flammen: "Flammen",
  pyro: "Funkenfontänen",
  funken: "Kalte Funken",
  co2: "CO₂-Nebel",
  schaum: "Schaum",
  ringe: "Lichtringe",
  glitzer: "Spiegelkugel",
  sternschnuppen: "Sternschnuppen",
  luftschlangen: "Luftschlangen",
};
