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
  Bot-Bilder ansehen, statt nur auf grün zu warten: der Bot erneuert auch kaum veränderte Bilder (oft > 100). Alt
  (`git show <alter-commit>:<bild>`) und neu mit PIL vergleichen, nach Zahl der Pixel mit Unterschied > 24 sortieren und
  die obersten zwölf nebeneinander ansehen – ab etwa 1000 Pixeln (1280×800) lohnt der Blick.
- **Mehrere Punkte hintereinander:** Der Stop-Hook der Sitzung verlangt am Ende jeder Antwort, dass alle Commits gepusht
  sind – lokal vorbereitete Folge-Features landen so im noch offenen PR. Entweder auf den Merge warten, bevor man das
  nächste anfängt, oder bewusst bündeln und Titel/Beschreibung des PRs anpassen
  (`gh api -X PATCH repos/{owner}/{repo}/pulls/<nr> -f title=… -F body=@datei`). Wer bündelt, während der
  Screenshot-Bot noch läuft: der Bot rendert den Stand beim Start und setzt seinen Commit nur obendrauf – nach seinem
  Ende den Workflow für den neuen Stand noch einmal starten.
- **Lokale E2E-Läufe:** `npm run e2e:ohne-bilder` (ohne Screenshot-Vergleich) – lokale Bildabweichungen kommen von der
  Schriftdarstellung und sind kein Fehler. Pixelgenau vergleicht nur `npm run e2e:docker` (CI-Container) bzw. CI selbst.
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
- **Rote „E2E gesamt“-Checks prüfen, bevor man handelt:** Ein neuer Push bricht laufende E2E-Läufe ab (`cancel-in-progress`),
  „E2E gesamt“ zeigt das als Fehler. Erst die Jobs ansehen (`cancelled` = kein Testfehler). Der Screenshot-Bot setzt seinen
  Commit bei Konflikten selbst per `pull --rebase` auf – ein eigener Push während des Workflows ist unkritisch.

- **Checks scheitern schon beim `git checkout`** (`RPC failed`, `early EOF`, `Could not connect to server`; Vercel
  bricht nach ≈ 20 s ab): Netzstörung bei GitHub, kein Code-Fehler. Einmal `rerun-failed-jobs`; scheitert auch das,
  einmal im PR vermerken und später mit einem echten Folge-Commit neu anstoßen (kein leerer).

- **Offene Punkte in `docs/KONZEPT.md`:** Abschnitt 15 sammelt alles noch nicht Umgesetzte. Wer einen Punkt erledigt
  oder einen neuen Folgepunkt (Spalte „Stand / nächster Schritt“ in Stufe 16/17) einträgt, zieht die Übersicht im selben
  PR nach – erledigte Punkte dort streichen, neue mit der Zeile eintragen, in der sie stehen.

## Konventionen, die Tests erzwingen

- **Umgebungsvariablen und Quellen:** jede neue Variable in `lib/setup/registry.ts` (`ENV`, ggf. neue Funktion in
  `FEATURES` mit README-Anker) eintragen und `npm run docs:setup` laufen lassen; externe API-Adressen nur über
  `sourceUrl()` (`lib/setup/sources.ts`). `tests/unit/architecture.test.ts` prüft beides.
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
- **Fremde 3D-Pakete laden:** Google-Drive-Ordner (z. B. Quaternius) liefern aus der Cloud oft „Quota exceeded“; die
  kostenlosen Pakete gibt es auch auf itch.io. Lizenz (CC0) prüfen und in `avatars/LICENSE.txt` eintragen.
- **Importierte Figuren haben die Gesichtsknochen des Spenders** (`FaceSmile`, `FaceEye…` an falscher Stelle, ohne Gewichte im
  Gitter): eine neue Familie in `lib/avatars/gesicht.ts` eintragen, sonst schweben Singmund, Brille und Mikrofon neben
  dem Kopf (`tests/unit/griff.test.ts` prüft, dass jede importierte Figur einen Eintrag hat).
- **FBX-Figuren (Blender-Export):** Der FBXLoader von three rechnet Materialfarben von sRGB nach linear, Blender hat
  sie aber schon linear geschrieben – ohne Rückrechnung (`convertLinearToSRGB()`) wird alles fast schwarz. Er verschachtelt
  außerdem je gewichtetem Teil eine Kopie desselben Knochens ineinander; Eltern nur über andere Namen suchen
  (`scripts/import-fbx-figures.mjs`). Installierte FBX-Konverter (fbx2gltf u. ä.) sind in der Cloud nicht erlaubt.
- **Neue Tanz-Clips messen:** nach `npm run mixamo` auch `npm run clips:analyze` (schreibt `lib/dance/clip-traits.json`
  und `clip-poses.json`); `tests/unit/clip-traits.test.ts` schlägt sonst fehl. Der Planer nimmt nur Clips ohne
  gemessene Probleme (`clipOk` in `lib/dance/traits.ts`).
  Sichtprüfung: `DUMP=datei.json npm run clips:analyze -- --only <id>` schreibt die Gelenkpositionen, daraus
  Strichfiguren zeichnen. Neue Maße greifen auch bei Clips, die der Planer schon nimmt – vorher/nachher
  `planChoreography` der Demos vergleichen; ändert sich dort etwas, ändern sich die Referenzbilder.
  Selbst gebaute Tänze (`Eigen_…`): `scripts/eigene-taenze/`, danach `npm run taenze && npm run clips:analyze`. Clips für nur
  einen Stil mit `nurStil` eintragen – jeder andere neue Clip verschiebt die Auswahl in allen Songs dieser Energie. Zum Ansehen
  `NUR_STIL_GEWICHT` kurz auf 12 setzen, `?demo=hoshizora&typ=metal&bildmodus=buehne&t=43000` (alle drei Tänzer, Headbangen); andere Tänze dort per
  `page.route` auf `/animations/Eigen_*.json` unterschieben (Folk hat keinen Songtyp, in Funkenflug steht die Kamera beim Solo).
  Lange CMU-Aufnahmen mit gemischten Tätigkeiten (z. B. 15_04, 188 s): den Eintrag kurz auf die ganze Länge setzen
  (`start`/`end`, `bpm: 120`, dann ist Clip-Zeit gleich Aufnahmezeit), umwandeln, mit `DUMP` als Zeitleiste von
  Strichfiguren zeichnen und danach Ausschnitte als eigene Einträge mit `start`/`end` anlegen. Vorher die alte JSON und
  `file` des Eintrags löschen, sonst sichert `npm run mixamo` den langen Clip als `…_alt`. Der CMU-Index liegt im
  GitHub-Spiegel (`cmu-mocap-index-text.txt`).
- **Importierte Figuren nicht fertig einchecken:** Fertige Figuren tragen alle Tänze des Spenders (~4 MB je Figur).
  Neue Importe schreiben nur die Körperdatei nach `avatars/importiert/`; `scripts/build-imported-figures.mjs` baut beim
  `prebuild`. Der Inhalt dieses Skripts und von `scripts/avatar-donor.mjs` geht in die Versionen ein – erst formatieren
  (Prettier), dann `node scripts/build-imported-figures.mjs` und `npm run avatars`, sonst passt das Manifest nicht.
- **Leistungsbudget:** Neue Lichter, Partikel oder Figuren schlagen im Leistungswächter an
  (`playwright/tests/render-budget.json`: Lichter genau, Partikel +50 %). Ein echtes Licht kostet auf dem Pi in jedem
  Pixel, auch mit Stärke 0 – auf „niedrig“ keine neuen Lichter (`PRESETS` in `lib/stage/quality.ts`), lieber
  leuchtende Materialien. Budgets nur bewusst anheben und die Messung (`data-*` am Canvas) im PR nennen.
- **Sichtprüfung ohne passende Demo:** Nicht jede Bühnenregel kommt in einem Demo-Song vor (z. B. Besen bei
  Balladen – keine Demo hat eine Ballade mit Schlagzeug; keine Hintergrundstimmen im Refrain). Zum Anschauen die
  Bedingung lokal kurz erzwingen (`brushesFor`, `backingClapAt`), bauen, Screenshot, dann zurücksetzen und mit
  `git diff` prüfen, dass nichts davon im Commit landet. Wann was im Demo passiert: `planChoreography(fixtures.<song>)`
  in einem Wegwerf-Test ausgeben (Vitest unterdrückt `console.log` – in eine Datei im Scratchpad schreiben).
  Bleibt etwas unsichtbar: `npx next dev -p 3200` (lädt Änderungen ohne Build neu) mit `console.warn` der
  Weltposition. Flache Teile auf Kesseln oder Boden sieht die fast waagerechte Bühnenkamera nur als Linie.
  Kleine Teile, die durchs Bild fliegen (Stock, Plektrum): zum Orten kurz riesig machen – oben links verdeckt die
  Titel-Einblendung, oben verlässt ein hoher Bogen die nahe Kamera; Flugbahn flach zur Bildmitte legen.
  Unten in der Bildmitte verdecken Einblendungen (Künstler-Karte im Outro) das Publikum: für die Sichtprüfung im
  Playwright-Skript alle Elemente ohne Canvas per `page.evaluate` auf `visibility: hidden` setzen.
  Effekte im Publikum um einen Weltpunkt (z. B. Hände im Laser-Lichtfleck, `SPOT_HAND_RADIUS`): sichtbar sind vor allem
  Leute näher an der Kamera, die direkt am Punkt verdeckt oft das Leuchten selbst – Radius im Dev-Server erst stark
  übertreiben, dann zurücknehmen; ob die Uniform ankommt, per `console.warn` im `useFrame` prüfen.
  Formen aus Punkten über der Menge (z. B. Funken-Herz) nicht direkt über `LASER_POINT` legen: die Schlusskamera steht
  nah dran, dort füllt ein Meter das halbe Bild – näher zur Bühne (z ≈ 5,5) liest sich die Form.
  Schildträger: aus der Publikumskamera verdeckt das eigene Schild den Kopf – Kopfgesten (Nicken, Drehen) dort zusätzlich
  am Schild zeigen (`FanSigns.tsx`). Der Leuchtring der Bassdrum sitzt auf dem Fell zum Schlagzeuger, von vorn unsichtbar.
  Kein Demo-Song hat einen Vorrefrain (Anlauf, `ANLAUF_BARS`): zum Prüfen die Abschnitte im Test umbauen wie in
  `tests/unit/anlauf.test.ts` (`withPrechorus`), nicht die Demo-Songs ändern – das trifft viele Bilder.
  Gitarrist: nur die Rockband in Funkenflug hat einen; zum Songende verdecken ihn die Tänzer – Gesten am Instrument
  zum Anschauen auf t ≈ 41 000 legen (Kamera von oben; dort steht er im Refrain mit dem Bassisten am gemeinsamen
  Mikrofon vor dem Schlagzeug, `sharedMicAt`). Dasselbe gilt für den Schlagzeuger (zum Schluss steht der Roboter vor
  ihm): Haltung im Aufruf von `playDrums` kurz fest vorgeben, bei t ≈ 41 000 ist das Kit von oben zu sehen.
  Das Schlussbecken (`finalChokeAt`.held) endet in beiden Demos schon ≈ 375 ms vor Songende, mitten im Lösen der Hände von
  den abgelegten Stöcken – neue Schlagzeuger-Gesten nach dem Kreuzen in dieses Fenster legen (Zeiten per Wegwerf-Test ausgeben).
  Schulterklopfen u. ä. zwischen Leuten im Publikum: aus der Publikumskamera kaum zu sehen – im Dev-Server dasselbe Bild
  einmal mit, einmal ohne die Geste (Uniform auf 0) aufnehmen und die Differenz einfärben, das zeigt, wo die Arme sind.
  Nachbarn der Schilderträger (`gElbow`, `gNear` im Publikums-Shader) sucht `prep()` nur, solange eine der Uniforms in
  dessen Bedingung (`uFrontHold`, `uPat`, `uPatBack` …) aktiv ist – eine neue Geste dieser Nachbarn dort eintragen,
  sonst bleibt sie unsichtbar.
  Was `toWorld`/`prep()`/`armXform` im Publikums-Shader liest, muss in `shared` (`Crowd.tsx`) stehen: `peopleUniforms`
  gehen nur an Körper und Schilder, der Shader der Handys und Armbänder (`lightUniforms`) bekommt nur `shared` – sonst
  bleiben die Lichter stehen, während sich die Person bewegt (Beispiel: `uGlitterLean`). `tests/unit/crowd-shader.test.ts`
  prüft das und die Reihenfolge der Funktionen.
  Die Funkenfontänen-Kette ab dem Schulterklopfen (Danke-Nicken, Abklatschen, Fäuste, Beifall, Winken, Verbeugung,
  Kusshand, Herz) braucht ein Paar aus `patPairs` (`lib/stage/sparks.ts`), einmal je Kette auf dem Höhepunkt des
  Zurückweichens bestimmt (Director, `stageAt`). Die Tänzer stehen dann oft noch im Gehen – Abstände zur Kanone nicht
  mit `positionsAt` allein ausrechnen (ohne Duett, Abklatschen usw. stimmen die Plätze nicht), sondern im Director per
  `console.warn` messen. Zum Ansehen: Neonlicht ≈ 43–50 s (Fäuste und Winken bei ≈ 46,5 s, Kamera „kreisfahrt“).
  `prep()` steht dort vor `hasPhone()` und den anderen Helfern: in `prep()` nur Uniforms und `r` lesen (GLSL kennt keine
  späteren Funktionen), Bedingungen wie „ohne Handy“ erst in `armAngle`/`armRoll` anwenden (Beispiel: `gFountCatch`).
  Arme im Publikum (`components/stage/crowd/shared.ts`) sind starr ohne Ellbogen (`ARM` ab `SHOULDER`, nur
  `armAngle` hoch und `armRoll` zur Mitte): Gesten am Kopf (Finger im Mund, Hand am Ohr) nur andeuten – Arm nach vorn
  oben vors Gesicht (z. B. `FOUNTAIN_WHISTLE_ANGLE`/`ROLL`), der gestreckte Arm reicht sonst über den Kopf hinaus.
  Staub nach dem Refrain-Sprung (`chorusDustAt`, Bahnen, Funkenregen, Glut) gibt es nur nach einem Anlauf – keine Demo hat
  einen. Zum Ansehen in `Smoke.tsx` den Staub kurz erzwingen (Neonlicht: Höhepunkt bei 40 000 ms, Landung ≈ 40 490 ms).
  Die Mitte der letzten Bahn (Regen, Glut) liegt in der Publikumskamera rechts außerhalb des Bilds: zum Prüfen dort
  `inRay` kurz weglassen. Zeitfenster gegen die Staubdauer prüfen (Test in `tests/unit/anlauf.test.ts`) – früher war
  der Staub beim Regen schon verweht.
  Scheinwerferkegel (`Lights.tsx`) zielen auf die Bühne und reichen nicht bis über die vorderen Reihen – Licht im
  Publikumsstaub oder -nebel darum im Partikel-Shader selbst zeichnen (Bahnen von der Traverse aus, `Smoke.tsx`).
  Weiße, große Leucht-Sprites (Hof des Laser-Lichtflecks) überstrahlen im Nachglühen (Bloom) das ganze Bild – Blitze nur
  im kleinen Kern weiß machen, den Hof farbig lassen.
  Das Finale endet hart mit dem Song (danach rendert nichts mehr): Laser-Herz und Stern laufen in `COLLAPSE_BEATS`
  (3,5 Schläge), die Dank-Folge der Schilderträger in `SIGN_CHAIN_BEATS` (letzter Takt). Neue Gesten darin nicht als
  Bruchteil eines Bruchteils timen, ohne die echte Dauer in ms zu prüfen (Test „im Demo lange genug zu sehen“ in
  `tests/unit/pauses.test.ts`) – früher lief der Stern nur in den letzten ≈ 15 ms.
  Publikums-Fassungen (Klatschen, Springen, Hände; `crowdKindsAt` in `lib/stage/crowd.ts`) hängen per Hash an Song und
  Abschnitt: jede Änderung an Hash, Liste oder Regel tauscht die Fassungen der Demos und trifft Referenzbilder mit
  Publikum (zuerst `buehne-festival-finale`) – Screenshot-Workflow starten.
  Fan-Schilder sind von beiden Seiten lesbar (die Rückseite spiegelt die Schrift zurück): eine halbe oder ganze
  Drehung sieht man darum nicht – die Rückseite leer zeichnen (`vBlank` in `components/stage/crowd/FanSigns.tsx`).
  Helligkeit im Blackout: über dem Bild liegt ein HTML-Schleier (`blackoutRef`, Deckkraft = `lf.blackout`) – mehr
  Wandhelligkeit allein kommt dagegen nicht an (Beispiel Gegenlicht: `BACKLIGHT_VEIL` in `lib/stage/lights.ts`).
  Fehlen auf einem Bildschirmfoto Figuren und Seitenbildschirme, war die Seite noch nicht fertig geladen – die Aufnahme
  wiederholen, bevor man einen Fehler sucht.
  Selbstleuchtende Teile (`meshBasicMaterial`, z. B. Stirnlampe des Roadies) erscheinen aus der fernen Drohnenkamera
  im Vorspann schwarz: der Szenennebel deckt sie zu – dort `fog={false}` setzen. Roadie und Sprechchor sieht man in der
  Instrumental-Demo (≈ 1–5 s), das Bühnenbild späterer Songs mit `?abend=steigerung`. Die Übergangs-Bilder
  (`uebergang-umbau`, `uebergang-zugabe`) zeigen spätere Songs im Intro – Änderungen am Aufbau (`lib/stage/einrichten.ts`)
  treffen sie.
  Stimmungspegel (`lib/show/stimmung.ts`): Demos stehen immer auf `STIMMUNG_START` (nur der eigene Song im
  Gedächtnis), Wirkungen müssen dort genau 1 bzw. „wie bisher“ ergeben, sonst ändern sich alle Referenzbilder mit
  Publikum. Andere Pegel zum Ansehen mit `?stimmung=0.1` bzw. `=1`; das Abend-Gedächtnis hält nur 6 Songs (`KEEP`).
  Seltene Momente (Stromausfall `lib/stage/stromausfall.ts`, Kostümwechsel `lib/stage/kostuem.ts`) gibt es nur in
  Steigerung/Höhepunkt, nie in Demos (Opener): zum Ansehen erzwingen (`?demo=neonlicht&stromausfall=1&t=80000`, Ausfall
  73,5–88 s; `?kostuem=1&t=111950`, Dunkel 108–111,9 s; `?demo=funkenflug&gast=1&t=74600`, Gast 72–92 s;
  `?publikumsbad=1&t=117000`, in der Menge 110–122 s; `?leuchtanzug=1&t=90000`, Neon-Figuren 88–95,7 s; `?demo=funkenflug&duell=1&t=46000`, Duell 44–74 s, beide zusammen ab ≈ 69,5 s – dass sich die Menge mitdreht, sieht
  man nur an den Schildern (Köpfe sind von hinten Kugeln), dazu kurz im Director `crowdCut` im Duell erzwingen; die Band mit leuchtenden Instrumenten hat nur Funkenflug, dort
  liegt der Mitsing-Moment im zweiten Refrain – zum Ansehen in `planLeuchtanzug` die Kollision kurz übergehen, ≈ 74–81 s). Der Akustik-Moment hängt an Bühne und Abend, nicht am Zufall:
  `?demo=abendrot&buehne=festival&abend=durchatmen&t=90000` (draußen ≈ 68–102 s). Den Gitarristen dort zeigt keine Demo
  (Funkenflug hat nach dem ersten Refrain keinen ruhigen Teil von 8 Takten): zum Ansehen in `lib/stage/akustik.ts` kurz
  `"instrumental"` zu `CALM` nehmen, `?demo=funkenflug&buehne=festival&akustik=1&t=50500` (Kamera „bbuehne“). Den Zufall dafür aus einem eigenen `rng(…)`-Strom nehmen und
  das Ergebnis nur anhängen – Test „erzwungen ändert sich sonst nichts am Plan“. Im Blackout-Schleier (0,9) bleiben
  leuchtende Streifen der Figuren in der Nahaufnahme sichtbar – was im Dunkeln passieren soll, mit der Kamera wegschneiden.
  Die Mitte des Schleiers ist nur zu 25 % deckend (radialer Verlauf): was wirklich schwarz sein soll, selbst abdecken
  (`NeonSuits` füllt seine Leinwand vor den Linien schwarz).
  Call-and-Response (`lib/stage/rufe.ts`) hat nur Funkenflug (≈ 30–32 s, 76–78 s). In `crowdAt` setzen spätere Regeln
  (Klatsch-Aufforderung, Anlauf) die Hände auf 0,3 – was Arme sicher hochreißen soll, nach diesen Regeln mischen.
  Stadion-Tafeln (`lib/stage/tafel.ts`) liegen in Neonlicht ≈ 1,9–3,9 s (Sprechchor) und ≈ 5,8–9,7 s (Titel) – neue
  Tafeln oder geänderte Zeiten dort treffen die frühen Referenzbilder. Themen ohne LED-Wand zeigen keine Tafel.
  Bühnengröße (`lib/stage/groesse.ts`) greift nur mit Reichweite (`info.reach`: Hörer auf Last.fm, sonst Fans auf Deezer) – Demos haben keine, zum
  Ansehen `?groesse=club|halle`; die Totale im Vorspann (Neonlicht t ≈ 1000) zeigt die ganze Menge. Chart-Aufsteiger
  (`info.reach.chartRank`, weltweite Deezer-Charts) heben nur den Club zur Halle – im Bild wie `?groesse=halle`.
  Live-Wissen (`lib/show/live-wissen.ts`) hat keine Demo (die Setlist von Neonlicht hat keine Statistik) –
  `?live=finale|liebling|raritaet`; Mitsingen in Neonlicht ab 12,5 s (über die Köpfe bei ≈ 14,5 s), Rarität ≈ 5,8–9,7 s.
  Geschichte im Publikum (`lib/show/fan-geschichte.ts`) hat keine Demo (nur der eigene Song im Gedächtnis) –
  `?fan=1…5` bzw. `?fan=zugabe`. Sein Schild liest man im Publikumsschnitt (Neonlicht t ≈ 43 000) nur auf mittleren
  Stufen (Stufe 1 steht weit hinten, Stufe 5 unter dem Bildrand); zum Finden kurz alle anderen Schilder im Shader
  ausblenden. Auf der Bühne ≈ 122–148 s (Winken ≈ 144–146 s). Namensschilder in `Html` hängen erst nach dem Rendern
  ein – bei angehaltener Szene ein Bild nachfordern (`OnMount` mit `invalidate` in `Avatar.tsx`), sonst bleiben sie
  unsichtbar.
  Widmungen (`lib/show/widmung.ts`) hat keine Demo (Neonlicht: 37× gehört) – `?widmung=song|kuenstler|top`; den Vornamen
  des Hörers nie in Songdaten, Server-Protokolle oder KI-Aufrufe geben (nur `useListenerName` im Browser).
  Den Duell-Wechsel nach der Klangfarbe (`hearDuell`) zeigt keine Demo: er braucht Mikrofon und laufende Musik
  (eingefrorene Demos hören nicht zu) – Verhalten in `tests/unit/duell.test.ts` mit gespielten Klangfarben prüfen.
  Die Zugabe-Abstimmung (`lib/show/zugabe-abstimmung.ts`) startet nur live mit offener Fernbedienung – die Karte zum
  Ansehen mit `?abstimmung=1` (läuft) bzw. `?abstimmung=sieger` (Laser-Schrift steht dann dauerhaft, gut zu sehen in
  Neonlicht t ≈ 60 000 und Funkenflug t ≈ 20 000).
  Songwünsche der Gäste (`lib/live/wuensche.ts`) gibt es nur live – die Karte zum Ansehen mit `?wunsch=Anna` bzw.
  `?wunsch=laeuft:Anna` (steht dann dauerhaft).
  Das Nachspiel (Applaus des Raums auf der Bühne, `lib/stage/nachspiel.ts`) braucht Mikrofon und eine Pause nach dem
  Song – zum Ansehen `?demo=funkenflug&t=100000&nachspiel=600` (Runde: Verbeugung) bzw. `nachspiel=zugabe:600`. Ab dem
  Songende rechnet der Director mit `durationMs − 1` (Schlusspose statt Tanzplätze); was nach dem Ende anders aussehen
  soll, über `Frame.after` bzw. eine Runde lösen, nicht über `t ≥ durationMs`.
  Gäste-Handys im Publikum (`lib/show/gaeste-lichter.ts`) gibt es nur live – zum Ansehen `?gaeste=Anna,Ben` bzw.
  `?gaeste=3` (Neonlicht t ≈ 1000 Totale, t ≈ 43 000 Publikumskamera). Neue Figuren im Publikum nicht vor die
  Publikumskamera (`PUBLIKUM_CAM`, Bühnenkante rechts) stellen: dort füllt eine Figur mit Licht das halbe Bild.
  Text auf der LED-Wand liest man im Refrain kaum: Leuchtschrift (`ChorusSign`) und Wandfoto liegen davor – Namen u. ä.
  lieber von den Lasern schreiben lassen (`LaserWriting`, Beispiel `gastLaserAt`).
  Punktwolken (`<points>`, z. B. Glitzer) haben ihre Größe in Metern: unter ~0,08 m sind die Punkte in der Totale
  kaum ein Pixel.
  Bewegliches Zubehör am Kopf (z. B. DJ-Kopfhörer, `addDjHeadphones`): Figuren wie der Roboter haben kaum Hals –
  „um den Hals“ landet sonst im Rumpf; Lage per `console.warn` der Weltposition gegen den Kopfknochen prüfen.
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
- **Instrumente aus dem Klang sind geprüft und verworfen** (Zahlen in `docs/KONZEPT.md`, „Instrumente erkennen“). Wer Klang-Erkenner
  misst: kurze beschriftete Ausschnitte (OpenMIC-2018, Zenodo) täuschen – Gitarre kam dort auf AUC 0,98, in ganzen Songs auf 0,60.
  Darum immer auch ganze Songs aus Einzelspuren prüfen und das gesuchte Instrument weglassen (BabySlakh, Zenodo). Zenodo in vier
  Teilen laden (`curl -r`, `md5sum`), eine Verbindung allein bringt nur ≈ 1 MB/s.
- **Songstruktur prüfen:** Songs mit bekanntem Aufbau als MIDI erzeugen und mit `fluidsynth` + `fluid-soundfont-gm` (Ubuntu)
  rendern, dazu eine Fassung mit Nachhall, Rauschen und beschnittenen Höhen (`ffmpeg` `aecho`, `lowpass`); die Titel aus
  `fretsonfire-songs-*` haben in `notes.mid` echte Noten zum Vergleichen. Schwellen nicht per Suche auf diese Songs
  einstellen: das hob die Werte dort und senkte sie auf frischen Songs und echten Titeln – immer einen Satz zurückhalten.
  Den Live-Ablauf (Song hören, Songwechsel, Meldung ans Gedächtnis) prüft ein Playwright-Skript mit falschem Mikrofon,
  `page.route` für `/api/now-playing` und `/api/song-memory` und `ss_mic = "an"` im `localStorage`.
- **Neue Regeln im Debug-Panel zeigen:** Was die Bühne gerade tut und als Nächstes plant, steht unter `?debug=1` im Abschnitt
  „Bühne“ (`lib/stage/buehnendaten.ts`) – beim Suchen der richtigen Songstelle zuerst dort nachsehen. Neue `data-*`-Marken
  am Canvas in `besonderes` eintragen, neue seltene Momente in `planMomente` (`lib/show/momente.ts`).
- **Neue Choreografie-Momente (`momentFor`, `lib/dance/plan.ts`):** Jede andere Zufallsfolge im Planer verschiebt alle
  späteren Entscheidungen des Songs – die Grenzwerte in `tests/unit/variety.test.ts` und Kameratests kippen dann scheinbar
  grundlos. Neue Momente verbrauchen den Zufall wie ein bestehender (Frage–Antwort nimmt die Figuren aus dem freien
  Tanz) oder bekommen einen eigenen `rng(…)`-Strom. Ruhende Figuren (`IDLE_CLIP`) zählen nicht als Tanzzeit.
  Zum Ansehen in Neonlicht: Kontrast in der zweiten Strophe (12–27 s, Lead Mira in der Mitte), Frage–Antwort ≈ 78–86 s,
  gespiegelter zweiter Refrain 88–108 s (nur Songs mit drei Refrains – Funkenflug hat zwei). Änderungen dort treffen die
  Referenzbilder bei 98 s (`buehne-festival-schaum`, `buehne-stadion`) – Screenshot-Workflow starten.
  Vorrefrain und ruhiges Instrumental hat keine Demo – Momente nur dort erscheinen in keinem Referenzbild.
  Alle Demos sind Opener (Phase „auftakt“) und beginnen mit dem Vorspann (`lib/stage/vorspann.ts`): in Neonlicht bis
  ≈ 5,8 s Saallicht und Warten, im Instrumental bis ≈ 9,1 s; Abendrot hat keinen. Tests zu Auftritt, Hubpodest, Einlauf
  oder Eröffnungsflug rechnen ab `c.vorspann?.einsatzMs`, nicht ab 0 – und `phrases[0]` ist dort die Ruhe-Phrase.
  Zusätzliche Phrasen (wie die Ruhe-Phrase) erst nach `fanShots` einfügen und in `planEffects` herausfiltern: jede
  weitere Phrase verbraucht sonst Zufall (`rFan`, Effekt-Seeds) und verschiebt alle späteren Bilder. Prüfen: Planer,
  Effekte, Kamera und Licht ab dem Einsatz alle paar hundert ms gegen `main` ausgeben – müssen gleich sein.
  Markenzeichen je Figur (`lib/dance/markenzeichen.ts`) liegen nur im freien Tanz – die Refrains der Demos tanzen im
  Gleichtakt; zu sehen in Neonlicht ≈ 64–72 s und im Instrumental ≈ 36,4 s (Zeiten per `planMarkenzeichen` ausgeben).
  Die Drehung dreht die ganze Figur (`rotation.y`): währenddessen hält der Fußkontakt die Füße nicht fest.
  Blicke und Einsätze (`lib/dance/blicke.ts`): Mikrofon am Mund in Neonlicht bei 12 450 ms (von vorn) und 109 950 ms (Kopf
  zum Partner gedreht), Blick zum Solisten in Funkenflug bei 45 600 ms (Gitarre) und 60 500 ms (Schlagzeug), Fill bei
  43 400 ms.
  Hände an Dingen (Mikrofon, Gitarre) über `components/stage/griff.ts` führen, nicht über `reach` (zeigt nur in die
  Richtung, bis zu 11 cm daneben) und links/rechts über `arm.right`, nicht `sideOf` (gedreht stehen beide Schultern auf
  derselben Seite). Zum Ansehen im Dev-Server die Kamera kurz im Director nach `camera.lookAt` übersteuern und die
  Figuren austauschen: Chibi (kurze Arme), `figur-…` (Fäustlinge ohne Finger), `frau-`/`mann-…` (fremde Fingerachsen).
  Aus runden Bäuchen (Pinguin, Schneemann) hält `components/stage/rumpf.ts` das Mikrofon heraus (gemessenes Rumpfprofil; zum
  Ansehen Neonlicht t = 35 039 und 40 013 mit dieser Figur als Lead). Hände neuer Figuren immer an die Handknochen
  bauen und kurze Arme über `proportions.arms` lösen (Beispiel `dino-rex`) – sonst löst sich die Hand beim Beugen vom Arm.
  Übergänge ohne Umbau (`lib/show/anschluss.ts`) gibt es nur zwischen zwei echten Songs – zum Ansehen die Einblendung
  mit `?uebergang=fliessend|runter|hoch`, die Bühne mit `?anschluss=…&abend=steigerung` (Demos sind sonst Opener mit
  Vorspann); im Intro von Abendrot (t ≈ 1–8 s) klatscht die Menge bei „hoch“.
  Das Leitmotiv auf der LED-Wand (`lib/stage/leitmotiv.ts`) sieht man in Neonlicht am besten bei t ≈ 11 000 (Keim),
  56 000 (Refrain) und 150 000 (Outro, gefüllt) – in den Refrains liegen Tafel, Leuchtschrift und Laser-Herz davor.
  Die Wand wird am Ende stark gedämpft (`* 0.45`): neue helle Inhalte erst danach addieren, sonst bleiben sie grau.
  Die Handgeste der Crew dazu sieht man am besten in Hoshizora ≈ 55,6–57,5 s (Dreieck, frontal); in Neonlicht schneidet
  die Kamera dann oft ins Publikum. Sie liegt im dritten Takt der Strecke: in den ersten beiden jubelt die Crew
  (`reactionAt`, bis acht Schläge) und die Geste käme nie an. Das Gobo im Dunst zeigt am deutlichsten ein Vergleich
  `&leitmotiv=stern` gegen `&leitmotiv=kreis` (Funkenflug t ≈ 80 000, Kegel oben).
  Gesicht des Refrains (`lib/stage/refrain-gesicht.ts`) in Neonlicht: erster Refrain t ≈ 46 000, letzter ≈ 137 000
  (vor ≈ 136 s singt die Menge still mit, `singAlong`), Zugabe dazu `&abend=zugabe`, Ausklang ≈ 152 000 mit
  `&ausklang=verglimmen|spot|glut` – im Outro ist das Licht stark gedimmt, neue Fassungen brauchen eine eigene Helligkeit.
  Mitsing-Ansicht für bekannte Songs (`lib/show/bekannt.ts`) hat keine Demo (Neonlicht: 37× gehört, Schwelle 50) –
  `?bekannt=liebling|oft` (Neonlicht t ≈ 112 000, Bridge). Die Zurückhaltung bei unsicherem Schlag
  (`lib/stage/zurueckhaltung.ts`) greift nur mit Mikrofon oder ohne bekanntes Tempo – Demos haben alle `bpmHint`; zum
  Ansehen im Director kurz eine feste Ruhe setzen.
  Regie-Notizen (`lib/show/regie-notiz.ts`) und Showmomente hat keine Demo – `?notiz=bridge:dunkel,letzter-refrain:konfetti,
  stelle@12000:co2` (ohne Leerzeichen; Neonlicht: Bridge t ≈ 112 000). Die Highlight-Zeitlinie steht nur im Rückblick
  (`ss_abend` mit `momente` füllen wie in `dashboard.spec.ts`); Demos schreiben nichts ins Protokoll.
  Show-Profile und Bildmodi (`lib/show/profil.ts`) stehen in Demos auf „Standard“ – zum Ansehen `?profil=club|festival|
  wohnzimmer|karaoke|hochzeit` bzw. `?bildmodus=lyrics|buehne|hintergrund` (Neonlicht t ≈ 20 000 Strophe, 56 000
  Refrain). Ein Profil, das „Standard“ verändert, ändert alle Referenzbilder – neue Regeln nur für die anderen Profile.
  Rollen im Songtext (`lib/lyrics/rollen.ts`): Antwort der Menge in Funkenflug `&t=31000&lyrics=karaoke`, gemeinsame Zeile in
  Neonlicht `&t=139000&lyrics=duett`, Bridge-Zeile auf der LED-Wand t ≈ 112 500, letzte Zeile ≈ 141–145 s, Pause mit
  Notiz 106 000. Die Rufe zählen nur Wörter mit Text (`rufWords`), `line.words` kann auch leere enthalten.
  Künstlerlogo (`lib/stage/logo.ts`) hat keine Demo – `?logo=1` (Bild) bzw. `?logo=block|kontur|schwung` (Schriftzug), Club, Neonlicht
  t ≈ 11 000 und 155 000. Werte, die im `useFrame` langsam nachlaufen (`+= … * 0.06`), bleiben in eingefrorenen Demos fast
  bei 0 stehen (zu wenige Bilder) – dort sofort setzen (`frozen`), sonst sucht man den Fehler in der Farbe.
  Handschrift je Song (`lib/stage/handschrift.ts`) hat keine Demo (erster Song des Abends) – zum Ansehen
  `?handschrift=ruhig|dokumentarisch|wild` an die Demo-Adresse hängen; Referenzbilder ändern sich dadurch nicht.
  Winkel aus der Menge (`lib/dance/schnitt.ts`): „handy“ in Funkenflug mit `?handschrift=dokumentarisch` bei t = 40 000,
  „rand“ bei 34 500. In einem ersten Standbild kann die Szene noch schwarz sein (`data-drawcalls` = 1) – länger warten.
  Licht nach Künstler und Album (`lib/stage/licht-stil.ts`) gilt auch in Demos: `?licht=pop|rock|elektronik|hiphop|seele|
  akustik`, `?aera=gluehlicht|neon`, `?muster=wechsel|haelften|mitte` (Neonlicht t ≈ 130 000 von vorn). Neue Genre-Regeln
  dort treffen die Demos und ihre Referenzbilder.
  Paare gibt es nur ohne singende Gäste (Neonlicht hat einen): zu sehen in der Instrumental-Demo ab ≈ 139 s. Ob ein
  Spiegel-Clip stimmt, prüft `tests/unit/mirror.test.ts` an einer echten Figur – im Bild verdecken Kamerafahrt und
  Überlagerungen (Reaktionen, Lebendigkeit) den Vergleich.
  Zuschauergruppen (`lib/stage/gruppen.ts`): Neonlicht 60–75,5 s (links ≈ 61 500, rechts ≈ 65 500), sonst `?gruppen=1`.
  Hintergrundsänger (`lib/stage/rollen.ts`) hat keine Demo – `?demo=funkenflug&chor=1&t=14000`; gemeinsame Gesten der Crew
  immer über `mitGesten(order, chor)` besetzen, nicht über `choreo.order`.
  Bühneninhalte haben keine Demo: `?saison=weihnachten|silvester|karneval|sommerfestival` (Totale Neonlicht t ≈ 1000, Konfetti
  t ≈ 138 500), `?motive=1|fahne|tuch` (Banner und Fahne Neonlicht t ≈ 9000, Gurt Funkenflug t ≈ 47 000), `?ritual=1`,
  `?werbung=1…6`. Rechts hinten (x ≈ 4,5) stünde eine Fahne in der Totale genau vor dem Album-Banner.
  Was an der Hand hängt, dreht sich mit ihr und steht sonst steif ab – `Haengend` in `components/stage/Accessories.ts` hält es
  senkrecht (Nahaufnahme `?motive=tuch&t=12450`).
  Songtyp (`lib/song-context/charakter.ts`) hat keine Demo – `?typ=ballade|schlager|disco|metal|latin|hiphop|akustik|techno`;
  Genre-Entscheidungen zur Band immer über `bandKindOf(song)`, nicht über `bandKind(genres)`, sonst fehlt der Typ.
  Instrumente (`lib/song-context/instrumente.ts`) hat keine Demo – `?instrumente=klavier,gitarre,bass,schlagzeug,synth` (wie Credits)
  oder `?instrumente=nur:klavier` (wie „Piano Version“), Remix (DJ statt Band, Club, elektronisches Licht, House-Tänze, `djRemix`) mit `?remix=1`; wer auf der Bühne steht, immer über `besetzungOf(song)`, nicht über
  `bandKindOf`. MusicBrainz antwortet aus der Cloud oft minutenlang „busy“ (auch als 200 mit `error`): mit wachsenden Pausen
  wiederholen, nicht als „gibt es nicht“ merken; `genres` ist bei `/isrc/` nicht erlaubt.
  Live-Dynamik (`lib/stage/dynamik.ts`) braucht das Mikrofon – `?dynamik=breakdown|acappella|solo|schlagzeugsolo|fill` (Funkenflug
  t ≈ 41 000 von oben, a cappella auch Neonlicht t ≈ 64 000). Gehörtes, das wie geplant wirken soll, in `choreo.gehoert`
  eintragen (Director, `hoereDynamik`), nicht jede Leseseite einzeln anpassen.
  Songstruktur aus dem Klang (`lib/song-memory/struktur.ts`): `?struktur=1` zeigt einen Demo-Song ohne Lyrics, sein Aufbau
  kommt aus dem Song-Gedächtnis (Neonlicht t ≈ 56 000). Abschnitte immer über `abschnitteOf(song)` lesen, nicht über
  `song.lyrics.sections` – außer es geht um den Text selbst.
  DJ-Modus (`lib/stage/dj-modus.ts`): im Instrumental bestimmen die Szenen Kamera und Plätze, `Phrase.camera`/`cut`/`solo`
  gelten dort nicht (`szeneAt`; `data-szene` am Canvas zeigt die Szene).
- **Pose sichtbar nur im ersten Bild?** three schreibt Knochen nur, wenn sich das Mixer-Ergebnis zum letzten Bild
  ändert; `Avatar.tsx` setzt vor jedem Bild die Ruhehaltung. Bei stehender Zeit (eingefrorene Demo) hilft
  `forceMixerApply` (`lib/dance/mixer.ts`) – nicht entfernen, und neue Mixer genauso behandeln. Beim Fehlersuchen erst
  zwei Bilder nach dem Laden messen, nicht im ersten.
- **Werte für Figuren aus Effekten:** Der Director ersetzt `frameRef.current` in jedem Bild durch ein neues Objekt; die
  Effekte (`components/stage/effects/index.tsx`, `useFrame` mit −0,5) laufen davor. Was die Figuren aus Effekt-Einsätzen
  brauchen (z. B. Ausweichen vor den Funken), im Director aus den `cues` berechnen, nicht von den Effekten ins Frame schreiben.
- **Zufall in Shadern nur aus der Songzeit:** Rauschen, Korn, Funkeln u. ä. aus `positionMs` ableiten (z. B.
  `grainSeed` in `lib/stage/post.ts`), nie aus der Uhr oder `Math.random()` je Bild – sonst ändern sich eingefrorene
  Demos von Bild zu Bild und die Screenshot-Vergleiche wackeln. Prüfen: zwei Aufnahmen im Abstand von 2 s byte-gleich.
- **`useShaderArgs` nur mit festen Uniforms:** `uniforms: {}` oder ein neues Objekt im Rendern lässt den Hook bei jedem
  Rendern State setzen – React-Fehler #301 („too many re-renders“), sobald die Bühne neu rendert (z. B. Erinnerungsfoto).
  Uniforms per `useMemo` oder als Konstante auf Modulebene anlegen.
  GLSL steht in Template-Strings (`/* glsl */`): ein Backtick in einem Shader-Kommentar beendet den String – dort Namen
  ohne Backticks schreiben.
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
  Browser-Prüfung (Status 200, aber HTML) – nicht umgehen, für Hörhistorie nicht darauf bauen; Künstlerdaten kommen
  zuverlässig. Live-Tests in dieser Umgebung mit `NODE_USE_ENV_PROXY=1` starten, sonst erreicht Node neue Hosts nicht
  (`ENOTFOUND`, obwohl `curl` geht).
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
- **npm hier entfernt beim Installieren die `libc`-Zeilen aus `package-lock.json`:** den Diff ansehen und nur die eigenen
  Zeilen behalten (danach `npm ci --dry-run`).
- **Neue Seite oder Liste mit Daten vom Server:** `Laedt`, `Leer` und `Fehler` aus `components/Zustaende.tsx` nehmen (Fehler immer
  mit `erneut`), Texte über `fehlerText`/`statusText` (`lib/net/fehlertext.ts`) – sonst steht „Failed to fetch“ auf dem
  Bildschirm. „Leer“ erst zeigen, wenn wirklich eine Antwort da ist. Neue Seiten, die offline gebraucht werden, in `PAGES`
  (`public/sw.js`) eintragen. Tests: `playwright/tests/zustaende.spec.ts`.
- **Bedienseiten gestalten:** Knöpfe, Felder, Zeilen als Klassen aus `components/ui/stil.ts` (`knopf`, `wahl`, `linkKnopf`, `feld` …),
  Karten, Meldungen, Seitengerüst und Anmelde-Hinweis aus `components/ui/bausteine.tsx`, Farben (`text-spotify`, `bg-grund` …) und
  Zeiten (`duration-(--dauer-mittel)`) aus `app/globals.css`; `tests/unit/gestaltung.test.ts` prüft es. Eine Farbe über
  `knopf()` hinweg braucht das Ausrufezeichen (`text-spotify!`), sonst gewinnt je nach CSS-Reihenfolge die des Knopfs.
- **Neue API-Route:** vorher `ls app/api/<name>` – `/api/discover` gehört z. B. schon der Konzert-Entdecken-Seite. Dasselbe gilt für Cache-Schlüssel: `discover:v1:` nutzt die Genre-Suche, „Neu für dich“ hat
  darum `neu-fuer-dich:` – vor einem neuen Präfix `grep -rn "cache.set\|cache.get" lib app`.
- **Neuer Befehl an den Kiosk** (`commandSchema` in `lib/song-context/snapshot.ts`): kein Feld `id` – jeder Befehl
  bekommt beim Einreihen seine eigene `id` (Quittung), die überschreibt es still (Beispiel: `playlistId`). Gäste-Rechte in
  `lib/remote/permissions.ts` bewusst entscheiden (je Stufe des Gäste-Links, `lib/remote/stufen.ts`; ohne Eintrag ist der
  Befehl für Gäste zu) und die Listen in `tests/unit/remote-live.test.ts` nachziehen. Was Gäste ohne Grenze auslösen
  könnten (Warteschlange), im Kiosk begrenzen wie `lib/live/wuensche.ts`.
- **Spotify-Playlists (Entwicklungsmodus, seit Februar 2026):** Songs gibt `/playlists/{id}/items` (nicht mehr
  `/tracks`, Feld `item` statt `track`) nur für eigene und gemeinsame Playlists heraus, sonst 403; Spotify-eigene
  (Discover Weekly …) liefern auch ohne Songs 404 – abspielen per `context_uri` geht trotzdem. Playlist-Cover kommen
  von `mosaic.scdn.co`, Deezer-Bilder von `cdn-images.dzcdn.net` (beide in der CSP in `next.config.ts`).
  Am Künstler (`/v1/artists/{id}`) fehlen `followers` und `popularity` (laut Spotify-Änderungsliste Februar 2026 entfernt) –
  Reichweite kommt von Last.fm (`lastfmArtistListeners`).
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

