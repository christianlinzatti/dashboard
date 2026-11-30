# Sonic Stage

Lyric-Dashboard für ein 10-Zoll-Display (Raspberry Pi, Chromium im Kiosk-Modus):
zeigt den aktuellen Spotify-Song, Lyrics möglichst Wort für Wort und tanzende 3D-Avatare.

Konzept und Ausbaustufen: [`docs/KONZEPT.md`](docs/KONZEPT.md) · Architektur-Bewertung: [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md)

**Neu: Einstellungen** (`/einstellungen`, auch am Handy) – Heimatort und Umkreis für „Konzerte in deiner Nähe“.
Gilt pro Spotify-Konto auf allen Geräten und für Alexa; der Ort wird über OpenStreetMap gesucht. Ohne Einstellung gilt
`HOME_LOCATION`/`CONCERT_RADIUS_KM` (Standard Wien, 200 km). Neue Konzertquelle: **Eventim Deutschland**. Alexa kennt
Song-Hintergründe: „Erzähl mir was über den Song“, „Was ist das für ein Sample?“.

**Neu: Fernbedienung 2.0** (`/fernbedienung`) – live über Server-Sent Events statt Abfragen alle 4 s, jede Aktion
sofort sichtbar und mit echter Quittung (✓ erst, wenn Spotify bzw. der Bildschirm sie ausgeführt hat), Lautstärke- und
Positionsregler, Warteschlange mit Suche, „bis hierher springen“ und „noch mal“, Lieblingssong per Herz, Anzeige
verbundener Geräte, **Gäste-Links** mit QR-Code (ohne Spotify-Konto, 12 h gültig, eingeschränkte Rechte, auf dem
Bildschirm einblendbar, jederzeit widerrufbar) und Installation als App aufs Handy – siehe [Fernbedienung](#fernbedienung).

**Neu: Robuster Betrieb** – Kurzdiagnose mit Fehlern zuerst und Block „Betrieb“ (Server-Cache, Bridge, kaputte
Antworten), zentrale Zod-Prüfung der API-Antworten, `⚠` in Seitentitel und Tab-Symbol plus Benachrichtigungen bei
Verbindungsproblemen, Offline-Speicher per Service Worker, sichtbare automatische Neuverbindung der Pi-Bridge und
`/api/health` zum Prüfen von Upstash Redis – siehe [Betrieb und Ausfallsicherheit](#betrieb-und-ausfallsicherheit).

**Neu: Show-Dramaturgie** – Jeder Song läuft als kleine Show mit Spannungsbogen (`lib/stage/show-arc.ts`): Im Intro
ist die Bühne noch dunkel, Strophen bleiben ruhig, der Vor-Refrain baut auf, der erste Refrain ist klar, aber noch nicht
der größte Moment (noch nicht alle Lampen), die Bridge wird zum Kontrast (fast Blackout, ruhige Nahaufnahme), der letzte
Refrain ist der Höhepunkt, und im Outro klingt das Licht sichtbar ab. Jede große Bühne hat einen eigenen
**Signature-Moment**, ein- bis zweimal pro Song (`lib/stage/signature.ts`): im Stadion eine Lichtwelle durch die Ränge,
auf die die Handys antworten; in der Lagerhalle senkt sich die Traverse, fährt im Aufbau durch den Nebel hoch, und beim
Einsatz zündet eine LED-Wand auf dem Beton; am Strand frischt im Finale der Wind auf (Meer und Lichterkette), und die
Sonne sinkt im Lauf des Songs; in der Kathedrale wandert Buntglaslicht über Boden und Wand, im letzten Refrain öffnen
sich Lichtstrahlen aus der Rosette; im Weltraum driften die Sterne, und beim Drop öffnet sich ein Portal, die Tänzer
schweben kurz. **Bühnenbereiche** (`lib/stage/zones.ts`): Rückwand zum Auftritt, Bandpodest im Solo, Laufsteg im
Instrumental ohne Solo, Publikum beim Mitsingen; im Finale kommen Gitarre und Bass nach vorn. Die **Kamera** bereitet
die Momente vor: vor einem Refrain die Totale, beim Einsatz der Sänger im Spot, dann ein Schnitt aufs Publikum; während
eines Signature-Moments zeigt eine eigene, ruhige Einstellung den Effekt (Tribüne, Aufblick, Panorama). Zum Testen
z. B. `/?demo=neonlicht&buehne=lagerhalle&t=120500`.

**Neu: Bühne** – Das Band-Logo (TheAudioDB) leuchtet in Intro, Outro und Instrumentalteilen über der LED-Wand;
Avatare von Künstlern, denen du folgst, winken zum Songstart. Die LED-Wand spielt in lauten Teilen ein Muster passend
zum Genre (Tunnel, Plasma, Wellen, Equalizer; `?wand=` legt es fest), im Refrain blinkt das Schlagwort des Refrains im
Takt auf. In Instrumentalteilen läuft eine La-Ola-Welle durch das Publikum. Im letzten Refrain hält der Sänger das
Mikrofon ins Publikum – „Alle zusammen!“, die Menge schwenkt gemeinsam die Arme. Die Band spielt sichtbar: Keyboarder
greifen in die Tasten, der DJ scratcht, Felle und Becken leuchten bei Treffern, Rock-Bands haben einen Bassisten.
Unter `/einstellungen` legst du für jeden Künstler einen eigenen Avatar und ein Outfit fest und stellst eine Ruhezeit
ein: Nachts wird der Bildschirm schwarz, solange keine Musik läuft (Antippen weckt ihn für fünf Minuten).
Mit eingeschaltetem Mikrofon merkt sich das Dashboard je Song die Drops und das Tempo (**Song-Gedächtnis**): Beim
nächsten Mal zünden die Effekte punktgenau auf dem Drop – auch ohne Mikrofon. Songs ohne Lyrics (Techno, Instrumentals)
bekommen aus dem gemerkten Energieverlauf echte Abschnitte: Intro, Aufbau, Drop, Breakdown, Outro. Ist die Musik aus, zeigt der Startbildschirm
den **Rückblick auf den Abend** (Songs, Dauer, Höhepunkte, Zugabe, meistgespielter Künstler). Mit Mikrofon hört das
Dashboard das Schlagzeug heraus: Die Band spielt die echten Schläge, das Licht pulsiert auf der Bassdrum, die Snare zündet
im Refrain Flammen und die Hi-Hat lässt die Laser aufblitzen. Mit der Pi-Bridge geht der Bildschirm in der Ruhezeit
per HDMI wirklich aus (`bridge/README.md`). Der **Lyrics-Versatz** stellt sich mit Mikrofon selbst ein: kleine
Abweichungen lernt das Gerät als Lautsprecher-Verzögerung, verschobene Songversionen merkt es sich je Song; die ± in
der Steuerleiste kommen obendrauf. Die **Fernbedienung** fürs Handy (`/fernbedienung`, QR-Code über „Handy als
Fernbedienung“ in der Steuerleiste) steuert Wiedergabe, Bühne, Effekte auf Knopfdruck, Lampen, Lyrics-Versatz und
Bildschirm.

**Neu: Betrieb** – Fehler und alle 5 min eine Leistungsprobe (Bildrate, Qualitätsstufe) landen im Kiosk-Protokoll
(Debug-Panel `?debug=1` und `/debug`; höchstens 100 Einträge, nach 7 Tagen gelöscht, mit „Leeren“ sofort). Ein Watchdog in der Pi-Bridge startet den Kiosk neu, wenn das Dashboard hängt
(`bridge/README.md`). Burn-in-Schutz: Kopfzeile und Fortschritt wandern unmerklich, der Startbildschirm dunkelt nach 10 min
ab. Avatar-Dateien tragen eine Version, damit Updates trotz Jahres-Cache ankommen.

**Neu: Tempo-Startwert** – Zu jedem Song mit ISRC holt das Dashboard das Tempo von Deezer (öffentliche API, ohne Key,
180 Tage gecacht). Avatare und Licht tanzen damit vom ersten Takt an im richtigen Tempo, auch ohne Mikrofon. Mit Mikrofon
korrigiert der Startwert Oktavfehler (halbes/doppeltes Tempo).

**Neu: Song merken** – Herz in der Kopfzeile antippen speichert den Song in den Spotify-Lieblingssongs („♡ Merken“)
oder entfernt ihn wieder; per Alexa: „merk dir den Song“. Braucht die Berechtigung `user-library-modify`:
**nach dem Update einmal abmelden und neu anmelden.**

**Neu: Umschrift und Übersetzung** – Liefert Better Lyrics eine Umschrift (z. B. Japanisch → Rōmaji, Koreanisch →
lateinisch) oder eine Übersetzung, erscheint sie als zweite Zeile unter dem Liedtext. Die Umschrift wird mit eigenem
Timing mitgefüllt. Die Einstellung „automatisch“ zeigt die Umschrift bei nicht-lateinischer Schrift und Übersetzungen nur,
wenn sie deutsch sind; der Schalter „2. Zeile“ in der Steuerleiste wechselt zu Umschrift, Übersetzung (jede Sprache)
oder aus. Demo: `/?demo=hoshizora`.

**Stand: Stufe 5c** – Mehr Bilder und Trivia:
- **TheAudioDB** (ohne eigenen Key nutzbar): Bühnenbilder im 16:9-Format für die LED-Wand, Band-Logos auf der
  Infokarte, deutsche Biografie als Ersatz, wenn es keinen Wikipedia-Artikel gibt, sowie Stil, Mitgliederzahl und Herkunft.
- **Flickr** (`FLICKR_API_KEY`, optional; neue Keys gibt es nur noch für Pro-Konten – ohne Key kommen die Fotos
  von Wikimedia Commons und TheAudioDB): Konzertfotos aller Lizenzen, immer mit Fotograf und Lizenz (auch „Alle Rechte
  vorbehalten“). Das passt für ein privates Dashboard, für eine öffentliche Seite bitte wieder auf freie Lizenzen beschränken.
- **Show-Regie** (`ANTHROPIC_API_KEY` oder `OPENAI_API_KEY`, optional): Claude bzw. ein OpenAI-Modell schreibt je Song eine Regieanweisung – Bühne, Stimmung und
  je Abschnitt Energie, Schrift-Effekt, Publikum und Effekte. Ein Aufruf je Song, 30 Tage gecacht. Ohne Key läuft
  die Show mit den eingebauten Regeln; Genres und Stimmung kommen dann aus TheAudioDB und Last.fm.
- **Genius** (`GENIUS_ACCESS_TOKEN`): Song-Trivia im Fakten-Ticker (Produzenten, Songwriter, Samples).
  Songtexte liefert die Genius-API nicht.
- **Fotoauswahl:** Die Wand bekommt Querformat und Bühnenbilder und wechselt das Foto mit jedem Abschnitt. Die Karte
  bekommt Porträts. Bilder von TheAudioDB und Flickr laufen über den Next.js-Bildoptimierer (eigene Domain, kleiner
  für den Pi).

Stufe 5b – Konzerte: In den letzten 15 Sekunden eines Songs zeigt eine **Konzertkarte** die nächsten
Termine der Artists. Termine im Umkreis von Wien (`CONCERT_RADIUS_KM`, Standard 200 km) stehen zuerst. Die Karte
zeigt Countdown („in 21 Tagen“), **ausverkauft** und einen **QR-Code zum Ticket**. Dazu kommt „Zuletzt live …
– dieser Song war dabei“ aus setlist.fm. Quellen sind **oeticket** und **Eventim Deutschland** (inoffizielle Eventim-Suche, ohne Key; `OETICKET=0`
bzw. `EVENTIM_DE=0` schaltet ab; Eventim sperrt den Server, darum fragt auf dem Kiosk die **Pi-Bridge** vom Heimanschluss aus,
einzeln und mit zufälliger Pause zwischen den Anfragen, siehe [bridge/README.md](bridge/README.md)), Ticketmaster (`TICKETMASTER_API_KEY`) und Bandsintown (`BANDSINTOWN_APP_ID`; App-IDs gibt es nur noch für Künstler und Partner – ohne ID bleibt die Quelle aus). Ticket-Links kommen
bevorzugt von oeticket. Gezählt wird ein Termin nur, wenn der Künstler wirklich auftritt; Tribute-Shows und
unscharfe Suchtreffer fallen weg. Doppelte Termine werden zusammengeführt, die Daten 12 Stunden gecacht. setlist.fm braucht
`SETLISTFM_API_KEY`. Ohne Schlüssel bleibt die Karte einfach weg. Orte ohne Koordinaten werden über
OpenStreetMap (Nominatim, höchstens 1 Anfrage/s, 1 Jahr gecacht) verortet; `CONCERT_GEOCODING=0` schaltet das ab.

Stufe 5a – Persönliches: **zuletzt gehört** (Last.fm, sonst Spotify) auf dem Startbildschirm,
**Lieblingssong** (Spotify), **auf Last.fm geliebt**, **„37× gehört“**, **★ bei Künstlern, denen du folgst**
(Kopfzeile und Namensschilder). Last.fm braucht `LASTFM_API_KEY` und `LASTFM_USER`.

Stufe 4 – Band-Infos & Fotos: MusicBrainz → Wikidata → Wikipedia (de, sonst en) und frei
lizenzierte Fotos von Wikimedia Commons (mit Urheber und Lizenz). **Infokarte** in Intro, Outro, Instrumentalteilen
und langen Pausen (bei Feature-Songs abwechselnd), **Fakten-Ticker** in Strophen, **Band-Foto als Duoton auf der
LED-Wand**. Abfragen gedrosselt (MusicBrainz 1/s) und 7 Tage gecacht.

Stufe 3 – Govee & Alexa:
- **Pi-Bridge** (`bridge/`, Anleitung in `bridge/README.md`): steuert die Govee-Lampen per LAN-API im Takt
  des LightDirectors (Rollen puls/akzent/grund), WebSocket nur lokal und nur für das eigene Dashboard.
- **Alexa-Skill** (`alexa/README.md`): „Welcher Song läuft?“, „Wer singt?“, Lampen/Strobo/Qualität per Sprache;
  jede Anfrage wird nach Amazons Vorgaben geprüft.
- **Serverseitiger Song-Kontext:** Das Dashboard meldet seinen Stand an `/api/song-context` und holt dabei
  Befehle ab (z. B. von Alexa).

M8 – Bühne & Licht (Ausbaustufe 2): Podest, Traverse, LED-Rückwand (Farbverlauf,
Equalizer aus den Mikro-Frequenzbändern, Gegenlicht), Moving Heads mit Lichtkegeln, Laser-Fächer, Bodennebel,
Bloom und Strobe bei Drops. Der **LightDirector** (`lib/stage/lights.ts`) wählt die Szene je Abschnitt,
bewegt die Scheinwerfer im Beat-Raster und wechselt Farben auf Taktanfang; er liefert auch ein
geräteunabhängiges Lichtsignal für die Govee-Lampen (Stufe 3). Qualitätsstufen niedrig/mittel/hoch
(Pi 4 / Pi 5 / Mini-PC), „Auto“ passt sich der Bildrate an; Qualität und Strobe in der Steuerleiste.

M6 – Wort-für-Wort-Lyrics und wechselnde Darstellungen:
- Provider (gegen echte Schnittstellen geprüft, Nov. 2026): **Better Lyrics** (`lyrics-api.boidu.dev`,
  Apple-Music-TTML mit Wort- und Silben-Timing, echten Songabschnitten und Sängern bei Duetten; ohne
  `BETTER_LYRICS_API_KEY` nur Songs aus dem Cache des Dienstes), **NetEase** (Wort-Sync, YRC), **LRCLIB**,
  **Musixmatch Desktop** (Zeilen-Sync; liefert aus Rechenzentren Lockvogel-Treffer, die verworfen werden),
  **Spotify Color-Lyrics** (nur mit `SPOTIFY_SP_DC` + TOTP-Secret, nicht ohne Zugangsdaten testbar).
  Jeder Treffer wird gegen Titel, Artist, Version und Dauer geprüft.
- **LyricsDirector** wählt pro Abschnitt: Karaoke, Wort-Pop, Stapel, Schreibmaschine, Duett (Feature-Songs);
  Refrains abwechselnd auffällig, schnelle Parts als Wort-Pop, Background-Vocals in Klammern kleiner/kursiv.
  Erzwingen per `?lyrics=<modus>`.

M5 – Mikrofon-Analyse (nur lokal im Browser): Tempo per Autokorrelation mit
Einrasten pro Song, Beat-Tracking mit Phasenregelung, Tanz am gemessenen Beat-Raster, Energie (automatische
Pegelanpassung), Frequenzbänder, Stimmaktivität für die LED-Gesichter, Drop-Erkennung (zwei Takte
Höhepunkt-Tanz), Licht pulsiert im Takt. Mikro-Schalter in der Steuerleiste, roter Punkt = Mikro aktiv.

M4 – Tanz-Regie: Choreografie-Plan pro Song (Phrasen von 8/16 Takten, Energie je
Abschnitt, Refrains synchron, Strophen mit Varianten und Kanon, Wiederholungssperre, Genre-Vorlieben),
Formationen, Kamerafahrten, aktiver Sänger tritt ins Spotlight, Namensschilder bei Feature-Songs.

M3 – Lyrics: Provider-Kette (LRCLIB + eigene Korrekturen in `data/lyrics/`),
LRC/Enhanced-LRC-Parser, Wort-Schätzung bei Zeilen-Sync, automatische Strophen-/Refrain-Erkennung, Cache
(Upstash Redis oder Speicher), täglicher Live-Check der Provider.
Davor: M2 Spotify-Anmeldung, aktueller Song, Cover-Farben, Steuerleiste · M1 Projektgerüst, Song-Kontext,
Demo-Modus, 3D-Bühne, CI/E2E/Security. Weitere (inoffizielle) Wort-für-Wort-Provider folgen in Meilenstein 6.

## Schnellstart

```bash
npm ci
npm run dev
```

Dann im Browser öffnen:

| URL | Inhalt |
|---|---|
| `/` | Live-Betrieb mit Spotify (beim ersten Mal: „Mit Spotify anmelden“) |
| `/?demo=neonlicht` | Feature-Song, Wort-Sync, zwei Sänger (läuft in Echtzeit) |
| `/?demo=abendrot` | Ein Artist, Zeilen-Sync |
| `/?demo=instrumental` | Song ohne Lyrics |
| `…&t=46000` | Songzeit einfrieren (ms) – für reproduzierbare Screenshots |
| `…&debug=1` | Debug-Panel mit dem kompletten Song-Kontext: scrollbar, Anhalten, Kopieren, als Datei, neuer Tab, Vollbild; „An Server“ / „Live“ schickt ihn an den Server |
| `/debug` | Zuletzt gesendeten Song-Kontext auf einem anderen Gerät ansehen (gleiches Spotify-Konto, eine Stunde gespeichert), mit Kurzdiagnose, KI-Regie (komplette Frage und Antwort) und Kiosk-Protokoll |
| `…&lyrics=stapel` | Darstellung erzwingen (`karaoke`, `wortpop`, `stapel`, `schreibmaschine`, `duett`) |
| `…&qualitaet=hoch` | Qualitätsstufe der Bühne erzwingen (`niedrig`, `mittel`, `hoch`) |
| `…&buehne=weltraum` | Bühne erzwingen (`club`, `festival`, `synthwave`, `jazz`, `weltraum`) |
| `…&effekt=neon` | Schrift-Effekt der Lyrics erzwingen (`gluehen`, `neon`, `feuer`, `welle`, `echo`, `glitch`) |
| `…&mic=1` | Mikrofon-Analyse auch in der Demo (sonst nur im Live-Betrieb) |

Die Demo-Songs haben frei erfundene Texte.

## Skripte

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm run build` | Produktiv-Build; komprimiert vorher die Avatare (`/avatars` → `/public/avatars`) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Unit-Tests (Vitest); mit `npx vitest run --coverage` inkl. Abdeckung und Mindestwerten |
| `npm run format` / `npm run format:check` | Prettier formatieren / prüfen |
| `npm run e2e` | Playwright-Tests inkl. Screenshot-Vergleich (vorher `npm run build`) |
| `npm run e2e:update` | Referenz-Screenshots neu erzeugen |
| `npm run test:live` | echte Lyrics-Provider prüfen (Netzwerk) |
| `npm run mixamo` | heruntergeladene Mixamo-Tänze (`mixamo/*.fbx`), Mesh2Motion-Tänze (`mesh2motion/*.glb`), CMU-Aufnahmen (`cmu/*.bvh`) und Bandai-Namco-Tänze (`bandai/*.bvh`) für die Avatare umwandeln – siehe [docs/MIXAMO.md](docs/MIXAMO.md) |
| `npm run mesh2motion` | Tanz-Animationen von Mesh2Motion (CC0) nach `mesh2motion/` laden |
| `npm run cmu` | Tanz-Aufnahmen aus der CMU-Motion-Capture-Datenbank (BVH) nach `cmu/` laden |
| `npm run bandai` | Tanzaufnahmen aus dem Bandai Namco Research Motiondataset (CC BY-NC 4.0) nach `bandai/` laden und zerlegen |

## Architektur in Kürze

- **Song-Kontext** (`lib/song-context/`): der eine Ort mit allen Informationen zum aktuellen Song.
  Quellen (Spotify, Lyrics, Mikrofon, Wikipedia …) schreiben hinein, Anzeige- und Steuerungsmodule
  lesen nur daraus. Schema (zod), Store (Zustand), Ereignisse, Ableitungen, Demo-Fixtures.
- **Avatare** (`lib/avatars/`): Katalog aus `avatars/manifest.json`, Casting (ein Avatar pro Artist,
  genre-passend, deterministisch). Geladen werden nur die Avatare der aktuellen Besetzung.
- **Tanz** (`lib/dance/`): `planChoreography()` plant den ganzen Song deterministisch (Seed = Track),
  `layersAt()/positionsAt()/cameraAt()` werten den Plan zur Songzeit aus – gleiche Songzeit, gleiche Pose.
- **Audio** (`lib/audio/`): Spektrum-Features, Tempo-Schätzung, Beat-Tracker, Energie/Drops, Tempo-Einrasten
  (alles reine Funktionen, mit synthetischen Signalen getestet); `mic.ts` verbindet Web Audio damit.
- **Lyrics** (`lib/lyrics/`): Provider-Interface, parallele Abfrage mit Timeout und Circuit-Breaker,
  Ranking (eigene > Wort-Sync > Zeilen-Sync > Text), Parser, Abschnitts-Erkennung, Cache. Route `/api/lyrics`.
- **Oberfläche** (`components/`): HUD, Lyrics (Karaoke-Fill), 3D-Bühne (React Three Fiber), Debug-Panel.

## Qualitätssicherung (GitHub Actions)

| Workflow | Inhalt |
|---|---|
| `ci.yml` | Prettier, Lint, Typecheck, Unit-Tests mit Mindest-Abdeckung, Build (mit Cache) |
| `e2e.yml` | Playwright in Chromium, je Auflösung (1280×800, 1024×600, 1920×1200) auf bis zu vier Rechner verteilt (Shards, 8 Jobs, ~8 min), dazu ein Gesamtergebnis „E2E gesamt“, im offiziellen Playwright-Container, Screenshot-Vergleich gegen `playwright/screenshots/`, Bericht als Artefakt |
| `update-screenshots.yml` | manuell: Referenz-Screenshots im Container neu erzeugen, auf den Branch committen und danach E2E starten |
| `workflows-lint.yml` | `actionlint` prüft die Workflows bei Änderungen |
| `codeql.yml` | CodeQL-Sicherheitsanalyse |
| `security.yml` | `npm audit`, Gitleaks-Secret-Scan, Dependency Review |
| `provider-check.yml` | täglich: echte Lyrics-Provider prüfen, bei Ausfall Issue anlegen |
| `dependabot.yml` | wöchentliche Updates für npm und Actions |

Alle Actions sind auf Commit-SHAs gepinnt. Die `@playwright/test`-Version muss zum Container-Image
in `e2e.yml` passen und wird deshalb gemeinsam von Hand aktualisiert.

## Hosting auf Vercel

1. In Vercel **Add New → Project** und dieses GitHub-Repository importieren (Framework: Next.js, Standard-Einstellungen).
2. `main` wird zu Production, jeder Branch/PR bekommt eine Preview-URL.
3. Umgebungsvariablen setzen (Settings → Environment Variables), siehe `.env.example`.

Das Framework ist zusätzlich in `vercel.json` festgelegt. Wurde das Vercel-Projekt angelegt, bevor die App im
Repository lag, steht das Preset dort auf „Other“: Vercel liefert dann nur `public/` aus, und die Startseite
sowie alle `/api`-Routen antworten mit 404 (`NOT_FOUND`), obwohl das Deployment „Ready“ meldet.

## Fernbedienung

`/fernbedienung` am Handy (QR-Code: Steuerleiste → „Handy als Fernbedienung“):

- **Live:** Der Stand des Bildschirms kommt per Server-Sent Events (`/api/remote/stream`) in etwa einer Sekunde an.
  WebSockets gibt es auf Vercel-Funktionen nicht; der Strom endet nach 50 s und verbindet sich selbst neu. Klappt er
  nicht (z. B. hinter einem Proxy), fragt die Seite alle 4 s ab – oben steht „● live“ bzw. „○ alle 4 s“. Solange eine
  Fernbedienung offen ist, holt der Kiosk Befehle alle 1,5 s ab.
- **Feedback:** Jede Aktion erscheint sofort als Meldung. Wiedergabe, Lautstärke, Springen und Warteschlange gehen mit
  Konto direkt an Spotify (Ergebnis sofort). Alles andere läuft über den Bildschirm: Er schickt für jeden Befehl eine
  Quittung zurück, erst dann steht „✓“ da – oder der Fehler (z. B. „Kein aktives Spotify-Gerät“). Kommt nach 15 s
  keine Quittung, sagt die Seite, dass der Bildschirm nicht reagiert hat.
- **Regler:** Lautstärke (des Spotify-Geräts) und Position im Song.
- **Warteschlange** (mit Konto): die nächsten 10 Titel mit „⏭ hierher“ (springt so oft weiter), zuletzt gelaufene mit
  „↻ noch mal“ und eine Suche zum Anhängen. Entfernen und Umsortieren erlaubt die Spotify-API Apps nicht.
- **Lieblingssong:** Herz neben dem Titel – der Bildschirm speichert ihn und zeigt das Herz ebenfalls.
- **Mehrere Geräte:** Beliebig viele Handys mit demselben Spotify-Konto steuern gemeinsam; oben steht, wie viele
  Fernbedienungen offen sind (davon Gäste).
- **Gäste:** „Gäste einladen“ erzeugt einen Link mit QR-Code (oder zeigt ihn zwei Minuten groß auf dem Bildschirm).
  Gäste brauchen kein Spotify-Konto: Sie steuern Wiedergabe, Lautstärke, Position, Effekte, Foto und Zugabe; ihre
  Befehle führt der Bildschirm mit seinem Konto aus. Bühne, Licht, Lyrics, Bildschirm, Lieblingssongs und die
  Warteschlange bleiben dem Konto vorbehalten, Persönliches (Likes, Konzerte, Abend) sehen Gäste nicht. Der Link ist
  verschlüsselt und signiert (`SESSION_SECRET`), gilt 12 Stunden und lässt sich mit „Alle Gäste-Links ungültig
  machen“ sofort widerrufen. Nach dem ersten Öffnen verschwindet er aus der Adresszeile und bleibt nur auf dem Handy.
- **Als App:** Die Fernbedienung hat ein eigenes Manifest (`/fernbedienung.webmanifest`, Hochformat) – auf Android
  „Fernbedienung installieren“, auf dem iPhone „Teilen → Zum Home-Bildschirm“. Auch für Gäste: Der Link bleibt in der
  App gespeichert.

## Betrieb und Ausfallsicherheit

Externe Dienste fallen immer mal teilweise aus. Das Dashboard bleibt dann bedienbar und zeigt, was fehlt:

- **Kurzdiagnose zuerst** (`?debug=1`, `/debug`): oben eine Zusammenfassung („2 Fehler · 1 Warnung“), darunter Fehler
  und Warnungen vor allem anderen. Neu ist der Block **Betrieb**: Netz, Server, Server-Cache (Redis erreichbar, Laufzeit;
  Produktion ohne Redis = Fehler), Pi-Bridge mit Countdown bis zum nächsten Versuch und jede Quelle, die zuletzt
  scheiterte oder eine **ungültige Antwort** lieferte. Unter Lyrics, Infos, Regie und Konzerten steht klein, wie lange
  der Server-Cache das Ergebnis hält bzw. wann er neu fragt (Teilergebnisse z. B. nach 2 h).
- **Antworten werden geprüft** (`lib/net/validated.ts`, Schemas in `lib/net/responses.ts`): Was der Browser von
  `/api/now-playing`, `/api/lyrics`, `/api/info`, `/api/show`, `/api/personal` und `/api/tempo` bekommt, läuft durch
  ein Zod-Schema; auf dem Server ebenso die Antworten von Spotify-Bibliothek und „zuletzt gehört“ (die übrigen Quellen
  prüfen schon in ihren Providern). Eine kaputte oder unvollständige Antwort wird als „ungültige Antwort – Feld: …“
  gemeldet und wie ein vorübergehender Fehler behandelt (neuer Versuch), statt die Bühne zu stören.
- **Seitentitel und Tab-Symbol**: `▶ Titel – Künstler · Sonic Stage`; bei Problemen `⚠ Server nicht erreichbar · …`
  und ein roter (Fehler) bzw. gelber (Warnung) Punkt am Symbol – sichtbar auch im Hintergrund-Tab. Auf dem
  Bildschirm erscheint oben ein Hinweis mit dem nächsten Versuch. **Benachrichtigungen** lassen sich unter
  `/einstellungen` erlauben: Hält ein Problem länger als 30 s an, während das Dashboard im Hintergrund läuft, meldet
  sich das Gerät einmal – und noch einmal, wenn die Verbindung wieder da ist.
- **Offline-Speicher (Service Worker, `public/sw.js`)**: Startseite, Einstellungen und Fernbedienung kommen ohne Netz
  aus der zuletzt geladenen Fassung (sonst eine kleine Offline-Seite, die von selbst neu lädt), Programmteile aus dem
  Cache. Die zuletzt geladenen Songdaten (Lyrics, Infos, Regie, Tempo, Persönliches, zuletzt gehört, Einstellungen,
  Song-Gedächtnis; höchstens 80 Antworten) springen ein, wenn das Netz nicht in 8 s antwortet oder ein Dienst mit 5xx
  ausfällt. Spotify-Wiedergabe, Anmeldung und Steuerung gehen immer ans Netz; beim Abmelden werden die gespeicherten
  Songdaten gelöscht. Nur im fertigen Build und über https bzw. localhost; `?sw=aus` meldet ihn ab und leert den
  Speicher. Dazu ein Web-App-Manifest: Das Dashboard lässt sich als App installieren (Vollbild).
- **Pi-Bridge**: verbindet sich nach Abbrüchen selbst neu (2 s, 5 s, 10 s, 30 s, dann jede Minute, leicht gestreut) –
  sofort, sobald das Netz zurückkommt oder die Seite wieder sichtbar wird. War sie verbunden und ist länger als 8 s
  weg, zeigt der Bildschirm „Lampen-Bridge getrennt · neuer Versuch in … s“ mit „Jetzt verbinden“.

## Cache (Upstash Redis) – in Produktion Pflicht

Lyrics, Band-Infos, Einstellungen, Song-Gedächtnis, Kiosk-Protokoll und der Dashboard-Stand für Alexa liegen
serverseitig in **Upstash Redis**. Ohne Redis leben sie nur im Arbeitsspeicher einzelner, kurzlebiger
Server-Instanzen (Vercel startet viele davon): Einstellungen „vergessen“ sich, Alexa findet das Dashboard nicht, jeder
Song fragt alle Quellen neu. Lokal beim Entwickeln reicht der Arbeitsspeicher.

1. Vercel → Projekt → **Storage** → **Create** → **Upstash for Redis** (kostenloser Tarif) → mit dem Projekt verbinden.
2. Vercel setzt `KV_REST_API_URL`/`KV_REST_API_TOKEN` (bzw. `UPSTASH_REDIS_REST_URL`/`_TOKEN`) automatisch.
3. Neu deployen. Fertig, am Code ist nichts anzupassen.
4. **Prüfen:** `https://<deine-domain>/api/health` muss `"cache": { "backend": "redis", "ok": true }` zeigen
   (mit Laufzeit des PING). Ohne Redis steht dort `"backend": "speicher"` und eine Warnung; das Debug-Panel
   (`?debug=1`) und `/debug` zeigen das in der Kurzdiagnose als Fehler ganz oben. Ist Redis eingerichtet, aber nicht
   erreichbar, antwortet `/api/health` mit 503 – der Server arbeitet dann ohne Cache weiter (jeder Redis-Befehl hat
   höchstens 1,5 s), nur langsamer.

| Daten | Haltedauer |
|---|---|
| Lyrics (gefunden / nicht gefunden) | 180 Tage / 3 Tage |
| Band-Infos und Fotos (gefunden / nicht gefunden) | 30 Tage / 3 Tage |
| Konzerttermine (alle Quellen / eine Quelle ausgefallen) / letzte Setlist | 12 Stunden / 30 Minuten / 3 Tage |
| Dashboard-Stand für Alexa (persönlich) | 2 Stunden |
| Befehle (z. B. von Alexa) | 5 Minuten |

Alle Werte stehen in `lib/cache-policy.ts`.
- Fehlschläge (Drosselung, Timeouts) werden nie gecacht.
- Einträge ab 1 KB werden komprimiert gespeichert: Lyrics mit Wort-Timings ~30 KB → ~8 KB.
- Das Dashboard meldet seinen Stand beim Abspielen alle 15 s, sonst jede Minute (Song-/Abschnittswechsel sofort).
  So bleibt es auch im Dauerbetrieb deutlich unter dem kostenlosen Kontingent von 500 000 Befehlen/Monat.

## Spotify einrichten

1. Im [Spotify-Developer-Dashboard](https://developer.spotify.com/dashboard) die App öffnen → **Settings**.
2. Unter **Redirect URIs** eintragen (exakt, ohne Schrägstrich am Ende):
   - `https://<dein-projekt>.vercel.app/api/auth/callback` (Production)
   - `http://127.0.0.1:3000/api/auth/callback` (lokal; Spotify akzeptiert kein `localhost`)
3. In Vercel setzen:
   - `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` (aus der App)
   - `SESSION_SECRET` – zufällig, mind. 32 Zeichen, z. B. `openssl rand -base64 48`
   - `ALLOWED_SPOTIFY_USERS` – deine Spotify-User-ID (schützt das Dashboard vor fremden Konten)
   - optional `SPOTIFY_REDIRECT_URI`, falls Preview-URLs auf die Production-Callback-URL zeigen sollen.
     Die Adresse muss zu einer Domain **dieses** Vercel-Projekts gehören, und das Dashboard muss über genau
     diese Domain geöffnet werden – sonst landet die Anmeldung auf einer anderen Seite oder scheitert am
     Sicherheits-Cookie. Im Zweifel leer lassen: dann gilt die Domain, über die du das Dashboard öffnest.
4. Dashboard öffnen → **Mit Spotify anmelden**. Die Anmeldung bleibt ein Jahr gültig (Refresh-Token im verschlüsselten Cookie).

Hinweis: Seit Februar 2026 schränkt Spotify Apps im Entwicklungsmodus ein. Pflicht für das Dashboard ist nur
„aktuell gespielter Song“. Lehnt Spotify die Player-Steuerung ab (403), zeigt die Steuerleiste das an – alles andere läuft weiter.

## Raspberry Pi (Kiosk)

Chromium im Kiosk-Modus, z. B. per Autostart (labwc/Wayfire) oder systemd-User-Service:

```bash
chromium --kiosk --noerrdialogs --disable-infobars \
  --ignore-gpu-blocklist --enable-gpu-rasterization \
  --autoplay-policy=no-user-gesture-required \
  https://<dein-projekt>.vercel.app
```

- **Mikrofon:** USB-Mikrofon anschließen, beim ersten Start die Freigabe erlauben (wird für die Domain
  gespeichert). Danach startet die Analyse automatisch. Audio wird nur lokal im Browser ausgewertet.
- `--autoplay-policy=no-user-gesture-required` sorgt dafür, dass die Audio-Analyse ohne Antippen startet.
- **Schriften für Japanisch/Chinesisch/Koreanisch** (Liedtexte mit Umschrift), sonst erscheinen Kästchen:

  ```bash
  sudo apt install fonts-noto-cjk
  ```
