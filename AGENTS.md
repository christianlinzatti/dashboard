<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Arbeitsweise für Agenten in diesem Repo

- **Pull Request immer anlegen:** Wenn eine Änderung fertig, getestet und auf den Arbeits-Branch gepusht ist, lege
  ohne Rückfrage einen Pull Request gegen `main` an (Beschreibung auf Deutsch: was sich ändert, wie getestet).
- **Referenz-Screenshots per Workflow:** Ändert sich das Bild der Bühne oder der Oberfläche, starte selbst den Workflow
  „Screenshots aktualisieren“ (`.github/workflows/update-screenshots.yml`, `workflow_dispatch` auf dem Arbeits-Branch,
  z. B. `gh api -X POST repos/{owner}/{repo}/actions/workflows/update-screenshots.yml/dispatches -f ref=<branch>`).
  Die Screenshots nicht lokal erzeugen – sie entstehen im CI-Container. Danach prüfen, dass der folgende
  E2E-Lauf grün ist, und den Bot-Commit vor weiteren Änderungen in den lokalen Branch holen.
- **Lokale E2E-Läufe:** `npm run e2e:ohne-bilder` (ohne Screenshot-Vergleich) – lokale Bildabweichungen kommen von der
  Schriftdarstellung und sind kein Fehler. Pixelgenau vergleicht nur `npm run e2e:docker` (CI-Container) bzw. CI selbst.
