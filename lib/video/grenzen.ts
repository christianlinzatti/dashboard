/** Grenzen für Browser und Server: Upstash nimmt je Eintrag höchstens 1 MB, Vercel liefert je Antwort höchstens 4,5 MB */
export const TEIL_BYTES = 700_000;
export const MAX_TEILE = 6;
export const VIDEO_MAX_BYTES = TEIL_BYTES * MAX_TEILE;
