import { hash } from "@/lib/avatars/casting";
import type { SongStatic } from "@/lib/song-context/schema";
import { isDemo } from "./saison";

/**
 * Bühnen-Identität eines Künstlers: feste Farben und ein Muster aus seiner ID – über alle Songs und Abende dieselben,
 * anders als die Cover-Farben. Daraus entstehen seine Erinnerungsobjekte:
 *
 * - **Gurt** an Gitarre und Bass: immer
 * - **Fahne** am Bühnenrand oder **Tuch** am Mikrofon (je Künstler eins davon): erst, wenn du ihn gut kennst
 *   (oft gehört oder gefolgt) – ein Souvenir, das er sich verdient
 *
 * Dazu hängen links und rechts Banner mit dem Album-Cover (`components/stage/KuenstlerDeko.tsx`). Demos zeigen nichts
 * davon (feste Referenzbilder) – zum Ansehen ?motive=1 bzw. ?motive=fahne|tuch.
 */
export const MUSTER = ["streifen", "raute", "sonne", "kreuz"] as const;
export type Muster = (typeof MUSTER)[number];
export type Identitaet = { farbe: string; zweit: string; muster: Muster; objekt: "fahne" | "tuch" };

/** ab so vielen gehörten Songs (Last.fm) ist ein Künstler vertraut */
export const VERTRAUT_PLAYS = 25;

const hsl = (h: number, s: number, l: number) => {
  const a = s * Math.min(l, 1 - l);
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, "0");
  };
  return `#${part(0)}${part(8)}${part(4)}`;
};

export function identitaetOf(artistId: string): Identitaet {
  const h = hash(`${artistId}:identitaet`);
  const hue = h % 360;
  return {
    farbe: hsl(hue, 0.78, 0.5),
    // Zweitfarbe: helles Creme, Gold oder die Gegenfarbe
    zweit: ["#f6efe0", "#ffc94d", hsl((hue + 180) % 360, 0.7, 0.62)][(h >>> 9) % 3]!,
    muster: MUSTER[(h >>> 12) % MUSTER.length]!,
    objekt: (h >>> 15) % 2 ? "fahne" : "tuch",
  };
}

type Vertraut = Pick<SongStatic, "artists"> & Partial<Pick<SongStatic, "user">>;

/** Lead ist vertraut: gefolgt oder oft gehört */
export function vertraut(song: Vertraut): boolean {
  const lead = song.artists[0];
  const u = lead && song.user?.artists[lead.spotifyId];
  return !!u && (!!u.following || (u.plays ?? 0) >= VERTRAUT_PLAYS);
}

export type Motive = Identitaet & { fahne: boolean; tuch: boolean; initialen: string };

/** Erste Buchstaben des Namens (höchstens zwei) für die Fahne */
export function initialen(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  const picked = words.length > 1 ? words.filter((w) => !/^(the|die|der|das|and|und)$/i.test(w)) : words;
  return (picked.length ? picked : words)
    .slice(0, 2)
    .map((w) => [...w][0]!.toLocaleUpperCase("de-DE"))
    .join("");
}

/** Motive des Songs (null in Demos ohne ?motive=…) */
export function motiveFor(
  song: Vertraut & Pick<SongStatic, "trackKey">,
  search: string | undefined = typeof location === "undefined" ? undefined : location.search,
): Motive | null {
  const lead = song.artists[0];
  if (!lead) return null;
  const forced = search ? new URLSearchParams(search).get("motive") : null;
  if (!forced && isDemo(song)) return null;
  const id = identitaetOf(lead.spotifyId);
  const objekt = forced === "fahne" || forced === "tuch" ? forced : id.objekt;
  const da = !!forced || vertraut(song);
  return { ...id, objekt, fahne: da && objekt === "fahne", tuch: da && objekt === "tuch", initialen: initialen(lead.name) };
}
