import { describe, expect, it } from "vitest";
import { effectKinds } from "@/lib/stage/themes";
import {
  bildmodi,
  bildmodusFor,
  forcedBildmodus,
  forcedProfil,
  PROFIL,
  profilEffects,
  profilHandschrift,
  profilStimmung,
  showProfile,
} from "@/lib/show/profil";
import { STIMMUNG_START } from "@/lib/show/stimmung";

describe("Show-Profile", () => {
  it("Standard ändert nichts (Demos und Referenzbilder stehen darauf)", () => {
    expect(bildmodusFor("standard", "standard")).toBe("standard");
    expect(profilStimmung("standard", STIMMUNG_START)).toBe(STIMMUNG_START);
    expect(profilEffects("standard", effectKinds)).toEqual([...effectKinds]);
    expect(profilHandschrift("standard", "standard")).toBeUndefined();
    expect(PROFIL.standard.strobe).toBe(true);
    expect(PROFIL.standard.groesse).toBeUndefined();
    expect(PROFIL.standard.bigNight).toBeFalsy();
  });

  it("Wohnzimmer und Hochzeit ohne Feuer und Stroboskop, der Club ohne Konfetti", () => {
    for (const p of ["wohnzimmer", "hochzeit"] as const) {
      expect(PROFIL[p].strobe).toBe(false);
      expect(profilEffects(p, effectKinds)).not.toContain("pyro");
      expect(profilEffects(p, effectKinds)).not.toContain("flammen");
      expect(profilEffects(p, effectKinds)).not.toContain("feuerwerk");
    }
    expect(profilEffects("hochzeit", effectKinds)).toEqual(expect.arrayContaining(["konfetti", "luftschlangen", "glitzer"]));
    expect(profilEffects("club", effectKinds)).not.toContain("konfetti");
    expect(profilEffects("club", effectKinds)).toContain("funken");
    expect(profilEffects("festival", effectKinds)).toEqual([...effectKinds]);
    expect(profilEffects("karaoke", effectKinds)).not.toContain("pyro");
  });

  it("Publikumsenergie: Festival in Hochstimmung, Wohnzimmer gedämpft, immer 0..1", () => {
    expect(profilStimmung("festival", STIMMUNG_START)).toBeGreaterThan(STIMMUNG_START);
    expect(profilStimmung("wohnzimmer", STIMMUNG_START)).toBeLessThan(STIMMUNG_START);
    for (const p of showProfile) {
      expect(profilStimmung(p, 0)).toBeGreaterThanOrEqual(0);
      expect(profilStimmung(p, 1)).toBeLessThanOrEqual(1);
    }
    expect(PROFIL.festival.bigNight).toBe(true);
    expect(PROFIL.festival.groesse).toBe("stadion");
    expect(PROFIL.wohnzimmer.groesse).toBe("club");
  });

  it("Bildmodus: die Einstellung gewinnt, „Standard“ folgt dem Profil; Hintergrundshow filmt ruhig", () => {
    expect(bildmodusFor("karaoke", "standard")).toBe("lyrics");
    expect(bildmodusFor("club", "standard")).toBe("buehne");
    expect(bildmodusFor("wohnzimmer", "standard")).toBe("hintergrund");
    expect(bildmodusFor("karaoke", "buehne")).toBe("buehne");
    expect(bildmodusFor("standard", "lyrics")).toBe("lyrics");
    expect(profilHandschrift("club", "standard")).toBe("wild");
    expect(profilHandschrift("club", "hintergrund")).toBe("ruhig");
    expect(profilHandschrift("standard", "hintergrund")).toBe("ruhig");
    expect(profilHandschrift("festival", "lyrics")).toBe("dokumentarisch");
  });

  it("Demo-Adresse: nur bekannte Werte", () => {
    expect(forcedProfil("?profil=hochzeit")).toBe("hochzeit");
    expect(forcedProfil("?profil=disco")).toBeUndefined();
    expect(forcedProfil("")).toBeUndefined();
    expect(forcedBildmodus("?demo=neonlicht&bildmodus=hintergrund")).toBe("hintergrund");
    expect(forcedBildmodus("?bildmodus=x")).toBeUndefined();
    expect(bildmodi).toContain("standard");
  });
});
