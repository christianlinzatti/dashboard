import type { MetadataRoute } from "next";

/** Web-App-Manifest: als App installierbar (Startbildschirm, Vollbild am Kiosk) – siehe auch public/sw.js */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sonic Stage",
    short_name: "Sonic Stage",
    description: "Lyric-Dashboard mit Spotify, Wort-für-Wort-Lyrics und tanzenden 3D-Avataren",
    lang: "de",
    start_url: "/",
    scope: "/",
    display: "fullscreen",
    display_override: ["fullscreen", "standalone"],
    orientation: "any",
    background_color: "#05030a",
    theme_color: "#05030a",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Einstellungen", url: "/einstellungen" },
      { name: "Fernbedienung", url: "/fernbedienung" },
    ],
  };
}
