# Architektur-Bewertung „Sonic Stage“

Stand: 2026-12-25 (Grundfassung nach Stufe 5, Tabellen seither nachgeführt). Ergänzt `docs/KONZEPT.md` (v4) um die
technische Bewertung; die letzte Neubewertung des ganzen Projekts steht dort in Abschnitt 12.6. Abschnitt 1 zeigt den Kern; die vollständige Liste der Quellen und Routen steht im Konzept, Abschnitt 4.

## 1. Ist-Architektur

```
Browser (Dashboard, Next.js App Router, React 19)
├─ Quellen (schreiben in den Song-Kontext)
│  ├─ useSpotifySync      /api/now-playing → songFromTrack() → setSong / setPlayback (Uhr-Abgleich)
│  ├─ useLyricsLoader     /api/lyrics → mergeSong({ lyrics }) (mit Neuversuchen)
│  ├─ useMicAnalysis      Web Audio → Beat/Tempo/Energie/Drops → setLive
│  ├─ useInfoLoader / useUserLoader / useConcertLoader   Infos, Persönliches, Konzerte → mergeSong
│  └─ Cover-Palette       extractPalette() → mergeSong({ album.palette })
├─ SONG-KONTEXT           lib/song-context (zod-Schema, Zustand-Store, Ereignisse, derive())
└─ Verbraucher (lesen nur)
   ├─ HUD, Steuerleiste, Debug-Panel
   ├─ LyricsLayer        ← LyricsDirector (Modus je Abschnitt)
   └─ Stage (R3F)        ← DanceDirector (Choreografie-Plan) + LightDirector (Lichtszenen)

Server (Vercel Route Handlers)
├─ /api/auth/*           OAuth + PKCE, Session AES-256-GCM im httpOnly-Cookie, Single-Flight-Refresh
├─ /api/now-playing      Spotify „currently playing“ (zod, tolerant gegenüber entfernten Feldern)
├─ /api/player/[action]  Steuerung (403 im Entwicklungsmodus verständlich gemeldet)
├─ /api/lyrics           Provider-Kette → Cache (Upstash/Speicher), eigene Korrekturen ohne Cache
├─ /api/info, /api/personal, /api/recent, /api/concerts   Anreicherung, je Quelle gecacht
├─ /api/song-context     Schnappschuss für Alexa, Befehlskanal
└─ /api/alexa            Alexa-Skill (Signaturprüfung)

Pi (lokal): bridge/ – WebSocket vom Browser, Govee per LAN/UDP
```

**Leitprinzip:** Fachlogik liegt in reinen, deterministischen Funktionen (`lib/`): Choreografie, Licht,
Abschnitte, Lyrics-Modi, Tempo, Parser. React/Three.js setzen nur um. Dadurch sind Screenshots
reproduzierbar (gleiche Songzeit → gleiche Pose, gleiches Licht) und die Logik ist mit Unit-Tests abgedeckt.

## 2. Bewertung

### Stärken

| Bereich | Bewertung |
|---|---|
| Song-Kontext als einzige Quelle der Wahrheit | trägt: alle Module lesen aus einem Ort, Ereignisse statt nachgebauter Bedingungen, Debug-Panel zeigt alles |
| Deterministische Regie (Tanz, Licht, Lyrics) | sehr gut testbar, Demo-Modus mit eingefrorener Zeit, keine Zufallsabhängigkeit zur Laufzeit |
| Frame-Updates ohne React-Rerender | Songzeit, Wort-Füllung, Licht laufen über Refs/`subscribe` – wichtig für den Pi |
| Provider-Kette | parallel, Timeout, Circuit-Breaker, Treffer-Prüfung gegen Lockvogel-Antworten, Ranking |
| Sicherheit | Tokens nie im Browser, verschlüsseltes Cookie, CSP, Konto-Allowlist, Secret-Scan, CodeQL, gepinnte Actions |
| Qualitätsstufen | eine Codebasis für Pi 4 bis Mini-PC, automatische Anpassung |

### Gefundene Schwächen und Status

| # | Schwäche | Risiko | Status |
|---|---|---|---|
| 1 | Gleichzeitige Token-Erneuerung: Spotify rotiert bei PKCE das Refresh-Token, zwei parallele Erneuerungen machen die Anmeldung ungültig | hoch (Dashboard „fliegt raus“) | **behoben:** Single-Flight je Refresh-Token, Ergebnis 60 s wiederverwendbar |
| 2 | Ein Ladefehler eines Avatars oder fehlendes WebGL bringt die ganze Seite zum Absturz | hoch (Kiosk zeigt Fehlerseite) | **behoben:** Fehlergrenzen je Avatar und für die Szene, 2D-Ersatzhintergrund, Neuaufbau nach Verlust des Grafikkontexts |
| 3 | Lyrics bleiben nach einem Netzwerkfehler für den ganzen Song weg; „alle Provider im Timeout“ wurde als „keine Lyrics“ angezeigt | mittel | **behoben:** Neuversuche nach 10/30/90 s, vorübergehende Fehlschläge werden erkannt |
| 4 | Lyrics-Cache ignoriert Änderungen der Provider-Konfiguration („nicht gefunden“ bleibt 24 h, auch wenn sp_dc neu gesetzt wird) | niedrig | **behoben:** Provider-Konfiguration im Cache-Schlüssel |
| 5 | LED-Gesichter bleiben nach dem Abschalten des Mikros in der letzten Stellung | niedrig | **behoben** |
| 6 | Server-Schicht kaum getestet (0–34 %) | mittel | **behoben:** Tests für Token-Erneuerung, Routen-Rahmen, Lyrics-Service, Einstellungen |
| 7 | `Stage.tsx` bündelte Szene, Regie, Avatare, Bereitschafts-Signal | Wartbarkeit | **behoben:** aufgeteilt in `Stage`, `Director`, `Avatar`, `ReadySignal`, `types` |
| 8 | Keine einheitliche Formatierung | Wartbarkeit | **behoben:** Prettier + Prüfung in der CI |
| 9 | Song-Kontext wird im Browser zusammengesetzt; ein serverseitiger Stand fehlte | mittel – Alexa braucht einen serverseitigen Stand | **behoben (Stufe 3):** Schnappschuss über `/api/song-context`, Befehle in der Antwort. Die Zusammensetzung bleibt bewusst im Browser (beat-genaue Daten entstehen dort) |
| 10 | Circuit-Breaker und Speicher-Cache leben pro Serverless-Instanz | niedrig | **offen:** mit Upstash ist der Lyrics-Cache geteilt; der Breaker dient nur dem Schutz vor Dauerfehlern |
| 11 | Konto-Allowlist ist optional | niedrig (Spotify-Entwicklungsmodus begrenzt ohnehin die Nutzer) | **behoben:** ohne `ALLOWED_SPOTIFY_USERS` nimmt die Produktion keine neue Anmeldung an; auf der Live-Seite gesetzt |
| 12 | Leistung auf echter Pi-Hardware nicht gemessen | mittel | **offen:** erst mit Gerät messbar; „Auto“ regelt herunter |
| 13 | Kein Watchdog, keine Fehlermeldungen vom Kiosk | mittel (Bildschirm bleibt bei Hängern stehen, Fehler unbemerkt) | **behoben:** Watchdog in der Pi-Bridge, Kiosk-Protokoll mit Leistungsproben |
| 18 | Avatar-Adressen ohne Version bei einem Jahr „immutable“-Cache | mittel (Avatar-Updates kämen ein Jahr nicht an) | **behoben:** Prüfsumme als Version in der Adresse |
| 14 | Lyrics-Cache-Schlüssel enthält die Provider-Liste | niedrig (jede Provider-Änderung lädt alle Songs einmal neu) | **behoben:** Treffer unabhängig von der Provider-Liste; „nicht gefunden“ und Treffer ohne Wort-Sync werden nach einer Änderung einmal neu geprüft; alte Einträge werden übernommen |
| 15 | `LyricsLayer.tsx` über 300 Zeilen | Wartbarkeit | **behoben:** Modi in `components/lyrics/modes/`, Gemeinsames in `shared.tsx` (Umbau pixelgleich geprüft) |
| 16 | Sporadischer Testfehler (Chiffrat enthielt zufällig „u1“) | niedrig | **behoben:** langer, eindeutiger Klartext im Test |
| 17 | TTML: Silben, Duett-Typen, `lrc:`-Namensraum, lose Satzzeichen | mittel (falsche Füllung, fehlende Sänger) | **behoben:** Parser gegen echte Antworten geprüft |
| 19 | Abfragen aus dem Browser ohne Frist: eine nie beantwortete Anfrage hielt die Abfrageschleife für immer an | hoch (Bildschirm bleibt beim alten Song) | **behoben:** `holen()` (`lib/net/holen.ts`), per Test für alle Browser-Teile erzwungen |
| 20 | Kiosk lud neue Fassungen nie von selbst | mittel (monatelang alter Stand, nachgeladene Programmteile fehlen) | **behoben:** `lib/live/neue-version.ts` lädt in der nächsten langen Pause neu, fehlt die Bühne, sofort (`components/live/nachladbar.tsx`) |
| 21 | Abfrage alle 4 s auch ohne Musik | mittel (drei Viertel des Vercel-Kontingents je Bildschirm) | **behoben:** nach 10 min alle 10 s, nach 2 h alle 20 s |
| 22 | Kaputtes JSON der KI (Status 200) endete als 500 ohne Merken | mittel (Kosten, Fehler) | **behoben:** als „ungültig“ eine Stunde gemerkt |
| 23 | 53 Importkreise um `lib/stage/lights.ts` und `lib/dance/evaluate.ts`, fünf Dateien über 1100 Zeilen | Wartbarkeit | behoben (Stufe 21, beides per Test gesichert) |
| 24 | Git-Verlauf 8,8 GB, fast nur Referenzbilder | niedrig (nur volle Klone) | **Wachstum gestoppt;** alter Verlauf: Entscheidung des Nutzers (Stufe 21) |

### Sicherheitsprüfung der neuen Schnittstellen (2026-11-20)

Geprüft: `/api/remote`, `/api/commands`, `/api/song-memory`, `/api/prefs` (Avatare, Ruhezeit), `/api/show/trace`,
`/api/debug-context`, `/api/log` (inkl. Löschen) und die Pi-Bridge-Nachricht `display`.

| Punkt | Ergebnis |
|---|---|
| Anmeldung | jeder Handler prüft die Sitzung; Daten liegen je Spotify-Konto (`…:${uid}`) |
| Eingaben | zod mit festen Grenzen (Befehle als Aufzählung, Versatz ±2 s, Drops ≤ 64, Energieverlauf ≤ 720 Werte, Avatare ≤ 100, Debug-Kontext ≤ 900 kB) |
| Fremde Seiten (CSRF) | Sitzungs-Cookie `SameSite=Lax`: schreibende Anfragen von fremden Seiten kommen ohne Anmeldung an; `*.vercel.app` steht auf der Public-Suffix-Liste |
| Ausgabe | nur über React (kein `dangerouslySetInnerHTML`), CSP unverändert |
| Missbrauch | Befehlswarteschlange höchstens 20 Einträge, 5 min gültig; schneller Abruf nur solange die Fernbedienung sich meldet |
| Bridge | nur `127.0.0.1`, nur erlaubte Herkunft, Nachrichten ≤ 4 kB; Bildschirmbefehle stehen in der lokalen `config.json`, nicht in der Nachricht |
| Abhängigkeiten | `npm audit --omit=dev`: 0 bekannte Schwachstellen |
| Lyrics-Provider | Spotify Color-Lyrics mit Circuit-Breaker: bei Ablehnung/Drosselung 15 min Pause, Status unter `/debug` (`/api/lyrics-status`) |
| Spotify Canvas | optionales Loop-Video, Geräte-Einstellung „Canvas“: *Leinwand* (auf der LED-Wand von Club, Festival, Stadion – hochkant mittig, abgedunkelt als Füllung dahinter, statt Wandfoto und Logo; `components/stage/CanvasWall.tsx`) oder *Vollbild* (statt der 3D-Bühne). Gleiches Web-Player-Token wie die Lyrics (`lib/spotify/web-token.ts`), eigener Protobuf-Abruf, selber Circuit-Breaker; `/api/canvas` nennt das Canvas, `/api/canvas/video` liefert die Datei über die eigene Domain (Content-Security-Policy, WebGL-Textur; nur angemeldet, nur die Datei, die Spotify für den Track nennt, nur von Spotifys Medien-Servern). Vorschau `?canvas=<url>`, auf der Wand mit `&canvasort=buehne` |

Ergebnis: kein Handlungsbedarf.

## 3. Qualitätssicherung

| | Meilenstein 8 | Stufe 5 | Stufe 21 |
|---|---|---|---|
| Unit-Tests | 143 | 263 | 1907 |
| Abdeckung (Anweisungen / Verzweigungen / Funktionen / Zeilen) | 91 / 82 / 88 / 93 % | 91 / 82 / 88 / 94 % | 93 / 87 / 92 / 95 % |
| Mindest-Abdeckung in der CI | 88 / 78 / 85 / 90 % | unverändert | unverändert |
| E2E-Tests (je Auflösung) | 39 | 54 (+ 18 Leistungsbudgets bei 1280×800) | 249 (einschließlich Leistungsbudgets) |
| E2E-Laufzeit | drei parallele Jobs | ~3–4 min gesamt | neun parallele Jobs, vorher 15–22 min (langsamster Teil), seit Stufe 21 ohne den Figurenbau |
| Live-Checks echter Dienste (täglich) | Lyrics | + Info-Quellen, Konzerte, Better Lyrics | unverändert |

**Workflows:**

| Workflow | Änderung |
|---|---|
| `ci.yml` | + Prettier-Prüfung, Abdeckung mit Schwellwerten, Abdeckung als Job-Zusammenfassung und Artefakt, Next.js-Build-Cache |
| `e2e.yml` | Matrix je Auflösung, in Shards (3 + 4 + 6 Jobs), Gesamtergebnis „E2E gesamt“, Build-Cache, manuell startbar; „Screenshots aktualisieren“ verteilt genauso und committet in einem Schritt die Bilder, die den Vergleich nicht mehr bestehen |
| `update-screenshots.yml` | startet danach automatisch den E2E-Lauf (Bot-Commits lösen sonst keine Workflows aus) |
| `workflows-lint.yml` | neu: `actionlint` prüft alle Workflows bei Änderungen |

**Leistungswächter** (`playwright/tests/render-budget.spec.ts`, nur 1280×800): Die Bühne meldet am Canvas die höchsten
Zeichenaufrufe und Dreiecke seit dem Laden (`data-drawcalls`, `data-triangles`). Der Test lädt jedes Bühnen-Thema in
Qualität „niedrig“ und „mittel“ und vergleicht mit `render-budget.json` (gemessen + 25 % Zeichenaufrufe, + 50 %
Dreiecke). Wer die Bühne bewusst aufwendiger macht, misst neu und hebt das Budget im selben Commit an.

Befunde der ersten Messung: In „mittel“ kosten Club, Festival und Stadion etwa das Dreifache von „niedrig“
(270–300 Zeichenaufrufe, bis ~800 000 Dreiecke) – die Kamera-Bildschirme zeichnen die Szene ein zweites Mal. Die
Kathedrale braucht schon in „niedrig“ ~140 Zeichenaufrufe (viele Einzelteile) – Kandidat für Instancing.

**Referenz-Screenshots** sind maßgeblich aus dem CI-Container (`mcr.microsoft.com/playwright:v1.63.0-noble`).
Lokal können einzelne Bilder (vor allem 1024×600 mit Bloom) leicht abweichen; neue Referenzen immer über den
Workflow „Screenshots aktualisieren“ erzeugen.

## 4. Empfehlungen

Die priorisierten nächsten Ausbaustufen stehen im Konzept (`docs/KONZEPT.md`, Abschnitte 12 und 13). Kurzfassung:

1. **Betrieb auf dem Gerät (Stufe 6):** Leistung messen, Watchdog, Fehler-Telemetrie, Service-Worker-Cache,
   Setup-Skript für den Pi. Das ist die größte Lücke: Auf echter Hardware wurde noch nichts gemessen.
2. **Kleine Verbesserungen ohne Gerät:** Lyrics-Cache-Schlüssel (#14), BPM-Startwert, Geocoding für Konzerte,
   Song liken per Touch.
3. **Production:** Upstash verbinden, `ALLOWED_SPOTIFY_USERS` setzen, Branch-Schutz für `main` in GitHub einschalten.

## 5. Show-Architektur (Konzert-Erlebnis, Stand 2026-11-16)

Für das Konzert-Erlebnis wurde die Bühne in vier Schichten gegliedert. Jede Schicht kennt nur die darüber.

```
1 FAKTEN        Song-Kontext: Titel, Künstler, Lyrics, Abschnitte, Tempo, Mikrofon-Analyse
                + Genres/Stimmung aus offenen Quellen (TheAudioDB, Last.fm, sonst ListenBrainz) lib/show/tags.ts
2 REGIE         Regeln (Genre → Bühne, Abschnitt → Energie …)                      lib/stage/themes.ts u. a.
                + Tagesform (anderer Zufall je Tag, nur live)                      song.variant
                + Gedächtnis des Abends (vorige Bühne, letzte Tänze; nur Speicher) lib/stage/setlist.ts
                + Regieanweisung der KI („Brief“, optional)                        lib/show/brief.ts, director.ts
3 PLÄNE         reine Funktionen von (Song, Regie, Songzeit) – deterministisch
                Choreografie: Tanz, Moment, Formation, Kamera, Drehbühne           lib/dance/plan.ts
                Höhepunkte: Countdown, Blackout, Zeitlupe, Kameraflug im Finale    lib/stage/climax.ts
                Band nach Genre: DJ, Gitarre + Schlagzeug, Keyboard                lib/stage/band.ts
                Effekt-Einsätze: Pyro, Flammen, CO₂, Konfetti, Schaum …            lib/stage/effects.ts
                Publikums-Regie: Hände, Springen, Handys, Armbänder                lib/stage/crowd.ts
                Licht: Moving Heads, Laser, Wand, Lampen-Signal                    lib/stage/lights.ts
                Lyrics: Darstellung und Schrift-Effekt je Abschnitt                lib/lyrics/director.ts
4 DARSTELLER    setzen nur um, ohne eigene Entscheidungen                          components/stage, components/lyrics
                Avatare, Kamera, Partikel (Vertex-Shader), Publikum (ein Draw-Call), Licht, DOM-Lyrics
```

**Regeln für neue Features**

- **Entscheidungen fallen in Schicht 2 und 3, nie im Darsteller.** Ein neuer Effekt ist: ein Eintrag in
  `effectKinds`, eine Regel in `planEffects`, ein Emitter in `effects/emitters.ts` (Partikel) oder `Effects3D.tsx` (3D-Körper). Gleiche Songzeit ergibt das gleiche
  Bild, deshalb bleiben Screenshots reproduzierbar und die Regeln per Unit-Test prüfbar.
- **Die KI gibt nur die Richtung vor, nie den Takt.** Der Brief wählt Bühne, Stimmung und je Abschnittsart
  Energie, Schrift-Effekt, Publikumsverhalten, Wunsch-Effekte und Choreografie-Moment. Wann genau etwas zündet, bestimmen die Pläne
  aus Abschnitten und Beat-Raster. Der Brief ist ein zod-Schema aus Aufzählungen: die KI kann nichts verlangen,
  was die Bühne nicht kann, und eine unbrauchbare Antwort wird verworfen.
- **Anbieter austauschbar.** Claude (`lib/show/director.ts`) und OpenAI (`director-openai.ts`) bekommen dieselbe
  Anweisung, dieselbe Songbeschreibung und dasselbe Schema; gewählt wird per Umgebung (`showAi()`), Claude zuerst.
  Ein weiterer Anbieter braucht nur eine Funktion `(SongFacts) → DirectorResult`.
- **Momente statt Nebeneinander.** Jede Phrase hat einen Moment: *synchron* (alle denselben Tanz; Refrain-Einsatz),
  *kanon* (derselbe Tanz als Welle von links nach rechts, je Platz ein Schlag), *solo* (Lead im Spot, Crew hält
  still, Kamera nah) oder *frei*. Die Regeln wählen nach Abschnitt (`momentFor`), die KI kann je Abschnitt einen
  Moment vorgeben; spätere Phrasen eines Abschnitts variieren, damit nichts erstarrt.
- **Höhepunkte werden inszeniert.** `planClimaxes` markiert Refrain-Einsätze; der erste und das Finale (letzter
  Refrain) bekommen einen Takt vorher Blackout mit Countdown 4-3-2-1 (DOM-Ebene über der Bühne, unabhängig von der
  Kamera), beim Einsatz zünden alle Effekte der Bühne, Blitz (nur mit Strobe-Erlaubnis) und ein Lauflicht über die
  Govee-Lampen (`signal.chase`, je Lampe nach Reihenfolge in `config.json`). Im Finale läuft der Tanz zwei Takte in
  Zeitlupe (`danceTime`: erst langsamer, dann aufholen – danach wieder im Takt), die Kamera fliegt von hinter dem
  Publikum auf die Bühne.
- **Band nach Genre.** `planBand` stellt hinter die Tänzer auf ein Podest: DJ am Pult (Techno/House/EDM), Gitarrist
  und Schlagzeuger (Rock/Metal/Punk) oder Keyboarder (Jazz/Soul/Klassik/Ballade). Musiker sind zusätzliche Avatare,
  die nicht tanzen (passende Typen bevorzugt, Look der Crew), und spielen ihre Animation im Songtakt; Instrumente
  sind einfache Formen mit Leuchtakzenten (`components/stage/Band.tsx`). Bei einem Remix laut Titel (`djRemix`,
  `lib/song-context/remix.ts`) steht der DJ allein da, egal was Genre, Songtyp und Credits sagen; `themeFor` wählt eine
  Bühne für DJs (sonst den Club, ohne Tour-Look), `lichtStilOf` das elektronische Licht, `wallPattern` den Tunnel,
  und die Tänze richten sich nach `REMIX_GENRES`. Nicht auf Qualitätsstufe „niedrig“.
- **Auftritt und Abgang.** In den ersten drei Takten kommt die Crew nacheinander von der Seite (Gehen, Blick in
  Gehrichtung, am Platz zum Publikum drehen; Lead zuletzt), in den letzten zwei Takten winken alle und verbeugen
  sich (Vorbeugen des Oberkörpers im Avatar, Winkel aus `bowAngleAt`). Gehen und Winken sind Mixamo-Clips, die nicht
  getanzt, aber für die Bühne mitgeladen werden (`STAGE_CLIPS`).
- **Publikum nach Stil.** Rock → Moshpit vor der Bühnenmitte im Refrain (Rempeln und Springen im Shader), Ballade
  oder ruhiger Song → Feuerzeuge statt Handys (warm, flackernd). Die KI kann beides als Publikumsanweisung geben.
- **Kamera wie ein Konzertmitschnitt.** Bei hoher Energie harte Schnitte statt Fahrten; wie lange eine
  Einstellung steht, folgt der Energie (`cutBarsFor` in `lib/dance/schnitt.ts`: kein Schnitt, 8, 4 oder 2 Takte). Im
  Wechsel laufen die Hauptkamera, `Phrase.cut` und als dritte ein Winkel aus der Menge (`Phrase.third`: „handy“,
  „rand“; `crowdShots`, eigene Zufallsfolge), dazu leichte Handkamera; neue Einstellung „ueberkopf“
  aus dem Publikum über die Köpfe. Kreisfahrt, Zoom und Drehbühne bleiben ungeschnitten.
- **Lippensynchron.** `lib/dance/lipsync.ts` teilt jedes Wort an den Vokalen in Silben (oder nimmt die Silben mit
  eigenem Timing, bei Umschrift deren Wörter) und gibt jeder Silbe eine Mundform (offen, rund). Jede Zeile gehört
  ihrem Sänger (Feature-Songs), im Refrain singt die Crew leiser mit. Hintergrundstimmen (`line.background`, aus TTML
  `x-bg`) singen alle anderen (`BACKING_OPEN`) – oder nur der Sänger, den der Span nennt (`background.agent`,
  `BACKING_OWN`); das leise Refrain-Mitsingen pausiert so lange, und wer auch die Hauptzeile singt, singt das Echo
  nur zwischen ihren Silben. Comic-Gesichter bekommen einen Mund am Kopf
  (das gemalte Lächeln weicht), LED- und Visier-Gesichter bewegen ihre Balken. Mit Mikrofon moduliert die gemessene
  Gesangslautstärke die Öffnung; ohne Lyrics öffnet die Stimme allein.
- **Figuren mit Persönlichkeit.** Jede Figur hat eine feste Haltung und ein Temperament (`postureOf` in
  `lib/dance/life.ts`). Kurze Reaktionen (`lib/dance/reactions.ts`): Die Crew jubelt zum Refrain-Einsatz und bei
  Höhepunkten, leicht versetzt, und wendet sich beim Vorrefrain dem Sänger zu. Beim Wechsel in eine gemeinsame Bewegung
  beginnt der Lead, die Gruppe folgt ein, zwei Schläge später (`followBeats`). Beim Clipwechsel verlagert die Figur
  das Gewicht (`weightShiftAt`). Die Füße bleiben beim Aufsetzen stehen (`components/stage/feet.ts`). Gitarre,
  Bass und Mikrofon halten die Hände wirklich fest (`components/stage/griff.ts`): Arm mit echten Längen gelöst, Hand
  und Finger um den Griff; das Instrument hängt an der Brust, das Mikrofon ist beim Singen am Mund. Die Crew trägt
  Kostüme nach Genre (`lookStyle`), Künstler und Band behalten über alle Songs denselben Look.
- **Bewegungsebenen über dem Clip.** Der Clip ist nur die Grundlage; darüber legt `Avatar.tsx` unabhängige Ebenen,
  alle rein aus Songzeit, Phrase und Platz berechnet (reproduzierbar, in `tests/unit/movement-layers.test.ts` geprüft):
  Groove mit persönlichem Tanzstil (`lib/dance/style.ts`: lässig hinkt nach und wiegt mehr, präzise sitzt auf dem
  Schlag, verspielt nimmt Offbeats mit, energiegeladen federt tiefer) und Spannungsbogen über den Song (`showArcAt`);
  Arm-Akzente aus einer kleinen Grammatik (`lib/dance/accents.ts`: Motiv × Muster × Seite je Phrase, Lead zuerst,
  Crew antwortet versetzt bzw. gespiegelt; mit Mikrofon zündet die echte Snare); je Figur ein, zwei feste
  Markenzeichen (`lib/dance/markenzeichen.ts`: Drehung mit Fingerzeig, Salut, Haare wischen, Kusshand), eines je Song
  einmal im freien Tanz, mit eigenem Zufall neben dem Planer; Blicke und Reaktionen untereinander
  (`lib/dance/blicke.ts`: Luftholen und Mikrofon zum Einsatz, Zunicken, Blick zum Schlagzeuger beim Fill, Zuwenden zum
  Solisten; die Ziele stehen in `Frame.blick`); Innehalten im Blackout vor dem Drop
  (`breakHoldAt`, die Tanzzeit friert ein); Klatsch-Aufforderung des Leads vor dem letzten Refrain, das Publikum steigt
  zwei Schläge später ein (`clapInviteAt`); in nahen Einstellungen schaut die Fokusfigur zur Kamera (`Frame.camPos`).
- **Breaks aus der Audioanalyse.** Der `BreakDetector` (`lib/audio/dynamics.ts`) meldet, wenn die Energie mitten im
  lauten Teil wegbricht (`Live.pauseStartMs`), und nach der Rückkehr Beginn und Länge (Ereignis `pause` → Song-Gedächtnis,
  `trustedPauses` → `Choreography.knownPauses`). `pauseAt` (`lib/dance/pauses.ts`) macht daraus `Frame.pause`: bekannte
  Breaks frieren punktgenau ein, gehörte ab der Erkennung (`LIVE_DETECT_MS`, sonst spränge die Pose zurück). Tanzzeit,
  Groove, Akzente und Publikum halten an; das Licht wird dunkel bis auf den Spot auf dem Lead (`withPause`,
  `spotInPause` in `lib/stage/lights.ts`, auch für externe Lampen über den `lightBus`).
- **Duett-Dialog.** `duetPlan` (`lib/dance/duet.ts`) liest aus den Lyrics, wo sich bei Feature-Songs zwei Sänger Zeile um
  Zeile abwechseln. Der Director setzt daraus `Frame.duet` (Avatar-IDs): im Dialog stehen beide links und rechts vom
  Lead-Platz (`duetPositions`), drehen sich zueinander (`duetTurn` auf `headings`) und schauen sich an; beim Sängerwechsel
  greift die freie Hand des Bisherigen zum Nächsten (`handOver` in `figur/gesten.ts`).
  Unisono: Zeilen eines Gruppen-Agenten (TTML `type="group"`, z. B. v1000 → `lyrics.together`) oder zwei Sänger, deren
  Zeilen sich zu mindestens der Hälfte überlappen, ergeben `unisons`; dort stehen beide Schulter an Schulter
  (`duetPlacement`), singen nach vorn (`facingEachOther`) und beide Münder singen die Zeile (`lipsyncTracks`).
- **Gesten zwischen Figuren.** `highFiveAt` (`lib/dance/gestures.ts`) legt zum Ende jedes Refrains eine Reihe fest
  (Mitmacher und Plätze zum Treffer-Zeitpunkt, damit sie beim Hinlaufen nicht wechselt); der Director blendet die
  Plätze dorthin (`highFivePositions`) und gibt je Figur die Nachbarn als `Frame.highFive` weiter. `reachToward`
  (`Avatar.tsx`) streckt den Arm auf der Seite des Nachbarn bis zur Mitte – dasselbe zum Zeigen auf den Sänger.
  Das Finale (`finaleAt`) holt am letzten Refrainende das Paar aus `finalePair` in die Mitte (`finalePositions`) und
  dreht es in die Pose (`finaleHeading`); das Paar fehlt dann in der Abklatsch-Reihe. `finalePose` (`figur/gesten.ts`) setzt
  die Arme nach `Frame.finale`: Faust hoch auf der Außenseite oder beide Hände um den Partner. Zum Abgang bildet
  `curtainCallAt` eine Reihe aller Tänzer (Plätze zum Beginn des Abgangs); `Frame.curtain` nennt je Figur die Nachbarn,
  deren Hände sie zur Verbeugung auf Hüfthöhe fasst (`reachToward`). Mit Band (`band`: Podestplätze im Raum der Drehbühne)
  stellt `curtainCallAt` sie an die Enden der Reihe; `Frame.bandRow`/`bandWalk` treiben im Band-Zweig von `Avatar.tsx`
  Ablegen, Weg (`bandMove`, `bandLayers`) und Verbeugung, `GuitarStand` (`Band.tsx`) zeigt das abgelegte Instrument.
  Zu weit weg: Verbeugung am Platz (`bowAngleAt`). Zur Zugabe (`staging.encore`) liefert `bandReturnAt` den Rückweg
  von der Bühnenseite (`Frame.bandReturn`, `bandReturnLayers` im Avatar). `pickUpHands` (Director) lässt die
  Crew-Nachbarn die Band schon auf dem Weg fassen – je Nachbar eigene Stärke (`HighFive.each`, `holdOf`). Hintergrundstimmen: `backingWindows` (`lib/dance/lipsync.ts`) legt
  je Figur die Zeitfenster fest, `backingAt` liefert die Rampe für Mikro an den Mund bzw. Hand ans Ohr; `backingPositions` (Director) rückt Sänger
  dabei zur Hauptstimme, `backingTurn` dreht sie halb zu ihr, `answerTurn` die
  Hauptstimme zum Einsatz kurz zurück.
- **Schlagzeug mit Stöcken.** `drumSticks` (`lib/stage/musiker/schlagzeug.ts`) plant je Hand Ziel und Ausholhöhe aus dem
  Raster (Ride, Snare, Crash, Fill), `tomHits` das Aufleuchten der Tom-Felle; `KIT` hält die Maße des Kits für Band.tsx und die Stöcke gemeinsam. `playDrums`
  (`Avatar.tsx`) führt die Hand in natürlicher Armlänge Richtung Ziel und legt den Stock von der Hand bis zur Spitze –
  die Spitze sitzt beim Schlag auf dem Fell, auch wenn der Arm das Ziel knapp verfehlt.
  Bassdrum-Fuß: `kickPedal` liefert den Pedalweg (0 Ruhe, 1 Schlägel am Fell) aus demselben Raster wie
  `drumHits` – kurz vor dem Schlag beschleunigt durchgetreten, danach zurückgefedert; mit Mikrofon nur der
  Rückschwung ab dem gehörten Schlag. Band.tsx neigt den Schlägel (`PEDAL`, `pedalAngle`), `tapKick` den rechten Fuß.
  Hi-Hat-Fuß: `hihatPedal` (1 offen, 0 getreten) tritt auf 2 und 4, mit Mikrofon nach gehörter offener/geschlossener
  Hi-Hat; Band.tsx neigt das Pedal (`HAT_PEDAL`) und senkt das obere Becken, `tapHat` bewegt den linken Fuß.
  Abschiedsgruß: `bandSaluteAt` (gestures.ts) hebt die Gitarre (`raiseGuitar`) und kreuzt die Stöcke (`playDrums`, `cross`).
  Letzter Schlag: `curtainRaiseAt` hebt die gefassten Hände der Reihe (`rowHandY`/`rowHandReach` in Avatar.tsx).
  Besen: `brushesFor` schaltet `drumSticks` auf Wischen (links Kreis über der Snare, `brushAngle`) und Avatar.tsx auf
  Besenköpfe; Band.tsx zeichnet die Spur hinter dem Besen. Publikum: `crewClapAt` (reactions.ts) → `Frame.crewClap` →
  `crowdAt`, Mitsingen der Hintergrundstimme: `crowdBackingAt` (lipsync.ts) → `Frame.crowdBacking` → `uSing`; Jubel
  zum letzten Schlag: `CHEER` über `curtainRaiseAt`. Konfetti zum letzten Schlag: Einsatz mit `lastBeat`, den `effectsThrough` im Abgang durchlässt.
  Mit Mikrofon nimmt `drumSticks` die gehörten Schläge (`HeardDrums`: links Snare, Crash und Tom 1, rechts Hi-Hat und
  Tom 2 – Toms je nach gerader/ungerader Sechzehntel, `heardStroke`): Spitze auf dem Fell
  bei der Erkennung, danach wartet die Hand ausgeholt (`heardLift`); sind die Schläge älter als zwei Takte, gilt
  wieder das Raster.
- **Bühne wie bei einem echten Konzert.** Lichtkegel mit Dunst, der durch den Kegel zieht (3D-Rauschen im
  Shader), Staub im Licht, leuchtenden Linsen und Lichtflecken auf dem Boden; Blinder auf der Traverse
  (`LightFrame.blinders`) blitzen beim Einsatz eines Höhepunkts warm ins Publikum und in die Kamera (ohne
  Strobe-Erlaubnis nur einmal). Live-Bildschirme an der LED-Wand zeigen, was eine zweite Kamera filmt
  (`lib/stage/screens.ts`: Nahaufnahme des Sängers, Crew, Publikum von der Bühne, Totale; Schnitt alle zwei Takte;
  ab Qualität „mittel“, Render-Target). Das Publikum trägt unterschiedliche Kleidung, Haare und Kappen, die
  vorderen Reihen fängt das Bühnenlicht; es klatscht über dem Kopf im Takt (`clap`, auch als KI-Anweisung
  „klatschen“), auf dem Festival wehen Fahnen. Monitorboxen an der Bühnenkante, Schaumkanonen auf Stativen.
- **Viele Figuren aus wenigen Modellen.** `lookFor` (lib/avatars/looks.ts) gibt jedem Auftritt Zubehör und Statur:
  Basecap, Mütze, Cowboyhut, Zylinder, Fischerhut, Kopfhörer, Sonnenbrille (nur Comic-Gesichter), Größe 94–106 %.
  Künstler tragen immer denselben Look, die Crew wechselt je Song, die Band bleibt. `components/stage/Accessories.ts`
  misst die Kopfform in der Grundhaltung (Vertices über dem Hals) und hängt die Teile an Kopf- bzw. Handknochen;
  Sänger halten ein Handmikrofon in der rechten Hand.
- **Andere Figuren aus Formen.** `scripts/avatars/build-characters.mjs` baut neue Avatare mit eigener Silhouette:
  bisher 29 Figuren in Gruppen (`scripts/avatars/figuren/*.mjs`): Bühne (Bär, Retro-Bot, Astronautin, Alien, Punk,
  Diva), Genres (Cowboy, Skelett, Katze, Ritter, Pinguin, Rapperin), Stile (Dirndl, Lederhose, Rock'n'Roll, Disco-King,
  Mariachi), Saison (Weihnachtsmann, Rentier, Schneemann, Kürbiskopf, Vampir), Fantasie (Dino, Einhorn, Fuchs,
  Hai-Kostüm, Zauberer, Pirat, Ninja) und 10 Chibis (Mika, Fuchsi, Hana, Momo, Rin, Sora, Tora, Kai, Leo, Pixel). Chibis
  ändern die Proportionen am Skelett (`spec.proportions`: Beine, Arme, Rumpf kürzer, Hüfte sinkt mit – die Tänze
  bleiben stimmig, Bind-Matrizen werden neu berechnet) und bekommen große Anime-Augen mit Glanzlichtern,
  Wangenröte, Pony und Tierohren/Kapuzen (`scripts/avatars/chibi.mjs`). Die GLBs entstehen beim Build (`prebuild`) unter `avatars/generated/` (nicht im
  Repo, byte-gleich, Version aus den Quellen im Manifest). Skelett, Gesichtsknochen und alle 32 Tanz-Clips
  stammen von einem vorhandenen Modell; der Körper entsteht aus abgerundeten Formen (Superellipsoide, Röhren
  zwischen Gelenken), die weich an die Knochen gebunden sind (Ellbogen, Knie, Rumpf, Rock folgt den Beinen).
  Gesichtsknochen (Augen, Lächeln, LED-Balken) werden samt Animationsspuren auf die neue Kopfform verschoben, so
  singen und blinzeln die Figuren wie die anderen. Materialnamen mit „stage suit“, „armor“, „luminous trim“ nehmen
  Outfit- und Künstlerfarben an. Vorschaubilder: `scripts/avatars/render-previews.mjs`; Bühnenprobe mit
  `?avatare=disco-baer,retro-bot,glitzer-diva`. Die Besetzung bevorzugt sie nach Genre (Punk, Disco/Soul,
  Space/Ambient/Synth, Party/Kinder, Techno, Country, Metal/Goth, Epic/Mittelalter, K-Pop, Klassik, Hip-Hop).
  Figuren mit eigener Kopfbedeckung oder auffälligem Kopf (`OWN_HEADWEAR` in lib/avatars/looks.ts) bekommen keinen
  zusätzlichen Hut. Gesicht prüfen: `render-previews.mjs --kopf <id>`.
  Saison-Besetzung (`withSeasonalCrew`): Weihnachts- und Halloween-Songs tanzen das ganze Jahr mit ihrer Crew; im
  Advent und in den zwei Wochen vor Halloween kommt bei etwa zwei von drei Songs ein Crew-Mitglied als
  Background-Tänzer dazu (deterministisch aus Song und Tag, Künstler behalten ihren Avatar).
  Einstellungen (pro Konto): **Avatar-Stil** „gemischt“ oder „nur Chibis“ (`applyAvatarStyle`: jede Figur wird ein
  Chibi, passend zum Genre zuerst, Künstler stabil) und der **Avatar-Baukasten** je Künstler – Figur, Outfit,
  Kopfbedeckung (auch „ohne“), Kostüm (`garderobe.ts`), Sonnenbrille, Kopfhörer, Größe, Leuchtfarbe (`look`/`trim` am Platz des Künstlers,
  `applyLookOverride` legt den Wunsch über den gewürfelten Look). Demo: `?stil=chibi`.
- **Ein Abend mit Spannungsbogen.** `eveningPhase` (lib/show/evening.ts) gibt jedem Song eine Phase aus der Setlist:
  Auftakt, Steigerung, Höhepunkt (dritter energiegeladener Song in Folge: Feuerwerk und volles Konfetti schon beim
  ersten großen Einsatz), Durchatmen (ruhiger Song nach wilden: Feuerzeuge) und Zugabe (nach einem ausgespielten
  Höhepunkt oder Lieblingssong; nie zweimal hintereinander). Die Setlist merkt sich dazu Stimmung, Like, Phase und
  ob ein Song bis kurz vor Schluss lief – aufgezeichnet von `useEveningTracker` im Dashboard, unabhängig von der 3D-Bühne (die nur Thema und Tänze ergänzt). Beim Songwechsel startet derselbe Tracker den Übergang (`transitionStore`), `SongTransition` zeigt den Umbau (Licht aus, Nebel,
  suchende Lichtkegel, nächster Song mit Motto) bzw. Zugabe-Rufe mit Handylichtern und blendet aus, sobald die neue
  Bühne steht. Folgt ein Song ohne lange Pause auf einen ausgespielten, gibt es keinen Umbau, sondern einen Anschluss
  (`lib/show/anschluss.ts`: fließend, runter, hoch – aus Stimmung und Tempo); die Bühne liest ihn aus dem
  `transitionStore` (`anschlussOf`) als `Choreography.anschluss` – Licht im Einlauf, Menge im Intro, kein Aufbau bei
  fließendem Anschluss. Das Motto (`mottoFor`: KI-Regie, sonst aus Stimmung und Titel) läuft zum Songstart ein und steht im
  Schnappschuss für Alexa („Wie heißt das Motto?“). Erzwingbar für Demos: `?uebergang=umbau|zugabe`.
- **Wetter.** `weatherFor` (lib/stage/weather.ts): auf Freiluftbühnen Schnee bei Winter-/Weihnachtssongs und im
  Dezember/Januar ab und zu, Regen bei Songs über Regen/Sturm/Tränen und gelegentlich bei ruhigen Songs; nie unter
  Dach, am Strand kein Schnee. Deterministisch aus Song, Bühne und Datum (Demos: festes Datum), erzwingbar mit
  `?wetter=regen|schnee|aus`, mit Stärke `regen-leicht`, `schnee-mittel`. Live gilt statt Zufall das echte Wetter am
  Heimatort: `useWetterLoader` fragt einmal je Song Open-Meteo (`lib/weather/open-meteo.ts`, 20 Minuten gemerkt) direkt
  aus dem Browser und legt `song.wetter` ab. Songs über Regen oder Schnee gehen vor. Regen als Striche, Schnee als treibende Flocken, beides im Shader aus der Songzeit.
- **Ein Abend, nicht lauter Einzelsongs.** `setlistStore` merkt sich Bühne und Tänze der gespielten Songs. Der
  nächste Song meidet die Bühne des vorigen (verwandte statt gleiche: Club → Synthwave/Weltraum/Festival, Jazz
  bleibt Jazz) und wählt Tänze der letzten zwei Songs seltener. Nur im Speicher: Neuladen beginnt einen neuen
  Abend, Demos und Screenshots bleiben reproduzierbar.
- **Alles ist optional.** Ohne KI-Schlüssel läuft die Show mit Regeln und Tagesform; ohne Tags wechselt
  die Bühne je Song und Tag; ohne Lyrics werden Abschnitte aus der Dauer geschätzt.
- **Nichts stellt mitten im Song um.** Regie-Daten, die später als 25 s nach Songbeginn eintreffen, werden nicht
  mehr angewendet. Sie liegen dann im Cache für das nächste Abspielen.
- **Kosten sind gedeckelt.** Ein KI-Aufruf je Song und Modell, 30 Tage gecacht; Ablehnungen 3 Tage; Störungen
  gar nicht (nächster Song versucht es neu). Die Abwechslung von Tag zu Tag kommt aus der Tagesform, nicht aus
  neuen KI-Aufrufen.
- **Leistung skaliert über die Qualitätsstufe:** Partikelanteil, Publikumsgröße, Moving Heads, Bloom.

**Server**

```
/api/show   Session → Tags (TheAudioDB, Last.fm, sonst ListenBrainz; Cache 30 d) → KI-Brief (Claude oder OpenAI, strukturierte Ausgabe;
            liest Aufbau und Textauszug aus dem Lyrics-Cache; Cache 30 d) → { genres, mood, brief, source }
            Mitschrift je Song und Modell (komplette Frage, rohe Antwort, Dauer, Token, Fehler) im selben Cache
/api/show/trace   Session → { ai, trace } für Debug-Panel und /debug
```

**Nächste Ausbaustufen** stehen im Konzept, Abschnitt 13 (Stufen 10–14).


## 6. Infos, Fotos und Konzerte: Quellen, Cache, Ausfälle (Stand 2026-11-24)

Alle externen Quellen sind optional – fällt eine aus, zeigt die Bühne, was die anderen liefern. Was gerade fehlt,
steht in `/debug` (Kurzdiagnose „Infos & Fotos“ und „Konzerte“, Abschnitt „Konzerttermine“) und im Kiosk-Protokoll.

**Künstler-Infos und Fotos** (`lib/info/service.ts`, Cache-Schlüssel `info:v3:<name>|<spotify-id>`)

| Schritt | Quelle | liefert | bei Ausfall |
| --- | --- | --- | --- |
| 1 | MusicBrainz über den Spotify-Link (`/ws/2/url`), sonst Namenssuche (≥ 90 Punkte) | MBID, Wikidata-ID, Commons-Datei, Gründung/Geburt | Künstler übersprungen, nicht gecacht, nächster Song versucht es neu |
| 2 | Wikidata → Wikipedia (de, sonst en) | Kurztext, Artikel-Link | optional; Text dann von TheAudioDB |
| 3 | Wikimedia Commons | Foto mit Urheber und Lizenz (nur freie Lizenzen) | optional |
| 4 | TheAudioDB (Test-Key oder `THEAUDIODB_API_KEY`) | Bühnenbilder, Porträt, Logo, deutsche Biografie | optional |
| 5 | Flickr (`FLICKR_API_KEY`) | freie Konzertfotos | optional |

Cache: alles da 30 Tage; eine Quelle ausgefallen 2 Stunden (`infoPartial`); nichts gefunden 3 Tage; alles
ausgefallen gar nicht. Wikimedia und MusicBrainz drosseln Rechenzentrums-Adressen – `INFO_CONTACT` (E-Mail im
User-Agent) hilft; die Kurzdiagnose schlägt es vor, sobald eine 429 auftaucht.

**Fotos zeigen** (`lib/info/display.ts`, `lib/info/photos.ts`): LED-Wand mit Fotos aller Artists des Songs (Lead
zuerst, je Quelle abwechselnd, höchstens 8, kein Hochformat), Wechsel je Songabschnitt, Bildnachweis unten rechts;
Infokarte wechselt bei jedem Auftritt zum nächsten Foto. Größen: Wandfoto 640 px auf Bildschirmen bis 1366 px (außer
„hoch“), sonst 1280; Wikimedia-Bilder in deren Standardgrößen (250 … 1920), fremde Hosts ohne CORS über `/_next/image`.

**Konzerte** (`lib/concerts/`, Cache-Schlüssel `concerts:v2:<name>`)

| Quelle | Schlüssel | Hinweis |
| --- | --- | --- |
| oeticket (Eventim AT) | keiner (`OETICKET=0` schaltet ab) | inoffizielle Such-API, alle Seiten (ohne `top`, sonst immer Seite 1), höchstens 8; sperrt manche Server-Adressen (403) |
| eventim.de | keiner (`EVENTIM_DE=0`) | wie oeticket |
| Ticketmaster | `TICKETMASTER_API_KEY` (kostenlos) | bis 200 Treffer, alle Märkte |
| Bandsintown | `BANDSINTOWN_APP_ID` | IDs nur für Künstler/Partner |
| setlist.fm | `SETLISTFM_API_KEY` | „Zuletzt live“, Cache 3 Tage |

Zusammenführen: gleicher Tag + gleiche Stadt = ein Konzert; Ticket-Link von der bevorzugten Quelle (oeticket vor
eventim.de vor Ticketmaster); abgesagt bei einer Quelle = weg; je Künstler höchstens 5, Umkreis zuerst. Orte ohne
Koordinaten über Nominatim (1 Anfrage/s, Cache 1 Jahr). Cache: vollständig 12 Stunden, eine Quelle ausgefallen
30 Minuten (der Fehler wird mitgespeichert und bleibt so in `/debug` sichtbar).

**oeticket/eventim.de über die Pi-Bridge:** Eventim sperrt den Server (403). Ist die Bridge verbunden, lädt der Kiosk in
zwei Schritten (`lib/concerts/load.ts`): erst `GET /api/concerts?…&ohne=oeticket,eventim` (übrige Quellen, eigener
Cache-Eintrag `concerts:v2:<name>:ohne-…`), dann fragt er die Bridge per WebSocket (`{type:"concerts"}`, Format in
`lib/concerts/shared/protocol.ts`) und schickt deren Listen mit `POST /api/concerts` zum Zusammenführen. Die Bridge
(`bridge/concerts.ts`) nutzt dieselbe Eventim-Suche (`lib/concerts/shared/eventim.ts`, ohne `@/`-Pfade, damit Node sie
ohne Bundler lädt), stellt alle Anfragen nacheinander mit 1 s plus zufällig bis 1,5 s Pause, nennt sich ehrlich
(`SonicStage-PiBridge/1.0`) und cacht selbst (12 h / 30 min). Der Server prüft die Listen (nur die zwei Shops, Datum,
Längen, höchstens 300 Termine, Ticket-Links nur https zu oeticket.com/eventim.de) und speichert sie nicht in seinem
Cache. Antwortet die Bridge nicht (alte Version oder abgeschaltet), fragt der Server wie bisher selbst. `/debug`
markiert Bridge-Quellen mit „(Pi)“.

**Im Browser gemerkt** (localStorage, überlebt Neustarts des Kiosks): Rückblick des Abends (`ss_abend`), Konzert-
Erinnerungen im Umkreis von gefolgten/gemochten Künstlern (`ss_konzert_erinnerung`, bis zum Termin, Startbildschirm
zeigt die nächsten 120 Tage), Erinnerungsfotos des Abends (`ss_fotos_abend`, für die Galerie; Fotos und Galerien
liegen 24 h auf dem Server).

**Deutsche Übersetzung der Lyrics** (`lib/lyrics/translate.ts`, `/api/lyrics/translate`): nur für Songs, die nicht
deutsch sind (Sprache grob aus dem Text geschätzt, fremde Schrift zählt als nicht deutsch) und keine deutsche
Übersetzung mitbringen. Der Server übersetzt mit derselben KI wie die Show-Regie (Claude oder OpenAI) den Text, der
für diesen Song im Lyrics-Cache liegt – jede Zeile einmal, Cache 30 Tage, Ablehnung 3 Tage; ohne KI-Schlüssel bleibt es
bei mitgelieferten Übersetzungen. Angezeigt als zweite Zeile mit dem Hinweis „KI-Übersetzung“.

## 7. Konzert-Dramaturgie (Stand 2026-11-24)

Alles zustandslos aus Songzeit, Choreografie und Abend-Gedächtnis (`lib/stage/setlist.ts`):

- **Songstart:** Drohnenflug über das Publikum auf die erste Einstellung (`openingFlight`, 3 Takte, höchstens 8 s),
  Tour-Banner über dem Motto („Künstler · Tour“ bzw. „· Live in <Heimatort>“), danach die Ansage des Sängers
  (`lib/show/announce.ts`, 7,5–14,5 s, nur ohne Gesang; Vorlagen je Abendphase).
- **Im Song:** Nahaufnahme beim großen Einsatz mit Countdown; Band-Solo in Instrumentalteilen (`Phrase.solo`,
  Kamera und Verfolger auf den Musiker, er tritt vor); Fan-Schilder in den vorderen Reihen
  (`components/stage/crowd/FanSigns.tsx`, ein Draw-Call, Texte aus `lib/stage/fan-signs.ts`).
- **Songende:** Band winkt und verbeugt sich, Publikum applaudiert (`APPLAUSE` in `lib/stage/crowd.ts`), Lichtszene
  „applaus“ (warm), Govee warm-orange; optional Applaus-Geräusch (`lib/live/crowd-sound.ts`, Einstellung, Standard aus), dessen Jubel-Rauschen zum letzten
  Schlag aufbrandet (`roarEnvelope`). Mit Mikrofon hört das Dashboard danach in die Pause (`lib/live/raum-jubel.ts`,
  Applaus = flaches Rauschen über der Stille, `lib/audio/applause.ts`): klatscht der Raum, antwortet die Menge; klatscht
  er laut weiter, ruft sie „Zugabe!“ und der nächste Song wird die Zugabe (`askEncore`). Gemessen wird nie, während die
  eigene Menge zu hören ist (`crowdQuietAt`). Die Bühne zeigt den Applaus (`lib/stage/nachspiel.ts`): nach dem Song
  bleibt die Reihe stehen (der Director hält die Songzeit kurz vor dem Ende, die Band bleibt in der Reihe, `Frame.after`);
  zu jeder Runde läuft der letzte Takt noch einmal (Verbeugung mit Licht, Kamera, Lasern und Publikum), zur Zugabe der
  ganze Abgang. Runden nacheinander, nie überlappend.
- **Raumlicht (Govee):** Blackout vor dem Einsatz, Lauflicht beim Einschlag, Applaus warm, Balladen mit Handy-/
  Feuerzeug-Meer flimmern unregelmäßig (`roomSignal` in `lib/stage/lights.ts`).
- **Abend:** derselbe Künstler kommt auf dieselbe Bühne zurück (Tour-Look, `tourTheme`); nach dem letzten Song rollt
  einmal der Abspann (`lib/show/credits.ts`), danach der Rückblick.

### Bühnenbau und große Auftritte (Stand 2026-11-25)

`lib/stage/staging.ts` plant je Song, Bühne, Abendphase und Tageszeit (`planStaging`, in `Stage.tsx` an die
Choreografie gehängt als `Choreography.staging`); alles Weitere liest daraus – zustandslos aus der Songzeit:

- **Hubpodest** (Abendphase „auftakt“ hoch, „zugabe“ im letzten Takt hinab): der Lead startet 2,3 m unter der Bühne
  (`heightAt` → `Frame.lifts` → Avatar), Plattform und Lichtsäule in `LiftShaft.tsx`.
- **Spannungsaufbau** vier Takte vor jedem Countdown-Einsatz und vor bekannten Drops (`planBuilds`, `buildAt`):
  Lichtszene „aufbau“ (Kegel schwenken zur Mitte, Flackern in Achteln → Sechzehnteln → Zweiunddreißigsteln, Lampen
  ziehen hoch, Govee wird heller), Kamera „aufbau“ (langsame Fahrt auf den Sänger), Publikum hebt nach und nach die Hände.
- **Bewegliche Lichttraversen:** `HeadState.y` je Szene (ruhig tief und wogend, Refrain/Drop oben); `MovingHeads`
  führt die Höhe weich nach (hoch schnell, runter langsam) und zeigt die Seile.
- **Laufsteg mit B-Bühne** (Club, Festival, Stadion, Lagerhalle, Hinterhof, Zeche): `Runway.tsx`; der Lead geht beim Einsatz des
  letzten Refrains hinaus (zum Kameraflug), singt draußen (Kamera „bbuehne“ im Wechsel mit „nah“) und kommt zwei Takte
  vor Refrainende zurück (Kamera „laufsteg“). Die Menge hält Steg und B-Bühne frei (`place()` in `crowd/shared.ts`).
- **Drohnen-Show** auf Freiluftbühnen bei Dunkelheit im Outro (höchstens 16 Takte): Schwarm → Herz → Refrain-Wort
  (`Drones.tsx`, ein Draw-Call), Kamera „himmel“ mit einem Blick zurück auf die Bühne.
- **Publikum** (`lib/stage/crowd.ts`, `crowd/CrowdProps.tsx`, `lib/stage/crowd-props.ts`): Circle-Pit im
  Rock-Instrumentalteil, Crowdsurfer im Rock-Refrain, Wasserbälle im Refrain fröhlicher Songs (Festival, Strand,
  Stadion, Club); LED-Armbänder zusätzlich als Ringe von der Bühne (Refrain) und als wandernde Farbfelder (Mitsingen).
- **Handkamera** (`Phrase.cut = "fan"`): in Strophen jede zweite Schnittfolge aus der ersten Reihe, mit Fan-Armen
  und Handy im Vordergrund (`FanCamArms.tsx`).
- **Handschrift je Song** (`lib/stage/handschrift.ts`, `Choreography.handschrift`): ab dem zweiten Song des Abends
  filmt und leuchtet jeder Song „ruhig“, „dokumentarisch“ oder „wild“ (Gewichte der Einstellungen, Schnitte,
  Handkamera, Gobo-Set, einfarbiges Licht) und meidet die Handschrift der letzten zwei Songs. Der erste Song und die
  Demos zeigen die Kamera wie bisher; vorgeben lässt sie sich mit `?handschrift=wild`.
  Der Zufall ist nach Genre und Stimmung gewichtet (`handschriftPasst`).
- **Licht nach Künstler und Album** (`lib/stage/licht-stil.ts`): `lichtStilOf(song)` liefert Familie (Genre des Leads),
  Zeit (Erscheinungsjahr) und Farbmuster (fest je Künstler); `lightsAt` nimmt daraus Farben (`lichtFarben`), Tempo und
  Weite der Bewegung und das Gobo-Set (geht vor dem der Handschrift). Gilt auch für den ersten Song und Demos.
- **Gesicht des Refrains** (`lib/stage/refrain-gesicht.ts`): `refrainArtOf(showArcAt(…), staging.encore)` sagt erster,
  weiterer, letzter Refrain oder Zugabe; `lightsAt` färbt danach (einfarbig, Weißblitz auf der „1“, Gold), `crowdAt`
  passt das Grundprofil an, bevor die Überlagerungen (Mitsingen, Abgang …) kommen. Im Outro wählt `ausklangOf(trackKey)`
  Verglimmen, Spot oder Glut.
- **Zurückhaltung bei unsicherem Schlag** (`lib/stage/zurueckhaltung.ts`): der Director bildet je Bild aus Mikrofon,
  `tempoLocked`, `bpmConfidence` und bekanntem Tempo (`music.bpmHint`) eine Sicherheit, daraus die geglättete Ruhe
  (`ruheNach`, 1,5 s). Sie geht als `ruhe` an `lightsAt` (flacherer Puls, Köpfe gleiten, kein Stroboskop) und ins
  Frame: `Avatar` blendet die Tänzer mit `ruhigerTanz` anteilig in den Ruhe-Clip. Ohne Mikrofon mit bekanntem Tempo
  (Demos) ist die Ruhe 0.
- **Signature-Momente ohne Überlappung**: `planStaging` gibt `planSignatures` die Fenster der anderen großen Momente
  (`bigMoments`: seltene Momente aus dem Plan, Akustik, Drohnen); kein Signature-Moment überschneidet sich damit oder
  mit einem zweiten – die Lichtwelle weicht in einen früheren Refrain aus, die übrigen entfallen.
- **Regie-Notizen** (`lib/show/regie-notiz.ts`): die Fernbedienung speichert sie direkt am Konto
  (`/api/regie-notizen`, `notiz:v1:<uid>:<trackKey>`) und schickt den neuen Stand als Befehl `regie` an den Kiosk;
  beim Songwechsel lädt sie `useRegieNotizen`. `useStagePlan` hängt sie an den fertigen Plan (Effekt-Einsätze per
  `mitNotizCues`, dunkle Strecken als `Choreography.notizDunkel`, Licht in `lightsAt`).
- **Showmomente des Abends** (`lib/show/momente.ts`): `Stage` meldet die besonderen Momente des Songs in `stageInfo`,
  `useEveningTracker` schreibt sie zur Songzeit ins Protokoll (`recapStore.moment`). Daraus die Highlight-Zeitlinie und
  `gelaufen` für den Planer (kein seltener Moment zweimal am Abend).
- **Mitsing-Ansicht für bekannte Songs** (`lib/show/bekannt.ts`): Fan-Liebling (Live-Wissen) oder mindestens
  `BEKANNT_PLAYS` Mal gehört – `LyricsLayer` zeigt den Mitsing-Hinweis dann in jeder gesungenen Zeile und bleibt bei
  Karaoke (`data-bekannt`); `?bekannt=liebling|oft` zum Ansehen.
- **Show-Profile** (`lib/show/profil.ts`, Einstellungen `profil`/`bildmodus`, `useShowProfil` in
  `lib/show/use-profil.ts`): Club, Festival, Wohnzimmer, Karaoke, Hochzeit geben `useStagePlan` die Handschrift,
  eine Verschiebung der Stimmung, verbotene Effekte (gefiltert vor `planEffects`) und das große Programm vor, `Stage`
  die Bühnengröße, der Director das Stroboskop (`currentProfil()` je Bild). Der Bildmodus wirkt nur in der Oberfläche:
  `HudArea` skaliert die Lyrics (`LyricsFrame`) und blendet Karten, Kopfzeile und Fortschritt aus, `StageArea` dunkelt
  die Bühne ab. „Standard“ lässt alles wie bisher; die Demo-Adresse (`?profil=`, `?bildmodus=`) geht vor.
- **Vorspann** (`lib/stage/vorspann.ts`, `Choreography.vorspann`): beim ersten Song des Abends gehört der Anfang des
  Intros dem wartenden Publikum – Saallicht, ungeduldiges Klatschen, dann ein Takt Dunkel mit Handylichtern. Erst ab
  `einsatzMs` laufen Auftritt, Hubpodest, Drohnenflug und Licht (`showTime`); davor ruhen die Tänzer in einer eigenen Phrase.
  Im Warten (`lib/stage/vorspann-show.ts`) prüft ab drei Takten ein Roadie das Mikrofon (`components/stage/Roadie.tsx`,
  Grundformen, nur solange er auf der Bühne ist), danach ruft die Menge den Künstlernamen im Takt und reckt die Fäuste
  (dieselben Uniforms wie beim „Zugabe!“). Den Ton spielt `useCrowdSound` aus `stageInfo.opening`.
- **Bühnenbild im Intro späterer Songs** (`lib/stage/einrichten.ts`, `Choreography.einrichten`): in Steigerung,
  Höhepunkt und Durchatmen senkt sich die Lampen-Traverse im Intro ins Bild (`LightFrame.rig`), die Moving Heads gehen
  von der Mitte nach außen auf den Schlag an, Wand und Laser zuletzt. Zum Ansehen `?abend=steigerung`.
- **Stromausfall** (`lib/stage/stromausfall.ts`, `Choreography.stromausfall`): seltener Moment in Steigerung und
  Höhepunkt – zweite Strophe bis zum Refrain. Licht (`showLights`), Live-Schirme, Publikum (`crowdAt`), Tänzer
  (`layersAt`, Ruhehaltung) und Kamera (`shotAt`, über die Köpfe) lesen dasselbe Fenster; die Rückkehr nutzt
  `withSurgeFlash` und damit auch den Jubel aus `useCrowdSound`. Erzwingen mit `?stromausfall=1`.
- **Kostümwechsel** (`lib/stage/kostuem.ts`, `Choreography.kostuem`): seltener Moment zu Beginn der Bridge – zwei
  Takte dunkel, Kamera aufs Publikum. `Stage.tsx` kleidet ab `swapMs` Lead, Crew und Band neu ein (`dressForKostuem`,
  die Figuren bauen sich mit dem neuen Outfit neu auf), zum Ende Blitz und Jubel. Erzwingen mit `?kostuem=1`.
- **Leuchtanzug** (`lib/stage/leuchtanzug.ts`, `Choreography.leuchtanzug`): seltener Moment am Beginn des zweiten
  Refrains – `showLights` (Schleier, Blitz danach), `crowdAt` und `shotAt` (Totale) lesen das Fenster. Jede `Avatar`
  meldet ihre Wurzel in `neonFigures` (`components/stage/neon-figures.ts`); `NeonSuits` projiziert in `useFrame` die
  Knochen (`NEON_BONES`) auf eine 2D-Leinwand über dem Schleier (`OverlayRefs.neon`). Instrumente melden Umrisse
  (`lib/stage/neon-props.ts`) per `NeonOutline` in `neonProps`, nur wenn der Song den Moment hat. Erzwingen mit
  `?leuchtanzug=1`.
- **Gastauftritt** (`lib/stage/gastauftritt.ts`, `Choreography.gast`): seltener Moment im letzten Refrain. `Stage.tsx`
  wählt den Gast (`gastFor`) und setzt eine zusätzliche `Avatar` mit `guest` (Gang per `gastSpot`, Clips des Leads),
  die Laser schreiben den Namen (`gastLaserAt` im Director). Erzwingen mit `?gast=1`.
- **Geschichte im Publikum** (`lib/show/fan-geschichte.ts`, `Choreography.fan`): `useFanStoryKey` (Abend-Gedächtnis,
  `PlayedSong.fanOnStage`) → `planChoreography(…, { fan })`; `Crowd` wählt den Träger (`fanHolder`) und gibt `FanSigns`
  die eigene Kachel (`signTiles`), `uFanSign`/`uFanGone` nehmen Silhouette und Schild aus der Menge, sobald er auf
  die Bühne geht. Auf der Bühne eine `Avatar` mit `guest.fan` (`fanAt`, `gastSpot` mit `side` −1), Ansage `FAN_LINE`.
- **DJ-Modus** (`lib/stage/dj-modus.ts`, `Choreography.karussell`): Szenen ersetzen in `shotAt`, `positionsAt` und `soloAt`
  Kamera, Plätze und Solo der Phrase; Tänze bleiben. Der Director ruft mit Mikrofon je Bild `hoereKarussell`.
- **Zuschauergruppen** (`lib/stage/gruppen.ts`, `Choreography.gruppen`): `crowdAt` nimmt Hände und Handys herunter, der
  Shader lässt über `uTeam`/`uTeamSides` nur die Hälfte klatschen, die dran ist.
- **Pits** (`lib/stage/pits.ts`, `Choreography.pits`): Moshkreis, Wall of Death und die Kamera zum Circle Pit. `crowdAt` nimmt die Menge zurück und lässt
  sie auf den Schlag los, `uKreis` (offen, Moshen, Wall) schiebt im Shader (`place`) alle um `PIT` an den Rand, zur Gasse bzw. zur Mitte. Nur an den Plan
  angehängt; andere Momente gehen vor.
- **Fankurve** (`lib/stage/fankurve.ts`, `Choreography.fankurve`): Fahnen und Bengalos bei Deutschrock, gezeichnet in `components/stage/crowd/Fankurve.tsx`
  (je ein Zeichenaufruf). `withBengalo` setzt `LightFrame.bengalo`; Grundlicht, Gegenlicht und Menge lesen den farbigen Schein nur über `scheinOf` (Wandbild
  oder Bengalos, was heller ist), die Lampen im Raum über `raumSignal`.
- **Arm in Arm** (`lib/stage/arminarm.ts`, `Choreography.arminarm`): Fenster und Plätze wie die übrigen Tänze der Crew (`gruppentaenze.ts`), die Arme legt
  `finalePose` wie in der Reihe des Finales. In der Menge rückt `uArme` Grüppchen zusammen. Die Drehbühne steht solange still.
- **Bewegliche Lichtdecke** (`lib/stage/lichtdecke.ts`, `components/stage/venues/Lichtdecke.tsx`): nur in der Fabrikhalle im Techno. Welcher Drop die Stäbe statt
  der Laserdecke bekommt, steht im Plan (`Rave.staebe`); `mitLichtdecke` nimmt es auf allen anderen Bühnen zurück. Höhe und Helligkeit je Stab rechnet `stabAt`
  auf der CPU und schreibt sie in ein Instanz-Attribut, gezeichnet wird alles in einem Aufruf.
- **Boxenwand** (`lib/stage/boxenwand.ts`, `components/stage/venues/Boxenwand.tsx`): bei hartem Techno in der Fabrikhalle; `useStagePlan` setzt dafür
  `Choreography.boxenwand`, weil erst dort die Bühne feststeht. Den Ausschlag der Membranen rechnet `stossAt` aus denselben Treffern wie das Schlagzeug, den Ruck der
  Kamera `boxenRuckAt` im Director. Der Staub ist ein Shader aus der Songzeit.
- **Stille vor dem Kick** (`lib/stage/stille.ts`, `Choreography.stille`): bei hartem Techno zählt für einen Break die Bassdrum (`lib/audio/kick-stille.ts`), sonst
  die Lautstärke; `MicAnalyse.hoerePause` entscheidet, und wer einen Break gemeldet hat, beendet ihn auch. Bekannte Breaks stehen im Plan (`knownPauses` mit
  `still`), gerade gehörte schreibt `hoereDynamik` nach `gehoert.stille`. Alles andere fragt nur `stilleSeit` (`lib/dance/pauses.ts`) und `stampfAt`.
- **Rudern** (`lib/stage/rudern.ts`, `Choreography.rudern`): ein Tanz der Crew wie Arm in Arm, der Zug (`ruderzug`) ist derselbe im Clip `Eigen_Rudern` und
  im Publikums-Shader (`uRudern`). Die Sitzplätze der Menge rechnet `lib/stage/ruder-reihen.ts` ein Mal je Bühne; sie stehen als `aSitz` in jeder Geometrie,
  die `MOTION` benutzt (`components/stage/crowd/geometrie.ts`, Schilder, Schirme).
- **Kreistanz** (`lib/stage/kreistanz.ts`, `Choreography.kreistanz`): `kreisPlaetze` und `kreisBlick` überschreiben im
  Director zuletzt Plätze und Drehung, `layersAt` legt den Clip `Eigen_Kreistanz` darüber (zweite Runde gespiegelt), `fasseImKreis`
  (`figur/gesten.ts`) führt die Hände zusammen. Mit Mikrofon legt `hoereTanz` die Schritte auf den gehörten Schlag. Weg und Schritte teilen sich `seitweg`/`mitteweg` mit dem Bauplan des Clips.
- **Polonaise** (`lib/stage/polonaise.ts`, `Choreography.polonaise`): wie der Kreistanz, der Weg (`gang`) und die Schritte von
  `Eigen_Polonaise` kommen aus derselben Rechnung. Jede Figur trägt je Bild ihre Schultern ein (`merkeSchultern`), der Hintermann legt
  die Hände darauf (`fasseSchultern`). Fenster im Song, Mikrofon und Ein- und Ausstieg teilen sich beide in `lib/stage/gruppentanz.ts`.
- **Line Dance** (`lib/stage/linedance.ts`, `Choreography.linedance`): wie die Polonaise, dazu eine Vierteldrehung je acht Schläge
  (`drehung`), die auch im Bauplan des Clips steckt. `figur/crew.ts` legt die Arme nach den Einzelgesten zurück auf die Haltung des
  Tanzes, nur das Mikrofon geht noch zum Mund.
- **Paartanz** (`lib/stage/paartanz.ts`, `Choreography.paartanz`, in Walzer, Tango, Schlager, Rock’n’Roll, Salsa, Bachata und Latin-Pop): Im Walzer tanzen beide denselben Clip, um einen Takt
  versetzt. Weg und Drehung (`paarOrt`) stecken auch im Bauplan (`scripts/eigene-taenze/taenze-paar.ts`). Je Abstand gibt es einen
  Clip: eng (`Eigen_Paartanz`), für Chibis und Dino weiter (`Eigen_PaartanzWeit`). Die Hände legt `figur/paar.ts` zusammen.
  Tango (`paartango.ts`), Discofox (`paarfox.ts`), Rock’n’Roll (`paarrock.ts`), Salsa und Bachata (`paarsalsa.ts`), Cha-Cha-Cha (`paarchacha.ts`) sind Schrittlisten für `paarfigur.ts` (Weg) und `scripts/eigene-taenze/paarfuesse.ts`
  (Füße); jede Rolle hat ihren Clip, der Folgende geht mit dem anderen Fuß. Ein weiterer Tanz braucht eine Liste, eine Pose, einen
  Eintrag in `PAAR_ARTEN` und seine Musik in `JE_GENRE`.
- **DJ-Set** (`lib/show/dj-set.ts`): `useUpNext` setzt beim Vorladen `UpNext.mix`. Daraus hängt `useStagePlan` an den laufenden Plan `nahtlos` und eine
  Szene am Pult (`mitUebergabe`), der Abend-Tracker startet den nächsten Song mit dem Übergang `mix` und vermerkt es im Abend-Gedächtnis; `setVon`
  liest dort Bühne und DJ. `nahtlos` schaltet den Abgang an einer Stelle ab (`exitAt`) – wer den Abgang selbst aus `EXIT_BARS` rechnet, muss es auch prüfen.
- **Rap-Momente**: `Choreography.cypher` (`lib/stage/cypher.ts`, ein Tanz der Crew mit mehreren Clips je Figur, die ineinander blenden),
  `Choreography.geldregen` (`lib/stage/geldregen.ts`, gezeichnet in `components/stage/crowd/Geldregen.tsx`) und die Art `runter` in `pits`. Hocke und
  Greifen der Menge rechnet der Publikums-Shader aus `uRap`.
- **Tänze der ganzen Crew** laufen über `lib/stage/gruppentaenze.ts` (Schritte, Plätze, Blick, Kamera, Debug-Zeilen). Ein neuer Tanz
  wird dort eingetragen, dazu in `lib/dance/plan-taenze.ts`, `useStagePlan.ts` und `lib/show/momente.ts`; wer wen anfasst, liefert `components/stage/useGruppentanz.ts`.
- **Eigenheiten** (`lib/dance/eigenheiten.ts`, `Choreography.eigenheiten`): was nur diese Figur kann. Der Plan hängt höchstens zwei
  Fenster an (eigener Zufallsstrom), `figur/eigenheit.ts` legt die Geste über den Tanz, `EigenheitTeilchen.tsx` zeichnet die Teilchen
  aus `lib/dance/eigenheit-teilchen.ts` (nur aus der Songzeit gerechnet, kein Licht). Einstellung `figur`, der Director richtet Kamera
  und Verfolger auf die Figur. Neue Figur: in `JE_FIGUR` eintragen; neue Art: dazu Schwarm und Geste.
- **Tanzart** (`lib/dance/tanzart.ts`): liegt über dem Plan, nicht darin – `aufIhreArt` verbiegt die Clip-Zeit zwischen den Schlägen (auf dem
  Schlag stimmt sie immer), `figur/tanzart.ts` bewegt danach den Körper. Neue Figur: in `TANZARTEN` eintragen. Gehen, Gesten und die
  Tänze der ganzen Crew bleiben unberührt (`KEIN_TANZ`), sonst rutschen die Füße.
- **Große Köpfe** (`components/stage/grosskopf.ts`): beim Bau der Figur gemessen, `null` bei normalen. `zeigGesicht` vor den Gesten,
  `armeAusDemKopf` danach.
- **Lose Teile** (Ohren, Schweife, Zöpfe, Umhänge, Hüte): `Builder.lose(art, eltern, punkte, zeichnen)` (`scripts/avatars/geometry.mjs`) hängt
  alles darin Gezeichnete an eine eigene Knochenkette (`Schwung_<art>_<kette>_<glied>`). Kein Tanz kennt diese Knochen;
  `figur/schwung.ts` lässt sie als Letztes in `Avatar.tsx` nachschwingen (Feder je Glied, Uhr ist die Songzeit, Steifheit und Ausschlag je
  Art in `ARTEN`). Hüte aus dem Look hängt `Accessories.ts` mit `schwungHut` ebenso ein.
- **Garderobe** (`lib/avatars/garderobe.ts` wählt nach Genre, `figur/garderobe.ts` schneidert): Glitzerjacke, Leuchtstreifen und Sohlen malt
  der Shader des Figurenmaterials nach dem Merkmal `_ko` je Eckpunkt (`mergeSkinnedParts(model, …)`); Kette, Schal, Halstuch, Boa und
  Umhang sind ein Teil mit eigenem Skelett aus Brust und `Schwung_…`-Ketten, angepasst an `rumpfVon`. Beide teilen sich `uKoLeucht`
  (`leuchtenAt`, im Refrain auf dem Schlag, bei schnellen Songs auf jedem zweiten) – kein Licht, höchstens ein Zeichenaufruf mehr je
  Figur. Nicht zu verwechseln mit dem Kostümwechsel in der Bridge (`lib/stage/kostuem.ts`, `?kostuem=1`).
- **Chibi-Proportionen:** Alle Figuren sind gleich groß, Chibis haben aber kurze Beine und einen großen Kopf. Nachgeladene Tänze
  bekommen darum je Figur eine angepasste Hüfthöhe (`fuerHuefte`, `lib/dance/huefte.ts`; eingebaute Tänze passt schon
  `scripts/avatars/build-characters.mjs` an), Nahaufnahmen und LED-Wände zielen tiefer und stehen weiter weg (`aufsGesicht`, `lib/stage/kopf.ts`).
- **Rollen** (`lib/stage/rollen.ts`, `Choreography.chor`): `mitChor` setzt Hintergrundsänger nach der Planung an ihren Platz.
- **Duell im Instrumentalteil** (`lib/stage/duell.ts`, `Choreography.duell`): `planDuell` legt es über den ersten Lauf
  von Band-Solo-Phrasen (nur Rock-Band). `soloAt` gibt im Duell zurück, wer dran ist – Schritt nach vorn, Kamera und
  Verfolger laufen damit wie im Solo; im gemeinsamen Schluss `null` (Director zielt auf `DUELL_AT`, `data-solo="duell"`).
  `duellLights` dunkelt die andere Seite ab (letztes Glied in `showLights`), `duellLookAt` → `uDuel*` in `shared` dreht
  die Menge in `toWorld` (`duelFace`), Avatar: `duellWatchTurn` und `duellSpot`.
  Mit Mikrofon ruft der Director je Bild `hearDuell` mit `live.klang` (Mitten und Höhen gegen Tiefen in dB,
  `timbreStep` in `lib/audio/mic.ts`): deutlich heller als das laufende Mittel = Gitarre, dunkler = Bass. Gehörte
  Wechsel hängen als `duell.heard` am Plan des Songs (kein neuer Plan, keine neuen Bilder) – ab dem ersten gilt nicht
  mehr das Raster der Züge; alle Leser von `duellAt`/`duellLookAt` (Musiker, Licht, Kamera, Menge) folgen von selbst.
- **Widmung** (`lib/show/widmung.ts`): Meilenstein aus `song.user` (Last.fm, Abspielen + 1), Ansage per `widmungLine`
  in `Announcement`, Schild per `signTexts(song, widmungSign(…))`; der Vorname liegt nur im Browser-Speicher
  (`lib/personal/listener-name.ts`, gesetzt in `useSpotifySync`). Ohne Meilenstein widmet er den meistgehörten Song:
  `userInfoFor` fragt die Top-Songs aller Zeiten ab (`topTracks`, `TOP_TRACKS`) und setzt `user.topRank`.
- **Live-Wissen** (`lib/show/live-wissen.ts`, Statistik `liveStatsOf` an `song.setlists[lead].stats`): `liveWissenFor` →
  `planChoreography(…, { live })` hängt `c.live` an (Mitsing- bzw. Jubel-Fenster); `crowdAt`, `shotAt`, `bigNight` in
  `useStagePlan` und die Ansage (`raritaetLine`) lesen es.
- **Bühne nach Größe** (`lib/stage/groesse.ts`, `info.reach` aus `lastfmArtistListeners`, sonst Deezer-Fans per `deezerArtistByName`, sonst ListenBrainz-Hörer): Club, Halle oder Stadion
  bestimmen Anteil (`share`) und Tiefe (`depth`, `squeezeSpots`) der Menge innerhalb der Genre-Bühne. Steht der Song in
  den weltweiten Deezer-Charts (`deezerChartTracks`, eine gecachte Liste für alle Songs, `chartRankOf`), wird aus dem
  Club die Halle (`info.reach.chartRank`).
- **Saison** (`lib/stage/saison.ts`, `components/stage/SaisonDeko.tsx`): `saisonFor` aus Datum und Bühne, `SAISON_LOOK` mit
  Farben, Deko und Konfetti (Form als `uShape` im Konfetti-Shader). Demos ohne Saison; Deko nicht auf „niedrig“.
- **Künstler-Motive** (`lib/stage/identitaet.ts`, `components/stage/KuenstlerDeko.tsx`): `identitaetOf` leitet Farben, Muster
  und Objekt aus der Künstler-ID ab; `vertraut` (gefolgt oder oft gehört) schaltet Fahne bzw. Tuch frei. Die Album-Banner
  hängen am Schlüssel des Covers und bleiben darum zwischen Songs desselben Albums stehen.
- **Tour-Rituale** (`lib/show/ritual.ts`): als `ritual` an `planChoreography`; ersetzt Begrüßung, Schlussgeste und Verbeugung nach
  der Auswahl – kein Zufall wird anders verbraucht.
- **Werbetafeln** (`lib/stage/werbung.ts`): `StadionTafel` misst die Pause und zeichnet `werbungAt` statt `tafelAt`.
- **Stadion-Tafeln** (`lib/stage/tafel.ts`, `components/stage/StadionTafel.tsx`): `tafelAt` wählt rein aus Plan und
  Songzeit Countdown, Antwort, Sprechchor oder Titel; die Tafel liegt in der LED-Wand vor Foto, Logo und Canvas.
- **Künstlerlogo** (`lib/stage/logo.ts`, `components/stage/LogoWall.tsx`): `wandLogo` nimmt das Logo aus den Band-Infos, sonst den
  Namen als Schriftzug (drei Macharten, fest je Künstler) – erst wenn die Infos da sind. `wandFrei` blendet es aus, solange
  Laser oder Stadion-Tafel an derselben Stelle schreiben. Ein dunkler Hof trennt es von Foto und Wandmuster.
- **Wandbild zum Songthema** (`lib/stage/songbild.ts`, Wörter in `songbild-worte.ts`): `songbilder` teilt Strophe, Pre-Chorus und
  Bridge in Stücke zu vier Zeilen (mindestens 8 s) und sucht je Stück Ort, Himmel und Zeichen. Was fehlt, kommt aus dem Thema des
  Songs: KI-Regie (`brief.bild`; ältere Briefe haben es nicht), sonst Titel und Text ab zwei Treffern. Je Wort zählt nur die genaueste
  Liste („Feuerwerk“ ist kein Feuer), bei Gleichstand die vordere. Umrisse und Lichter zeichnet
  `components/stage/songbild-malen.ts` als Masken, Himmel, Wasser, Wetter und Bewegung macht der Shader in `SongbildWall.tsx`, alles
  aus der Songzeit. Im Refrain gilt ein Bild für den ganzen Abschnitt: seine eigenen Wörter, ergänzt um das Bild davor. Es wechselt
  sich alle zwei Takte mit Muster und Schlagwort ab (`songbildDeckung`) und kommt näher (`songbildNaehe`). Das Bild selbst ist immer
  deckend; überblendet wird mit der LED-Wand, die dann durchscheinend darüber zeichnet (`wandDeckung`) und so das Leitmotiv
  davor stehen lässt. Gibt es davon nichts zu sehen, zeichnet sie gar nicht – das spart auf „niedrig“. Ein Booklet-Foto und das Spotify Canvas gehen vor.
- **Publikum zum Wandbild** (`lib/stage/bild-publikum.ts`): `anlaesse` fasst gleiche Bilder zu Strecken zusammen (Pausen bis 6 s zählen mit),
  `bildPublikumAt` gibt je Anlass 0–1. Handys und Jubel gehen über `crowdAt` (besondere Momente gehen vor), Schirme (`Schirme.tsx`), Ballons
  und Flamingos (`BildProps.tsx`) sind je ein Zeichenaufruf, nur solange sie zu sehen sind.
- **Crew zum Wandbild** (`lib/stage/bild-crew.ts`): `einlagen` legt aus denselben Strecken höchstens drei Einlagen je Art fest (zwei oder vier
  Takte, auf dem Takt des Tanzplans, ohne Zufall) und weicht allem aus, was die Crew schon Besonderes tut. Der Director schreibt `frame.bild`,
  `figur/bild.ts` legt die Geste über den Tanz (immer links, rechts ist das Mikrofon). Schirm und Brille entstehen nur für Songs, die sie brauchen.
- **Licht zum Wandbild** (`lib/stage/bild-licht.ts`): `withBild` tönt Scheinwerfer und Raumlampen in die Farben des Himmels (im Refrain halb)
  und legt in `LightFrame.bild` ab, wie hell die Wand gerade strahlt. Davon leben Grundlicht (`SceneLights`), Gegenlicht (Director) und Menge
  (`uSchein`), ohne ein weiteres echtes Licht. Blitz und Raketen rechnet nur diese Datei, die Wand (`SongbildWall`) malt sie von dort.
  Lampen im Raum: `raumSignal` (`lib/stage/raumlicht.ts`) mischt den Schein (`bild.raum`) erst auf dem Weg zur Bridge in Farbe, Helligkeit
  und Puls. Das Nachrichtenformat bleibt gleich, ältere Bridges können es also schon; grobe Stufen halten die Zahl der Befehle klein.
  Freiluftbühnen: `himmelFlaeche` (`lib/stage/himmelsbild.ts`) sagt, was auch am Himmel steht; `HimmelBild` malt es aus demselben
  `LightFrame.bild` auf eine Halbkugel (ein Zeichenaufruf). `Bildflaeche` geht an Licht, Crew und Menge: ohne LED-Wand (Strand, Synthwave)
  reagieren sie nur auf das, was am Himmel zu sehen ist.
- **Booklet-Fotos** (`lib/info/cover-art.ts`, `lib/info/ausschnitt.ts`, `lib/stage/booklet.ts`): `/api/booklet` sucht über
  MusicBrainz die Ausgabe des Albums mit den meisten Bildern und misst ihre Booklet-Seiten (sharp, 32 Spalten breit: Text
  wird dort gleichmäßig grau, ein Foto nicht). Zurück kommen Adresse und Ausschnitt, je Album 30 Tage gemerkt. Der Browser fragt
  erst nach den Band-Infos (beide brauchen MusicBrainz). `bookletAt` verteilt Fotos und Logo auf Plätze von 10 s in
  ruhigen Teilen; die Bilder laufen über `/_next/image`. Kommt eines nicht an, stehen Künstlerfoto und Logo da.
- **Charakter des Songs** (`lib/song-context/charakter.ts`): `showPatch` setzt `music.mood` und `music.typ` aus Tags, Regie, Klang
  (`music.klang` von ReccoBeats, mit dem Tempo geladen), Genres, Tempo, Text und Jahr. Den Typ lesen alle über `songtypOf`: `bandKindOf`, `crowdStyleFor`, `themeFor`, `lichtStilOf` und
  `planChoreography`. Die KI-Regie geht bei Bühne und Energie weiter vor. Die Diagnose zeigt Wert und Quellen als „Charakter“.
- **Live-Dynamik** (`lib/audio/live-dynamik.ts`, `lib/stage/dynamik.ts`): `MicAnalyse` (`lib/audio/mic.ts`) ist die ganze
  Analyse ohne Browser, Tests schicken künstliche Musik durch dieselbe Kette. Der `DynamikDetector` lernt acht Sekunden
  Groove (Pegel von Bass, Mitten und Höhen, Dichte des Schlagzeugs, Lautstärke der Stimme) und meldet Abweichungen davon:
  Bass und Schlagzeug fehlen (Breakdown), dazu fehlen die Höhen und zwischen den Wörtern wird es still (A cappella),
  zwischen den Schlägen klingt nichts nach (Schlagzeug-Solo), eine bewegliche Melodie ist so laut wie sonst die Stimme
  (Solo), auf den Trommeln ist mehr los als in den vier Takten davor (Fill). Ob gesungen wird, kommt aus den synchronen
  Lyrics. Der Zustand steht mit Songzeiten in `live.dynamik` und `live.fillMs`; der Director macht daraus je Bild
  Gewichte (`dynamikAt`) und trägt ein gehörtes Solo in `choreo.gehoert` ein – `soloAt`, `soloBlickAt` und `shotAt` lesen
  es wie den Plan. Eigene Momente der Show (Vorspann, Akustik-Moment, Stromausfall …) gehen vor (`dynamikErlaubt`).
- **Songstruktur aus dem Klang** (`lib/song-memory/struktur.ts`): Ein zweiter `AnalyserNode` mit langem Fenster liefert
  achtmal je Sekunde ein Klangbild (12 Tonklassen, 5 Pegel; Ereignis `klangbild`), `useSongMemory` mittelt es je 500 ms
  Songzeit. Nach dem Song sucht `strukturAus` Grenzen (Wechsel im Wiederholungsmuster und Sprünge im Klang), fasst gleiche
  Teile zusammen, wählt den Refrain (laut, wiederkehrend, spät, mit Einsatz) und benennt den Rest nach der Lage dazu;
  `aufTakte` rückt die Grenzen gemeinsam aufs Taktraster. Das rechnet im Leerlauf des Browsers, gemeldet werden nur die
  Abschnitte (`memory.struktur`). Gelesen wird überall `abschnitteOf` (`lib/song-context/abschnitte.ts`): Lyrics, sonst
  Klang; Lyrics ohne brauchbaren Refrain bekommen den Aufbau schon im Store (`mitStruktur`). Der Planer fällt danach auf
  Energieverlauf und Schätzung zurück. Die Diagnose zeigt die Quelle („Aufbau des Songs aus“).
- **Instrumente** (`lib/song-context/instrumente.ts`): `/api/show` fragt mit dem ISRC die Credits bei MusicBrainz ab
  (`lib/music/credits-service.ts`) und wartet höchstens 4 s; ist die Quelle ausgelastet, versucht der Server es nach der Antwort
  weiter (`after`), das Ergebnis gilt beim nächsten Abspielen. Gleichzeitig nennt Discogs die Musiker über das Album
  (`lib/info/discogs-service.ts`, derselbe Cache wie der Fakten-Ticker), beide Listen werden zusammengelegt. `showPatch` setzt `music.instrumente`; `besetzungOf`
  (`lib/stage/band.ts`) macht daraus die Band, Soli und Duell folgen der Besetzung, `lichtStilOf` das Licht bei Pop.
- **Leitmotiv je Song** (`lib/stage/leitmotiv.ts`): Form aus dem Startwert, `leitmotivAt` liefert aus Plan und
  Songzeit Stufe (Keim im Intro, Entfaltung im Refrain, Verwandlung im Finale) und Deckkraft; der Shader der LED-Wand
  (`StageSet.tsx`, `LedWall` bekommt dafür den Plan) zeichnet die Form als Abstandsfeld über dem Muster. `lightsAt` setzt
  im Refrain bzw. Finale Gobo 4 mit `goboForm` (Umriss in Polarkoordinaten, `leitmotivRadius`, im Gobo-Shader
  nachgebaut); `leitmotivGesten`/`leitmotivHandPunkt` führen die Hände der Crew in `Avatar.tsx` (Vorrang vor
  Markenzeichen und Akzent).
- **Call-and-Response** (`lib/stage/rufe.ts`, `Choreography.rufe`): Antwort-Wörter im Refrain aus den Lyrics
  (Klammern, Wiederholung, mehrfache Ausrufe); `rufAt` steuert Mikro-Hinhalten des Leads, Arme und Gesang der Menge
  und die goldenen Wörter in `ChorusSign`.
- **Akustik-Moment** (`lib/stage/akustik.ts`, `Staging.akustik`): Gang auf die B-Bühne wie der Laufsteg
  (`runwayPlanAt` kennt ihn mit), dazu `akustikAt` für Licht (`akustikLights`, Spot `LightFrame.akustikSpot` in
  `Runway.tsx`), Menge (`akustikCrowd`) und die ruhende Crew (`layersAt`). Erzwingen mit `?akustik=1` (nur auf Bühnen mit
  Laufsteg). Ballade heißt ruhiges Publikum oder ruhiger Song (`planStaging(…, { ruhig })`, auch die Rock-Ballade); der
  Gitarrist geht dann mit (`lib/stage/akustik-gitarre.ts`: `akustikGuitarAt` einen Schlag versetzt, Platz, Drehung und
  Schritte in `Avatar.tsx`).
- **Publikumsbad** (`lib/stage/publikumsbad.ts`, `Choreography.publikumsbad`): seltener Moment in der letzten Bridge.
  Der Director setzt Platz, Blick und Höhe des Leads in Weltkoordinaten (`publikumsbadAt`) und `Frame.lie`; `Avatar.tsx`
  kippt ihn rücklings (Drehfolge YXZ) und lässt in der Luft den Fußausgleich aus. Erzwingen mit `?publikumsbad=1`.
- **Stimmungspegel** (`lib/show/stimmung.ts`): aus den Songs vor dem aktuellen (`setlistStore`, `stimmungFor`), während
  eines Songs fest. Er bestimmt die Größe der Menge (`crowdShare`), wie hoch sie springt (`jumpScale` → `uJump`), die
  Lautstärke von Rufen und Applaus (`cheerGain` in `useCrowdSound`) und ob Höhepunkt/Zugabe ihr großes Programm bekommen
  (`bigNightEarned`). Der Rückblick speichert ihn je Song (`LogEntry.stimmung`) und zeigt die Kurve. Beim Startpegel
  sieht alles aus wie zuvor; zum Ansehen `?stimmung=0.1`. Eingänge je Song (`EveningEntry`): Like, Lieblingskünstler
  (`favorite`, `useEveningTracker`), Jubel von der Fernbedienung (`cheeredBy`, je Gerät einmal, `run-command`), Applaus im
  Raum nach dem Song (`roomRounds`, `useRaumJubel`) und die Pause bis zum nächsten Song (`pauseAfterMs`, ab 90 s kühlt die
  Menge ab, `pausePenalty`).
- **Luftschlangen** (`effects/Streamers.tsx`): vier Takte nach dem Einsatz des letzten Refrains, aus zwei Kanonen an
  der Bühnenkante; auch auf der Fernbedienung auslösbar.

Die großen Auftritte nutzen sich nicht ab: Laufsteg-Gang nur bei Höhepunkt und Zugabe, Drohnen nur zur Zugabe
(`runwayFor`, `dronesFor`); Demos geben die Abendphase mit `?abend=zugabe` vor. Hinter der Menge stehen auf großen
Bühnen weitere Reihen, Mischpult- und Delay-Türme (`Hinterland.tsx`, ab „mittel“).

Für Tests und Debug am Canvas: `data-scene`, `data-runway`, `data-drones`, `data-crowd`, `data-crowd-props`.

**Bühnendaten im Debug-Panel** (`lib/stage/buehnendaten.ts`): Director und Effekte legen je Bild nur einen Verweis auf
Choreografie, Licht und Einsätze ab (`buehnenBus`), das Panel rechnet daraus viermal je Sekunde `Buehnendaten`. Beim
Kopieren und Senden stehen sie unter `buehne` im Song-Kontext; `/debug` prüft die Form (zod), weil ein Bildschirm mit
älterem Stand sie nicht oder anders schickt.

### Bühnennebel (Stand 2026-11-26)

`lib/stage/smoke.ts` + `effects/Smoke.tsx`, ab „mittel“ (Pi 5): Bodennebel je Lichtszene (dicht in Intro, Bridge, Outro,
Aufbau und Balladen, dünn im Refrain/Drop) und zwei Nebelmaschinen hinten links/rechts, die bei jedem Abschnittswechsel
Schwaden über die Bühne blasen (ruhige Abschnitte dichter). Ein Zeichenaufruf, 36 Teilchen auf „mittel“ (60 auf „hoch“),
Bewegung im Shader, Farbe aus dem Bühnenlicht; nah an der Kamera ausgeblendet (Füllrate), nicht auf den Live-Bildschirmen.
Test/Debug: `data-smoke` („boden“, „stoss“).

### Abend steuern und Ansagen (Stand 2026-11-26)

- **Zugabe auf Zuruf** („Alexa, Zugabe!“, Fernbedienung): Befehl `zugabe` markiert den zuletzt gespielten Song
  (`EveningEntry.encoreAsked`), der nächste wird zur Zugabe – mit großem Programm.
- **Zugabe-Abstimmung** (`lib/show/zugabe-abstimmung.ts`, `components/live/useZugabeAbstimmung.ts`,
  `components/hud/VoteCard.tsx`, `components/remote/VoteSection.tsx`): startet 45 s vor dem Ende eines Songs, nach dem die
  Zugabe käme (`encoreFollows`), nur mit offener Fernbedienung (`d.remote` aus `/api/commands`), oder sofort auf
  `zugabe`. Kandidaten aus den Top-Songs des Künstlers; Befehl `stimme` (Abstimmungs-ID, Wahl, Geräte-ID) – die
  Stimmzettel bleiben im Kiosk, der Schnappschuss (`vote`) zeigt nur Zahlen. Nach 25 s: Sieger in die Warteschlange,
  `askEncore`, Songzeit als `winnerAtMs` – ab da schreiben die Laser den Titel (`voteLaserAt` im Director zwischen
  `gastLaserAt` und `laserLeadAt`, Text-Art „sieger“, `winner` an `Lasers`).
- **Gäste-Stufen und Songwünsche** (`lib/remote/stufen.ts`, `lib/remote/permissions.ts`, `lib/live/wuensche.ts`): die
  Stufe steckt versiegelt im Gäste-Link; `/api/remote`, `/api/remote/suche` und `/api/remote/playlists` prüfen sie, die
  Seite blendet nur aus. Gäste haben kein Spotify – sie suchen bei Deezer, `wunsch` trägt Titel, Künstler und ISRC, und
  der Kiosk hängt den Song über `/api/playlists/abspielen` an. Er zählt auch die Grenzen (nur er kennt das Ergebnis; ein
  gescheiterter Wunsch zählt nicht), der Grund kommt als Quittung aufs Handy. `wunschStore` hält die Wünsche des Abends
  (localStorage `ss_wuensche`, 12 h): `karteAt` plant die Einblendungen nacheinander (`components/hud/WunschKarte.tsx`),
  `gestartet` hakt beim Songwechsel ab (Spotify-Kennung, sonst Titel und Künstler – Spotify tauscht Ausgaben). Der
  Schnappschuss trägt sie als `wuensche` ohne Geräte-IDs; `forRole` lässt sie bei Gästen weg.
- **Wünsche im geplanten Konzert** (`lib/playlists/einreihen.ts`): `/api/playlists/wunsch` sucht den Song und misst seine
  Energie, `findeStelle` wählt die Lücke unter den nächsten Songs (`energie` je Song steht im gemerkten Programm). Spotifys
  Warteschlange lässt sich nicht ändern, spielt aber immer gleich nach dem laufenden Song – der Wunsch bleibt darum als
  `stelle` im `wunschStore`, bis `useWunschliste` ihn beim Song davor anhängt (`istFaellig`). Läuft das Konzert 20 s nicht
  mehr, kommt er sofort dran.
- **Gäste-Handys im Publikum** (`lib/show/gaeste-lichter.ts`, `components/stage/GuestPhones.tsx`,
  `components/remote/HandylichtSection.tsx`): Befehle `handylicht` (an/aus, Name, Schwenk-Stufe) und `jubeln` mit der
  Geräte-ID der Fernbedienung – sparsam (Stufenwechsel, sonst jede Minute; nach 150 s ohne Meldung geht der Gast).
  Der Kiosk merkt sich die Gäste nur im Browser; auf der Bühne stehen höchstens vier als eigene Figuren an festen Plätzen
  (`GUEST_SPOTS`, nicht vor der Publikumskamera), ohne echtes Licht. Ab zwei Gästen meldet der Schnappschuss die
  Lichtwelle (`wave`: Kennungen per `guestTag` statt Geräte-IDs, Tanz-Schlag wie der Plan, Raster nur mit Mikrofon);
  die Fernbedienung zählt die Songzeit ab `updatedAt` weiter und lässt ihren Bildschirm per `phoneWaveAt` aufblitzen.
- **Abspann auf Wunsch** („Alexa, starte den Abspann“): Befehl `abspann` setzt `creditsRequest`
  (`lib/show/credits.ts`); der Startbildschirm rollt ihn, sobald keine Musik läuft, auch wenn er heute schon lief.
- **Tonfall je Richtung** (`lib/show/ton.ts`): `tonOf(song)` ist `rap`, `deutschrock`, `techno` oder `null`. Vorlagen der Ansagen in
  `lib/show/ansagen.ts`, Zwischenrufe rein aus dem Tanzplan (`planZwischenrufe`), beide in `components/hud/Sprechblase.tsx`.
- **Menge während des Songs** (`lib/live/mitruf.ts`, nur mit Publikumsgeräuschen): die Bühne legt den Plan in `stageInfo.mitrufe`,
  `useMitruf` spielt ihn 0,4 s im Voraus ab (`mitruf-ton.ts`). Worte folgen der Verschiebung der Lyrics, „Hey!“ dem gehörten Raster.
- **Ansagen von der KI-Regie:** der Brief (`lib/show/brief.ts`, Cache `show:brief:v2`) enthält je Abendphase einen Satz
  (`announcements`, `{s}` = Heimatort; ohne Ort wird er sauber gestrichen). Ohne KI oder bei älteren Briefs: die Vorlagen.

### Einstellungen im Konto (Stand 2026-11-26)

Strobo, Lampen, zweite Zeile, Bühne, Canvas und Publikumsgeräusche gelten auf allen Geräten
(`lib/settings-sync.ts`, `Prefs.device`); die Qualitätsstufe bleibt beim Gerät (Hardware). Jede eigene Änderung wird
datiert (`changedAt`), es gewinnt der jüngere Stand; Zeitstempel aus der Zukunft begrenzt der Server auf „jetzt“.
`useSettingsSync` holt den Stand beim Start, alle zwei Minuten und beim Sichtbarwerden und lädt eigene Änderungen
nach 1,5 s hoch. Demos gleichen nicht ab.

- **Sofort auf dem Bildschirm:** `/einstellungen` schickt seine Anfragen mit `x-ss-seite: einstellungen`. Der Server hält
  damit den schnellen Befehlsabruf des Kiosks an (`seiteUntil` im Live-Store, zählt nicht als Fernbedienung) und reiht bei
  Änderungen den Befehl `einstellungen` ein; der Kiosk holt Geräte-Einstellungen und Ruhezeit dann gleich neu
  (`ss:einstellungen`). Heimatort, Avatare und KI gelten weiter ab dem nächsten Song.
- **Vorschau** (`lib/vorschau.ts`, `components/settings/VorschauPanel.tsx`, `/vorschau`): ein Rahmen mit der Demo „Neonlicht“
  und den Einstellungen dieses Geräts. Sie kommen über das `storage`-Ereignis des gemeinsamen Browser-Speichers, Avatar-Stil
  und Stelle im Song per `postMessage` (nur eigene Adresse). Nur `/vorschau` und `/aufnahme` dürfen in einem Rahmen stehen
  (`next.config.ts`).
- **Gesprächsbühne** (`lib/gespraech/`, `components/gespraech/`): `/api/now-playing` meldet Podcast-Folgen und Hörbücher als
  `state: "gespraech"`. Sie liegen in einem eigenen Store (`gespraechStore`), nicht im Song-Kontext – alles, was an Songs hängt
  (Rückblick, Gedächtnis, Lampen), sieht sie dadurch nicht. Kapitel liest `kapitelAus` aus den Zeitmarken im Begleittext und
  zeigt lieber keine als falsche. Abgefragt wird alle 8 s statt alle 3 s. An Fernbedienung und Alexa geht die Folge in der
  Form eines Songs (`gespraechSnapshot`, Kennung `folge:…`) mit dem Zusatzfeld `gespraech`; wer den Stand liest und einen echten Song
  braucht, muss dieses Feld prüfen.
- **Hardware-Test** (`/hardware`, `lib/hardware/messung.ts`, `components/hardware/`): Die Bühne läuft je Stufe frisch in einem Rahmen (`/messung`)
  in der gewählten Größe mit fester Pixeldichte 1 (`forceDpr`), auch auf hochauflösenden Notebooks; für „dieser Bildschirm“ (`&dpr=echt`) mit
  der echten. Der Rahmen springt an vier Stellen der Demo (die letzte im „Club“, der einzigen Bühne mit spiegelndem Boden),
  misst die Abstände zwischen den Bildern (`requestAnimationFrame`, Hänger zählen mit) und meldet sie per `postMessage`. Rechnet der Prozessor die
  Bilder (SwiftShader, llvmpipe), gibt es kein Urteil über das Gerät. Die Bewertung (Ziel, Kriterien, Fazit) steht getrennt in
  `lib/hardware/urteil.ts` und rechnet nur mit fertigen Messwerten.
  Dauertest (`/messung?dauer=1`): dieselbe Songminute in Schleife, je Minute eine Meldung; verglichen werden die ersten mit den letzten drei Minuten.
  Diagnose (`/messung?stufe=hoch&diagnose=1&ohne=spiegelung`, `lib/hardware/diagnose.ts`): `Stage` bekommt mit `forceOhne` eine Abweichung von
  der Stufe. Die Arbeit je Bild misst `advance()` ohne Pause, `readPixels` wartet jedes Mal auf den Grafikchip. Wer `PRESETS` um eine Funktion
  erweitert, trägt sie in `FUNKTIONEN` ein (`tests/unit/hardware-diagnose.test.ts` prüft es).
- **Kurzvideo vom Höhepunkt** (`lib/video/`, `components/video/`, `components/hud/KurzvideoShare.tsx`): Während der Show legt
  `Stage` nur Verweise ab (`merkeVorlage`: Song, Choreografie, Effekte, Bühne, Wetter, Qualität), der Abend-Tracker meldet,
  bis wohin der Song lief; beim Songwechsel gewinnt der beste (`besteStelle`). Erst in der Pause zeichnet `/aufnahme` in einem
  Rahmen mit eigenem Song-Kontext diesen festen Plan (`aufnahmeStore`: kein neuer Plan, nichts ins Gedächtnis, kein
  Stroboskop, kein Songtext auf der Bühne). `zeichne.ts` setzt je Bild die Songzeit und ruft `advance()` mit fester Uhr
  (`frameloop="never"`) – so sind zwei Aufnahmen Bild für Bild gleich. WebCodecs kodiert, `mp4.ts` verpackt (eine Spur, kein
  Ton). `/api/kurzvideo` nimmt Teile bis 700 KB (angemeldet, zehn Videos je Stunde und Konto), ausgeliefert wird erst, wenn
  alle Teile da sind; 24 Stunden unter einer nicht erratbaren Adresse wie die Erinnerungsfotos.

### Bildrate auf schwacher Grafik (Stand 2026-11-26)

Gemessen wurde, wo die Arbeit pro Bild liegt: JavaScript braucht unter 16 ms, gebremst wird von der Pixelmenge (Bloom,
Nebel, Lichtkegel, Spiegelung auf hochauflösenden Notebook-Bildschirmen) und von Shadern, die mitten in der Show neu
übersetzt werden.

- **Anpassbare Auflösung** (`lib/stage/resolution.ts`): reicht die Bildrate nicht, erst weniger Pixel (bis 60 %), dann –
  bei „auto“ – eine Qualitätsstufe herunter; eine zu langsame Stufe bleibt für die Sitzung gesperrt. Auf 60 Hz liegt die
  Grenze nach oben bei 57 fps (sonst würde „hoch“ nie gewählt). Stand über Songwechsel erhalten (`adaptive`-Store).
- **Hänger** (`lib/stage/haenger.ts`): Bilder über 60 ms, die mindestens zweieinhalbmal so lange dauern wie die Bilder darum herum. Ihre Zeit
  zerfällt in Rechenzeit der Bühne (`addEffect`/`addAfterEffect` in `FpsMeter`), anderes JavaScript (`longtask` ohne Bühnenbild) und den Rest
  (Grafikchip); der größte Teil gibt den Ausschlag. Anzeige im Debug-Panel, die fünf längsten in jeder Leistungsprobe. Ohne `longtask`
  (Firefox, Safari) steht statt „Grafikchip“ „Ursache unbekannt“.
- **Sparstufen** (`loadLevel`): Auflösung gesenkt → Spiegelung 256 statt 512, Live-Bildschirme seltener; am Anschlag
  Lichtkegel einseitig und ohne Rauschen, kein Staub, halber Rauch, keine Tiefenschärfe. Stehende Szenen und Tests sparen nie (Screenshots).
- **Lichtschein ab halber Größe** (`components/stage/Leuchten.tsx`): Helligkeitsfilter in halber Größe, Unschärfe ab einem Viertel. Bei 1280×800
  füllt die Nachbearbeitung damit 1,45 statt 2,73 Mio. Pixel je Bild. `resolutionScale` am `EffectComposer` wirkt nur mit `enableNormalPass`.
- **Kantenglättung** des Browsers nur ohne Bloom (mit Bloom zeichnet die Bühne in einen Zwischenpuffer – dort griff sie nicht).
- **Shader vorab** (`ShaderWarmup`): 1,2 s nach dem Laden alles übersetzen, auch Unsichtbares, passend zum Zielpuffer.
  Weitere 1,2 s später die Fassung mit bzw. ohne das Licht der Blinder – jede Zahl an Lampen braucht eigene Shader. Nur mit
  `KHR_parallel_shader_compile`: sonst steht das Bild so lange.
- **Shader behalten** (`lib/stage/shader-behalten.ts`): three löscht einen Shader mit seinem letzten Material; die Bühne hält ihn fest, sonst übersetzt
  jeder Songwechsel dieselben Shader neu. Obergrenze 300 (gemessen rund 120 nach mehreren Bühnenbildern).
- **Stabile Materialien** (`useShaderArgs`): R3F baut ein Material neu, wenn sich ein Element von `args` ändert (`!==`) –
  Objekt-Literale im JSX taten das bei jedem Rendern. Ein Test verhindert sie (`tests/unit/shader-args.test.ts`).
  Gemessen: neu übersetzte Shader nach dem Laden 42 → 2 (Club, mittel, 45 s).
- **Eine Szene für den ganzen Abend:** Canvas und Grafikkontext bleiben über Songwechsel bestehen (neu nur nach
  Kontextverlust; ein Fehler gilt bis zum nächsten Song, `ErrorBoundary resetKey`). Deshalb gibt jede Komponente frei,
  was sie anlegt: Wandfotos/Logos (`useReleaseTexture`, auch aus dem Lade-Cache), Knochen-Texturen geklonter Skelette,
  Nebel-Textur. Gemessen über 8 Songwechsel: Texturen konstant (35–38), ein Renderer, keine Fehler.


## Entkopplung (Stand 2026-11-30)

Die Idee des Song-Kontexts bleibt der Kern. Darum herum sind die großen Einzelmodule in klar benannte Teile zerlegt:

| Baustein | Ort | Aufgabe |
|---|---|---|
| Container | `components/dashboard/` | `useKioskRuntime` (Frame-Schleife, Einstellungen, Telemetrie, Abendbogen), `useLiveData` (alle Quellen im Live-Betrieb), `useDemoSong`, `StageArea`, `HudArea`, `SystemLayer`; `Dashboard.tsx` setzt sie nur zusammen |
| Fehler- und Leistungsgrenzen | `components/dashboard/Feature.tsx`, `lib/live/feature-health.ts` | je Bereich eine Fehlergrenze (Neuversuch mit dem nächsten Song) und Renderzeit-Messung über `<Profiler>` (Entwicklung, Tests, Profiling-Build); Kurzdiagnose „Bereich …“ |
| Quellen-Lader | `lib/song-context/source-loader.ts` | eine Quelle beschreibt `needed`, `ready`/`trigger`, `load`, `apply`, `retryDelays`; der Lader setzt die Zustände einheitlich, verwirft veraltete Antworten |
| API-Verträge | `lib/api/contracts.ts`, `lib/api/client.ts`, `lib/api/server.ts` | Query/Body/Antwort je Route in Zod; Server liest mit `readQuery`/`readBody`, antwortet mit `respond` (typgeprüft); Browser baut mit `apiUrl` und prüft mit `callApi` |
| Register | `lib/setup/registry.ts`, `lib/setup/sources.ts` | Umgebungsvariablen (Art, Geheimnis, Beschreibung), Funktionen (Voraussetzungen, Doku-Anker), externe Dienste (Basisadresse, Zeitlimit); `sourceUrl()` für alle Provider |
| Einrichtungs-Diagnose | `/api/health`, `setupFindings()` | je Funktion „aktiv / fehlt / aus“ mit fehlenden Variablen (nur Namen) und Abschnitt der Anleitung |
| Doku aus dem Register | `npm run docs:setup` | erzeugt `.env.example` und die Konfigurationstabelle der README; `tests/unit/architecture.test.ts` prüft Gleichstand, Vollständigkeit der Variablen und dass keine API-Adresse verstreut liegt |

Bewusste Ausnahme: `lib/concerts/shared/` (Eventim) ist auch Teil der eigenständig laufenden Pi-Bridge und bleibt
deshalb ohne Abhängigkeit zum Register.
