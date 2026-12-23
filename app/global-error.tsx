"use client";

import { useNeustart } from "@/components/useNeustart";

/** Letzter Rückfall, wenn sogar das Grundgerüst abstürzt: eigenes Dokument ohne globale Styles, lädt von selbst neu */
export default function GesamtFehler({ error }: { error: unknown }) {
  const rest = useNeustart(error);
  return (
    <html lang="de">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#05030a",
          color: "#fff",
          font: "20px system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <title>Fehler – Sonic Stage</title>
        <main style={{ padding: 24 }}>
          <h1>Da ist etwas schiefgegangen</h1>
          <p style={{ opacity: 0.7 }}>Sonic Stage lädt {rest === null ? "gleich" : `in ${rest}\u00a0s`} von selbst neu.</p>
          <button
            type="button"
            onClick={() => location.reload()}
            style={{ font: "inherit", padding: "12px 24px", borderRadius: 999, border: 0 }}
          >
            Jetzt neu laden
          </button>
        </main>
      </body>
    </html>
  );
}
