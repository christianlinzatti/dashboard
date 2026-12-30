import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Verbindungen: eigene API, Pi-Bridge und das Wetter (Open-Meteo zählt je IP-Adresse, lib/weather/open-meteo.ts).
// Content-Security-Policy: Bilder von Spotify (Cover/Artists, Playlist-Mosaike), Deezer (Playlists) und Wikimedia (Stufe 4).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.scdn.co https://mosaic.scdn.co https://*.spotifycdn.com https://cdn-images.dzcdn.net https://upload.wikimedia.org https://thumb.wikimedia.org",
  "font-src 'self' data:",
  "connect-src 'self' ws://127.0.0.1:8787 https://api.open-meteo.com https://api.listenbrainz.org",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.spotify.com",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Geprüft wird direkt davor (`npm run build` → `typecheck`) mit TypeScript 7 in ≈ 2 s; Next nähme das Paket „typescript“
  // (Version 6, nur noch für ESLint) und bräuchte ≈ 25 s
  typescript: { ignoreBuildErrors: true },
  // Fassung (Commit) in Browser- und Server-Code: der Kiosk erkennt daran neue Fassungen (lib/live/neue-version.ts)
  env: { NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || "lokal" },
  // Eigene Lyrics-Korrekturen mit in die Serverless-Funktion packen
  outputFileTracingIncludes: { "/api/lyrics": ["./data/lyrics/**/*"] },
  // Bildoptimierer: Spotify-Cover sowie Fotos von TheAudioDB/Flickr (über eigene Domain → kein CORS-Problem für WebGL)
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "i.scdn.co" },
      { protocol: "https", hostname: "r2.theaudiodb.com", pathname: "/images/**" },
      { protocol: "https", hostname: "www.theaudiodb.com", pathname: "/images/**" },
      { protocol: "https", hostname: "live.staticflickr.com" },
      { protocol: "https", hostname: "lastfm.freetls.fastly.net", pathname: "/i/u/**" },
      // leitet zweimal weiter auf wechselnde Server von archive.org (der Optimierer folgt bis zu dreimal)
      { protocol: "https", hostname: "coverartarchive.org", pathname: "/release/**" },
    ],
    // genau die Breiten, die displayUrl() anfragt (lib/info/photos.ts) – andere lehnt der Optimierer ab
    deviceSizes: [640, 1280],
    imageSizes: [128],
    minimumCacheTTL: 2592000, // 30 Tage, wie die Band-Infos
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      {
        // Vorschau in den Einstellungen, Kurzvideo und Hardware-Test: nur diese Seiten, nur im Rahmen der eigenen Adresse (überschreibt die Zeilen oben)
        source: "/(vorschau|aufnahme|messung)",
        headers: [
          { key: "Content-Security-Policy", value: csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'") },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        // Service Worker: immer frisch prüfen, sonst kommt eine neue Fassung erst nach Tagen an
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
      {
        source: "/avatars/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // Tanz-Clips werden mit ?v=<Prüfsumme> geladen → dürfen dauerhaft im Browser bleiben
        source: "/animations/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
