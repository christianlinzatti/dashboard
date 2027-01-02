<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Arbeitsweise für Agenten in diesem Repo

- **Pull Request immer anlegen:** Wenn eine Änderung fertig, getestet und auf den Arbeits-Branch gepusht ist, lege
  ohne Rückfrage einen Pull Request gegen `main` an (Beschreibung auf Deutsch: was sich ändert, wie getestet).
- **PR anlegen scheitert mit HTTP 500** (`gh api …/pulls` ohne Fehlermeldung, auch mit kurzem Text): eine Störung bei
  GitHub, nicht der Inhalt – nach ein paar Minuten erneut anlegen (z. B. per `send_later`); vorher mit
  `gh api "repos/{owner}/{repo}/pulls?head={owner}:<branch>&state=open"` prüfen, dass nicht doch einer entstanden ist.
- **Auto-Merge einschalten:** Direkt nach dem Anlegen des PRs Auto-Merge aktivieren (vom Nutzer so gewünscht), z. B.
  `gh api -X PUT repos/{owner}/{repo}/pulls/<nr>/ccr/auto_merge -f merge_method=merge`. GitHub merged erst, wenn alle
  Pflicht-Checks grün sind; nie selbst mergen. Der Nutzer kann Auto-Merge im PR jederzeit abschalten.
- **Referenz-Screenshots per Workflow:** Ändert sich das Bild der Bühne oder der Oberfläche, starte selbst den Workflow
  „Screenshots aktualisieren“ (`.github/workflows/update-screenshots.yml`, `workflow_dispatch` auf dem Arbeits-Branch,
  z. B. `gh api -X POST repos/{owner}/{repo}/actions/workflows/update-screenshots.yml/dispatches -f ref=<branch>`).
  Die Screenshots nicht lokal erzeugen – sie entstehen im CI-Container. Danach prüfen, dass der folgende
  E2E-Lauf grün ist, und den Bot-Commit vor weiteren Änderungen in den lokalen Branch holen. Der Bot startet danach
  alle Workflows mit Pflicht-Checks selbst (`scripts/ci/dispatch-checks.mjs`) – ein neuer Pflicht-Workflow braucht
  `workflow_dispatch` und einen Eintrag dort. Im Regelwerk „main“ ist „Require extra approval for unattributed
  changes“ aus (vom Nutzer so eingestellt). Trotzdem kann ein PR mit dem Bot-Commit als letztem Stand „blocked“ bleiben:
  GitHub legt für diesen Commit die normalen PR-Läufe (CI, CodeQL, E2E, Sicherheit) im Zustand `action_required` an
  (Freigabe nötig, weil `github-actions[bot]` der Autor ist) – prüfen mit
  `gh api "repos/{owner}/{repo}/actions/runs?head_sha=<sha>" --jq '.workflow_runs[]|.event+" "+.conclusion'`.
  Abhilfe: der Nutzer gibt die Läufe im PR frei, oder ein echter Folge-Commit des Agenten (kein leerer) setzt sich drauf.
  Am einfachsten: Branch pushen, Workflow starten, auf den Bot warten und den PR erst danach anlegen – dann laufen die
  Checks auf dem Bot-Commit normal (kein `action_required`).
  Auto-Merge kann zuschlagen, bevor der Bot fertig ist (Bildvergleich lag in der Toleranz) – dann liegt sein Commit nur
  auf dem Arbeits-Branch. Vor der nächsten Arbeit `git fetch origin <branch> && git merge --no-edit FETCH_HEAD`, nicht
  force-pushen; die Bilder kommen mit dem nächsten PR nach `main` (oder per eigenem kleinen PR, dann mit echtem
  Folge-Commit obendrauf). GitHub löscht den Arbeits-Branch nach dem Merge; ein Push dorthin legt ihn neu an, und
  der Bot-Commit danach bricht dessen E2E-Lauf ab – „E2E gesamt“ rot mit `cancelled`-Jobs ist dann kein Fehler.
  Änderungen an Demo-Songs (`lib/song-context/fixtures/`) treffen viele Bilder auf einmal (Kamerafahrten, Publikum,
  Drohnen …): die E2E-Jobs vor dem Bot-Commit scheitern dann nur an `toHaveScreenshot` – Logs danach durchsuchen
  (`grep -oE 'toHaveScreenshot\([a-z0-9-]+\.png\)'`), bevor man etwas anderes vermutet.
  Bot-Bilder ansehen, statt nur auf grün zu warten: alt (`git show <alter-commit>:<bild>`) und neu mit PIL vergleichen,
  nach Zahl der Pixel mit Unterschied > 24 sortieren und die obersten zwölf nebeneinander ansehen – ab etwa 1000 Pixeln
  (1280×800) lohnt der Blick. Der Bot erneuert nur Bilder, die den Vergleich nicht mehr bestehen
  (`--update-snapshots=changed`). Nicht auf `all` zurückstellen: damit schrieb er jedes Mal fast alle Bilder neu
  (93 von 95 ohne sichtbaren Unterschied), das Repo wuchs so auf 8,8 GB.
  Die Aufteilung in Teile steht in `e2e.yml` und `update-screenshots.yml` – beide gleich halten.
- **Mehrere Punkte hintereinander:** Der Stop-Hook der Sitzung verlangt am Ende jeder Antwort, dass alle Commits gepusht
  sind – lokal vorbereitete Folge-Features landen so im noch offenen PR. Entweder auf den Merge warten, bevor man das
  nächste anfängt, oder bewusst bündeln und Titel/Beschreibung des PRs anpassen
  (`gh api -X PATCH repos/{owner}/{repo}/pulls/<nr> -f title=… -F body=@datei`). Wer bündelt, während der
  Screenshot-Bot noch läuft: der Bot rendert den Stand beim Start und setzt seinen Commit nur obendrauf – nach seinem
  Ende den Workflow für den neuen Stand noch einmal starten.
- **Dunkle Änderungen übersieht der Bildvergleich:** Die Standard-Schwelle (0,2 je Pixel) lässt dunkle Flächen auf dunklem Grund
  als gleich durchgehen – der Bot erneuert das Bild dann nicht, und ein Fehlen fällt nicht auf. Dort `threshold` am Test
  senken (`anmeldung.png`: 0,03).
- **Eigene Playwright-Skripte mit `page.route`:** Kontext mit `serviceWorkers: "block"` anlegen (wie `playwright.config.ts`). Sonst holt der Service
  Worker Seiten und Rahmen selbst, die nachgestellte Antwort greift nur manchmal, und es sieht nach einem Fehler im Programm aus.
- **Lokale E2E-Läufe:** `npm run e2e:ohne-bilder` (ohne Screenshot-Vergleich) – lokale Bildabweichungen kommen von der
  Schriftdarstellung und sind kein Fehler. Pixelgenau vergleicht nur `npm run e2e:docker` (CI-Container) bzw. CI selbst.
  Neue Tests vor dem Screenshot-Workflow in allen drei Größen laufen lassen (`npm run e2e:ohne-bilder -- -g "<Titel>"` ohne
  `--project`): kleine Bildschirme (1024×600) blenden vieles aus, und ein einziger roter Test bricht alle Teile des Bots ab.
- **Ein Test, höchstens zwei Bühnen laden:** bei 1920×1200 reichte in der CI für drei Ladevorgänge die Zeit nicht, das Zeitlimit je Test sind 90 s – lokal fällt es nicht
  auf („Bühne nicht fertig: Test timeout“ beim dritten `goto`). Lieber an einen Test anhängen, der die Stelle ohnehin lädt.
- **Branch-Schutz `main`:** Änderungen nur per PR. Mergen lässt sich erst, wenn `Format, Lint, Typen, Unit-Tests, Build`,
  `E2E gesamt`, `CodeQL (JavaScript/TypeScript)` und `Secret-Scan (Gitleaks)` grün sind. Ein neuer Workflow, der bei
  jedem PR laufen soll und Pflicht werden muss, wird im Regelwerk „main“ (Settings → Rules) von Hand nachgetragen –
  Agenten können das Regelwerk nicht ändern, im PR darauf hinweisen. Nicht auf `main` pushen, nicht force-pushen.
- **Secret-Scan (Gitleaks) und erzeugte Daten:** Base64/Hex-Daten hinter einem Namen mit „key“, „token“, „secret“ o. ä.
  (z. B. Clip „HokeyPokey“) hält die Regel `generic-api-key` für Schlüssel. Daten in ein Objekt verpacken
  (`{ "p": "…" }`, siehe `lib/dance/clip-poses.json`). Einzelne Fehlalarme in schon gepushten Commits nur nach Rückfrage
  beim Nutzer per Fingerprint in `.gitleaksignore` freigeben (Historie nicht umschreiben).
- **`npm audit` (kein Pflicht-Check) wird durch neue Advisories rot**, auch ohne eigene Änderung. Fix per
  `npm audit fix --omit=dev`, aber ganz frische Versionen vorher mit `npm pack` gegen die alte vergleichen (neue
  Abhängigkeiten, Install-Skripte, Netzwerkcode?) – Lieferketten-Angriffe kommen genau so.
- **Dependabot-PRs prüfen und Auto-Merge einschalten** (vom Nutzer so gewünscht, ohne Rückfrage): npm-Pakete per
  `npm pack` alt gegen neu vergleichen (Install-Skripte, neue Abhängigkeiten, neue Hosts, `child_process`), bei Actions
  den Hash gegen den Tag prüfen (`git ls-remote <repo> 'refs/tags/vX.Y.Z*'`) und die Commits dazwischen ansehen. Dann
  `…/pulls/<nr>/ccr/auto_merge` wie bei eigenen PRs. Steht ein PR schon auf `clean` (Checks auf altem Stand grün),
  lehnt GitHub Auto-Merge ab (422) – dann dem Nutzer den Merge-Knopf überlassen, nicht selbst mergen. Nach jedem Merge
  setzt Dependabot die übrigen PRs mit Konflikt in `package-lock.json` selbst neu auf; die CI läuft dann erneut.
- **Erinnerungsfoto-Test (`dashboard.spec.ts`, „Knopf → Blitz → Vorschau“) wackelte in CI:** `tapControl` wartete auf
  Deckkraft 1 der Steuerleiste; der CSS-Übergang blieb im Software-Rendering zeitweise bei 0 stehen, obwohl die Leiste
  eingeblendet war. Seit Dezember 2026 wartet der Helfer auf `aria-hidden=false` – in Tests auf Zustände warten, nicht
  auf das Ende von CSS-Animationen (`toHaveCSS("opacity", …)`). Wackelt er trotzdem: andere Läufe desselben Commits
  vergleichen, dann einmal `rerun-failed-jobs`.
  Ebenso: Like- und Folgen-Knöpfe zeigen den neuen Stand sofort, bleiben aber bis zur Antwort gesperrt (`busy`) – vor
  dem nächsten Klick `toBeEnabled()` abwarten (`personal.spec.ts`).
  Favoriten-Sterne zeigen den neuen Stand, bevor die Anfrage ankommt – mitgezählte `PUT`s mit `expect.poll` prüfen
  (`calendar.spec.ts`).
- **Nachgestelltes `/api/now-playing` mit fester Stelle** (`progressMs: 20_000`): der Song springt bei jeder Abfrage (≈ 3 s) dorthin zurück.
  Was erst an einer späteren Songstelle kommt (Tafel, Einsatz), erreicht der Test dann nur manchmal – die Zeit mitlaufen lassen
  (`20_000 + Date.now() - start`, siehe `original.spec.ts`) und kurze Momente erst auslösen, wenn die Bühne läuft (`canvas[data-warmup]`).
- **Tests, die nur Meldungen oder Abfragen prüfen, ohne 3D-Bild laufen lassen** (`getContext("webgl…")` → `null`, siehe `gespraech.spec.ts`):
  Der Aufbau der Bühne hält die Seite in der CI bei 1920×1200 viele Sekunden auf, Fristen reißen dann ohne Fehler im Programm. Lokal
  nachstellen: `taskset -c 0,1`, `--workers=2` und per CDP `Emulation.setCPUThrottlingRate` 4. Braucht der Test ein Stück Bühne (Foto auf der
  LED-Wand), `&qualitaet=niedrig` in die Adresse setzen; nachstellen mit `taskset -c 0` und `--workers=2` (`booklet.spec.ts`).
- **Was an einer Songstelle auslöst, darf kein kurzes Zeitfenster haben:** Auf langsamen Geräten und in der CI liegen beim Bühnenumbau 1–3 s zwischen zwei
  Bildern, ein Fenster von 400 ms wird dann übersprungen (`istDran` in `lib/live/mitruf-ton.ts`: der Chor steigt verspätet ein). Und ein Hänger ist
  kein Sprung im Song: Songzeit gegen die Uhr vergleichen (`istSprung`). Nachstellen: `taskset -c 0,1`, `--repeat-each=5` und CPU-Drosselung per CDP.
- **„Kein Fehler zu sehen“ im Test (`toHaveCount(0)`) braucht alle Abfragen der Seite nachgestellt:** Karten, die erst nach dem Laden erscheinen,
  fragen selbst (`/api/geschmack` auf `/einstellungen`) und melden ohne Konto ein 401 – je nach Tempo vor oder nach der Prüfung (`zustaende.spec.ts`).
- **`page.clock.fastForward()` gleich nach dem Laden läuft manchmal ins Leere:** Was der Server fertig liefert (Startbildschirm), ist zu sehen, bevor
  die Seite ihre Zeitgeber stellt. In `toPass()` weiterspulen, bis die Wirkung da ist (`betrieb.spec.ts`, `data-vorgeladen`).
- **Regie im Test (`/api/show`) nur bei angehaltenem Song prüfen** (`state: "paused"`, `show.spec.ts`): nach 25 s im Song stellt sie nichts mehr
  um, und so lange kann der Bühnenaufbau die Seite in der CI anhalten – der Test scheitert dann auch im zweiten Versuch.
- **Test erwartet ohne `?demo=` eine bestimmte Bühne (`data-theme`):** „Bühne nach Tageszeit“ (`THEMES_BY_PHASE`) wählt je nach Uhrzeit eine verwandte, der
  Test ist dann nur für etwa eine Stunde am Tag rot. Immer gleich bleiben Fabrikhalle, Hinterhof und Zeche; sonst `daytime: false` in `ss_settings` setzen.
- **Rote „E2E gesamt“-Checks prüfen, bevor man handelt:** Ein neuer Push bricht laufende E2E-Läufe ab (`cancel-in-progress`),
  „E2E gesamt“ zeigt das als Fehler. Erst die Jobs ansehen (`cancelled` = kein Testfehler). Dauerte ein `cancelled`-Teil genau 30 min, war es
  das Zeitlimit (langsamer Rechner, zu viele Tests je Teil): die Aufteilung in beiden Workflows verfeinern, nicht das Limit anheben. Der Screenshot-Bot setzt seinen
  Commit bei Konflikten selbst per `pull --rebase` auf – ein eigener Push während des Workflows ist unkritisch.

- **PR „blocked“, obwohl der PR-Lauf grün ist:** am selben Commit hängt dann noch ein abgebrochener Push-Lauf mit rotem „E2E gesamt“
  (`gh api "repos/{owner}/{repo}/commits/<sha>/check-runs?per_page=100"` zeigt beide). Einmal `rerun-failed-jobs` für den Push-Lauf oder
  ein echter Folge-Commit.
- **Push gleich nach dem Anlegen eines PRs:** der wartende Gitleaks-Lauf des alten Commits endet mit „Invalid revision range“ – kein Fund,
  nur der neueste Commit zählt.
- **Demo-Schalter mit Namen aus der Adresse** (`?geschmack=…`): nie als Objektschlüssel schreiben (CodeQL „Remote property injection“),
  sondern über die eigene Liste gehen und aus einer `Map` lesen.
- **`Secret-Scan (Gitleaks)` `cancelled`:** holt die ganze Historie (mehrere GB); bei langsamem GitHub reichte das Zeitlimit
  nicht, und der PR blieb trotz grüner Tests „blocked“ (jetzt 30 min). Einmal `rerun-failed-jobs` genügt.
- **Checks scheitern schon beim `git checkout`** (`RPC failed`, `early EOF`, `Could not connect to server`; Vercel
  bricht nach ≈ 20 s ab): Netzstörung bei GitHub, kein Code-Fehler. Einmal `rerun-failed-jobs`; scheitert auch das,
  einmal im PR vermerken und später mit einem echten Folge-Commit neu anstoßen (kein leerer).

- **Musikrichtungen des Nutzers:** Techno, Hardtekk, Deutschrock, Deutschrap und Hip-Hop (von ihm so gesagt, Dezember 2026 und Januar 2027). Neue Tänze, Momente, Bühnen und Vorschläge
  darauf ausrichten; für andere Richtungen (weitere Paartänze, Country, Latin …) nichts Neues vorschlagen, Vorhandenes bleibt.
- **Offene Punkte in `docs/KONZEPT.md`:** Abschnitt 15 sammelt alles noch nicht Umgesetzte. Wer einen Punkt erledigt
  oder einen neuen Folgepunkt (Spalte „Stand / nächster Schritt“ in Stufe 16/17) einträgt, zieht die Übersicht im selben
  PR nach – erledigte Punkte dort streichen, neue mit der Zeile eintragen, in der sie stehen.

## Konventionen, die Tests erzwingen

- **Umgebungsvariablen und Quellen:** jede neue Variable in `lib/setup/registry.ts` (`ENV`, ggf. neue Funktion in
  `FEATURES` mit README-Anker) eintragen und `npm run docs:setup` laufen lassen; externe API-Adressen nur über
  `sourceUrl()` (`lib/setup/sources.ts`). `tests/unit/architecture.test.ts` prüft beides.
- **`export` nur, wenn eine andere Datei den Namen braucht** (auch Typen und Tests zählen) – `tests/unit/architecture.test.ts` prüft es.
- **Keine Importkreise** (auch nicht über reine Typen; `tests/unit/architecture.test.ts` nennt den Weg): Typen der Choreografie und
  der Momente, die selbst in sie schauen, nach `lib/dance/typen.ts`, Licht/Publikum/Effekte je Bild nach `lib/stage/typen.ts`.
- **Höchstens 900 Zeilen je Datei** (derselbe Test): nach Thema teilen, die Grenze nicht anheben. Eine Figur je Bild:
  `components/stage/Avatar.tsx` ruft `spieleBand` (`figur/band.ts`) oder `bewegeCrew` (`figur/crew.ts`); was die Band
  spielt, rechnet `lib/stage/musiker/`.
- **Keine Konsolenfehler in Demos:** E2E-Tests sammeln Konsolenfehler. Was ein Konto braucht (`/api/prefs` u. a.), nur im
  Live-Betrieb abfragen – ein 401 im Demo-Modus erscheint als „Failed to load resource“ und lässt Dutzende Tests fallen.
- **Lokaler Produktionsserver für E2E:** nach jedem `npm run build` den laufenden `next start` neu starten (sonst alte
  Programmteile, 500er) – mit den Test-Variablen aus `playwright.config.ts` (`SPOTIFY_CLIENT_ID` usw.), Port 3100.
  Der Prozess heißt danach `next-server (v16…)` – `pkill -f "next start"` trifft ihn nicht (`pkill -f next-server`). Läuft
  noch ein alter, nimmt `npm run e2e:ohne-bilder` ihn mit (`reuseExistingServer`): Dutzende Timeouts sind dann kein Testfehler.
  Die Test-Variablen nur in einer Subshell setzen (`(export …; npx next start -p 3100 &)`): bleiben sie exportiert
  (`ALLOWED_SPOTIFY_USERS`, `SESSION_SECRET`), scheitern acht Unit-Tests zu Anmeldung und Sitzung (`photo`, `session`,
  `server`, `up-next`), obwohl nichts kaputt ist.
  Unit-Tests nicht neben einem E2E-Lauf starten: einzelne laufen dann in das 5-s-Zeitlimit.
- **Unit-Tests mit viel Rechnerei:** In der CI (mit Abdeckung, vier Kerne geteilt) dauern sie bis zu zwanzigmal so lange wie lokal, das Zeitlimit je Fall sind 5 s. Was
  lokal über 0,2 s braucht, mit `it.each` in kleinere Fälle teilen und Pläne (`planChoreography`) nicht mehrfach rechnen.
  Teurer gemachte Funktionen (`shotAt` …) treffen auch fremde Tests: Dauern vorher und nachher vergleichen (`npx vitest run --reporter=json`). Ergebnisse
  je Choreografie nicht merken (`WeakMap`): das Mikrofon ändert sie im Song (`gehoert`, `karussell.ohr`, `kreistanz.ohr`, `duell`).
- **Unit-Tests lesen nur eingecheckte Dateien:** `public/avatars/` (u. a.) entsteht erst beim `prebuild`, CI führt die
  Unit-Tests davor aus – Figuren in Tests aus `avatars/` laden (lokal klappt es nach einem Build trotzdem, Fehler erst in CI).
- **Backslashes in Zeichenketten:** Maskierungen (ICS, Regex, Markdown) mit `String.raw` testen – `"\;"` und `"\\;"`
  sehen beim Bearbeiten leicht gleich aus (das erste ist nur `;`), nur `String.raw` zeigt, was wirklich im String steht.
- **Avatar-Skripte:** Neue Bau- oder Importskripte nicht nach `scripts/avatars/` legen – `build-characters.mjs` bildet die
  Versionen aller erzeugten Figuren aus diesem Ordner, jede neue Datei dort ändert alle Cache-Adressen. Nach Änderungen
  an Figuren prüfen, dass sich in `lib/avatars/catalog.json` nur die gewollten Versionen ändern.
  Neue Figuren aus Formen brauchen `schultern()` (`parts.mjs`: Schulterpartie und Hals) – sonst schweben Arme und Kopf neben
  dem Ei-Rumpf (`tests/unit/figuren.test.ts` misst die Lücken). Immer in zwei Tanzposen ansehen
  (`render-previews.mjs --pose Dance_Disco --time 0.8 --out <ordner> <id>`), in der Ruhehaltung fällt es kaum auf –
  und auf der Bühne als Sänger (`?demo=neonlicht&t=24000&avatare=<id>,chibi-kai`): die Kamera schaut von schräg oben,
  offene Röhren sieht man nur dort.
  Neue Figur eintragen: `SPAETER` und Genres in `lib/avatars/casting.ts` (ohne `SPAETER` bekämen fast alle Künstler eine andere
  Figur), `OWN_HEADWEAR` (`looks.ts`), `VOLLES_KOSTUEM` (`garderobe.ts`), Eigenheit (`lib/dance/eigenheiten.ts`), Anzahl in
  `tests/unit/avatars.test.ts`, Vorschaubild (`render-previews.mjs <id>`), dann `npm run avatars`.
- **Fremde 3D-Pakete laden:** Google-Drive-Ordner (z. B. Quaternius) liefern aus der Cloud oft „Quota exceeded“; die
  kostenlosen Pakete gibt es auch auf itch.io. Lizenz (CC0) prüfen und in `avatars/LICENSE.txt` eintragen.
- **Importierte Figuren haben die Gesichtsknochen des Spenders** (`FaceSmile`, `FaceEye…` an falscher Stelle, ohne Gewichte im
  Gitter): eine neue Familie in `lib/avatars/gesicht.ts` eintragen, sonst schweben Singmund, Brille und Mikrofon neben
  dem Kopf (`tests/unit/griff.test.ts` prüft, dass jede importierte Figur einen Eintrag hat).
- **FBX-Figuren (Blender-Export):** Der FBXLoader von three rechnet Materialfarben von sRGB nach linear, Blender hat
  sie aber schon linear geschrieben – ohne Rückrechnung (`convertLinearToSRGB()`) wird alles fast schwarz. Er verschachtelt
  außerdem je gewichtetem Teil eine Kopie desselben Knochens ineinander; Eltern nur über andere Namen suchen
  (`scripts/import-fbx-figures.mjs`). Installierte FBX-Konverter (fbx2gltf u. ä.) sind in der Cloud nicht erlaubt.
- **Clips im Takt:** Dauer in der Datei = `beats` × 0,5 s (`taktFps`, `scripts/mixamo/takt.ts`), nie `fps * bpm / 120` – der verdrehte Bruch ließ
  wochenlang fast alle Tänze neben dem Takt laufen, ohne dass ein Test oder ein Bild es zeigte (`tests/unit/clip-takt.test.ts` prüft es jetzt). Ob eine
  Bewegung auf dem Schlag liegt, an den `Eigen_…`-Tänzen eichen: dort stehen die Schläge fest. Maße je Bild (Rutschen, Sprünge) nicht von der
  Abspielgeschwindigkeit abhängig machen. Das Schlag-Raster des Mikrofons nur mit `rasterMs()` falten, nicht mit der wahren Schlaglänge.
- **Neue Tanz-Clips messen:** nach `npm run mixamo` auch `npm run clips:analyze` (schreibt `lib/dance/clip-traits.json`
  und `clip-poses.json`); `tests/unit/clip-traits.test.ts` schlägt sonst fehl. Der Planer nimmt nur Clips ohne
  gemessene Probleme (`clipOk` in `lib/dance/traits.ts`).
  Sichtprüfung: `DUMP=datei.json npm run clips:analyze -- --only <id>` schreibt die Gelenkpositionen, daraus
  Strichfiguren zeichnen. Neue Maße greifen auch bei Clips, die der Planer schon nimmt – vorher/nachher
  `planChoreography` der Demos vergleichen; ändert sich dort etwas, ändern sich die Referenzbilder.
  Selbst gebaute Tänze (`Eigen_…`): `scripts/eigene-taenze/`, danach `npm run taenze && npm run clips:analyze`. Clips für nur
  einen Stil mit `nurStil` eintragen – jeder andere neue Clip verschiebt die Auswahl in allen Songs dieser Energie. Zum Ansehen
  den Clip dem Line Dance unterschieben, dann tanzen ihn alle drei Figuren von vorn: `?demo=funkenflug&linedance=1&avatare=atlas-prism,figur-anton,chibi-kai`,
  t = 44 000–46 400, im Playwright-Skript `page.route` auf `**/animations/Eigen_LineDance.json*` mit der neuen Datei.
  Vor dem Bild auf `body[data-stage-ready=true]` warten, nicht eine feste Zeit, und höchstens zwei Seiten zugleich laden – sonst fehlen alle Figuren.
  Stichwörter in `genres` treffen auch Wortteile („reggae“ in „reggaeton“, „ska“ in „skate punk“): mit Leerzeichen am Rand gilt das ganze Wort.
  Gestreckte Beine und dicht am Körper geführte Ellbogen klappen um: Fuß im Bogen um die Hüfte führen, der Test misst den Sprung je Bild.
  Hände vor der Brust: `ellbogen` nach vorn unten (z. B. `[v, -0.4, 0.7]`); nur zur Seite oder nach hinten liegt er auf einer Linie mit dem Unterarm, und
  der dreht sich um 180° (im Standbild nicht zu sehen, `eigene-taenze.test.ts` misst es). Knien: das hintere Fußgelenk muss tiefer bleiben als das Knie, sonst klappt der Unterschenkel um. Tiefe Hocke (Oberschenkel waagerecht): `hocke` am Fuß setzen (`figur.ts`), sonst dreht sich der Oberschenkel. Hände in der Taille bei x ≥ 0,37, sonst liegen sie bei den schmalen `figur-…` vor dem Bauch.
  Lange CMU-Aufnahmen mit gemischten Tätigkeiten (z. B. 15_04, 188 s): den Eintrag kurz auf die ganze Länge setzen
  (`start`/`end`, `bpm: 120`, dann ist Clip-Zeit gleich Aufnahmezeit), umwandeln, mit `DUMP` als Zeitleiste von
  Strichfiguren zeichnen und danach Ausschnitte als eigene Einträge mit `start`/`end` anlegen. Vorher die alte JSON und
  `file` des Eintrags löschen, sonst sichert `npm run mixamo` den langen Clip als `…_alt`. Der CMU-Index liegt im
  GitHub-Spiegel (`cmu-mocap-index-text.txt`).
- **Fertig komprimierte Figuren** hebt `scripts/avatar-cache.mjs` in `.next/cache/figuren` auf (spart in jedem CI-Teil und auf
  Vercel fast zwei Minuten). Wer das Komprimieren ändert: neue Hilfsdateien dort in `VERFAHREN` eintragen.
- **Importierte Figuren nicht fertig einchecken:** Fertige Figuren tragen alle Tänze des Spenders (~4 MB je Figur).
  Neue Importe schreiben nur die Körperdatei nach `avatars/importiert/`; `scripts/build-imported-figures.mjs` baut beim
  `prebuild`. Der Inhalt dieses Skripts und von `scripts/avatar-donor.mjs` geht in die Versionen ein – erst formatieren
  (Prettier), dann `node scripts/build-imported-figures.mjs` und `npm run avatars`, sonst passt das Manifest nicht.
- **Leistungsbudget:** Neue Lichter, Partikel oder Figuren schlagen im Leistungswächter an
  (`playwright/tests/render-budget.json`: Lichter genau, Partikel +50 %). Ein echtes Licht kostet auf dem Pi in jedem
  Pixel, auch mit Stärke 0 – auf „niedrig“ keine neuen Lichter (`PRESETS` in `lib/stage/quality.ts`), lieber
  leuchtende Materialien. Budgets nur bewusst anheben und die Messung (`data-*` am Canvas) im PR nennen.
- **Leistung hier messen:** Der Container zeichnet ohne Grafikchip (2–5 Bilder/s bei 1280×800), Bildraten je Funktion sind Rauschen. Aussagekräftig sind
  gezählte Pixel und Zeichenaufrufe (WebGL-Prototyp im Playwright-Skript abfangen) und die JavaScript-Zeit (`Profiler` per CDP, `PerformanceObserver`
  für `longtask`). Stand und Plan: `docs/KONZEPT.md`, Stufe 25.
- **Bühne: erst `docs/BUEHNE-PRUEFEN.md` nach dem Stichwort durchsuchen** (`grep -n -i "…"`): welche Demo und Stelle etwas
  zeigt, welcher Schalter (`?logo=1`, `?typ=metal` …) seltene Momente erzwingt, welche Fallen es gibt. Neue Rezepte dort
  eintragen, nicht hier. Immer gilt:
  - Demos zeigen den Normalfall: Neue Regeln, die an Abend, Gedächtnis oder Einstellungen hängen, dürfen sie nicht ändern
    (sonst ändern sich alle Referenzbilder), und bekommen einen Schalter zum Ansehen.
  - Zum Prüfen erzwungene Bedingungen danach zurücksetzen (`git diff` vor dem Commit ansehen).
  - Songdaten nur über die gemeinsamen Funktionen lesen: Abschnitte `abschnitteOf(song)`, wer auf der Bühne steht
    `besetzungOf(song)`, Art der Band `bandKindOf(song)`, gemeinsame Gesten der Crew `mitGesten(order, chor)`.
  - Den Vornamen des Hörers nie in Songdaten, Server-Protokolle oder KI-Aufrufe geben (nur `useListenerName` im Browser).
  - Was der Publikums-Shader in `toWorld`/`prep()`/`armXform` liest, muss in `shared` stehen (`Crowd.tsx`).
- **Eigene Publikumsgeräusche nach dem Song:** Das Mikrofon hört in der Pause auf Applaus im Raum (`lib/live/raum-jubel.ts`)
  und hielte die eigene Menge dafür – neue Geräusche in `lib/live/crowd-sound.ts`, die über das Songende hinaus klingen,
  per `sounding(dauer, raum)` anmelden (Beispiel `playApplause`), sonst antwortet die Menge sich selbst.
- **Mikrofon-Analyse an echter Musik prüfen:** Künstliche Signale reichen nicht – Fill und Schlagzeug-Solo waren im Test grün
  und schlugen bei echten Songs dauernd an (`DrumDetector` zählt in dichter Musik auch Gitarren und Synthesizer als
  Schläge; Schwellen immer relativ zum Song selbst wählen). Freie Musik gibt es in Ubuntu-Paketen (`nexuiz-music`,
  `fretsonfire-songs-sectoid`, `-muldjord`: `.deb` von `archive.ubuntu.com` ins Scratchpad, `dpkg-deb -x`, `ffmpeg` nach
  `f32le`), Wikimedia drosselt aus der Cloud (429). In einem Wegwerf-Test durch `MicAnalyse` schicken, die Merkmale je Bild
  zwischenspeichern und nur den Erkenner neu laufen lassen (Sekunden statt Minuten). Im Browser: Chromium mit
  `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=datei.wav%noloop`, Demo ohne `t`, dazu
  `?mic=1&debug=1` (`data-dynamik` am Canvas).
- **Gehörtes Schlag-Raster (`live.gridAnchorMs`):** Der Anker gilt nur zusammen mit der Schlaglänge aus `rasterMs()` (`lib/audio/lock.ts`,
  auf ganze BPM gerundet wie der Tanzplan) und wandert mit, wenn das Tempo nicht genau stimmt – nie als feste Songstelle lesen.
  Er ist `null`, bis der Schlag sicher zu hören ist (`lib/audio/schlag-ohr.ts`, meist vor `live.tempoLocked`) oder das Song-Gedächtnis ihn bestätigt
  kennt (`lib/song-memory/raster.ts`) – danach richten, nicht nach `tempoLocked`. Erkenner auch im Browser prüfen: das Ohr lag dort anfangs auf der Hi-Hat, in Messungen mit
  nachgebauten Spektren nie. Werte je Bild im Browser mitschreiben und dem Erkenner in Node vorspielen (`tests/fixtures/mikrofon/`). Prüfen: `BabySlakh` hat zu jedem Song die Noten (Trommelschläge als Bezug).
  Das Tempo in deren MIDI-Dateien ist teils falsch (09 und 20: Standardwert 120, 06: 124 statt 128) – das echte aus den Trommelschlägen rechnen, sonst hält man richtige
  Messungen für falsch (zweimal passiert). Viele Stücke auf einmal: `meter2800` enthält GTZAN (je 100 × 30 s Rock, Metal, Hip-Hop …), das wahre Tempo dazu
  liefert `pip install beat-this` (nie mit GTZAN trainiert, ≈ 4 s je Ausschnitt und Kern).
  Im Browser hört das falsche Mikrofon bei winzigem Fenster (200×120) am genauesten.
- **Mikrofon-Erkenner nie Bilder zählen lassen, immer die Zeit:** Solange die Bühne zeichnet, kommen sie nicht alle 10 ms, sondern mit Lücken. Der
  Tempo-Messer zählte jedes als 10 ms und rastete deshalb fast nie ein, mit gleichmäßigen Bildern gemessen sah alles gut aus. Zum Messen neben „alle 10 ms“
  immer auch „30 Bilder/s, jedes hält die Abfrage 18–26 ms auf“ rechnen.
- **Erkenner nicht nur am Ende des Stücks werten:** auch zählen, wie viel Zeit davor falsch, offen und richtig war, und von mehreren Startstellen messen –
  ein Stück stand am Ende richtig, lief davor aber 85 s falsch; im Browser (75 s) sah es deshalb wie ein Fehler der Messung aus.
- **Echter Techno zum Messen:** `fma_metadata.zip` (gleicher Ort wie `fma_full.zip`) nennt Genre, Länge und Künstler; „Techno“ haben 2014 Stücke von 505 Künstlern,
  einzeln per Teilabruf holen. Nur etwa jedes zweite taugt als Bezug für die Eins: `beat-this` ist dort oft unsicher, darum ein festes Raster durch seine Schläge legen und
  nur Stücke nehmen, in denen mindestens 80 % seiner Einsen auf derselben Stelle liegen. Es rundet auf 20 ms – das Tempo aus dem Raster rechnen, nicht aus dem Median der Abstände.
- **Mikrofon-Erkenner immer auch mit einem anderen Song davor messen:** einzeln geprüft fiel nie auf, dass nach einem Wechsel ohne Pause das Tempo des alten
  Songs einrastete. Was sich etwas merkt, gehört in `MicAnalyse.neuerSong()` (`lib/audio/mic.ts`). In den ersten 2–5 s eines Songs ist kein Raster
  bekannt, ohne bekanntes Tempo im Mittel 12 s. Immer auch mit ungleichmäßigen Bildern prüfen (Seitenaufbau, Pi): mit gleichmäßigen fiel nicht
  auf, dass ein Erkenner bei Rucklern nie etwas fand. Und mit Techno, dessen Hi-Hat lauter ist als die Bassdrum (GTZAN hat keinen).
- **Bekanntes Tempo nur über `tempoVorab()`** (`lib/song-memory/tempo.ts`): `music.bpmHint` zieht die Mikrofon-Messung zu sich hin (halb, doppelt, zwei
  Drittel) – ein unsicherer Wert dort bestätigt sich selbst. Was die Quelle sagt, steht getrennt in `bpmNetz`.
- **Instrumente aus dem Klang sind geprüft und verworfen** (Zahlen in `docs/KONZEPT.md`, „Instrumente erkennen“). Wer Klang-Erkenner
  misst: kurze beschriftete Ausschnitte (OpenMIC-2018, Zenodo) täuschen – Gitarre kam dort auf AUC 0,98, in ganzen Songs auf 0,60.
  Darum immer auch ganze Songs aus Einzelspuren prüfen und das gesuchte Instrument weglassen (BabySlakh, Zenodo). Zenodo in vier
  Teilen laden (`curl -r`, `md5sum`), eine Verbindung allein bringt nur ≈ 1 MB/s.
- **Taktart messen** (`lib/audio/dreier.ts`): Beschriftete Ausschnitte (3/4, 4/4, 5, 7) hat `pianistprogrammer/meter2800` auf Hugging Face. Zu den
  FMA-Nummern darin gibt es ganze Songs: `fma_full.zip` (os.unil.cloud.switch.ch, 879 GiB) erlaubt Teilabrufe – Verzeichnis am Ende lesen, dann
  einzelne MP3s per `curl -r` holen (Verfahren 12 = bzip2). Bei seltenen Dingen zählt der Fehlalarm, nicht die Trefferquote: höchstens
  drei von hundert Songs sind Walzer, schon 1 % Fehlalarm macht jeden zweiten Fund falsch – darum Hunderte Gegenbeispiele prüfen, nicht Dutzende.
- **Ganze Songs mit Zeilenzeiten:** `jamendolyrics/jamendolyrics` auf Hugging Face (79 Songs, auch deutsche, Rock und Hip-Hop, frei zu laden; die echten MP3s liegen
  unter `subsets/<sprache>/mp3/`, `mp3/` enthält nur Verweise). Schläge und Einsen dazu liefert `beat-this`. Damit lässt sich die ganze Kette messen: Songtext →
  `detectSections` → `planChoreography` → wo beginnt der Teil in der Musik? Genau das nachrechnen, nicht nur den Erkenner – dort fiel auf, dass lange Teile wegliefen.
- **Im Plan ab einem Teilbeginn weiterzählen** (`t + n * barMs`) stimmt nur etwa eine halbe Minute, das Tempo ist auf ganze BPM gerundet: über `auf()` (`aufEins`) gehen.
  Ist die Eins bekannt, beginnt die erste Phrase bis zu einem Takt **vor** 0 – ab `c.phrases[0].startMs` zählen, nicht ab 0.
- **Songstruktur prüfen:** Songs mit bekanntem Aufbau als MIDI erzeugen und mit `fluidsynth` + `fluid-soundfont-gm` (Ubuntu)
  rendern, dazu eine Fassung mit Nachhall, Rauschen und beschnittenen Höhen (`ffmpeg` `aecho`, `lowpass`); die Titel aus
  `fretsonfire-songs-*` haben in `notes.mid` echte Noten zum Vergleichen. Schwellen nicht per Suche auf diese Songs
  einstellen: das hob die Werte dort und senkte sie auf frischen Songs und echten Titeln – immer einen Satz zurückhalten.
  Den Live-Ablauf (Song hören, Songwechsel, Meldung ans Gedächtnis) prüft ein Playwright-Skript mit falschem Mikrofon,
  `page.route` für `/api/now-playing` und `/api/song-memory` und `ss_mic = "an"` im `localStorage`.
- **Neue Regeln im Debug-Panel zeigen:** Was die Bühne gerade tut und als Nächstes plant, steht unter `?debug=1` im Abschnitt
  „Bühne“ (`lib/stage/buehnendaten.ts`) – beim Suchen der richtigen Songstelle zuerst dort nachsehen. Neue `data-*`-Marken
  am Canvas in `besonderes` eintragen, neue seltene Momente in `planMomente` (`lib/show/momente.ts`).
- **Neue Choreografie-Momente (`momentFor`, `lib/dance/plan-regeln.ts`):** Jede andere Zufallsfolge im Planer verschiebt alle
  späteren Entscheidungen des Songs – die Grenzwerte in `tests/unit/variety.test.ts` und Kameratests kippen dann scheinbar
  grundlos. Neue Momente verbrauchen den Zufall wie ein bestehender (Frage–Antwort nimmt die Figuren aus dem freien
  Tanz) oder bekommen einen eigenen `rng(…)`-Strom. Ruhende Figuren (`IDLE_CLIP`) zählen nicht als Tanzzeit.
  Zusätzliche Phrasen (wie die Ruhe-Phrase) erst nach `fanShots` einfügen und in `planEffects` herausfiltern: jede
  weitere Phrase verbraucht sonst Zufall (`rFan`, Effekt-Seeds) und verschiebt alle späteren Bilder. Prüfen: Planer,
  Effekte, Kamera und Licht ab dem Einsatz alle paar hundert ms gegen `main` ausgeben – müssen gleich sein.
- **Pose sichtbar nur im ersten Bild?** three schreibt Knochen nur, wenn sich das Mixer-Ergebnis zum letzten Bild
  ändert; `Avatar.tsx` setzt vor jedem Bild die Ruhehaltung. Bei stehender Zeit (eingefrorene Demo) hilft
  `forceMixerApply` (`lib/dance/mixer.ts`) – nicht entfernen, und neue Mixer genauso behandeln. Beim Fehlersuchen erst
  zwei Bilder nach dem Laden messen, nicht im ersten.
- **Werte für Figuren aus Effekten:** Der Director ersetzt `frameRef.current` in jedem Bild durch ein neues Objekt; die
  Effekte (`components/stage/effects/index.tsx`, `useFrame` mit −0,5) laufen davor. Was die Figuren aus Effekt-Einsätzen
  brauchen (z. B. Ausweichen vor den Funken), im Director aus den `cues` berechnen, nicht von den Effekten ins Frame schreiben.
- **Blitze (Stroboskop, Blinder) gemeinsam zählen:** höchstens drei je Sekunde (Lichtempfindlichkeit), auch wenn zwei Lampenarten sich abwechseln.
  Neue Blitze in `tests/unit/blitze.test.ts` mitzählen und mit `?bpm=190` ansehen (Demos haben sonst höchstens 132 BPM).
  Das gilt auch für Pulse und Flackern von Lampen, Wand und Raumlampen ab einem Zehntel der Helligkeit: `tests/unit/licht-tempo.test.ts`.
- **Demo-Songs beginnen ihre Abschnitte genau auf dem Takt, echte Songs nicht.** Was an Takten und Phrasen hängt (Schnitte, Momente), auch mit
  `demoAnders(song, { bpm })` bei krummen Tempi (95, 110, 140) prüfen – dort fielen falsche Kamerabilder von 0,2–0,6 s auf, in den Demos nie.
- **Schläge nur über die Takt-Uhr zählen** (`lib/dance/taktuhr.ts`), nie als `positionMs % beatMs` oder `t / beatMs`: im Bild `f.anchorMs` (Eins auf dem Phrasenbeginn),
  `f.taktMs` (ohne Sprung an Phrasen, für langes Wiegen), sonst `seitSchlag()`; was ab Phrasenbeginn zählt, über `taktZeit`/`schlagMs`. Sonst läuft es in echten Songs neben den Tänzern her.
- **Planzeit und Songzeit** (`lib/dance/planuhr.ts`): `f.t` ist Planzeit – für alles Geplante (Licht, Kamera, Gesten, Momente, Effekte) und das Gehörte im Bild (`f.drums`,
  `f.dropMs`). Was dem Songtext folgt (Mund, Mitsingen, Antworten, Zeilen), liest `f.songMs`. Wer `positionMs` selbst liest, zieht für Geplantes `planuhr.weg` ab; Töne
  plant `planuhr.echt(ms)` voraus. Ohne Mikrofon ist beides gleich, eine Verwechslung fällt in Demos nie auf – mit falschem Mikrofon prüfen (`docs/BUEHNE-PRUEFEN.md`).
- **Zufall in Shadern nur aus der Songzeit:** Rauschen, Korn, Funkeln u. ä. aus `positionMs` ableiten (z. B.
  `grainSeed` in `lib/stage/post.ts`), nie aus der Uhr oder `Math.random()` je Bild – sonst ändern sich eingefrorene
  Demos von Bild zu Bild und die Screenshot-Vergleiche wackeln. Prüfen: zwei Aufnahmen im Abstand von 2 s byte-gleich.
- **Schwarzes Bild für einen Moment = ein einziger Pixel mit NaN oder unendlich**, der Bloom verteilt ihn über das ganze Bild. Varyings laufen
  am Rand eines Dreiecks minimal unter null und nah an der Kamera weit über 1: vor `pow()` immer `clamp`/`max` (`tests/unit/architecture.test.ts`
  prüft das direkte `pow(vLen, …)`). Suchen: im Playwright-Skript `shaderSource` abfangen, je Shader das Ergebnis absichern und halbieren –
  in der Größe, in der es auftritt.
- **`useShaderArgs` nur mit festen Uniforms:** `uniforms: {}` oder ein neues Objekt im Rendern lässt den Hook bei jedem
  Rendern State setzen – React-Fehler #301 („too many re-renders“), sobald die Bühne neu rendert (z. B. Erinnerungsfoto).
  Uniforms per `useMemo` oder als Konstante auf Modulebene anlegen.
  GLSL steht in Template-Strings (`/* glsl */`): ein Backtick in einem Shader-Kommentar beendet den String – dort Namen
  ohne Backticks schreiben.
- **Shader beim Songwechsel:** Eine Lampe mehr oder weniger (auch `visible`) lässt three jeden Shader der Bühne neu übersetzen – Lichter nur über die Stärke
  schalten. Ein neues echtes Licht, das nicht jede Bühne hat, wie `BLINDER_LICHT` in `ShaderWarmup` vorbereiten. `next build --no-mangling` macht CPU-Profile lesbar.
  Hier und in der CI fehlt `KHR_parallel_shader_compile`: Übersetzen im Hintergrund hält dort das Bild an und reißt Fristen in Tests bei 1920×1200.
- **Keine WebGL-Kontexte im Rendern anlegen:** React ruft Initialisierer von `useState`/`useMemo` bei jedem
  abgebrochenen Rendern (Suspense) neu auf. Ein Kontext je Aufruf summiert sich, Chromium erlaubt nur 16 – darüber
  verliert die Bühne ihren („Too many active WebGL contexts“ im CI-Log, Tests finden `[data-quality]` nicht). Prüfen
  einmal je Seite und den Kontext freigeben (`hasWebGL` in `components/stage/scene-parts.tsx`); der Test
  „Bühne hält nur einen Grafikkontext offen“ zählt nach.
- **Antippbare Karten unten im Bild:** Die Steuerleiste blendet bei jedem `pointerdown` am `window` ein und liegt dann
  über Knöpfen im unteren Bilddrittel, bevor der Klick ankommt (Playwright meldet nur „Wert unverändert“). Solche Karten
  fangen `onPointerDown` selbst ab (`e.stopPropagation()`, siehe `components/discover/DiscoverOverlay.tsx`).
- **Neue geteilte Einstellung:** in `lib/settings.ts` (Typ, `defaults`, `load`, `persist`) und `lib/settings-sync.ts`
  (`SHARED_SETTINGS`, Schema mit `.default(…)` für ältere Stände im Konto) eintragen; die festen Erwartungen in
  `tests/unit/settings-sync.test.ts` und `tests/unit/server.test.ts` („Geräte-Einstellungen“) nachziehen.
  Was man auf `/einstellungen` ändert, soll in der Vorschau zu sehen sein: liegt die Wirkung nur an einer Stelle im Song, dort
  hinspringen (`vorschauStore.zeige`), fehlen der Demo die Daten, sie in `vorschauSong` (`lib/vorschau.ts`) ergänzen.
- **Siegel mit `SESSION_SECRET`:** Sitzung, Gäste-Links und OAuth-Zustand haben je einen eigenen, daraus abgeleiteten Schlüssel
  (`seal`/`unseal` in `lib/server/crypto.ts`). Ein neues Siegel bekommt einen eigenen `SiegelZweck`, nie einen vorhandenen
  mitbenutzen (früher galt ein Gäste-Link als Sitzungs-Cookie = volle Konto-Rechte). Die Form trotzdem prüfen (zod-Schema
  bzw. Feld `k`). `unsealAlt` ist nur für Sitzungen von vor der Trennung da.
  Manipulierte Siegel im Test durch ein gekipptes Byte erzeugen, nicht durch ersetzte Zeichen am Ende – die letzten
  Base64-Zeichen tragen teils keine Bits, der Test wackelte (≈ 1 von 256 Läufen, `remote-live.test.ts`).
- **Dienste mit Kontingent je IP-Adresse (z. B. Open-Meteo) aus dem Browser abfragen, nicht über den Server:** aus der
  Cloud (hier und wohl auch auf Vercel, geteilte Adressen) kommt oft HTTP 429, obwohl wir selbst kaum fragen. Dafür
  braucht es CORS beim Dienst und die Adresse in `connect-src` (`next.config.ts`); keine Kontodaten, kein Referer
  mitschicken (Beispiel `lib/weather/open-meteo.ts`). In E2E-Tests `page.route` auf den Dienst legen.
- **ListenBrainz:** `/user/…/listens` und teils `/stats/user/…` antworten aus der Cloud etwa jedes zweite Mal mit einer
  Browser-Prüfung (Status 200, aber HTML) – nicht umgehen, nichts davon auf dem Server abfragen; Künstlerdaten kommen
  zuverlässig. Das Konto des Nutzers fragt darum der Browser ab (`lib/personal/listenbrainz-konto.ts`, CORS ist erlaubt); in E2E-Tests
  `page.route` auf `https://api.listenbrainz.org/**` mit `access-control-allow-origin`. Die Statistik ist bis zu einen Tag alt (`to_ts`), 204 heißt „noch keine“.
  Antworten können in der CI (und im langsamen WLAN) viele Sekunden dauern: Angaben aus dem Browser nachtragen, statt nach einer Frist aufzugeben (`nachtragen` in `useUserLoader.ts`).
  Live-Tests in dieser Umgebung mit `NODE_USE_ENV_PROXY=1` starten, sonst erreicht Node neue Hosts nicht
  (`ENOTFOUND`, obwohl `curl` geht).
- **Genre vieler Künstler auf einmal:** Deezer nehmen (`/artist/{id}/albums`, Anteil der `genre_id`; `lib/playlists/richtung.ts`), ohne Schlüssel und
  50 Abfragen je 5 s; ein erschöpftes Kontingent kommt mit Status 200 und `error.code` 4. MusicBrainz antwortet aus der Cloud meist 503,
  `/metadata/lookup` von ListenBrainz verlangt einen Schlüssel. Neue Regeln an frischen Künstlern prüfen, nicht an denen, mit denen man sie einstellt.
- **MusicBrainz-Suche nach dem ersten Erscheinungsjahr:** immer mit `status:official` (`lib/info/original.ts`) – sonst verdrängen Hunderte
  Konzertmitschnitte die erste Ausgabe aus den 100 Treffern. `first-release-date` fehlt in `/work?inc=recording-rels`, dort steht nur `begin`.
- **Discogs:** Mitwirkende nicht über den Songtitel suchen (`track`: Mitschnitte, Sampler), sondern über das Album; Remixe über
  `release_title` = Songtitel und ohne „Unofficial Release“; die „Hauptausgabe“ (`main_release`)
  ist oft eine Promo ohne den Song – `lib/info/discogs.ts` nimmt die meistgesammelten. 60 Anfragen/min mit Token, je Song
  fünf. Nur CC0-Angaben (Mitwirkende, Titel, Ausgaben) anzeigen und cachen, keine Bilder und Sammlerzahlen.
- **Cover Art Archive:** ältere Einträge nennen ihre Bilder mit `http://` – auf `https://` umschreiben, sonst scheitert die Weiterleitung.
  Die Dateien liegen auf wechselnden Servern (`dn….ca.archive.org`, `ia….us.archive.org`): In der Cloud-Umgebung braucht das
  `*.archive.org`; `/_next/image` geht hier trotzdem nicht (der Optimierer nutzt den Proxy nicht, `ENOTFOUND`) – das an der
  veröffentlichten Seite prüfen. Ansehen mit echten Bildern: `?booklet=1` und im Playwright-Skript `page.route` auf
  `/demo/mira-sol.svg` und `kai-vento.svg` (Neonlicht t ≈ 157 000). Neue Messregeln an einer Übersicht vieler Seiten prüfen.
- **`next dev` schreibt einen Block „Next.js upgrade reminders“** ans Ende dieser Datei – vor dem Commit wieder herausnehmen.
- **Zwei TypeScript-Pakete, Absicht:** `tsc` ist Version 7 (`@typescript/native`), `import("typescript")` und ESLint bekommen Version 6 (`tsc6`).
  Vor großen Versionssprüngen `npm view <paket> peerDependencies` der Pakete ansehen, die darauf aufbauen (`docs/KONZEPT.md`, „Große Versionssprünge“).
- **npm hier entfernt beim Installieren die `libc`-Zeilen aus `package-lock.json`:** den Diff ansehen und nur die eigenen
  Zeilen behalten (danach `npm ci --dry-run`).
- **Abfragen aus dem Browser nur über `holen()`** (`lib/net/holen.ts`) statt `fetch()`: ohne Frist blieb nach einem WLAN-Abriss
  die Abfrageschleife für immer stehen, der Bildschirm zeigte den alten Song. Abfragen in einer Schleife mit
  `fristMs: FRIST_SCHLEIFE_MS` und einer Sperre gegen Überlappung; die Frist muss länger sein als der Server im
  schlimmsten Fall braucht (sonst geht beim Erneuern der Spotify-Anmeldung das neue Cookie verloren).
  `tests/unit/holen.test.ts` prüft beides.
- **Programmteile nachladen nur über `nachladbar()`** (`components/live/nachladbar.tsx`), nicht `next/dynamic` oder `React.lazy`: die merken
  sich einen Fehlschlag für immer (nach einer Veröffentlichung oder WLAN-Abriss bliebe die Bühne schwarz). Neue Teile in
  `Dashboard.tsx` mit `vorladen()` auf Vorrat holen.
- **KI-Antworten können kaputt sein, obwohl der Status 200 ist:** `parse()` wirft dann einen einfachen `AnthropicError` bzw.
  `SyntaxError`, keinen `APIError` – als „ungültig“ behandeln und merken (sonst 500 und jede Anfrage kostet erneut).
- **`-z-10` hinter Inhalten braucht `isolate` am Elternteil:** Eine laufende Animation (`transform`) bildet zufällig auch eine
  eigene Ebene – im Browser sieht es richtig aus, ohne Animation (Referenzbild, „Bewegung reduzieren“) verschwindet das Element
  hinter dem Seitenhintergrund. Schmuck mit Endlos-Animation auch ohne sie ansehen (`reducedMotion: "reduce"`).
- **Neue Seite oder Liste mit Daten vom Server:** `Laedt`, `Leer` und `Fehler` aus `components/Zustaende.tsx` nehmen (Fehler immer
  mit `erneut`), Texte über `fehlerText`/`statusText` (`lib/net/fehlertext.ts`) – sonst steht „Failed to fetch“ auf dem
  Bildschirm. „Leer“ erst zeigen, wenn wirklich eine Antwort da ist. Neue Seiten, die offline gebraucht werden, in `PAGES`
  (`public/sw.js`) eintragen. Tests: `playwright/tests/zustaende.spec.ts`.
- **Bedienseiten gestalten:** Knöpfe, Felder, Zeilen als Klassen aus `components/ui/stil.ts` (`knopf`, `wahl`, `linkKnopf`, `feld` …),
  Karten, Meldungen, Seitengerüst und Anmelde-Hinweis aus `components/ui/bausteine.tsx`, Farben (`text-spotify`, `bg-grund` …) und
  Zeiten (`duration-(--dauer-mittel)`) aus `app/globals.css`; `tests/unit/gestaltung.test.ts` prüft es. Eine Farbe über
  `knopf()` hinweg braucht das Ausrufezeichen (`text-spotify!`), sonst gewinnt je nach CSS-Reihenfolge die des Knopfs.
  Über der Bühne und auf dem Startbildschirm stattdessen `components/ui/buehne.ts` (`glas`, `buehnenKnopf`, `marke`, `vorhang`, `tippflaeche` …) und die
  Schriftstufen `text-b-fuss` bis `text-b-gross`. Vorher und nachher vergleichen: die veröffentlichte Seite zeigt den alten Stand.
- **Neuer Name für Datei, Test oder Demo-Schalter:** vorher `git ls-files | grep -i <name>` und `grep -n "sp\." app/page.tsx` – „Kostüm“ z. B. gehört
  schon dem Kostümwechsel in der Bridge (`lib/stage/kostuem.ts`, `tests/unit/kostuem.test.ts`, `?kostuem=1`), die Kostüme nach Genre heißen darum „Garderobe“.
- **Neue API-Route:** vorher `ls app/api/<name>` – `/api/discover` gehört z. B. schon der Konzert-Entdecken-Seite. Dasselbe gilt für Cache-Schlüssel: `discover:v1:` nutzt die Genre-Suche, „Neu für dich“ hat
  darum `neu-fuer-dich:` – vor einem neuen Präfix `grep -rn "cache.set\|cache.get" lib app`.
- **Neuer Befehl an den Kiosk** (`commandSchema` in `lib/song-context/snapshot.ts`): kein Feld `id` – jeder Befehl
  bekommt beim Einreihen seine eigene `id` (Quittung), die überschreibt es still (Beispiel: `playlistId`). Gäste-Rechte in
  `lib/remote/permissions.ts` bewusst entscheiden (je Stufe des Gäste-Links, `lib/remote/stufen.ts`; ohne Eintrag ist der
  Befehl für Gäste zu) und die Listen in `tests/unit/remote-live.test.ts` nachziehen. Was Gäste ohne Grenze auslösen
  könnten (Warteschlange), im Kiosk begrenzen wie `lib/live/wuensche.ts`.
- **Alexa-Sprachmodell:** Ein freier Name (`AMAZON.SearchQuery`) verträgt im selben Satz keinen zweiten Platzhalter – Zusätze wie „als Techno Konzert“ aus dem
  Namen lesen (`nameUndKonzert` in `lib/alexa/handler.ts`). Neue Sätze wirken erst, wenn der Nutzer `alexa/de-DE.json` in der Konsole neu hochlädt: im PR sagen.
- **Playlist als Konzert:** `context` ist bei Spotify leer, sobald man Songs als `uris`-Liste startet – das laufende Konzert
  steht darum im Server-Cache (`gemerktesProgramm` in `lib/playlists/service.ts`). ReccoBeats nimmt höchstens 40 IDs je Anfrage
  (Spotify-ID oder ISRC) und kennt ganz neue Songs oft nicht: ohne Messwert ehrlich „geschätzt“ anzeigen.
- **Spotify-Playlists (Entwicklungsmodus, seit Februar 2026):** Songs gibt `/playlists/{id}/items` (nicht mehr
  `/tracks`, Feld `item` statt `track`) nur für eigene und gemeinsame Playlists heraus, sonst 403; Spotify-eigene
  (Discover Weekly …) liefern auch ohne Songs 404 – abspielen per `context_uri` geht trotzdem. Playlist-Cover kommen
  von `mosaic.scdn.co`, Deezer-Bilder von `cdn-images.dzcdn.net` (beide in der CSP in `next.config.ts`).
  Am Künstler (`/v1/artists/{id}`) fehlen `followers` und `popularity` (laut Spotify-Änderungsliste Februar 2026 entfernt) –
  Reichweite kommt von Last.fm (`lastfmArtistListeners`).
- **Bühnenwahl über mehrere Songs testen:** Songs desselben Künstlers bekommen durch den Tour-Look (`useTourTheme`) ohnehin dieselbe
  Bühne – im Test je Song eine eigene Künstler-ID nehmen, sonst ist er auch ohne die neue Regel grün. Neue Tests immer
  einmal mit abgeschalteter Regel laufen lassen (sie müssen dann rot werden).
- **Knöpfe auf dem Startbildschirm testen:** Der Startbildschirm driftet (Burn-in-Schutz), Playwrights `click()` wartet
  vergeblich auf „stable“ – `dispatchEvent("click")` nehmen. Was dort neu hinzukommt, auf 1024×600 ansehen: der Platz
  ist knapp (siehe `RecentList` `max`).
- **Vercel Hobby:** Cron-Jobs in `vercel.json` höchstens täglich; Häufigeres über einen GitHub-Workflow, der die Route
  mit `CRON_SECRET` aufruft (Beispiel: `.github/workflows/konzert-push.yml`).

## Diese Datei pflegen

- Stößt ein Agent auf eine neue Regel, einen Fallstrick oder eine Arbeitsweise, die der Nutzer festlegt oder die künftigen
  Agenten Zeit sparen würde, ergänzt er sie hier **ohne Rückfrage** im selben PR – kurz, auf Deutsch, mit Pfad oder
  Befehl. Veraltetes wird korrigiert statt ergänzt. Nicht hierher gehören Dinge, die schon im Code, in der README oder in
  `docs/` stehen.

