# Konzept: „Sonic Stage“ – Lyric-Dashboard (10 Zoll)

Stand: 2026-11-15 · Status: **v3 – Ist-Stand nach Stufe 5 und Ausblick**

v1/v2 waren der Plan vor der Umsetzung. v3 beschreibt, was tatsächlich gebaut ist, wo und warum wir vom Plan
abgewichen sind, was noch fehlt und welche Ausbaustufen als Nächstes sinnvoll sind. Die technische Bewertung der
Codebasis steht in [`ARCHITEKTUR.md`](ARCHITEKTUR.md).

Legende: ✅ umgesetzt · ◐ teilweise · ○ offen

---

## 0. Überblick

| Stufe | Inhalt | Stand |
|---|---|---|
| 1 | Spotify-Song, Lyrics Wort für Wort aus mehreren Quellen, tanzende 3D-Avatare, Mikrofon-Analyse, Vercel, GitHub Actions, Playwright-Screenshots | ✅ |
| 2 | Bühne mit Licht: Moving Heads, Laser, Nebel, LED-Wand, Bloom, Qualitätsstufen | ✅ |
| 3 | Govee-Lampen per LAN über die Pi-Bridge, Alexa-Skill | ✅ (ohne Smart-Home-Gerät) |
| 4 | Band-Infos und Fotos (MusicBrainz, Wikidata, Wikipedia, Commons), Infokarte, Fakten-Ticker | ✅ |
| 5a | Last.fm-Verlauf, Hörstatistik, Lieblingssong, Follows | ✅ |
| 5b | Konzerte: oeticket, Ticketmaster, Bandsintown, setlist.fm; Konzertkarte mit QR-Code | ✅ |
| 5c | TheAudioDB, Flickr, Genius-Trivia, Fotoauswahl | ✅ |
| extra | Better Lyrics (Apple-TTML, Silben-Timing, echte Songabschnitte, Duette), Umschrift/Übersetzung | ✅ |
| extra | Alexa kennt Konzerte, Hörstatistik, Likes, Band-Infos, Erscheinungsjahr | ✅ |
| extra | Neun Bühnen (Club, Festival, Synthwave, Jazz-Keller, Weltraum, Stadion, Strand, Lagerhalle, Kathedrale) mit Spezialeffekten | ✅ |
| 10 | Konzert-Erlebnis: Publikum, Flammen, Schrift-Effekte, Songstruktur, Show-Regie mit KI | ✅ (KI braucht `ANTHROPIC_API_KEY` oder `OPENAI_API_KEY`) |
| extra | Mixamo-Tänze: Retargeting-Pipeline, 16 vorgeschlagene Tänze im Katalog, Laden zur Laufzeit | ✅ (Clips nach Download, docs/MIXAMO.md) |

**Festgelegt:** Raspberry Pi (noch nicht gekauft) mit Chromium im Kiosk-Modus · Spotify-Developer-App und Premium ·
kein Apple-Developer-Zugang · inoffizielle Quellen erwünscht · Oberfläche **ausschließlich Deutsch** ·
Heimatort Wien, Konzert-Umkreis 200 km · Govee H6063, H610B, H61A2, H6051 (alle LAN) · Last.fm-Profil (Spotify scrobbelt).

---

## 1. Ziel

Eine Web-App (Next.js/React) im Vollbild auf einem 10-Zoll-Display, die

1. den **aktuell auf Spotify laufenden Song** zeigt (Cover, Titel, Artists, Fortschritt),
2. die **Lyrics synchron, möglichst Wort für Wort**, in wechselnden Darstellungen einblendet,
3. **3D-Avatare** passend zum Song **tanzen** lässt, bei Feature-Songs mit mehreren Tänzern,
4. den Song **live über das Mikrofon analysiert** (Tempo, Beat, Energie, Drops),
5. eine **Bühne mit Licht** zeigt und **echte Lampen** im Raum mitsteuert,
6. **Infos, Fotos, Persönliches und Konzerte** zum Song einblendet, ohne die Lyrics zu verdrängen,
7. per **Alexa** abfragbar und steuerbar ist.

---

## 2. Avatare (`/avatars`)

| Eigenschaft | Wert |
|---|---|
| Anzahl | 11 (`atlas-prism`, `aurora-synth`, `chrome-beat`, `ember-rock`, `festival-nova`, `luna-flow`, `neon-pulse`, `quantum-bass`, `rio-carnival`, `sol-groove`, `velvet-jazz`), Lizenz CC0 |
| Format | GLB, humanoides Skelett (Mixamo-Namen), 13–16k Dreiecke, keine Texturen |
| Besonderheit | **LED-Gesichts-Bones** (`FaceLedEye*`, `FaceLedBar0–4`) – leuchten mit Stimme und Beat ✅ |
| Clips | 22–32 je Avatar, 20 gemeinsame (`Idle_Breathe`, `Gesture_Wave`, `Dance_*`) |
| Persönlichkeit | Künstler stabil per Spotify-ID, Crew je Song, Band je Musiker; Blinzeln, Haltung und Reaktionen folgen demselben Identitätsschlüssel wie der Look ✅ |
| Größe | 44 MB → **17 MB** nach Meshopt-Kompression (`scripts/optimize-avatars.mjs`, läuft vor jedem Build) ✅ |

Geladen werden nur die Avatare der aktuellen Besetzung. Ein Artist bekommt über einen stabilen Hash immer denselben
Avatar, bevorzugt einen, der zum Genre passt (`lib/avatars/casting.ts`).

---

## 3. Zielgerät & UX

**Hardware-Empfehlung** (unverändert): **Raspberry Pi 5, 8 GB** mit aktivem Kühler, NVMe-SSD, 10,1"-Display
**1280×800** (Referenzformat). Alternative mit deutlich mehr Grafikleistung: Mini-PC mit Intel N100/N150.
Getestet werden **1024×600, 1280×800 und 1920×1200**.

| Leitlinie | Stand |
|---|---|
| Lesbarkeit aus 2–3 m, Schriften in `vmin`/`clamp()` | ✅ |
| Kein Scrollen, Touch-Ziele ≥ 48 px, Steuerleiste blendet nach 6 s aus | ✅ |
| Oberfläche nur Deutsch, `de-DE`-Formate (österreichisch „Jänner“) | ✅ |
| Automatische Qualitätsstufen (niedrig/mittel/hoch, „Auto“ nach Bildrate) | ✅ |
| Robust: Fehlergrenzen je Avatar/Szene, 2D-Ersatz ohne WebGL, Neuaufbau nach GPU-Reset | ✅ |
| **Burn-in-Schutz** (minimale Drift statischer Elemente, Abdunkeln im Leerlauf) | ✅ |
| **Watchdog** (Lebenszeichen an die Pi-Bridge, Kiosk-Neustart per systemd) | ✅ |
| **Display-Zeitplan**: Ruhezeit in den Einstellungen, Bildschirm schwarz ohne Musik, Antippen weckt; mit Pi-Bridge per HDMI wirklich aus (`wlopm`/`wlr-randr`/`xset`/CEC, mit Sicherheitsnetz) – am echten Gerät noch zu prüfen | ✅ |

---

## 4. Architektur (wie gebaut)

Kernidee unverändert: **ein Song-Kontext** mit allen Informationen zum aktuellen Song. Quellen schreiben hinein,
Anzeige und Steuerung lesen nur daraus.

```
Browser (Dashboard)
├─ Quellen → SONG-KONTEXT (lib/song-context: zod-Schema, Zustand-Store, Ereignisse, derive())
│  useSpotifySync  /api/now-playing   Track, Artists, Album, Wiedergabe (Uhr-Abgleich)
│  useLyricsLoader /api/lyrics        Provider-Kette (Neuversuche nach 10/30/90 s)
│  useInfoLoader   /api/info          MusicBrainz → Wikidata → Wikipedia, Commons, TheAudioDB, Flickr, Genius
│  useUserLoader   /api/personal      Lieblingssong, Follows, Last.fm-Hörzahlen
│  useDiscoverLoader /api/neu-fuer-dich verwandte Künstler (Deezer), die du noch nicht hörst
│  useConcertLoader /api/concerts     oeticket, Ticketmaster, Bandsintown, setlist.fm
│  useMicAnalysis  Mikrofon           Tempo, Beat-Phase, Energie, Drops
│  Cover-Palette   extractPalette()   Farben für UI, Bühne, Lampen
└─ Verbraucher (lesen nur)
   HUD · LyricsLayer (LyricsDirector) · Stage (DanceDirector, LightDirector) · Info-/Konzertkarte
   useBridge → WebSocket → Pi-Bridge → Govee (LAN/UDP)
   useSnapshotReporter → /api/song-context → Upstash (Alexa liest, Befehle zurück)
```

### 4.1 Song-Kontext

Drei Schichten wie geplant: **Stammdaten** (einmal pro Song, schrittweise angereichert), **Wiedergabe**
(Spotify alle 1–3 s, lokal interpoliert, Offset pro Gerät) und **Live/abgeleitet** (pro Frame, ohne React-Rerender).

Stammdaten heute (Auszug, vollständig in `lib/song-context/schema.ts`):

| Bereich | Inhalt |
|---|---|
| `track`, `artists`, `album`, `cast` | Spotify-Daten, Feature-Erkennung, Avatar-Besetzung, Palette |
| `lyrics` | Zeilen mit Wörtern, **Silben** (`syllables`), Sänger (`agent` → Artist), **Umschrift** und **Übersetzung** je Zeile, Abschnitte (vom Provider oder erkannt), Qualität |
| `info` | je Artist Text (Wikipedia oder TheAudioDB), Fakten, Logo; Fotos mit Quelle, Art und Lizenz; Song-Trivia (Genius) |
| `user` | Lieblingssong, Last.fm-Herz, Hörzahl, Follows und Hörzahlen je Artist |
| `discover` | „Neu für dich“: bis zu drei verwandte Künstler (Deezer) ohne Song-Künstler, zuletzt gehörte und gefolgte – mit Spotify-ID und Bild |
| `concerts`, `setlists` | nächste Termine (Umkreis zuerst), letzte Setlist |
| `status` | je Quelle: lädt / ok / fehlt / Fehler, mit Provider |

Ereignisse (`trackChanged`, `sectionChanged`, `beat`, `drop`, `paused` …) treiben Tanz, Licht und Lampen.
Demos laden einen kompletten Kontext aus Fixtures (`/?demo=<name>&t=<ms>`), dadurch sind Screenshots reproduzierbar.

### 4.2 Server-Schicht und Cache

| Route | Aufgabe |
|---|---|
| `/api/auth/*` | Spotify OAuth mit PKCE, Session AES-256-GCM im httpOnly-Cookie, Single-Flight-Refresh |
| `/api/now-playing`, `/api/player/[action]` | Wiedergabe lesen und steuern |
| `/api/lyrics` | Provider-Kette, Treffer-Prüfung, Ranking |
| `/api/info`, `/api/personal`, `/api/recent`, `/api/concerts` | Anreicherung (nur angemeldet) |
| `/api/song-context` | Schnappschuss für Alexa (alle 15 s beim Abspielen), Befehle zurück |
| `/api/alexa` | Alexa-Skill mit vollständiger Signaturprüfung |

Cache: Upstash Redis (sonst Arbeitsspeicher), Einträge ab 1 KB gzip-komprimiert, Haltedauern zentral in
`lib/cache-policy.ts`: Lyrics 180 Tage (nicht gefunden 3 Tage), Band-Infos 30 Tage (unvollständig 3 Tage),
Konzerte 12 h (Teilergebnis 30 min), Setlist 3 Tage, Schnappschuss 2 h, Befehle 5 min. Fehlschläge werden nie lange gecacht.

### 4.3 Bewusste Abweichungen vom ursprünglichen Plan

| Geplant | Umgesetzt | Grund |
|---|---|---|
| Ein Aggregator `/api/song-context` mit Server-Sent Events | getrennte Routen je Quelle, Zusammensetzen im Browser | einfacher, jede Quelle mit eigenem Cache und Neuversuch; beat-genaue Daten entstehen ohnehin im Browser |
| AudioWorklet | `AnalyserNode` + Auswertung im Haupt-Thread (`lib/audio`) | reicht für Tempo/Beat/Energie, einfacher zu testen |
| MSW für API-Mocks | Playwright-Routen-Mocks | weniger Abhängigkeiten |
| Genius als Lyrics-Text-Referenz | Genius nur für Trivia | die API liefert keine Songtexte |
| Apple-TTML entfällt (kein Developer-Zugang) | **Better Lyrics** liefert Apple-TTML | Dienst `lyrics-api.boidu.dev`, ohne Key für gecachte Songs |
| QQ Music, „lyricsplus“ | entfallen | QQ nur verschlüsselt, lyricsplus abgeschaltet |
| Alexa mit Account-Linking | ein Dashboard = ein Spotify-Nutzer | für privaten Betrieb ausreichend |
| Flickr nur freie Lizenzen | alle Lizenzen mit Angabe | Wunsch für das private Dashboard |

---

## 5. Spotify

✅ PKCE-Login, verschlüsselte Session, Single-Flight-Refresh (Spotify rotiert Refresh-Tokens), Konto-Allowlist
(`ALLOWED_SPOTIFY_USERS`), Polling mit lokaler Uhr, manueller Lyrics-Offset pro Gerät, Steuerleiste
(Play/Pause/Skip). Spotify sperrt *Audio Features/Analysis* für neue Apps: Tempo und Energie kommen aus dem Mikrofon;
den Startwert liefert Deezer über die ISRC (ohne Treffer 120 BPM). Seit Februar 2026 gibt Spotify Apps im
Entwicklungsmodus die Songs nur von eigenen und gemeinsamen Playlists heraus (`/playlists/{id}/items`); Spotify-eigene
Playlists lassen sich nur abspielen.

---

## 6. Lyrics

### 6.1 Provider-Kette (Stand Nov. 2026, gegen echte Schnittstellen geprüft)

Alle Provider parallel mit Timeout und Circuit-Breaker; jeder Treffer wird gegen Titel, Artist, Version und Dauer
(± 3,5 s) geprüft. Rangfolge: eigene Korrekturen > Wort-Sync > Zeilen-Sync > reiner Text, dann Priorität.

| Prio | Provider | Liefert | Zugang |
|---|---|---|---|
| 0 | Lokale Korrekturen (`data/lyrics`) | beliebig | Repo |
| 10 | **Better Lyrics** | Apple-TTML: Wort + Silben, Abschnitte, Sänger, Umschrift, Übersetzung | ohne Key nur gecachte Songs (`BETTER_LYRICS_API_KEY` optional) |
| 20 | Musixmatch Desktop | Zeilen-Sync | inoffiziell; aus Rechenzentren Lockvogel-Treffer, werden verworfen |
| 25 | Spotify Color-Lyrics | Zeile, teils Silben | Anmelde-Token, sonst `SPOTIFY_SP_DC` + TOTP |
| 30 | NetEase | Wort-Sync (YRC) | inoffiziell |
| 50 | LRCLIB | Zeile, teils Wort | offen |

Ein täglicher **Provider-Check** (GitHub Action) prüft die echten Dienste und legt bei Ausfall ein Issue an.

### 6.2 Verarbeitung

- **TTML-Parser** (`lib/lyrics/parse-ttml.ts`): Wort-Spans, getrennte Silben mit eigenem Timing, Hintergrundgesang
  (`x-bg`) getrennt als `background` mit eigenem Wort-Timing, Satzzeichen außerhalb der Spans, `itunes:`- und `lrc:`-Namensraum, Abschnitte aus `songPart`,
  Sänger nur für `person`/`character`, Umschrift und Übersetzung über den Zeilenschlüssel.
- **Nur Zeilen-Sync:** Wörter werden nach Silben geschätzt (Qualität „word-estimated“).
- **Abschnitte:** vom Provider (TTML) oder per Wiederholungserkennung.

### 6.3 Darstellung

Der **LyricsDirector** wählt pro Abschnitt: **Karaoke**, **Wort-Pop**, **Stapel**, **Schreibmaschine**, **Duett**
(Feature-Songs, Sänger in ihren Farben). Refrains abwechselnd auffällig, schnelle Parts als Wort-Pop.
Die Karaoke-Füllung folgt Silbe für Silbe. **Zweite Zeile**: Umschrift automatisch bei nicht-lateinischer Schrift,
deutsche Übersetzung falls vorhanden, Schalter „2. Zeile“. Info- und Konzertkarte haben Vorrang; die Lyrics machen Platz.

---

## 7. Mikrofon-Analyse

✅ Tempo per Autokorrelation mit Oktav-Korrektur, Beat-Phase (PLL), Tempo-Verriegelung, Energie, Drop-Erkennung
(`lib/audio`). Audio bleibt im Browser. Ohne Mikrofon läuft alles mit 120 BPM weiter.
○ **Wort-Timing per Mikrofon verfeinern** und ✅ **Lyrics-Offset automatisch nachjustieren** (Mikrofon: Lautsprecher-Verzögerung je Gerät, Songversion je Song) (siehe 13).

---

## 8. 3D-Szene & Tanz

✅ **DanceDirector** mit deterministischem Plan pro Song: Phrasen statt Loops, Wiederholungssperre, Formationen,
synchrone Refrains, Kamera-Einstellung je Abschnitt, aktiver Sänger tritt nach vorn, LED-Gesichter.
✅ **LightDirector**: Szenen je Abschnitt (über 1–2 Takte überblendet, Bewegung wie ein Operator: `lib/stage/head-motion.ts`), Moving Heads, Laser, Nebel, LED-Wand mit Band-Foto (wechselt je Abschnitt),
Stroboskop nur bei Drops und abschaltbar.
✅ **Kamera & Drehbühne:** acht Einstellungen pro Phrase – Totale, Halbnah, Untersicht, Seite, **Nahaufnahme**
(folgt dem aktiven Sänger), **Kreisfahrt** (360° um die Bühne über die ganze Phrase, endet wieder vorn),
**Vogelperspektive**, **Zoom** (Fahrt von der Totale heran); Wechsel weich über 1,5 Takte. Die **Drehbühne** dreht
Podest und Formation in Refrain/Instrumental/Bridge zufällig (pro Song fest) einmal um 360° – nie zusammen mit
Kreisfahrt oder Nahaufnahme; Leuchtmarken am Podestrand zeigen die Drehung.
✅ **Figuren in einem Teil** (`lib/avatars/merge-parts.ts`): Beim Laden werden die Teile einer Figur (Anzug,
Rüstung, Leuchtstreifen, Haut – getrennt, damit das Outfit je Künstler umgefärbt werden kann) nach dem Umfärben zu
einem Teil zusammengelegt (Werte je Eckpunkt) und das Zubehör (Hut, Kopfhörer, Brille, Mikrofon) je Knochen ebenso:
pro Figur 1–3 statt 7–10 Zeichenaufrufe, −28 bis −39 % je Bild (niedrig), −20 bis −24 % (mittel). Bild unverändert.
Gemessen wurde vorher, wohin die Aufrufe gehen: Wiederholtes ist bereits instanziert, die Live-Bildschirme schneiden
Unsichtbares schon selbst weg – die Figuren waren der größte Posten.
CPU je Bild (gemessen): Animation und Pose kosten je Figur ~0,1 ms – Skinning läuft schon auf der GPU (three:
Knochen-Textur), Clips sind zwischen den Figuren geteilt (nur Zeit/Gewicht je Figur), Mund, Augen und LED-Balken
sind Knochen im selben Skelett (eine Textur-Übertragung). Einzig `bend()` (Groove, Verbeugung) rechnete pro Aufruf
das ganze Skelett neu – jetzt nur die Kette der Vorfahren (−75 % Pose-Zeit). Baked GPU-Animation lohnt nicht:
Sie verträgt sich nicht mit überblendeten Clip-Ebenen, Groove, Greifen und Lippensync und spart < 0,5 ms je Bild.
✅ **Leistungsbudget je Stufe:** `lib/stage/quality.ts` legt fest, was eine Stufe darf (Figuren 5/8/8 – die
Besetzung mit allen Feature-Künstlern hat Vorrang, die Band füllt auf; Band erst ab „mittel“; echte Lichter). Der
Leistungswächter (`playwright/tests/render-budget.json`) misst je Bühne Zeichenaufrufe, Dreiecke, Lichter, Partikel
und Figuren (`components/stage/RenderStats.tsx`). „niedrig“ kommt mit 4 Lichtern aus (Sonne/Key, Himmel/Fill,
Sänger-Spot, Rücklicht/Rim) – das Blinder-Frontlicht kostete in jedem Pixel, auch mit Stärke 0. Die Live-Bildschirme
filmen nur, wenn die Hauptkamera sie zeigt (über einen Song ~10 % der Zeit nicht: Nahaufnahmen) und sonst ohnehin
nur jedes 2./3. Bild (gedrosselt nach Bildrate). Partikel bleiben relativ je Effekt (0,35/0,65/1): Punkte sind billig,
feste Obergrenzen (300/900/2.500) hätten Tribünen und Effekte sichtbar ausgedünnt.
✅ **Publikum** (`lib/stage/crowd.ts`, `components/stage/crowd/`): Silhouetten vor der Bühne in einem Draw-Call
(Bewegung im Vertex-Shader, zustandslos aus der Songzeit), dicht an der Bühnenkante, bis 520 Personen je nach
Qualitätsstufe und Bühne. Die Publikums-Regie folgt dem Song: ruhige Teile → Handylichter-Meer und Wiegen,
Strophen → einzelne Hände und funkelnde LED-Armbänder, Refrain → Hände oben, Springen im Takt, Armbänder
pulsieren in den Lichtfarben, Drop → alles auf Anschlag. Die **Totale** steht dafür wie am Mischpult-Turm
(weit hinten, erhöht, Tele-Optik 24°): Tänzer gleich groß, unten im Bild die ersten Reihen.
✅ **Flammen**: Flammenwerfer auf jeden Taktanfang bei höchster Energie (nicht im Jazz-Keller).
✅ **Schrift-Effekte der Lyrics** (zusätzlich zur Darstellung): Glühen, Neon, Feuer, Welle, Echo, Glitch –
Strophen ruhig, Refrains wechselnd auffällig, die Bühne gibt die Richtung vor (`?effekt=` erzwingt einen).
✅ **Songstruktur-Leiste**: die erkannten Abschnitte (Intro, Strophe, Refrain, Bridge …) als Segmente über dem
Fortschrittsbalken, Refrains hervorgehoben.
✅ **Bühnen-Themen** (`lib/stage/themes.ts`): Club (LED-Wand, Spiegelboden), Festival (Abendhimmel, Dach mit PA,
kleinere Wand), Synthwave (Retro-Sonne, Berge, Neonraster im Takt), Jazz-Keller (Vorhang, Holzdielen, Spiegelkugel,
keine Laser, gedämpftes Licht), Weltraum (Sternenhimmel mit Nebel, Ringplanet, Mondboden), Stadion (Nacht,
Tribünen mit Handylichtermeer, Flutlichtmasten, Dach mit doppelter PA), Strand (Sonnenuntergang über dem Meer mit
Glitzerstreifen, Sand, Palmen, Lichterkette), Lagerhalle (Beton, Stahlträger, Leuchtröhren im Takt, viel Nebel; Techno),
Kathedrale (Buntglas-Rosette, Orgelpfeifen, Säulen, Kerzen; Klassik, Chor, Gospel). Kulissen in
`components/stage/Venues.tsx`. Auswahl: URL `?buehne=` >
Einstellung (Steuerleiste, Alexa „Bühne Weltraum“) > Genre > wechselnd pro Song. Die Cover-Palette wird je Thema
anteilig in Richtung der Themenfarben verschoben – Song bleibt erkennbar, Bühne bekommt ihren Look.
✅ **Mixamo-Tänze** (docs/MIXAMO.md): `npm run mixamo` überträgt heruntergeladene FBX-Tänze über Knochenrichtungen
auf das gemeinsame Avatar-Skelett (Welt-Rotation + Ausgleich T-Pose ↔ Avatar-Grundpose; im Test < 0,5° Abweichung,
an einer echten Mixamo-Datei 0° an Armen/Beinen, ≤ 6° an der Wirbelsäule wegen zwei fehlender Wirbel), schätzt das Tempo
aus dem Hüftwippen, schneidet ganze Takte als nahtlose Schleife und normiert auf 120 BPM. Rohdateien bleiben lokal
(Lizenz), ins Repo kommen nur kompakte Clips (~100 KB, Int16/Base64). Die Choreografie plant sie wie eingebaute Clips
(Energie, Genre-Bonus); geladen wird pro Song nur, was der Plan braucht, sonst Ersatz-Clip.
✅ **Effekt-Regie** (`lib/stage/effects.ts`): plant pro Song aus der Choreografie Pyro-Fontänen, Funken, CO₂-Jets,
Konfetti, Schaumkanonen, Feuerwerk, Beat-Ringe, Sternschnuppen und Spiegelkugel-Glitzer (Refrain-Beginn = Knall,
erster großer Einsatz = Konfetti-Schuss, vorletzter Refrain = Schaumparty, letzter Refrain = Finale mit Konfetti und
Feuerwerk, hohe Energie = Ringe/Funken, ruhige Teile = Sternschnuppen); bei Mikro-Drops zusätzlich CO₂ + Pyro.
Partikel werden komplett im Vertex-Shader aus „Alter des Einsatzes + Zufallswert“ berechnet: zustandslos
(gleiche Songzeit → gleiches Bild), kaum CPU-Last; Partikelanzahl je Qualitätsstufe (35 / 65 / 100 %).
Konfetti und Schaum sind echte 3D-Körper (`components/stage/Effects3D.tsx`): instanzierte Papierschnipsel, die
taumeln, als Folie im Licht aufblitzen und am Ende auf Bühne und Boden liegen bleiben; Schaum aus beleuchteten,
klumpenden Kugeln aus sichtbaren Kanonen (Stative an der Bühnenkante, Traverse), der als Teppich liegen bleibt.
Beide nach demselben Prinzip zustandslos im Vertex-Shader bewegt, vom Grundlicht und der Bühnenfarbe beleuchtet.

---

## 9. Qualitätssicherung

| Workflow | Inhalt |
|---|---|
| `ci.yml` | Prettier, ESLint, `tsc`, Vitest mit Mindestabdeckung (88/78/85/90 %), Build |
| `e2e.yml` | Playwright im offiziellen Container, je Auflösung parallel und in Shards verteilt, Screenshot-Vergleich |
| `update-screenshots.yml` | erzeugt Referenzbilder im Container, startet danach E2E |
| `provider-check.yml` | täglich gegen echte Dienste, Issue bei Ausfall |
| `codeql.yml`, `security.yml` | CodeQL, `npm audit`, Gitleaks, Dependency-Review |
| `workflows-lint.yml` | actionlint |
| Dependabot | npm und Actions |

Stand: **263 Unit-Tests** (Abdeckung ~91 % Anweisungen), **54 E2E-Tests je Auflösung**. Actions auf Commit-SHAs gepinnt.
Testdaten aus echten Antworten sind gespeichert (oeticket, TheAudioDB, Better Lyrics); Songtexte darin sind durch
Platzhalter ersetzt.

---

## 10. Hosting

Vercel: `main` → Production, Branches → Preview. Bilder von TheAudioDB/Flickr laufen über den Next.js-Bildoptimierer
(eigene Domain, kein CORS-Problem für WebGL, kleiner für den Pi). CSP, `Permissions-Policy`, keine Tokens im Browser.

---

## 11. Ausbaustufen 2–5: Detailstand

### Stufe 2 – Bühne & Licht
✅ Bühne, LED-Wand, Moving Heads, Laser, Nebel, Bloom, Qualitätsstufen, geräteunabhängiges Lichtsignal ·
✅ Logo der Band über der LED-Wand (ruhige Teile) · ○ 3D-Lyrics in der Szene für Refrain-Momente

### Stufe 3 – Govee & Alexa
✅ Pi-Bridge (`bridge/`, systemd, nur lokal, Origin-Prüfung), Govee LAN mit Discovery und Rollen
(Puls/Akzent/Grund) · ○ Segment-Streaming für RGBIC-Lauflichter · ○ Geräte-Zuordnung per Oberfläche statt Konfigurationsdatei
✅ Alexa: Welcher Song, wer singt, Erscheinungsjahr, Konzerte in der Nähe, wie oft gehört, mag ich den Künstler,
Band-Infos, Lampen/Strobo/Qualität · ○ virtuelles Smart-Home-Gerät („Party-Modus“ für Routinen) ·
✅ Song per Sprache merken

### Stufe 4 – Band-Infos & Fotos
✅ MusicBrainz → Wikidata → Wikipedia (de, sonst en), Commons-Fotos mit Lizenz, Infokarte in ruhigen Teilen,
Fakten-Ticker in Strophen, Feature-Artists abwechselnd · ✅ Wikipedia-Artikel zum Song als eigene Infokarte (streng geprüft: Titel, Künstler, Musikstück)

### Stufe 5 – Persönliches, Konzerte, weitere Quellen
✅ Zuletzt gehört (Last.fm, sonst Spotify), Lieblingssong, Herz, Hörzahlen, ★ bei gefolgten Künstlern ·
✅ Last.fm optional (Pro-Konto): ohne Schlüssel „Zuletzt gehört“ und „Deine Woche“ von Spotify, ähnliche Künstler von Deezer, keine Texte, die Last.fm voraussetzen · ✅ Song per Touch liken · ✅ Begrüßung bei gefolgten Künstlern (Avatar winkt) · ○ Tags (Last.fm) ·
✅ Playlists (`/playlists`): aus der Spotify-Bibliothek, per Link oder von Deezer (Redaktion, Suche) merken, abspielen, Songs einzeln spielen oder anhängen (Deezer-Songs über die ISRC bei Spotify), Kacheln auf dem Startbildschirm und an der Fernbedienung (auch für Gäste, nur abspielen), Alexa „spiel meine Playlist …“ · ✅ „Neu für dich“ filtert auch deine meistgehörten Künstler aus (Spotify `user-top-read`, einmal neu anmelden; ohne die Berechtigung läuft es wie vorher) · ✅ Konzertseite: „Ähnlich wie deine Lieblingskünstler“ – Deezer-Verwandte deiner gemerkten und gefolgten Künstler, wer zu mehreren passt zuerst, mit nächstem Konzert und „+ Kalender“ · ✅ „Neu für dich“: verwandte Künstler von Deezer (ohne Key), ohne die Künstler des Songs, deine zuletzt gehörten (Spotify, 50 Songs) und gefolgten – Karte am Songende mit Folgen-Knopf und Link zum Künstlerprofil, Tipp im Fakten-Ticker, Alexa „Was klingt ähnlich?“. Last.fm braucht für die API inzwischen ein Pro-Konto, darum hängt das nicht mehr daran ·
✅ „▶ Anhören“ legt den bekanntesten Song in die Spotify-Warteschlange · ✅ „✕ kein Interesse“ (im Konto, nie wieder vorgeschlagen) · ✅ Abwechslung: wer gezeigt wurde, rutscht drei Stunden nach hinten; wer bei mehreren Songs verwandt ist, nach vorn · ✅ Genres (Spotify) auf der Karte · ✅ „Entdeckt heute Abend“ im Rückblick, „Neu entdeckt“ auf dem Startbildschirm (Woche), Alexa „Wer war der Tipp vorhin?“ · ✅ Schalter in den Einstellungen · ✅ großer „Zurück zur Bühne“-Knopf auf dem Künstlerprofil
✅ Konzerte aus vier Quellen, zusammengeführt, Umkreis Wien, Countdown, QR-Code, letzte Setlist ·
✅ Geocoding für Orte ohne Koordinaten (OpenStreetMap) · ✅ Heimatort/Umkreis in den Einstellungen (pro Konto, `/einstellungen`) · ✅ Eventim DE · ○ Reservix (keine öffentliche Schnittstelle: API nur für Partner auf Anfrage, Event-Feed nur über ein Awin-Affiliate-Konto; die Eventim-Suche kennt keinen Reservix-Shop)
✅ TheAudioDB, Flickr, Genius-Trivia, Fotoauswahl je Verwendung

---

## 12. Bewertung: Was fehlt, was verbessert werden sollte

### 12.1 Betrieb auf dem Gerät (größte Lücke)

Alles läuft in der Cloud und im Test-Browser. Auf echter Hardware wurde **noch nichts gemessen**.

| Thema | Problem heute | Vorschlag |
|---|---|---|
| Leistung | Bildrate auf dem Pi unbekannt | Bildrate und Frame-Zeiten im Debug-Panel protokollieren, Standard-Qualität danach festlegen |
| Ausfallsicherheit | ✅ Lebenszeichen an die Pi-Bridge, Watchdog startet den Kiosk-Dienst neu | – |
| Blindflug | ✅ Fehler und Leistungsproben im Kiosk-Protokoll (`/api/log`, Debug-Panel) | – |
| Startzeit | ✅ geklärt: Avatare werden ein Jahr gecacht (jetzt mit Version in der Adresse) | – |
| Einrichtung | ✅ `scripts/pi-setup.sh`: Kiosk-Autostart, Bridge-Dienst, Schriften, Mikrofon-Freigabe per Chromium-Richtlinie, Display-Zeitplan | – |
| Display | ✅ Ruhezeit (Bildschirm aus über die Bridge), Burn-in-Schutz, Abdunkeln im Leerlauf | – |

### 12.2 Synchronität und Datenqualität

| Thema | Vorschlag |
|---|---|
| Lyrics-Versatz | ✅ automatisch aus Gesangseinsätzen (`lib/lyrics/auto-offset.ts`): Lautsprecher-Verzögerung je Gerät, Verschiebung je Song im Song-Gedächtnis |
| geschätzte Wort-Timings | ✅ Silben-Einsätze verschieben Wortanfänge, gemerkt je Song und Zeile (`lib/lyrics/word-refine.ts`) – ab dem zweiten Hören genauer |
| Lizenz-/Quellenangaben | Flickr ohne Lizenzfilter ist nur privat vertretbar; bei öffentlicher Nutzung wieder einschränken |

### 12.3 Interaktion und Erlebnis

| Thema | Vorschlag |
|---|---|
| Liken | ✅ Herz in der Kopfzeile antippen speichert den Song in den Lieblingssongs; auch per Alexa („merk dir den Song“) |
| Party-Modus | Alexa-Smart-Home-Gerät: Routine startet Playlist, mehr Tänzer, volle Lichtshow, Lampen auf Szene |
| Leerlauf | ✅ „Deine Woche“ (Top-Künstler, ähnliche Künstler), nächstes gemerktes bzw. automatisch erinnertes Konzert |
| Bühne | ✅ Band-Logo als Projektion, Leuchtschrift im Refrain (`ChorusSign`), Avatar winkt, Lieblingskünstler-Moment |
| Übersetzung | Better Lyrics liefert fast nur Englisch; eine deutsche Übersetzung bräuchte einen Übersetzungsdienst (Kosten, Qualität) – nur auf Wunsch |

### 12.4 Technik und Wartung

| Thema | Vorschlag |
|---|---|
| Abhängigkeit von inoffiziellen Diensten | ist gewollt; Provider-Check und Breaker fangen Ausfälle ab. Bei dauerhaftem Ausfall Provider in `LYRICS_PROVIDERS` abschalten |
| GitHub | ✅ Regelwerk „main“: nur per PR, vier Pflicht-Checks, Auto-Merge (siehe AGENTS.md) |
| Vercel-Kontingente | Bildoptimierer und Funktionsdauer im Blick behalten (Hobby-Tarif); Bilder werden 30 Tage gecacht |
| Production | `ALLOWED_SPOTIFY_USERS` setzen, Upstash verbinden |

### 12.5 Sicherheit und Code *(Prüfung 2026-12-15)*

Durchgesehen: Anmeldung und Sitzung, alle 53 API-Routen, Gäste-Links der Fernbedienung, Pi-Bridge, Alexa, Cron,
Sicherheits-Header, Workflows und Abhängigkeiten, dazu die größten Dateien der Bühne.

**Was schon gut ist:**
- Anmeldung mit PKCE und Einmal-`state`, Sitzung als AES-256-GCM-Siegel im `httpOnly`-Cookie (SameSite=Lax, `secure`).
- Jede Route außer Anmeldung, `/api/health`, Kalender-Abo und Fotos verlangt Konto oder Gäste-Link. Kalender und Fotos
  sind nur über zufällige, nicht erratbare Adressen erreichbar.
- Cron per `timingSafeEqual`, Alexa mit Prüfung von Signatur, Zertifikat und Zeitstempel.
- Der Canvas-Proxy lädt nur die Datei, die Spotify für den Track nennt; Weiterleitungen sind verboten.
- Die Bridge lässt nur das eingetragene Dashboard zu (Origin). Die Lampen-Verwaltung prüft den Host gegen DNS-Rebinding.
- Alle GitHub-Actions sind auf Commit-Hashes festgelegt, `npm audit` meldet 0 Lücken.

| Thema | Befund | Vorschlag | Aufwand |
|---|---|---|---|
| Sitzung nur mit Sitzungs-Form | ✅ Gäste-Links und Anmelde-Zustand sind mit demselben `SESSION_SECRET` versiegelt wie die Sitzung. Ins Sitzungs-Cookie kopiert, galten sie als Anmeldung mit vollen Konto-Rechten, auch nach Ablauf oder Zurücksetzen des Gäste-Links. | Behoben: `readSession` nimmt nur Siegel mit Sitzungs-Form an (Schema in `lib/server/session.ts`); Test in `tests/unit/session.test.ts` | – |
| Volle GCM-Prüfsumme | ✅ Node nahm beim Entschlüsseln auch gekürzte Prüfsummen ab 4 Byte an. Das macht gefälschte Siegel durch Probieren leichter. | Behoben: `unseal` verlangt 16 Byte (`authTagLength`) | – |
| Ein Schlüssel je Zweck | Sitzung, Gäste-Link und OAuth-Zustand teilen sich einen Schlüssel. Die Trennung hängt nur an der Formprüfung. | Je Zweck einen eigenen Schlüssel ableiten (HKDF mit „sitzung“, „gast“, „oauth“). Meldet alle einmal ab – zusammen mit dem nächsten Wechsel von `SESSION_SECRET` | S |
| ✅ Freigabe-Liste streng | `ALLOWED_SPOTIFY_USERS` leer hieß „alle Konten“. Die Liste wurde nur bei der Anmeldung geprüft, ein gestrichenes Konto blieb bis zum Abmelden drin. | Umgesetzt (`userAllowed`/`loginLocked` in `lib/server/env.ts`): In Produktion ohne Liste keine neue Anmeldung, mit Hinweis auf dem Startbildschirm und in `/api/health`; schon angemeldete Geräte bleiben verbunden. Die Liste gilt auch für bestehende Sitzungen | – |
| Sitzung widerrufbar | Das Cookie gilt ein Jahr und trägt das Refresh-Token. Ein kopiertes Cookie lässt sich nur über einen neuen `SESSION_SECRET` sperren, das trifft alle Geräte. | „Überall abmelden“ in den Einstellungen: Generationszähler je Konto im Store, wie bei den Gäste-Links (`guestEpoch`) | M |
| ✅ KI-Kosten begrenzen | `/api/show` und `/api/lyrics/translate` fragten für jeden neuen Track-Schlüssel die KI, den Schlüssel schickt der Browser. Die Foto-Drossel galt nur je Serverless-Instanz. | Umgesetzt: Tagesbudget von 400 KI-Aufrufen über alle Konten (`lib/show/ai-budget.ts`, Zähler im Cache). Ein Budget je Konto bräuchte die Konto-ID in den Diensten; bei wenigen freigegebenen Konten reicht das gemeinsame. Fotos: höchstens 60 je Konto und Stunde, gezählt im Store (`allowUpload` in `lib/server/photo-store.ts`); der 3-s-Abstand gegen Doppeltipps bleibt je Instanz | – |
| Strengere CSP | `script-src` erlaubt `'unsafe-inline'`, dadurch fängt die CSP eingeschleuste Skripte nicht ab. | Nonce per `proxy.ts` (Next-Anleitung `content-security-policy.md`) – macht alle Seiten dynamisch, vorher Startzeit auf dem Pi messen; sonst `experimental.sri` für statische Seiten | M |
| ✅ `/api/health` ohne Anmeldung | Zeigt Einrichtungsstand und den Fehlertext von Redis. | Geprüft, bleibt bewusst öffentlich: Die Einrichtungsliste muss vor der ersten Anmeldung lesbar sein (fehlt z. B. Spotify, kann man sich gar nicht anmelden). Sie nennt nur Namen fehlender Variablen, nie Werte (E2E-Test in `playwright/tests/betrieb.spec.ts`) | – |
| ✅ Abhängigkeiten | Dependabot ist eingerichtet (npm und Actions, wöchentlich, gruppiert). Seine PRs blieben aber liegen: `next` 16.5.1 (#66) seit dem 7. 12., `codeql-action` (#154, #155). Frische Versionen kamen ohne Wartezeit. | ✅ Wartezeit von 7 Tagen für neue Versionen (`cooldown` in `.github/dependabot.yml`). ✅ `codeql-action`: #154/#155 scheiterten einzeln, weil `init` und `analyze` dieselbe Version brauchen – beide gemeinsam auf v4.39.6 gehoben (Hash gegen den Tag geprüft), Dependabot fasst sie jetzt zur Gruppe `codeql` zusammen. ✅ #66 geprüft (`npm pack` 16.4.6 gegen 16.5.1: keine Install-Skripte, neue Abhängigkeit `@next/safe-image-optimization` von Vercel mit SLSA-Herkunftsnachweis, startet nur ihren eigenen Bild-Worker). ✅ #66 gemergt. ✅ Feste Arbeitsweise (AGENTS.md): Agenten prüfen jeden Dependabot-PR so und schalten Auto-Merge ein – die liegengebliebenen #28, #61, #62, #64, #65 und #167 am 16. 12. geprüft (keine Install-Skripte, keine neuen Abhängigkeiten oder Hosts; `setup-node`-Hash gegen den Tag v7.2.0 geprüft). | S |
| Große Dateien | `components/stage/Avatar.tsx` (2000 Zeilen), `lib/stage/musicians.ts` (1985), `lib/stage/lights.ts` (1417), `components/stage/Lights.tsx` (1105) | Vor Stufe 18 und 19 nach Thema aufteilen wie `components/stage/crowd/` (z. B. Musiker je Instrument, Lichter je Effekt) – Verhalten gleich, Referenzbilder unverändert. Danach ein Test mit Zeilengrenze je Bühnen-Datei, damit sie nicht wieder wachsen | M |
| ✅ Publikums-Shader | Viele Regeln standen nur in AGENTS.md: Reihenfolge der Funktionen, `shared` statt `peopleUniforms`. Verstöße fielen erst im Bild auf. | Umgesetzt: `tests/unit/crowd-shader.test.ts` prüft beides. Er fand gleich einen Fehler: `uGlitterLook`, `uGlitterCatch` und `uGlitterShow` fehlten im Shader der Armbänder. Wer eine Glitzer-Flocke griff, fing oder zeigte, bewegte den Arm, das Armband blieb stehen; die drei stehen jetzt in `shared` | – |
| AGENTS.md wächst | Die Sichtprüfung der Bühne ist gut ein Drittel der Datei, Agenten lesen sie bei jeder Aufgabe | Bühnen-Prüfrezepte nach `docs/BUEHNE-PRUEFEN.md` auslagern, in AGENTS.md nur Verweis und Kernregeln | S |

---

## 13. Vorschlag: nächste Ausbaustufen

Aufwand: S = bis ½ Tag, M = 1–2 Tage, L = mehrere Tage.

### Stufe 6 – Betrieb auf dem Gerät *(sobald der Pi da ist, höchste Priorität)*

| Baustein | Aufwand |
|---|---|
| ✅ Pi-Setup-Skript: Kiosk-Autostart, Pi-Bridge, Schriften, Mikrofon-Freigabe, Display-Zeitplan (`scripts/pi-setup.sh`) | M |
| ✅ Watchdog über die Pi-Bridge (Lebenszeichen, Neuladen), systemd-Neustart von Chromium | S |
| ◐ Bildraten-Protokoll im Debug-Panel (✅), Messung je Qualitätsstufe und Standard festlegen (braucht Gerät) | S |
| ✅ Fehler-Telemetrie `/api/log` mit Anzeige im Debug-Panel | S |
| ✅ entfällt: Avatare werden schon ein Jahr „immutable“ gecacht; neu: Version in der Adresse, damit Updates ankommen | S |
| ✅ Burn-in-Schutz und Abdunkeln im Leerlauf | S |
| ✅ Govee: Geräte-Zuordnung im Browser (`http://127.0.0.1:8787/lampen`) · Segment-Lauflichter für RGBIC offen: die LAN-API kennt keine Segmente, nur inoffizielle Befehle je Modell – braucht ein Gerät zum Prüfen | M |

### Stufe 7 – Synchronität & Datenqualität

| Baustein | Aufwand |
|---|---|
| ✅ Automatischer Lyrics-Offset aus Gesangseinsätzen | M |
| ✅ Wort-Timing-Verfeinerung per Mikrofon für geschätzte Wörter (je Gerät gemerkt) | L |
| ✅ Lyrics-Cache: Treffer behalten, nur „nicht gefunden“ bei Provider-Änderung neu prüfen | S |
| ✅ BPM-Startwert aus externer Quelle (Deezer über ISRC, korrigiert auch Oktavfehler des Mikrofons) | S |
| ✅ Konzerte: Geocoding, Eventim DE, Heimatort/Umkreis in den Einstellungen | M |

### Stufe 8 – Interaktion

| Baustein | Aufwand |
|---|---|
| ✅ Song liken per Touch und Alexa (`user-library-modify`) | S |
| Alexa-Smart-Home-Gerät „Party-Modus“ (OAuth, eigener Smart-Home-Skill) | L |
| ✅ weitere Alexa-Befehle: „Was ist das für ein Sample?“, „Erzähl mir was über den Song“ (Genius) · Wiedergabe (nächster Song, Pause) **entfällt**: Befehle erreichen das Dashboard erst mit der nächsten Meldung (bis 15 s), Alexa steuert Spotify direkt | S |

### Stufe 9 – Show

| Baustein | Aufwand |
|---|---|
| ✅ Band-Logo als Bühnenprojektion, Avatar winkt bei gefolgten Künstlern | S |
| ✅ Leuchtschrift-Lyrics in der Szene für Refrain-Highlights | M |
| ✅ Leerlauf-Bildschirm: Wochen-Statistik, ähnliche Künstler, nächstes Konzert der Lieblingskünstler | M |

### Stufe 10 – Konzert-Erlebnis *(Architektur: `docs/ARCHITEKTUR.md`, Abschnitt 5)*

| Baustein | Aufwand |
|---|---|
| ✅ Publikum mit Handylichtern und LED-Armbändern, Totale mit Tele-Optik, Flammen | L |
| ✅ Schrift-Effekte der Lyrics, Songstruktur-Leiste | M |
| ✅ Show-Regie: Genres/Stimmung aus TheAudioDB und Last.fm, Regieanweisung der KI (Claude oder OpenAI), Tagesform | L |

### Stufe 11 – Songanalyse live

| Baustein | Aufwand |
|---|---|
| ✅ Instrumente aus dem Mikrofon trennen: Bassdrum, Snare, Hi-Hat über Einsätze je Frequenzbereich ✅, dazu Toms (tiefe Mitten stärker als der Bass, ohne Snare-Rauschen), Standtom (Grundton über dem Tiefbass der Bassdrum) ✅, Ride (Glockenton ohne Hi-Hat-Band) ✅ und Becken (das ganze Hochband springt, ohne Snare-Körper) ✅ – das Schlagzeug der Band spielt die gehörten Schläge, Licht pulsiert auf der echten Bassdrum ✅, Snare zündet im Refrain Flammenstöße (höchstens einer je Takt) ✅, Hi-Hat lässt die Laser aufblitzen ✅ | M |
| ✅ Song-Gedächtnis: gemessene Drops und Tempo je Track (pro Konto), beim nächsten Abspielen vorab bekannt – Effekte punktgenau, auch ohne Mikrofon; bestätigte Drops ab dem zweiten Hören (Energieverlauf je 2 s gemittelt über mehrere Abspielungen) | M |
| ✅ Abschnitte ohne Lyrics aus dem Energieverlauf (Song-Gedächtnis): Intro, Aufbau, Drop/Höhepunkt, Breakdown, Outro auf dem 8-Takt-Raster – ab dem zweiten Abspielen mit Mikrofon | M |

### Stufe 12 – Avatare

| Baustein | Aufwand |
|---|---|
| ✅ Outfits: sieben Farbvarianten der vorhandenen Modelle (Anzug, Rüstung) zur Laufzeit, Leuchtstreifen in der Künstlerfarbe, Crew trägt den Look des Leads – aus 11 Modellen werden 88 Looks | S |
| ✅ Requisiten: Mikrofon für die Sänger; Looks mit Hüten, Kopfhörern, Sonnenbrillen und Statur (aus 11 Modellen werden Hunderte Figuren) | M |
| ◐ Neue Grundmodelle *(halb fertig)*: Import fremder Figuren mit Unreal-Skelett (`scripts/import-quaternius.mjs`) – Quaternius „Universal Base Characters“ + „Modular Character Outfits – Fantasy“ (beide CC0, kostenlose Teile) als Held Max/Ben und Heldin Lea/Mia; dazu 30 Figuren aus FBX-Paketen (`scripts/import-fbx-figures.mjs`: Ultimate Modular Men/Women, Ultimate Animated Character Pack, Animated Robot). Alle 34 tanzen alle Tänze, haben Vorschaubild und Lizenz und passen zu mindestens einem Genre der Besetzung (Test in `tests/unit/avatars.test.ts`). **Offen:** die importierten Figuren ausbauen und weitere Pakete einbinden | L |

### Stufe 13 – Mehr Bühne

| Baustein | Aufwand |
|---|---|
| ✅ LED-Wand-Visuals je Genre als Shader (Tunnel, Plasma, Wellen, Equalizer), Refrain-Schlagwort auf der Wand | M |
| ✅ La-Ola-Welle durch das Publikum (Instrumentalteile, KI-Regie „welle“), Kamera dafür in der Totale | S |
| ✅ Mitsing-Moment im letzten Refrain (Mikro ins Publikum, Kamera über die Köpfe) | S |
| ✅ Musiker spielen sichtbar (Tasten, Plattenteller, Felle/Becken, Bassist, Headbangen) | S |
| ✅ Eigener Avatar und Outfit je Künstler in den Einstellungen | S |
| ✅ Weitere Bühnen (Stadion, Strand, Kathedrale) und Wetter (Regen, Schnee) | M |
| ✅ Kamerakran (steigt im Refrain übers Publikum, Abschied im Outro), Handkamera-Wackeln, Schnitte alle zwei Takte im wilden Refrain | S |
| Bildrate auf dem Pi je Qualitätsstufe messen und Partikel/Publikum danach einstellen (hängt an Stufe 6) | S |

### Stufe 14 – KI erweitert

| Baustein | Aufwand |
|---|---|
| ✅ Motto der Show anzeigen (Songstart) und per Alexa abfragen | S |
| ✅ Dramaturgie über mehrere Songs: Phasen aus der Setlist (Steigerung, Höhepunkt, Durchatmen, Zugabe), Umbau zwischen den Songs | M |
| KI-generierte Wandbilder zum Songthema (Bildmodell, gecacht je Song) | L |

### Stufe 15 – Konzerte & Künstler *(umgesetzt)*

| Baustein | Aufwand |
|---|---|
| ✅ Konzertkalender (`/konzerte`, vom Server zusammengestellt) mit Umgebungskarte, Filtern und Favoriten (Künstler, Genres, Konzerte) | L |
| ✅ Künstlerprofil (`/kuenstler`): Konzerte, populäre Songs, Releases, Setlist-Zeitleiste, erwartete Setlist, abspielen/folgen | M |
| ✅ Erinnerungen: im Browser, per Web-Push (Vortag ab 10 Uhr, 3 h vorher) und als Kalender-Abo (ICS) – gemerkte und automatische | M |
| ✅ Entdecken: Konzerte in der Nähe zu den Lieblings-Genres (Ticketmaster) | S |
| ✅ Bühne nach Tageszeit (Sonnenzeiten am Heimatort), Fakten-Ticker-Filter | M |

### Stufe 16 – Realismus *(Plan, Stand 2026-12-01)*

Leitlinie: weniger „Effekt pro Sekunde“, mehr physisch glaubwürdige Bewegung – und alles im Leistungsbudget des Pi
(`playwright/tests/render-budget.json`). Viel ist schon da; markiert ist, was fehlt.

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ✅ **Licht wie ein Operator** (`lib/stage/head-motion.ts`): Szenen über 1–2 Takte überblendet, Positionen auf dem Schlag mit Anfahren/Abbremsen und Halten, Spiegelpaare als Sets, Weite nach Energie, Puls mit Anstieg statt Schalten, Farbwechsel geblendet, Farbtemperatur nach Energie (Ballade warm, Elektronik kühl). Grenzwerte als Test (`tests/unit/light-motion.test.ts`) | M |
| ✅ **Gobos und Lichtabfall** (`goboAt` in `lib/stage/head-motion.ts`, Kegel-Shader in `components/stage/Lights.tsx`): Muster vor der Linse rein rechnerisch (Speichen im Refrain, Punktkranz im Drop, Breakup in Instrumental und Bridge, ruhige Teile offen), im Dunst als Lichtschäfte, auf dem Boden als Projektion; Spiegelpaare drehen gegenläufig. Bodenfleck mit Hotspot, weichem Feld und Streulichtsaum. Keine Textur, kein neues Licht | | M |
| ✅ **Audio-Mapping** (`lib/stage/audio-map.ts`): Kick → Lichtpuls, Bodenmarken und LED-Wand-Puls; Snare → Stoß der Moving Heads, Kamera-Stoß (Refrain/Drop) und Blitz auf der Wand; Hi-Hat → Laser; Gesang → Sänger-Spot, Münder, LED-Gesichter, Mitsingen im Publikum; Bass → Nebeldichte, Springen im Publikum; Höhen → LED-Armbänder; Klangfarbe (Höhen gegen Bass) → Farbtemperatur. Nur mit Mikrofon, sonst Plan. Drilldown „Audio → Bühne“ im Debug-Panel | | M |
| ✅ **Publikum** (`components/stage/crowd/shared.ts`): Grüppchen mit eigener Laune und Verzögerung (Cluster statt Gleichtakt), vorne kräftig, hinten und an den Rändern ruhiger (wippen statt springen), Nicken im Takt, Handy-Displays unterschiedlich hell, seltene Fotoblitze in energiereichen Teilen – alles im Vertex-Shader, kein Mehraufwand je Bild | | M |
| ✅ **Avatare lebendig** (`lib/dance/life.ts`): Blinzeln (9–25 pro Minute, je Figur anders), Atmen (Brust, schneller mit Energie), Mikrobewegungen (Kopf neigen/drehen, Schultern – in ruhiger Musik deutlicher), Tänzer schauen ab und zu zum Sänger. Körperpersönlichkeit nutzt `lookSeed` (`lib/avatars/looks.ts`): Künstler stabil per Spotify-ID, Crew je Song, Band je Musiker. Ebene über dem Clip, zustandslos | | M |
| ✅ **Gehen ohne Rutschen** (`walkTime` in `lib/dance/evaluate.ts`): beim Auftritt und auf dem Laufsteg läuft der Geh-Clip nach dem zurückgelegten Weg statt nach der Uhr – Schrittlänge und Strecke decken sich, die Füße gleiten nicht. Kostet je Bild nichts (keine IK-Rechnung, auch auf dem Pi) | Echte Fuß-IK (Bodenkontakt in Tanz-Clips) und Arm-Kollisionen offen – erst nötig, wenn dort Rutschen auffällt; dann nur ab „mittel“ und mit Messung | M |
| ✅ **Effekte physikalisch** (`components/stage/Effects3D.tsx`, `effects/ParticleFx.tsx`): Konfetti fällt wie ein Blatt – seitliches Pendeln mit gekoppeltem Sinken (am Umkehrpunkt langsam, Kante voraus schnell), Wirbeln aus der Kanone vom Luftwiderstand gebremst, Folie schneller als Papier, leichte Drift der Wolke. CO₂ schießt mit Schwung hoch, quillt oben als Pilz zur Seite und sackt ab (kalt, schwerer als Luft). Zustandslos im Vertex-Shader, keine zusätzlichen Partikel; **Funken prallen ab** ✅ (`lib/stage/sparks.ts`): Aufprallzeit per Newton ab der Flugzeit ohne Luftwiderstand, danach ein kurzer Hüpfer (35 % der Aufprallgeschwindigkeit) und liegen bleiben – im Shader gleich gerechnet; **Glut beim Aufschlag** ✅ (`sparkEmber` in `lib/stage/sparks.ts`, Partikel-Shader in `components/stage/effects/ParticleFx.tsx`: bei jedem Aufschlag glimmt der Funke am Boden als kleine Glut auf – größer, zurück in der heißen Farbe, heller – und klingt schnell ab, beim zweiten Aufschlag schwächer); **Rotes Nachglimmen** ✅ (`sparkRestGlow` in `lib/stage/sparks.ts`, Partikel-Shader in `components/stage/effects/ParticleFx.tsx`: nach dem zweiten Aufschlag färben sich liegengebliebene Funken zu roter Glut und verglühen langsamer); **Zurückweichen am Funkenbrunnen** ✅ (`fountainFlinchAt` und `fountainPush` in `lib/stage/sparks.ts`, Plätze in `components/stage/Director.tsx`: wer nah an einer Funken-Kanone tanzt, tritt beim ersten Aufprall der Funken kurz von ihr weg – nur geplante Funken-Einsätze); **Ausweichen auch bei Drop und Knopfdruck** ✅ (`sparkStartsFor` in `lib/stage/effects.ts`, Director: auch die Funken zum letzten Drop und die auf Knopfdruck lassen die Tänzer nah an den Kanonen zurückweichen); **Arm vors Gesicht** ✅ (`fountainShield` in `lib/stage/sparks.ts`, `shield` im Frame, `shieldFace` in `components/stage/Avatar.tsx`: wer vor einer Funken-Kanone zurückweicht, hebt den Arm auf ihrer Seite schützend vors Gesicht); **Augen zukneifen** ✅ (`SHIELD_SQUINT` in `lib/stage/sparks.ts`: wer vor den Funken zurückweicht, kneift die Augen zu – gemalte Comic-Augen und LED-Augen); **Kopfschütteln** ✅ (`fountainShakeAt` in `lib/stage/sparks.ts`: nach dem Ausweichen zweimal hin und her, abklingend, wer näher stand, deutlicher); **Stirnwischen** ✅ (`fountainWipeAt` in `lib/stage/sparks.ts`: nach dem Kopfschütteln die Hand auf der Seite der Kanone quer über die Stirn); **Schulterklopfen** ✅ (`fountainPatAt` und `patPairs` in `lib/stage/sparks.ts`: der nächste Nachbar, der nicht ausweichen musste, klopft dreimal auf die Schulter; die Paare stehen auf dem Höhepunkt des Zurückweichens fest und bleiben bis zum Herz, eine Kette startet erst nach dem Ende der vorigen (`fountainChainStarts`) – in beiden Demos zu sehen, z. B. Neonlicht ≈ 43–50 s); **Dankbares Nicken** ✅ (`fountainThanksAt` in `lib/stage/sparks.ts`: Kopf zum Nachbarn, einmal nicken, wieder nach vorn); **Abklatschen** ✅ (`fountainFiveAt` in `lib/stage/sparks.ts`: nach dem Nicken klatschen Klopfender und Geklopfter ab (wie am Refrainende)); **Fäuste hoch** ✅ (`fountainFistAt` in `lib/stage/sparks.ts`: nach dem Abklatschen stoßen beide die rechte Faust zweimal in die Luft); **Publikum jubelt mit** ✅ (`gFount` in `components/stage/crowd/shared.ts`: die vorderste Reihe vor den vorderen Fontänen reißt die Arme hoch und stößt mit, `FOUNTAIN_CHEER_X` in `lib/stage/sparks.ts`); **Beifall** ✅ (`fountainClapAt` in `lib/stage/sparks.ts`: nach den Fäusten klatscht die vorderste Reihe vor den Fontänen schnell, unabhängig vom Takt); **Pfiffe** ✅ (`FOUNTAIN_WHISTLE_SHARE` in `lib/stage/sparks.ts`, `whistler` im Publikums-Shader: jeder Fünfte führt beim Beifall die rechte Hand zum Mund statt zu klatschen); **Zurückwinken** ✅ (`fountainWave` im Frame, `FOUNTAIN_WAVE_HAND` in `lib/stage/sparks.ts`: solange das Publikum klatscht, winken die Tänzer mit der rechten Hand über dem Kopf zurück); **Verbeugung** ✅ (`fountainBowAt` und `FOUNTAIN_BOW_ANGLE` in `lib/stage/sparks.ts`, `fountainBow` im Frame: nach dem Beifall beugen sie den Oberkörper kurz nach vorn); **Jubel zur Verbeugung** ✅ (`uFountCheer` in `components/stage/crowd/Crowd.tsx`: die vorderste Reihe davor reißt dazu noch einmal die Arme hoch, ohne zu stoßen); **Kusshand** ✅ (`fountainKissAt` und `FOUNTAIN_KISS_*` in `lib/stage/sparks.ts`, `fountainKiss` im Frame: nach der Verbeugung führen sie die rechte Hand an den Mund und werfen sie nach vorn oben); **Kusshand gefangen** ✅ (`FOUNTAIN_CATCH_*` in `lib/stage/sparks.ts`, `uFountCatch` in `components/stage/crowd/shared.ts`: sobald sie geworfen ist, legt gut die Hälfte der vordersten Reihe davor beide Hände vor die Brust); **Herz mit den Händen** ✅ (`fountainHeartAt` und `FOUNTAIN_HEART_HANDS` in `lib/stage/sparks.ts`, `fountainHeart` im Frame: nach der Kusshand legen die Tänzer beide Hände vor der Brust zum Herz zusammen); **Herz-Antwort der vordersten Reihe** ✅ (`fountainHeartReply` und `FOUNTAIN_HEART_REPLY_*` in `lib/stage/sparks.ts`, `uFountHeart` in `components/stage/crowd/shared.ts`: etwas später als die Tänzer hebt die Hälfte der vordersten Reihe vor den Fontänen beide Hände vor das Gesicht und formt selbst ein Herz) | Die vorderste Reihe antwortet mit erhobenen Herz-Händen | S |
| ✅ **Bild: Filmkorn, Farbversatz bei Schnitten, Linsenreflex** (`lib/stage/post.ts`, `components/stage/PostFx.tsx`): feines Korn, in den Schatten stärker, aus der Songzeit (24 Bilder/s, reproduzierbar); chromatische Aberration nur im Moment eines Kameraschnitts (klingt in ~0,15 s ab). Linsenreflex (Lichthof und Streifen) nur, wenn ein Moving Head fast genau in die Kamera leuchtet – im Neonlicht-Demo rund 2 s je Song, ein Zeichenaufruf für alle Lampen. Nur ab „mittel“ | Tiefenschärfe und Bewegungsunschärfe zu teuer für den Pi | M |
| ✅ **Übergänge: TransitionDirector** (`lib/stage/transition.ts`): Einlauf – das Licht fährt im ersten Takt aus dem Dunkel hoch; Abgang – keine neuen Effekte mehr, laufende verlöschen (Konfetti bleibt liegen), zur Verbeugung fahren die Moving Heads in der Mitte zusammen und blenden aus, Laser aus, LED-Wand gedimmt; der Applaus beginnt vorne und läuft nach hinten durchs Publikum. Die Crew verbeugt sich (vorhanden), Umbau-Overlay zwischen den Songs bleibt | | M |
| ✅ **Qualitätswechsel nur an Abschnittsgrenzen** (`pendingDue` in `lib/stage/resolution.ts`, `components/stage/QualityGate.tsx`): die Automatik beschließt den Wechsel, vollzogen wird er an der nächsten Abschnittsgrenze oder beim Songwechsel – spätestens nach 6 s (herunter) bzw. 30 s (hinauf). Die Auflösung passt sich weiter sofort an | | S |

### Stufe 17 – Tanz *(Plan, Stand 2026-12-02)*

Leitlinie: Tänze passen zum Beat, zur Songstruktur und zur Figur; wenige gute Clips statt vieler mittelmäßiger.
Qualitätskriterium je Clip: Füße bleiben stabil auf dem Boden, kein Körperteil geht durch den Körper, Anfang und Ende
gehen sauber in andere Bewegungen über. Alles reproduzierbar (Demo, Screenshots).

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ✅ **Clips messen** (`npm run clips:analyze`, `scripts/mixamo/analyze.ts` → `lib/dance/clip-traits.json`): Vorwärtskinematik auf dem gemeinsamen Skelett; Probleme (Füße rutschen stark, Fuß tief im Boden, Hand im Körper, Beine durcheinander, Schleifennaht springt) und Bewegungsart (Arme hoch, Sprung, Drehung, Fortbewegung, Wippen, Weite, Bodenakrobatik). 34 von 228 Clips fallen heraus – vor allem Breakdance-Bodenfiguren und schnelle Drehungen. Sichtprüfung aller übrigen Clips als Strichfiguren (`DUMP=datei npm run clips:analyze -- --only <id>`) ergab neue Maße: „sitzt“ (Knie über der Hüfte, Clapping und PlayingDrums – waren im Demo im Tanz) und Bodenakrobatik auch bei Kopf unter der Hüfte oder Hüfte dicht am Boden (Freezes, Flair, Spin-Kombis). Jetzt 36 von 228 aussortiert | ✅ erledigt | M |
| ✅ **Fußkontakt** (`components/stage/feet.ts`): aufgesetzte Füße bleiben stehen (Zwei-Glied-Bein-IK, Knie in der Ebene der Animation), Bodenausgleich gegen Einsinken; dreht mit der Drehbühne, lässt beim Überstrecken und Spulen los. ~47 µs je Figur und Bild gemessen | | M |
| ✅ **Übergänge nach Pose** (`lib/dance/poses.ts`): beim Clipwechsel setzt der neue Clip mit der Phase ein, deren Pose (Hände, Füße je Schlag) an die alte anschließt – Posensprung im Mittel ~16 % kleiner; weit auseinander: über zwei Schläge weich überblendet | | M |
| ✅ **Choreografie nach Songabschnitt** (`sectionFit` in `lib/dance/plan.ts`): Auswahl nach gemessener Bewegungsart – Strophe zurückhaltend, Vorrefrain mittel, Refrain groß, Bridge ruhig oder mit Drehung; dieselbe Refrain-Routine in jedem Refrain; Schlussrefrain eine Stufe höher; Bodenakrobatik nur zu Hip-Hop und nie in der Gruppe; **Anlauf im Vorrefrain** ✅ (`ANLAUF_BARS`, `rampFit`): die letzten 4 Takte werden zur eigenen Phrase – gleiche Aufstellung und Kamera, aber größere Tänze (nur Clips größer als der bisherige), eigene Zufallsfolge; **Klatschen im Anlauf** ✅ (`anlaufClapAt` in `lib/stage/crowd.ts`: in den Anlauf-Takten des Vorrefrains klatscht das Publikum im Takt mit, die Hände dafür unten – zu Beginn knapp die Hälfte, bis zum Refrain alle); **Doppeltes Tempo im Anlauf** ✅ (`clapRateAt` in `lib/stage/crowd.ts`, `uClapRate` im Publikums-Shader: im letzten Takt des Anlaufs klatscht die Menge in Achteln, zum Refrain wieder im Schlag); **Arme hoch zum Refrain** ✅ (`clapThrowAt` in `lib/stage/crowd.ts`, `uClapThrow` in `components/stage/crowd/shared.ts`: zum Refrain-Einsatz nach dem Anlauf reißen die Klatscher die Arme zum V hoch, kurz gehalten); **Sprung zum Refrain** ✅ (`chorusLeapAt` in `lib/stage/crowd.ts`, `chorusLeap` in `components/stage/crowd/shared.ts`: die vorderen Reihen springen mit den hochgerissenen Armen einmal hoch, nach hinten weniger); **Boden bebt** ✅ (`chorusQuakeAt` in `lib/stage/crowd.ts`, Kamera im Director: landen die vorderen Reihen nach dem Refrain-Sprung, wackelt die Kamera kurz senkrecht und klingt ab); **Nebelhauch** ✅ (`chorusDustAt` in `lib/stage/crowd.ts`, Staubwölkchen in `components/stage/effects/Smoke.tsx`: steigt nach der Landung über den vorderen Reihen auf und verweht; ab Qualität „mittel“); **Farbiger Staub** ✅ (`CHORUS_DUST_TINT` in `lib/stage/crowd.ts`: fast ganz in der Farbe des Bühnenlichts statt halb grau); **Strahlen im Staub** ✅ (`CHORUS_DUST_RAYS` u. a. in `lib/stage/crowd.ts`: helle Bahnen von der Traverse aus im Staub selbst gezeichnet, keine neuen Lichter); **Schwenkende Bahnen** ✅ (`dustRayTurn` in `lib/stage/crowd.ts`: der Bahnen-Fächer dreht mit dem mittleren Schwenk der Köpfe); **Blitzende Bahnen** ✅ (`dustRayGain` in `lib/stage/crowd.ts`: Bahnen im Staub mit dem Licht-Puls bis 80 % heller); **Wechselnde Farben** ✅ (`dustRayHue` in `lib/stage/crowd.ts`: im Drop jede zweite Bahn in der anderen Lichtfarbe, auf jedem Schlag getauscht); **Lauflicht** ✅ (`dustRayChase` in `lib/stage/crowd.ts`: im Drop leuchtet jede vierte Bahn, zwei Schritte je Schlag weiter); **Alle Bahnen zugleich** ✅ (`dustRayFinale` in `lib/stage/crowd.ts`: im letzten Schlag des Drops leuchten alle Bahnen voll und heller, klingen zum Ende ab); **Von außen nach innen** ✅ (`dustRayReach` in `lib/stage/crowd.ts`: in der zweiten Hälfte des letzten Schlags schließt sich der Fächer zur Mitte); **Letztes Aufblitzen** ✅ (`dustRayLastFlash` in `lib/stage/crowd.ts`: wenn nur noch die Mitte leuchtet, blitzt sie bis 2,5-fach hell, dann aus); **Funkenregen** ✅ (`DUST_RAIN_*` in `lib/stage/crowd.ts`: warme Funken fallen im Staub-Shader durch die aufblitzende letzte Bahn, Zufall aus der Songzeit; der Staub hält dafür 2,6 s statt 1,4 s, sonst war er beim Regen am Ende des Höhepunkt-Takts schon verweht); **Glut nach dem Regen** ✅ (`dustEmberFrom`, `dustEmber` und `DUST_EMBER_*` in `lib/stage/crowd.ts`: nach dem Drop glühen die Funken unten im Staub, wo der Regen beim Ende stand, noch ≈ 0,45 s flackernd nach und kühlen rot ab) | – | – |
| ✅ **Tänzer individueller und Gruppe** – feste kleine Zeitversätze im Gleichtakt; **Lead beginnt, Gruppe folgt** ein, zwei Schläge später (`followBeats`); **Reaktionen** (`lib/dance/reactions.ts`): Crew jubelt zum Refrain-Einsatz und bei Höhepunkten (leicht versetzt, je nach Temperament), wendet sich beim Vorrefrain dem Sänger zu; **Haltung je Figur** (`postureOf`: Oberkörper, Kopfneigung, Schultern, Temperament); Gewichtsverlagerung beim Clipwechsel. **Gesten zwischen Figuren** ✅ (`lib/dance/gestures.ts`): am Ende eines Refrains laufen alle (außer den Duett-Sängern) zur Mitte zusammen und klatschen Nachbar mit Nachbar ab – die Hände treffen sich genau auf der Phrasengrenze, wer in der Mitte steht, klatscht mit beiden Händen; beim Vorrefrain zeigt die Crew auf den Sänger. **Finale** ✅ (`finaleAt`): am Ende des letzten Refrains kommen die beiden Hauptfiguren (Duett-Paar, sonst Lead und erster Tänzer) in der Mitte zusammen – energiegeladen Rücken an Rücken, schräg nach außen schauend, die äußere Faust hoch; ruhig eine Umarmung –, halten drei Schläge über das Refrainende und gehen zurück, bevor der Abgang beginnt; die übrige Crew klatscht im selben Moment ab. **Verbeugung als Reihe** ✅ (`curtainCallAt`): einen Takt vor dem Abgang stellt sich die ganze Crew in eine Reihe um ihre Mitte, winkt, fasst im letzten Schlag davor die Hände der Nachbarn auf Hüfthöhe und verbeugt sich gemeinsam; **die Band tritt mit in die Reihe** ✅ (`curtainCallAt` mit Band): etwas früher als die Crew legt sie die Instrumente ab (Gitarre und Bass in den Ständer, Stöcke weg), steigt vom Podest und stellt sich an die Enden der Reihe – wer links spielt, nach links; ist der Weg zu weit, verbeugt sie sich am Platz. **Zugabe** ✅ (`bandReturnAt`, `staging.encore`): zum Songbeginn kommt die Band von der Bühnenseite zurück, steigt aufs Podest und nimmt ihre Instrumente aus dem Ständer – nach zwei Takten spielt sie. **Abholen** ✅ (`pickUpHands`): wer in der Reihe neben einem Musiker steht, fasst ihn schon auf dem Weg an der Hand, sobald er sein Instrument abgelegt hat und die beiden sich nahe kommen. **Abschiedsgruß mit den Instrumenten** ✅ (`bandSaluteAt`): im Takt, bevor die Band die Instrumente ablegt (geht sie nicht mit in die Reihe: im ersten Abgangstakt), hält der Gitarrist die Gitarre hoch und der Schlagzeuger kreuzt die Stöcke über dem Kopf. **Letzter Schlag** ✅ (`curtainRaiseAt`): nach der Verbeugung reißt die Reihe die gefassten Hände über den Kopf – die Band mit; steht sie am Platz, hebt sie noch einmal die Instrumente; **die Konfetti-Kanonen schießen dazu ein letztes Mal** ✅ (`lastBeat`-Einsatz in `planEffects`, darf als einziger noch im Abgang starten); **der Applaus schwillt zum Jubel an** ✅ (`CHEER` in `lib/stage/crowd.ts`): alle Hände oben, die Menge springt; **der Jubel ist auch zu hören** ✅ (`roarEnvelope`, `cheerAtS` in `lib/live/crowd-sound.ts`): mit eingeschalteten Publikumsgeräuschen brandet das Rauschen im Applaus zum letzten Schlag auf, klingt heller und bekommt ein paar Pfiffe mehr; **Applaus nach Publikum** ✅ (`applauseFeel`, `crowdStyleFor` in `lib/stage/band.ts` – derselbe Stil wie auf der Bühne): bei Balladen leiser und wärmer mit kaum Pfiffen, bei Rock lauter, heller und mit mehr Pfiffen; **Zugabe-Klatschen im Songtempo** ✅ (`clapBpm`, `nextBeatS`): zu Beginn der Zugabe klatscht die Menge im Tempo des Songs (langsame halb so schnell gezählt, sehr schnelle halbiert) und auf seinen Schlag – mit Mikrofon im gehörten Raster; **„Zu-ga-be!“-Sprechchor** ✅ (`chantSchedule`, `playChant`): ab dem zweiten Takt ruft die Menge auf 1, 2, 3 (das „be“ gedehnt), Schlag 4 bleibt fürs Klatschen – Stimmen aus Sägezähnen verschiedener Tonhöhe durch die Formanten der Vokale, das „Z“ als kurzer Zischlaut; **Applaus über den Abend** ✅ (`eveningWarmth`, `WARM_AFTER_SONGS`): je mehr Songs schon zu Ende gespielt sind, desto lauter, voller und pfeifender der Applaus – ab dem fünften Song voll warm, dazu „Wuh!“-Rufe einzelner Stimmen (Rock ruft schon zu Beginn); **Nachhall im Raum der Bühne** ✅ (`applauseRoom`, `roomImpulse`): der Applaus klingt nach seinem Ende im Raum nach – unter freiem Himmel kurz und leise, in Hallen länger, in der Kathedrale lang, und je größer das Publikum der Bühne, desto größer der Raum; **der Sprechchor schwillt an** ✅ (`chantVoices`, `CHANT_VOICES`): im ersten Takt rufen zwei Stimmen „Zu-ga-be!“, mit jedem Takt stimmen zwei mehr ein, bis der ganze Chor ruft; **Rufer und Pfeifer im Stereobild** ✅ (`crowdPan`, `CROWD_PAN`): jeder Pfiff und jeder „Wuh!“-Ruf kommt von einem eigenen Platz links oder rechts in der Menge (nie ganz außen), der Chor bleibt in der Mitte; **Klatschen im Stereobild** ✅ (`CLAP_SPOTS`): jeder Klatscher kommt von einem von fünf Plätzen zwischen links und rechts in der Menge; **Applaus läuft von vorn nach hinten** ✅ (`clapDepth`, `APPLAUSE_SWEEP_S`): jeder Klatscher steht irgendwo in der Tiefe der Menge – vorne lauter und heller, hinten leiser, dumpfer und bis 0,6 s später (das Zugabe-Klatschen bleibt im Takt); **„Bravo!“ bei Balladen** ✅ (`shout`): das Balladen-Publikum ruft „Bra-vo!“ statt „Wuh!“ – kurzes „Bra“, gedehntes, etwas leiseres „vo“ vom selben Platz, schon ab dem ersten Song; **Applaus flammt zum Abschied noch einmal auf** ✅ (`farewellAtS`, `FAREWELL_AFTER_S`, `ROAR_FAREWELL`): nach dem Jubel zum letzten Schlag ebbt der Applaus auf die Hälfte ab und flammt 2,4 s später, wenn die Band winkend abgeht, noch einmal auf – mehr und kräftigere Klatscher, ein, zwei Pfiffe; der Applaus dauert dafür 8,5 s; **die Menge ruft die Namen der Sänger** ✅ (`lib/stage/name-calls.ts`: `nameSyllables`, `nameCalls`, `playNameCalls`): zum Winken des Abgangs (ab einem Schlag davor, fertig einen Schlag vor der Verbeugung) ruft ein Teil des Chors die Vornamen der Sänger (Lead, dann Feature; bei Bands das erste Wort nach dem Artikel) in Silben – „Mi-ra!“, „Kai!“, die letzte Silbe gedehnt; ein einzelner Name zweimal; **der Gerufene winkt zurück** ✅ (`waveBackAt`): ab der zweiten Silbe seines Namens schwingt seine freie Hand groß über dem Kopf, bis die Reihe die Hände fasst – Ton und Bild aus derselben Songzeit; **Johlen für den Lead** ✅ (`leadCheerWindow`, `leadCheerEnvelope`): solange der Lead zurückwinkt, brandet ein helles Jubel-Rauschen so laut wie zum letzten Schlag auf, dazu „Wuh!“-Rufe von überall und Pfiffe; **Crew feiert den Gerufenen** ✅ (`cheerFor`, `cheerTurn`, `cheerClapAt` in `lib/stage/name-calls.ts`): solange ein Name gerufen wird, dreht sich die übrige Crew (ohne Mikrofon) halb zu ihm und klatscht in Achteln vor der Brust; **Hand aufs Herz** ✅ (`heartAt` in `lib/stage/name-calls.ts`): ruft die Menge seinen Namen, legt der Sänger ab der ersten Silbe die Mikrofonhand an die linke Brust, während die freie Hand zurückwinkt; **Verbeugung zu den Rufern** ✅ (`nameBowAt`, `callerTurn` in `lib/stage/name-calls.ts`): zur gedehnten letzten Silbe seines Namens verbeugt sich der Gerufene kurz und wendet sich dabei der Mitte des Publikums zu; **„Zugabe!“ nach den Namen** ✅ (`encoreCalls` in `lib/stage/name-calls.ts`, `ENCORE_CALL_VOICES` in `lib/live/crowd-sound.ts`): nach dem letzten Namen ruft die Menge mit mehr Stimmen „Zu-ga-be!“ auf den Schlägen 1–3 – ganze Rufe bis zum Songende; **Fäuste zum „Zugabe!“** ✅ (`encoreFistAt` in `lib/stage/name-calls.ts`, Uniforms `uFist`/`uPunch` im Publikums-Shader: wer die Hände oben hat, stößt die rechte Faust zu jeder Silbe in die Luft, abklingend über 180 ms); **Gemeinsamer Sprung zum letzten „be!“** ✅ (`encoreLeapAt` in `lib/stage/name-calls.ts`, Uniform `uLeap` im Publikums-Shader: alle springen zugleich 30 cm hoch statt im eigenen Takt, 450 ms in der Luft); **Konfetti zum Sprung** ✅ (`planEffects(…, { encore })` in `lib/stage/effects.ts`: mit „Zugabe!“-Rufen schießen die Konfetti-Kanonen ihr letztes Mal schon zum letzten „be!“ statt zum letzten Schlag – eine Wolke, die bis zum Songende schwebt); **Konfetti in den Farben des Leads** ✅ (`leadConfetti` und `colors` am Einsatz in `lib/stage/effects.ts`, Konfetti-Shader nimmt die Farben des Einsatzes: die Künstlerfarbe des Leads, aufgehellt, abgedunkelt und fast weiß); **Armbänder in den Farben des Leads** ✅ (`encoreBandsAt` in `lib/stage/name-calls.ts`, `uRaise` im Publikums-Shader: zum letzten „be!“ recken alle das linke Handgelenk hoch, die Armbänder leuchten in der Künstlerfarbe des Leads und einem helleren Ton, nach der Landung klingen sie in 1,5 s aus); **Armbänder blinken im Applaus** ✅ (`encoreBlinkAt` in `lib/stage/name-calls.ts`, `uBlink` im Publikums-Shader: nach der Landung sinken die Arme, die Armbänder bleiben in den Farben des Leads und blitzen bis zum Songende auf jedem Klatscher auf); **Schilder mit dem Namen des Leads** ✅ (`leadSignAt` in `lib/stage/name-calls.ts`, `leadSignTile` in `lib/stage/fan-signs.ts`, `uLeadSign` im Schilder-Shader: zum Sprung recken alle Schilderträger vorn das Schild mit dem Namen des Leads gerade hoch, es wippt bis zum Songende auf jedem Klatscher); **Schilder fliegen** ✅ (`signTossAt` in `lib/stage/name-calls.ts`, `uSignToss` im Shader von `components/stage/crowd/FanSigns.tsx`): zum vorletzten Schlag vor Songende werfen die Schilderträger ihre Schilder mit dem Namen des Leads 0,9 m hoch, ein Überschlag um die Querachse, nach 0,8 Schlägen wieder gefangen; **Schilder hochgereckt** ✅ (`signRaiseAt` in `lib/stage/name-calls.ts`, `uSignRaise` in `FanSigns`): der Wurf kommt jetzt zum vorletzten Klatscher, zum letzten recken alle Schilderträger ihre Schilder gleichzeitig 0,35 m höher und kerzengerade bis zum Songende; **Letzter Namensruf** ✅ (`finalNameCall` in `lib/stage/name-calls.ts`, `FINAL_CALL_VOICES` in `lib/live/crowd-sound.ts`): zum Hochrecken der Schilder ruft die Menge die Silben des Lead-Namens im letzten Schlag, mit mehr Stimmen und lauter als „Zu-ga-be!“, die letzte Silbe bis zum Songende gehalten; **Vorderste Reihe springt zum letzten Namensruf** ✅ (`frontRowLeapAt` in `lib/stage/name-calls.ts`, `frontLeap` im Shader `components/stage/crowd/shared.ts`): zur ersten Silbe des letzten Namensrufs springen alle bis gut 6 m vor der Bühne einmal gemeinsam hoch (Parabel über 0,8 Schläge, gelandet vor dem Songende) – Schilder und Armbänder fliegen mit; **Vorderste Reihe fasst sich an den Händen** ✅ (`frontHandsAt` in `lib/stage/name-calls.ts`, `gFront` im Shader `components/stage/crowd/shared.ts`): der Sprung ist dafür kürzer (0,6 Schläge); nach der Landung strecken alle bis gut 6 m vor der Bühne die Arme schräg zu den Nachbarn und reißen die gefassten Hände in den letzten Augenblicken zu einem Band aus „V“s hoch, oben gehalten bis zum Songende; **Schilder in der vordersten Reihe** ✅ (Attribut `aSign`/`gSign` in `components/stage/crowd/Crowd.tsx` und `shared.ts`, Hub in `FanSigns.tsx`): die Silhouetten wissen jetzt, wer ein Schild trägt; diese Leute fassen nicht die Nachbarn, sondern recken beide Arme gerade nach oben zum Stiel, das Schild geht kerzengerade 20 cm höher; **Ellbogen statt Hand** ✅ (`gElbow` im Shader `components/stage/crowd/shared.ts`, Plätze der Träger als Uniform `uHolders`): wer in der vordersten Reihe bis 1,3 m neben einem Schilderträger steht, hebt den Arm auf dessen Seite nur bis zu seinem Ellbogen (Armwinkel 1,75 statt 2,5), der andere Arm geht wie gewohnt mit hoch; **Schild zur Band** ✅ (`signSpinAt` in `lib/stage/name-calls.ts`, `uSignSpin` in `FanSigns.tsx`: im Sprung zum letzten Schlag eine halbe Drehung um den Stiel, Schrift zur Band – das Publikum sieht die leere Rückseite –, kurz gehalten, dann weiter herum); **Schild verbeugt sich** ✅ (`signBowAt` in `lib/stage/name-calls.ts`: solange die Schrift zur Band zeigt, kippt das Schild mit der Oberkante kurz nach vorn und wieder gerade, bevor es sich weiterdreht); **Klatschen über dem Kopf** ✅ (`gNear` und `overheadClap` in `components/stage/crowd/shared.ts`: zur Verbeugung des Schilds reißen die Nachbarn eines Schilderträgers der vordersten Reihe die Arme hoch, die Hände treffen sich, wenn das Schild am tiefsten geneigt ist); **Schild wippt zurück** ✅ (`signWiggleAt` in `lib/stage/name-calls.ts`, `uSignWiggle` in `FanSigns.tsx`: nach dem Klatschen der Nachbarn kippt das Schild der vordersten Reihe kurz zum einen, dann zum anderen Nachbarn); **Daumen hoch** ✅ (`thumbsUpAt` in `lib/stage/name-calls.ts`, `uThumbs` im Menge-Shader: nach dem Wippen des Schilds recken die Nachbarn kurz den rechten Arm schräg nach vorn oben zum Schilderträger, vor der Landung wieder unten); **Hand mit Daumen** ✅ (`THUMB_SIZE` in `components/stage/crowd/shared.ts`): die rechte Hand im Publikum hat einen Daumen, der nur beim Daumen hoch herausklappt (sonst auf einen Punkt in der Hand gezogen) – hängend zeigt er nach vorn, beim Daumen-hoch-Winkel nach oben; **Dank-Nicken der Schildhalter** ✅ (`signThanksAt` in `lib/stage/name-calls.ts`): nach dem Daumen hoch erst zum linken, dann zum rechten Nachbarn – Kopf dreht und nickt, das Schild neigt sich mit (von hinten verdeckt es den Kopf); **Schulterklopfen** ✅ (`shoulderPatAt` in `lib/stage/name-calls.ts`, `pat()` im Publikums-Shader: zum Dank-Nicken lässt der Nachbar, dem der Schildhalter gerade zunickt, dessen Ellbogen los, hebt den Arm seitlich zur Schulter und klopft zweimal – erst links, dann rechts); **Einfedern beim Klopfen** ✅ (`PAT_DIP`, `patDip()` im Publikums-Shader und in `FanSigns.tsx`: bei jedem Klopfer federt der Schildhalter mit seinem Schild kurz ein paar Zentimeter in den Knien ein); **Zurückklopfen** ✅ (`patBackAt` in `lib/stage/name-calls.ts`, `patBack` in `components/stage/crowd/shared.ts`: nach dem Schulterklopfen nimmt der Schilderträger eine Hand vom Stiel und klopft dem Nachbarn einmal zurück, das Schild kippt dabei leicht zur freien Seite); **Schulterzucken** ✅ (`PAT_SHRUG` in `lib/stage/name-calls.ts`, `shrug` in `components/stage/crowd/shared.ts`: unter dem Klaps des Schilderträgers zieht der Nachbar die Schulter auf dessen Seite kurz hoch); **Lachen** ✅ (`signLaughAt` in `lib/stage/name-calls.ts`, Kopf im Publikums-Shader und Schild in `FanSigns.tsx`: beim Zurückklopfen legt der Schilderträger lachend den Kopf in den Nacken und gluckst ein paarmal, sein Schild kippt mit); **Nachbar lacht zurück** ✅ (`neighborLaughAt` in `lib/stage/name-calls.ts`: kurz nach dem Schilderträger legt der Nachbar den Kopf in den Nacken und gluckst mit, etwas verhaltener) | Beide stoßen danach kurz mit den Schultern aneinander | S |
| ✅ **Bewegungsebenen über dem Clip**: Grundgroove im persönlichen **Tanzstil** (`lib/dance/style.ts`: lässig hinter dem Schlag und wiegend, präzise scharf, verspielt mit Akzenten auf dem „und“, energiegeladen groß), skaliert mit dem **Spannungsbogen** des Songs; **Akzente** nach einer kleinen Grammatik (`lib/dance/accents.ts`: ein Motiv und ein Muster je Phrase, jeder zweite Takt, Lead beginnt – Crew greift einen Schlag später auf oder antwortet mit der Gegenseite; mit Mikrofon löst die Snare aus); **Innehalten** im Blackout-Takt vor dem großen Einsatz; **Publikum als Partner** (Lead fordert im letzten Vorrefrain zum Klatschen auf, das Publikum steigt zwei Schläge später ein); **Kamera**: die Figur im Fokus schaut in der Nahaufnahme in die Kamera | | M |
| ✅ **Breaks aus der Audioanalyse** (`BreakDetector` in `lib/audio/dynamics.ts`, `lib/dance/pauses.ts`): bricht die Energie mitten im lauten Teil weg (0,35–8 s), frieren alle ein – Clip, Groove und Akzente stehen, das Publikum hört auf zu springen und reckt die Hände. Live gehört wirkt der Break mit der Erkennung (~0,3 s); das Song-Gedächtnis merkt sich Beginn und Länge, ab dem nächsten Abspielen (bestätigt ab zwei Messungen) frieren alle punktgenau mit dem letzten Ton ein und das Publikum jubelt bei der Rückkehr der Musik – auch ohne Mikrofon. **Licht im Break** (`withPause`, `spotInPause` in `lib/stage/lights.ts`): Moving Heads, Wand, Gegenlicht und externe Lampen gehen auf 12 %, Laser und Strobe aus; nur der Spot bleibt – heller und warmweiß – auf dem Lead | | M |
| ✅ **Duett-Dialog bei Feature-Songs** (`lib/dance/duet.ts`, aus den Lyrics: wer singt welche Zeile): wechseln sich die Sänger Zeile um Zeile ab (höchstens 2,5 s Pause), stehen beide vorn links und rechts vom Lead-Platz, drehen sich zueinander und singen sich an – statt bei jeder Zeile die Plätze zu tauschen; bei jedem Sängerwechsel reicht der Bisherige mit der freien Hand an den Nächsten weiter. **Unisono** ✅: gemeinsam gesungene Zeilen (im Liedtext als Gruppe markiert oder beide Sänger zur selben Zeit) – beide rücken Schulter an Schulter in die Mitte, singen nach vorn ins Publikum, beide Münder singen mit. **Mehrstimmig** ✅: Harmonie- und Hintergrundstimmen (TTML `x-bg`) singt, wer die Zeile nicht selbst singt (Crew und der andere Sänger, etwas leiser als die Hauptstimme); im Karaoke stehen sie klein und kursiv in Klammern hinter der Zeile und leuchten Wort für Wort auf. **Eigener Sänger** ✅: nennt der Liedtext einen eigenen Sänger für die Hintergrundstimme (`ttm:agent` am x-bg-Span), singt nur er sie (fast voll) und sie leuchtet in seiner Farbe; eine Gruppe heißt alle Sänger. **Auf der Bühne** ✅ (`backingWindows` in `lib/dance/lipsync.ts`): wer eine Hintergrundstimme singt, nimmt das Mikro an den Mund (Sänger) bzw. hält die Hand ans Ohr (Crew) – mit kurzer Rampe ein und aus, solange er nicht selbst die Hauptstimme singt; **ein Sänger rückt dafür zur Hauptstimme** ✅ (`backingPositions`, bis 0,6 m, nie näher als 1,1 m), die Crew bleibt am Platz, und **dreht sich halb zur Hauptstimme** ✅ (`backingTurn`, 60 % des Winkels – offen zum Publikum); **die Hauptstimme wendet sich zur Antwort kurz um** ✅ (`answerTurn`: zum Einsatz der Hintergrundstimme einen Schlag lang zum Sänger, dann wieder nach vorn); **die Crew wiegt sich zur Antwort** ✅ (`BACKING_SWAY` in `Avatar.tsx`): wer die Hintergrundstimme mitsingt, ohne Mikro, schwingt seitlich im Halbtakt; **im Refrain klatscht sie dazu** ✅ (`backingClapAt`): auf 2 und 4 vor der Brust statt der Hand am Ohr; **das Publikum klatscht mit** ✅ (`crewClapAt` → `crowdAt`, einen Schlag später); **das Publikum singt die Hintergrundstimme mit** ✅ (`crowdBackingAt`, 60 % des Mitsing-Moments); **die Menge hebt beim Mitsingen die Handys** ✅ (`SING_PHONES`, `BACKING_PHONES` in `lib/stage/crowd.ts`): im Mitsing-Moment filmt jeder Zweite, bei Hintergrundstimmen gut ein Drittel, und alle schwenken mit; **Feuerzeuge und Taschenlampen schwenken im Takt** ✅ (`uSwing` in `components/stage/crowd/shared.ts`): bei Balladen schwingen alle erhobenen Lichter gemeinsam (links auf 1, rechts auf 3), gut jeder Dritte hält statt des Feuerzeugs die Handy-Taschenlampe hoch (kalt, ruhig, größer); **Lichtermeer an leisen Stellen** ✅ (`quietAt`, `QUIET_PHONES` in `lib/stage/audio-map.ts`, nur mit Mikrofon): je leiser es wird, desto mehr Handys und Feuerzeuge gehen hoch – bis 90 % der Menge, nicht im Moshpit; **Wiedereinsatz** ✅ (`quietMemoryAt`, `QUIET_RELEASE_MS`): kommt die Musik nach der leisen Stelle zurück, gehen die Lichter schlagartig runter und die Hände hoch – das Gedächtnis der leisen Stelle klingt in 2,5 s Songzeit ab; **die Kamera schneidet dazu aufs Publikum** ✅ (`quietSurge`, `SURGE_CUT`): solange das Gedächtnis der leisen Stelle die jetzige Stille um mehr als 0,35 übersteigt, zeigt sie hart die Menge; **die Strahler blitzen dazu einmal auf** ✅ (`withSurgeFlash`, `SURGE_FLASH_BEATS` in `lib/stage/lights.ts`): Blinder und Moving Heads gehen zum Einsatz voll an und klingen über anderthalb Schläge ab – ein einziges Aufleuchten, kein Strobe; externe Lampen (Govee) blitzen mit; **die Menge jubelt hörbar auf** ✅ (`playSurgeCheer`, `surgeCheerEnvelope`, Signal `LightFrame.surge`): mit Publikumsgeräuschen brandet zum Blitz ein kurzes helles Jubel-Rauschen auf, dazu „Wuh!“-Rufe und zwei Pfiffe, im Raum der Bühne; **Countdown vor dem Wiedereinsatz** ✅ (`countdownStarts`, `countdownSchedule`, `playCountdown`): in bekannten Breaks (Song-Gedächtnis) ab vier Schlägen Länge ruft die Menge mit Publikumsgeräuschen „Drei! Zwei! Eins!“, immer lauter, die „Eins“ auf dem letzten Schlag vor dem Einsatz; **die Menge zählt mit** ✅ (`countdownAt` in `lib/dance/pauses.ts`, `COUNTDOWN_HANDS` in `lib/stage/crowd.ts`): zu jeder Zahl gehen mehr Arme hoch (85 %, 95 %, alle) und die Menge federt auf den Schlag – Ton und Bild aus derselben Rechnung; **die Zahlen stehen groß im Bild** ✅ (`LightFrame.countdown`): dieselbe Anzeige wie vor geplanten Höhepunkten zählt „3, 2, 1“, jede Ziffer leuchtet auf ihrem Schlag auf; **die LED-Wand blitzt zur „Eins“ weiß** ✅ (`countdownFlash`, `withCountdownFlash` in `lib/stage/lights.ts`): beide Wandfarben gehen auf Weiß, voll hell, und klingen im Schlag ab – nach dem Abdunkeln des Breaks, damit der Blitz zu sehen ist; externe Lampen blitzen mit; **Konfetti zum Einsatz** ✅ (`BREAK_KONFETTI_MS` in `planEffects`): nach einem bekannten Break mit Countdown schießen die Konfetti-Kanonen genau auf den Einsatz – nur auf Bühnen mit Konfetti-Kanonen und nicht doppelt, wenn dort ohnehin Konfetti fliegt; **ohne Konfetti-Kanonen ein CO2-Stoß** ✅: Bühnen mit CO2, aber ohne Konfetti schießen zum Einsatz eine Nebelsäule (nicht doppelt zu einem Knall am selben Einsatz); **Strahler im Break** ✅ (`breakSweepAt`, `withBreakSweep` in `lib/stage/lights.ts`): über einen bekannten Break (ab zwei Schlägen) fahren die Moving Heads langsam auf die Bühnenmitte zusammen, zum Einsatz reißen sie in einem Viertelschlag auseinander, schießen über ihre Plätze hinaus und federn über einen Schlag zurück; **Laser zeichnen den Countdown** ✅ (`laserCountdownAt`, `laserStrokes`, `LASER_DIGITS`, `Lasers` in `components/stage/Lights.tsx`): auf Bühnen mit Lasern schreiben die Strahlen jede Ziffer in einem halben Schlag Strich für Strich als Siebensegment auf die Rückwand – die Strahlen laufen auf die Striche, die Striche leuchten in der Laserfarbe; **Laser schreiben den Songtitel** ✅ (`laserTitleAt`, `withLaserTitle` in `lib/stage/lights.ts`, Titelfläche in `Lasers`): zum Einsatz nach einem bekannten Break mit Countdown schreiben die Laser den Titel einen Takt lang von links nach rechts als Umrissschrift auf die Rückwand – die Strahlen treffen die Schreibkante –, er steht einen Takt und blendet über zwei Schläge aus; **Laser schreiben den Lead-Namen** ✅ (`laserLeadAt` in `lib/stage/lights.ts`): zum Abgang schreiben die Laser den Namen des Leads einen Takt lang auf die Rückwand, während die Menge die Namen ruft; er steht bis kurz vor Schluss und blendet in den letzten zwei Schlägen aus; **Laser-Herz** ✅ (`laserHeartAt`, `LASER_HEART` in `lib/stage/lights.ts`): zum Einsatz des letzten Refrains zeichnen die Laser in einem Zug ein Herz aus 16 Strichen auf die Rückwand (ein Takt), es steht zwei Takte und blendet über zwei Schläge aus; **Laser-Blitz** ✅ (`laserBoltAt`, `LASER_BOLT` in `lib/stage/lights.ts`): zum Drop (bekannt aus dem Song-Gedächtnis oder live gemessen) zucken die Laser in einem Viertelschlag einen Zickzack-Blitz auf die Rückwand, er steht zwei Schläge und erlischt im dritten; **Laser-Stern beim Namensruf** ✅ (`laserStarAt`, `LASER_STAR` in `lib/stage/lights.ts`: Fünfzack über dem Gerufenen, in einem Zug während des Rufs, wechselt zum nächsten, der letzte steht zwei Schläge; teilt sich die Strahlen mit dem Namen des Leads); **Laser-Ausrufezeichen zur Zugabe** ✅ (`laserBangAt`, `LASER_BANG`, `besideWriting` in `lib/stage/lights.ts`: vom „Zu“ bis zum „be!“ gezeichnet, rechts hinter dem Namen des Leads, steht bis zum Songende); **Laser-Rahmen um den Namen** ✅ (`frame` in `laserLeadAt`, `leadFrameSegs`, `strokesOf` in `lib/stage/lights.ts`: im letzten Takt in zwei Schlägen ein Rechteck um Name und „!“, die Strahlen folgen der Spitze); **Rahmen blitzt zum letzten Schlag** ✅ (`flash` in `laserLeadAt`, `lib/stage/lights.ts`: Striche kurz breiter und fast weiß, klingt mit 220 ms ab); **Laserfächer zum Applaus** ✅ (`fan` in `laserLeadAt`, `LASER_FAN` in `lib/stage/lights.ts`: kurz nach dem Blitz lösen sich die Strahlen vom Rahmen und fächern weit nach vorn und zur Seite übers Publikum); **Fächer schwenkt übers Publikum** ✅ (`sweep` in `laserLeadAt`, `leadSweepAt` und `leadFlashMs` in `lib/stage/lights.ts`: der Rahmen blitzt jetzt auf, sobald er sich schließt – zwei Schläge vor Schluss –, damit der geöffnete Fächer bis zum Songende weich von links nach rechts ziehen kann); **Strahlen fallen zusammen** ✅ (`collapse`, `out`, `leadCollapseAt` und `LASER_POINT` in `lib/stage/lights.ts`: im letzten halben Schlag laufen alle Strahlen auf einen Punkt mitten im Publikum zusammen und erlöschen; der Schwenk endet davor); **Lichtfleck am Treffpunkt** ✅ (`spot` in `leadCollapseAt`, `lib/stage/lights.ts`; zwei leuchtende Sprites in `Lasers`, kein echtes Licht): wo die Strahlen zusammenfallen (`LASER_POINT`, jetzt knapp über den Händen), flammt ein weicher Fleck in der Laserfarbe auf und verglimmt schneller als die Strahlen; **Hände im Lichtfleck** ✅ (`uSpot`, `uSpotColor` im Publikums-Shader von `components/stage/crowd/Crowd.tsx`, `SPOT_HAND_RADIUS` in `lib/stage/lights.ts`): solange der Fleck glimmt, leuchten Hände und Unterarme im Umkreis (5,5 m, wie Licht nach außen rasch schwächer) in der Laserfarbe, der Rest der Leute nur schwach; nur wo die Bühne Laser hat; **Funken aus den Händen** ✅ (`spotSpark`, `SPARK_COUNT` in `lib/stage/lights.ts`; Punkte in `Lasers`, kein Licht): ab dem Zusammenfallen der Strahlen steigen 24 weiche Funken in Laserfarbe versetzt aus den Händen rund um den Fleck auf, treiben leicht zur Seite, flackern und verglühen (bis zum Songende bleibt dafür nur ein halber Schlag – sie steigen deshalb zügig); **Funken-Herz** ✅ (`spotSpark` mit `windowMs`, `sparkHeartPoint` in `lib/stage/lights.ts`): nach dem Aufsteigen ziehen die nun 32 Funken über den vorderen Reihen zu einem gut 1 m breiten Herz zusammen (geschlossen nach 60 % der Zeit bis Songende), leuchten dort ruhig und heller und verglühen in den letzten 15 % alle zugleich – etwas weiter zur Bühne als der Lichtfleck, sonst füllt es in der nahen Kamera das halbe Bild; **Herzschlag** ✅ (`sparkPulseAt` in `lib/stage/lights.ts`): das geschlossene Herz schlägt einmal – kurz 30 % größer um seine Mitte und heller –, bevor es verglüht. Der letzte Klatscher liegt einen Schlag vor Songende, das Herz entsteht erst danach; es schlägt deshalb für sich, zwischen Schließen und Verglühen; **Lichtfleck blitzt mit** ✅ (`pulse` in `leadCollapseAt`, `lib/stage/lights.ts`): zum Herzschlag wird der Kern des Flecks weiß und etwas größer, die Hände darunter leuchten heller mit; der farbige Hof bleibt farbig (ein weißer Hof überstrahlt im Nachglühen das ganze Bild); **Umriss des Herzens** ✅ (`heartOutlineAt`, `heartOutline` in `lib/stage/lights.ts`, 40 dünne Striche in `Lasers`): sobald das Funken-Herz geschlossen ist, ziehen die Laser seinen Umriss Strich für Strich nach – ganz gezogen genau zum Herzschlag, dann (mit dem Herzschlag vergrößert) verglüht er mit den Funken; **Herz zerfällt** ✅ (`heartCrumble` in `lib/stage/lights.ts`: nach dem Herzschlag schrumpft jeder Strich des Umrisses zum Funken und fällt, jeder etwas anders schnell und seitlich treibend, bis in die vorderen Reihen; verglüht bis Songende); **Funken in den Händen** ✅ (`heartRainAt` und `HEART_RAIN_RADIUS` in `lib/stage/lights.ts`, `uRain` im Menge-Shader: sobald die Funken unten sind, leuchten die Hände unter dem Herz warm in der Laserfarbe und klingen bis Songende ab); **Hände als Schale** ✅ (`gCup` in `components/stage/crowd/shared.ts`, `uRain` aus `heartRainAt`: unter dem zerfallenen Herz lassen die Leute die Nachbarn los und halten die leuchtenden Hände zusammengelegt vor dem Gesicht hoch); **Funke aus der Schale** ✅ (`cupSparkAt` in `lib/stage/lights.ts`, ein leuchtender Strich in `Lasers`: zum letzten Ton steigt aus den Händen unter dem Herz ein einzelner Funke senkrecht bis dorthin, wo das Herz war); **Stern aus dem Funken** ✅ (`starBurstRays` und `STAR_BURST_RAYS` in `lib/stage/lights.ts`: oben angekommen zerplatzt der Funke in acht gleich lange Strahlen rundum, die schnell herausschießen und verglühen – im selben Zeichenaufruf wie der Funke); **Sternstrahlen in Armband-Farben** ✅ (`starRayTint` in `lib/stage/lights.ts`): reihum aus dem Weiß des Funkens in die drei Farben der LED-Armbänder, Farbe je Instanz – weiter ein Zeichenaufruf; **Armbänder unter dem Stern** ✅ (`starRayAbove`, Crowd.tsx): färbt sich ein Strahl ein, blitzen die Armbänder der Leute darunter in seiner Farbe auf – weiter seitlich der flachere Strahl; **Glitzer aus dem Stern** ✅ (`starGlitter` in `lib/stage/lights.ts`, Punktwolke in `components/stage/Lights.tsx`: beim Zerplatzen lösen sich 40 Flitter von den Strahlspitzen, fliegen kurz nach außen und rieseln flatternd und funkelnd bis zum Songende auf die Köpfe, in der Farbe ihres Strahls); **Glitzer auf den Köpfen** ✅ (`starGlitterHeadsAt` in `lib/stage/lights.ts`, Körper-Shader in `components/stage/crowd/Crowd.tsx`: sobald die Flitter auf Kopfhöhe ankommen, funkeln Haare und Kappen unter dem Stern in einzelnen Pünktchen in den Strahlfarben, aus der Songzeit; die Flitter fallen dafür etwas schneller); **Blick zum Stern** ✅ (`starGlitterLookAt` in `lib/stage/lights.ts`, Kopf im Publikums-Shader: wer unter dem Stern Glitzer abbekommt, legt beim ersten Flitter kurz den Kopf in den Nacken); **Hand nach dem Glitzer** ✅ (`STAR_GLITTER_REACH` in `lib/stage/lights.ts`, `gGlit` in `components/stage/crowd/shared.ts`: wer unter dem Stern hochschaut, streckt je nach Person die linke oder rechte Hand nach den Flittern); **Flocke gefangen** ✅ (`starGlitterCatchAt` in `lib/stage/lights.ts`, Arm im Publikums-Shader: nach dem Hochgreifen zieht die Hand die Flocke zur Brust); **Flocke zeigen** ✅ (`starGlitterShowAt` in `lib/stage/lights.ts`: die gefangene Hand öffnet sich zur Seite, der Kopf schaut mit hin); **Finale gestreckt** ✅ (`COLLAPSE_BEATS` 3,5 Schläge für Lichtfleck, Funken-Herz und Stern, `SIGN_CHAIN_BEATS` für den Dank der Schilderträger – vorher lief der Stern nur ≈ 15 ms vor Songende); **Zur Flocke beugen** ✅ (`starGlitterLeanAt` in `lib/stage/lights.ts`, `glitLean` in `toWorld` im Publikums-Shader: wer selbst keine Flocke zeigt – die mit dem Handy –, beugt sich kurz danach zur Mitte des Glitzers, Handy und Armband gehen mit); **Flocke fotografieren** ✅ (`starGlitterSnapAt` und `glitterSnapFlash` in `lib/stage/lights.ts`, Shader der Handys in `Crowd.tsx`: jeder Vorgebeugte lässt sein Display einmal weiß aufblitzen, jeder zu einem eigenen Zeitpunkt); **Blick aufs Display** ✅ (`glitterSnapLook` in `lib/stage/lights.ts`, `glitPeek` im Publikums-Shader: nach dem eigenen Blitz nickt jeder Fotograf aufs Display, bis das Vorbeugen endet) | Die Fotografen zeigen das Foto dem Nachbarn (Display zur Seite gedreht) – passt in den Demos nicht: das Vorbeugen ist nur ≈ 130 ms deutlich zu sehen, nach Blitz und Blick blieben ≈ 40–60 ms; erst mit längerem Stern-Finale | M |
| ✅ **Stöcke treffen die Felle** (`drumSticks` und `KIT` in `lib/stage/musicians.ts`, `playDrums` in `components/stage/Avatar.tsx`): der Schlagzeuger hält zwei Stöcke; rechts Ride in Achteln (ruhig: Viertel), links Snare auf 2 und 4 und Crash zum Phrasenbeginn, in den letzten zwei Schlägen jeder Phrase ein Fill über die Toms. Im Moment des Schlags liegt die Spitze auf dem Fell – genau wenn es aufleuchtet –, dazwischen holt die Hand aus. Becken auf Brusthöhe des sitzenden Schlagzeugers. **Bassdrum-Fuß** ✅ (`kickPedal`, `PEDAL`): ein Pedal mit Schlägel trifft das Fell genau beim Bassdrum-Schlag (vorher durchgetreten, danach zurückgefedert), der rechte Fuß tritt mit; mit Mikrofon beim gehörten Schlag. **Stöcke mit Mikrofon** ✅: links die gehörte Snare, rechts die gehörte Hi-Hat auf dem Ride – Spitze im Moment der Erkennung auf dem Fell, dann ausgeholt bereit; nach zwei Takten ohne Schlag wieder das Raster. **Toms und Becken mit Mikrofon** ✅: gehörte Toms im Wechsel beider Hände (Tom 1 links, Tom 2 rechts, wie ein Fill), gehörtes Becken mit der linken Hand am Crash; das Becken schwingt dann zum gehörten Schlag statt nach der Songstruktur (acht Takte lang). **Tom-Felle leuchten** ✅ (`tomHits`): beim Treffer glüht das Fell kurz auf – im Fill genau beim Stockschlag, mit Mikrofon beim gehörten Tom. **Standtom mit Mikrofon** ✅: sein Grundton (80–130 Hz) überwiegt den Tiefbass der Bassdrum und die Grundtöne der hängenden Toms – die rechte Hand spielt es, sein Fell leuchtet. **Ride und Hi-Hat getrennt** ✅: das Ride ist der Glockenton zwischen 5 und 7 kHz ohne das Band darüber (sonst Crash); das Kit hat eine Hi-Hat, die rechte Hand spielt gehörte Hi-Hat und gehörtes Ride überkreuzt, die Becken schwingen je mit ihrem Schlag. **Offene Hi-Hat** ✅: ein Sechzehntel nach dem Schlag wird nachgehört – klingt das Hi-Hat-Band noch (weniger als 18 dB gefallen), war sie offen; das obere Becken hebt sich dann ab und schließt langsam. **Hi-Hat-Fuß** ✅ (`hihatPedal`, `HAT_PEDAL`): die Hi-Hat steht jetzt über dem linken Fuß (+x), der ihr Pedal auf 2 und 4 tritt – die Becken schließen dabei; mit Mikrofon ist das Pedal unten, solange die Hi-Hat geschlossen gehört wird, und hebt sich bei offener. **Besen bei ruhigen Balladen** ✅ (`brushesFor`, höchstens 90 BPM und kein Teil auf voller Energie): der Schlagzeuger hält Besen mit Drahtfächer, die linke Hand wischt einen Kreis je Takt über die Snare, die rechte tippt nur halb so hoch; **Funkenspur** ✅ (`brushAngle`, `brushTrail` in Band.tsx): ein Viertelkreis glimmt hinter dem Besen auf dem Fell nach – als niedrige leuchtende Wand, flach sähe man ihn aus der Bühnenkamera nicht. **Snare links neben Tom 1** ✅ (`KIT.snare`), von vorn sichtbar. **Nahaufnahme im Schlagzeug-Solo** ✅ (`cameraAt(…, { drums: true })`, `DRUM_FOV`): Tele von vorn über die Köpfe der Tänzer aufs Kit, zieht über das Solo langsam enger; **im Takt geschnitten** ✅ (`drumCymbalAt`, `drumCymbals`): jeder zweite Takt geht hart ganz nah aufs Becken – erst Crash, dann Ride; **mit Mikrofon auf den gehörten Crash** ✅ (`crashHeardMs`, `CYMBAL_HOLD_BARS`): ein gehörter Crash schneidet sofort aufs Becken und ersetzt den Raster-Crash, das Ride bleibt im Raster (es läuft als Zeitgeber durch); **Snare-Wirbel** ✅ (`snareRollStep` in `lib/audio/drums.ts`, `snareRollAt`): vier Snare-Schläge im Abstand von höchstens 170 ms gelten als Wirbel – die Kamera geht dann ganz nah aufs Snare-Fell, bis er verklingt; **die Stöcke wirbeln mit** ✅ (`rollSticks`, `ROLL_STROKE_MS`): beide Spitzen über der Snare, Hände im Wechsel, ein Schlag je 110 ms und nur flach ausgeholt; **das Fell zittert mit** ✅ (`rollGlow`, `rollSince`): sein Leuchten flackert mit jedem Stockschlag beider Hände und fällt dazwischen nie unter die Hälfte; **der Wirbel endet auf dem Becken** ✅ (`rollCrashSince`, `ROLL_CRASH_MS`): ein gehörter Crash bis 300 ms nach dem letzten Wirbelschlag – beide Hände schlagen ihn zusammen und holen gemeinsam aus, das Fell hört sofort auf zu flackern; **die Kamera geht mit** ✅ (`rollEndCrash`, `ROLL_CRASH_HOLD_BARS` in `lib/dance/evaluate.ts`): sie schneidet sofort von der Snare aufs Crash und bleibt zwei Takte dort (ein einzelner Crash: einer); **das Becken schwingt aus** ✅ (`ROLL_CRASH_RING_BARS`): ein Crash, mit dem ein Wirbel endet, schwingt und leuchtet zwei Takte lang nach (statt 0,6 s); **abgestoppter Crash** ✅ (`chokeAt`, `lastCrashMs`, `CHOKE_BEATS`): setzt höchstens einen Schlag nach einem Crash (gehört oder nach dem Raster) ein Break ein, greift die Hand an den Beckenrand und hält es fest – es schwingt und leuchtet nicht mehr, bis die Musik zurückkommt; **Crash zum Einsatz** ✅ (`entryCrashSince`, `ENTRY_CRASH_BEATS`): auf den Einsatz nach einem bekannten Break schlagen beide Hände zusammen das Crash, das Becken schwingt und leuchtet auf; **Sprung zum Einsatz** ✅ (`entryJumpAt`, `ENTRY_JUMP_BEATS`, `ENTRY_JUMP_HEIGHT` in `lib/stage/musicians.ts`): Gitarrist und Bassist springen einen halben Schlag vor dem Einsatz 30 cm hoch ab und landen genau auf der „Eins“, der Schlagzeuger bleibt sitzen; **der Keyboarder reißt die Hände hoch** ✅ (`entryHandsUpAt`): im letzten Schlag vor dem Einsatz fliegen beide Hände über den Kopf und schlagen genau auf der „Eins“ wieder in die Tasten; **der DJ zählt mit** ✅ (`djCountAt`): im Countdown hebt er die Hand vom Plattenteller und stößt sie zu „3, 2, 1“ jedes Mal höher in die Luft, auf der „Eins“ des Einsatzes liegt sie wieder auf der Platte; **Finger einzeln gebeugt** ✅ (`findHand`, `curlFingers` in `components/stage/pose.ts`, `countFingers`): alle Figuren teilen ein Skelett mit zwei Gliedern je Finger – Finger beugen sich um ihre lokale X-Achse, der Daumen um Z (legt sich an die Hand); der DJ zeigt 3, 2, 1 mit Zeige-, Mittel- und Ringfinger, der Rest zur Faust; **Zeigefinger beim „Alle zusammen!“** ✅ (`POINT_FINGERS` in `lib/stage/musicians.ts`): der Lead hält das Mikrofon ins Publikum und zeigt mit der freien Hand, nur der Zeigefinger gestreckt; **Gitarrengriffe** ✅ (`GUITAR_CHORDS`, `chordFingersAt` in `lib/stage/musicians.ts`): die Greifhand wechselt mit jeder Lage (alle acht Schläge) den Griff, jeder Finger einzeln gebeugt (einer davon ein Barré), beim Wechsel gleiten die Finger kurz; der Bass greift mit gleich gebeugten Fingern; **Bass zupfen** ✅ (`pluckFingersAt` in `lib/stage/musicians.ts`): die Anschlaghand des Bassisten zupft je Achtel abwechselnd mit Zeige- und Mittelfinger, der andere wartet leicht gebeugt, Ring- und kleiner Finger eingerollt; **Stock wirbeln** ✅ (`stickTwirlAt` in `lib/stage/musicians.ts`): im Takt vor dem Finale-Einsatz hebt der Schlagzeuger die rechte Hand, der Stock dreht sich zwei Mal wie ein Propeller um sie und ist einen halben Schlag vor dem Einsatz wieder gefangen; **Stockwurf zum Schlussakkord** ✅ (`stickThrowAt`, `stickFlight` in `lib/stage/musicians.ts`, `throwStick` in `components/stage/Avatar.tsx`: einen Schlag vor dem Ende des Abschiedsgrußes fliegt der rechte Stock im flachen Bogen und sich überschlagend in die vorderen Reihen, gefangen weg bis Songende); **Fan reckt den Stock** ✅ (`fanStickAt` in `lib/stage/musicians.ts`: gelandet aufrecht, in 300 ms über den Kopf gehoben, im Takt geschwenkt bis Songende); **Plektrum-Wurf** ✅ (`pickThrowAt` in `lib/stage/musicians.ts`, `flyPick` in `components/stage/Avatar.tsx`: einen Schlag nach Beginn des Abschiedsgrußes fliegt ein leuchtendes Plektrum aus der Anschlaghand flach zur Mitte der vorderen Reihen, nur im Flug sichtbar); **Plektrum des Bassisten** ✅ (`pickThrowAt(…, bass)` in `lib/stage/musicians.ts`: einen Schlag nach dem des Gitarristen, rechts der Mitte in die vorderen Reihen); **Glitzer des Keyboarders** ✅ (`glitterThrowAt`, `glitterHandAt` und `glitterFlake` in `lib/stage/musicians.ts`: zum Abschiedsgruß holt er mit der rechten Hand über den Kopf aus und wirft 48 bunte Flitter, die auseinanderfliegen, glitzern und langsam sinken); **DJ dreht den Regler zu** ✅ (`djFinaleAt` und `DJ_KNOB` in `lib/stage/musicians.ts`, Regler am Mischpult in `components/stage/Band.tsx`: im Abschiedsgruß zwei Schläge beide Arme hoch, dann dreht die rechte Hand den Regler zu, die Front des Pults verlischt; der Regler bleibt bis zum Songende zu); **DJ legt die Kopfhörer um den Hals** ✅ (`djPhonesAt` und `phonesPath` in `lib/stage/musicians.ts`, `addDjHeadphones` in `components/stage/Accessories.ts`: der DJ trägt eigene Kopfhörer; zwei Schläge vor dem Abschiedsgruß greift er an die Ohrmuscheln, hebt sie ab und legt sie um den Hals, wo sie bis zum Songende bleiben); **Deckel zu** ✅ (`keyboardLidAt`, `lidEdge` in `lib/stage/musicians.ts`; Deckel in `Keyboard`, `components/stage/Band.tsx`): nach dem Glitzer greift der Keyboarder an den Deckel (Scharnier hinten), klappt ihn in einem Schlag über die Tasten und legt beide Hände flach darauf; die Tastengruppen leuchten dann nicht mehr; **Tipp auf den Deckel** ✅ (`keyboardTapAt` in `lib/stage/musicians.ts`, Leuchtkante in `Keyboard`): zum letzten Ton (geht die Band in die Reihe: kurz bevor er losgeht, `keyboardTapMs`) hebt die rechte Hand ab und tippt mit dem Zeigefinger auf den geschlossenen Deckel; die Leuchtkante am Deckel und die Leiste vorn am Keyboard blitzen weiß und breit auf und klingen in 0,4 Schlägen ab; **Bass zugedreht** ✅ (`bassVolumeAt`, `BASS_KNOB` in `lib/stage/musicians.ts`; Regler und Saiten in `Guitar`, `components/stage/Band.tsx`): der gehaltene Bass hat leuchtende, schwingende Saiten und einen Lautstärkeregler; zum Schluss greift die Anschlaghand an den Regler und dreht ihn über gut zwei Schläge auf null – die Saiten erlöschen; am Platz nach dem Abschiedsgruß, beim Gang in die Reihe direkt davor; **Vibrato zum Schluss** ✅ (`guitarVibratoAt` in `lib/stage/musicians.ts`, `shakeGuitar` und `holdGuitar` in `components/stage/Avatar.tsx`, letzte Saite in `Guitar` in `components/stage/Band.tsx`): die Greifhand rutscht hoch an den Hals und bebt mit 6 Hz quer zur Saite, die Anschlaghand ruht, die Gitarre zittert um den Korpus mit und eine einzelne Saite leuchtet warm und schwingt breit, beides klingt über gut drei Schläge aus; am Platz nach dem Abschiedsgruß bis zum Hochreißen, beim Gang in die Reihe direkt vor dem Gruß; **Rücken an Rücken** ✅ (`backToBackAt` und `backToBackSpot` in `lib/stage/musicians.ts`, im Avatar): Gitarrist und Bassist gehen in zwei Schlägen vor das Schlagzeug, drehen sich zur Seite (Rücken zueinander, halb zum Publikum) und lehnen sich leicht zurück; dort klingt die Gitarre im Vibrato und der Bass mit dem Regler aus. Bleibt die Band am Platz, bleiben sie dort bis zum Songende; geht sie in die Reihe, gehen sie vor dem Abschiedsgruß zurück an ihre Plätze (das Vibrato klingt auf dem Rückweg aus); **Schlussbecken** ✅ (`finalChokeAt` in `lib/stage/musicians.ts`, `drumSticks` mit `finalJoins`, Becken in `components/stage/Band.tsx`): zu Beginn des Vibratos holt er links aus, schlägt ein letztes Mal das Crash, lässt es einen Dreiviertelschlag schwingen und leuchten und greift dann den Rand – das Becken steht still, während Gitarre und Bass verklingen. In Funkenflug verdecken ihn beim Schlag Gitarrist und Bassist (Rücken an Rücken davor); **Platz fürs Schlussbecken** ✅ (`backToBackAsideAt`, `BACK_TO_BACK_ASIDE` in `lib/stage/musicians.ts`): beim Ausholen tritt der Gitarrist 30 cm nach links, der Bassist 55 cm nach rechts am Schlagzeuger vorbei; nach dem Abstoppen rücken sie wieder Rücken an Rücken. Bleibt die Band am Platz, sind sie beim Schlag noch auf dem Weg zueinander – sie kommen versetzt an und rücken danach zusammen; **Nicken nach dem Abstoppen** ✅ (`drummerNodAt` in `lib/stage/musicians.ts`: mit der Hand am Becken dreht der Schlagzeuger den Kopf zum Gitarristen, nickt, dann zum Bassisten, nickt); **Zurücknicken** ✅ (`nodBackAt` in `lib/stage/musicians.ts`: kurz nach seinem Nicken schaut der Gitarrist über die rechte, dann der Bassist über die linke Schulter zum Schlagzeug und nickt; erst danach rücken sie wieder zusammen); **Hals hoch** ✅ (`neckLiftAt` in `lib/stage/musicians.ts`: nach dem Zurücknicken hebt erst der Gitarrist, dann der Bassist den Hals seines Instruments kurz an, bevor sie wieder Rücken an Rücken stehen); **Stöcke gekreuzt** ✅ (`sticksCrossAt` in `lib/stage/musicians.ts`: nach dem gehobenen Bass hält der Schlagzeuger beide Stöcke kurz als X über dem Kopf, wie beim Abschiedsgruß, dann greift die Hand wieder das Becken); **Becken leuchtet beim Kreuzen** ✅ (`CROSS_CRASH_GLOW` in `lib/stage/musicians.ts`, Crash in `Band.tsx`: während die Stöcke gekreuzt oben sind, leuchtet das abgestoppte Crash noch einmal auf, ohne zu schwingen); **Toms glimmen beim Kreuzen** ✅ (`crossTomsAt` in `lib/stage/musicians.ts`): Hängetom 1, Hängetom 2, Standtom nacheinander wie ein kleines Echo des Fills, solange die Stöcke gekreuzt sind; **Letzter Bassdrum-Puls** ✅ (`finalKickAt` in `lib/stage/musicians.ts`): wenn die Stöcke ganz gekreuzt sind, ein letzter leiser Tritt – Fell und Kessel glimmen, Schlägel halb ans Fell, dann verklingt es; **Stöcke auf der Snare** ✅ (`sticksRestAt` und `snareRestPose` in `lib/stage/musicians.ts`, `playDrums` in `components/stage/Avatar.tsx`: aus den gekreuzten Stöcken heraus legt er sie als flaches X quer über die Snare und nimmt die Hände ohne Stöcke zurück zum Becken; sie bleiben liegen, solange das Schlussbecken gehalten wird); **Snare glimmt unter den Stöcken** ✅ (`snareRestGlowAt` in `lib/stage/musicians.ts`, Snare-Material in `components/stage/Band.tsx`: sobald die Stöcke ganz liegen, glimmt das Fell auf und verklingt); **Klaps auf die Stöcke** ✅ (`sticksRestAt`.tap in `lib/stage/musicians.ts`, `playDrums` in `components/stage/Avatar.tsx`: auf dem Rückweg zum Becken klopft die rechte Hand einmal flach auf die Kreuzung der liegenden Stöcke); **Stöcke hüpfen** ✅ (`sticksRestAt`.hop in `lib/stage/musicians.ts`, `playDrums` in `components/stage/Avatar.tsx`: unter dem Klaps der flachen Hand hüpfen die liegenden Stöcke einmal kurz auf der Snare); **Snare rasselt** ✅ (`snareRattleAt` in `lib/stage/musicians.ts`, Snare-Fell in `components/stage/Band.tsx`: unter dem Klaps zittert das Fell kurz und flackert leicht); **Becken zittert nach** ✅ (`crashShiverAt` in `lib/stage/musicians.ts`: das gehaltene Crash zittert unter der Hand leise mit und glimmt kurz) | Der Schlagzeuger schüttelt danach kurz die Hand aus | S |
| ✅ **Bewegung nach Figur** – Sänger streckt zum Vorrefrain/Refrain die freie Hand zum Publikum, Kopf geht mit den Silben; Gitarre/Bass: Greifhand am Hals (wechselt alle zwei Takte die Lage), Anschlaghand über den Saiten; Keyboard, DJ, Mikrofon wie gehabt. Gesichter: Comic-Augen kneifen beim Jubeln, LED-Augen werden groß. Kostüme der Crew nach Genre und Stimmung (`lookStyle`), Künstler und Band bleiben über alle Songs gleich; **Gemeinsames Mikrofon** ✅ (`sharedMicAt` und `sharedMicSpot` in `lib/stage/musicians.ts`, Ständer in `components/stage/Band.tsx`: in jedem Refrain außer dem Finale und Solo-Refrains gehen Gitarrist und Bassist zum Mikrofon vorn auf dem Podest, wenden sich einander zu, beugen sich hinein und singen die Zeilen des Leads mit); **Hälse aneinander** ✅ (`neckBumpAt` in `lib/stage/musicians.ts`: einmal je Refrain am gemeinsamen Mikrofon – im geplanten Höhepunkt, sonst mitten im Refrain – heben Gitarrist und Bassist, einander zugewandt, kurz die Hälse ihrer Instrumente); **Lichtblitz beim Hälse-Stoß** ✅ (`neckFlashAt` in `lib/stage/musicians.ts`, Podestkante und Lichthof über dem Mikrofon in `components/stage/Band.tsx`: ohne neues Licht, leuchtende Materialien); **Jubel beim Hälse-Stoß** ✅ (`neckCheerAt` in `lib/stage/musicians.ts`, `uCheer` im Publikums-Shader: berühren sich die Hälse, reißen die meisten kurz beide Arme hoch – nur mit Gitarre und Bass); **Grinsen nach dem Hälse-Stoß** ✅ (`neckGrinAt` in `lib/stage/musicians.ts`, Kopf in `components/stage/Avatar.tsx`: gleich nach dem Stoß drehen Gitarrist und Bassist den Kopf zueinander und legen ihn schief); **Gleichschlag** ✅ (`syncStrumAt`/`syncStrokeAt` in `lib/stage/musicians.ts`: nach dem Grinsen ein Takt große gemeinsame Abschläge); **Kniewippen** ✅ (`syncKneeAt` und `SYNC_KNEE_DIP` in `lib/stage/musicians.ts`: am tiefsten, wenn der Abschlag unten durch ist); **Gemeinsamer Sprung** ✅ (`syncJumpAt` in `lib/stage/musicians.ts`: Absprung auf dem letzten Schlag des Gleichschlags, Landung zu dessen Ende); **Aufstampfen** ✅ (`syncStompAt` und `syncQuakeAt` in `lib/stage/musicians.ts`: tief in die Knie, das Podest mit der Band zittert kurz); **Hüpfende Becken** ✅ (`cymbalHopAt` in `lib/stage/musicians.ts`: drei kleine Hüpfer auf den Ständern, jedes Becken etwas versetzt); **Becken festhalten** ✅ (`crashGrabAt` in `lib/stage/musicians.ts`: nach dem Hüpfen greift die linke Hand einen Schlag lang den Rand); **Hand ausschütteln** ✅ (`crashShakeAt` in `lib/stage/musicians.ts`: neben dem Becken schnell hin und her, klingt über einen Schlag ab); **Gesicht verziehen** ✅ (`crashGrimaceAt` in `lib/stage/musicians.ts`: Augen beim Ausschütteln kurz zugekniffen, Comic- und LED-Gesicht); **Auf die Finger pusten** ✅ (`crashBlowAt` in `lib/stage/musicians.ts`: linke Hand vor den Mund, zweimal gepustet, dann zurück); **Stock nachgreifen** ✅ (`crashRegripAt` in `lib/stage/musicians.ts`: Hand von der Ruhe am Becken zurück ins Spiel, der Stock kippt dabei kurz hoch); **Probewirbel** ✅ (`crashTwirlAt` in `lib/stage/musicians.ts`: nach dem Nachgreifen dreht sich der linke Stock einmal in der gehobenen Hand); **Zufriedenes Nicken** ✅ (`crashNodAt` in `lib/stage/musicians.ts`: nach dem Wirbel zwei kleine Nicker, Kopf leicht schief); **Blick zum Becken** ✅ (`crashCheckAt` in `lib/stage/musicians.ts`: danach dreht er den Kopf kurz zum Crash links vorn und schaut hinunter, ob es ruhig hängt); **Becken antippen** ✅ (`crashTapAt` und `crashTapRingAt` in `lib/stage/musicians.ts`, Crash in `components/stage/Band.tsx`: danach tippt der linke Stock das Crash einmal sacht an, es zittert leise nach); **Blick auf den Stock** ✅ (`stickLookAt` in `lib/stage/musicians.ts`: danach kippt er den linken Stock hoch und schaut ihn kurz an, als prüfe er ihn); **Alles in Ordnung** ✅ (`okNodAt` und `okNodBackAt` in `lib/stage/musicians.ts`: danach nickt er dem Bassisten vor sich am gemeinsamen Mikrofon zu, der schaut über die Schulter und nickt zurück); **Zwinkern** ✅ (`okWinkAt` in `lib/stage/musicians.ts`, Augen in `components/stage/Avatar.tsx`: während der Bassist zurücknickt, zwinkert der Schlagzeuger mit dem linken Auge – Comic- und LED-Augen; der Bassist selbst schaut dabei von der Kamera weg, sein Zwinkern wäre unsichtbar); **Zurückgrinsen** ✅ (`okGrinBackAt` in `lib/stage/musicians.ts`: zum Zwinkern legt der Bassist den Kopf schief wie nach dem Hälse-Stoß und schaut dabei weiter über die Schulter, auch schon auf dem Rückweg zu seinem Platz); **Stock-Gruß** ✅ (`stickSaluteAt` und `STICK_SALUTE_*` in `lib/stage/musicians.ts`: nach dem Zwinkern führt der Schlagzeuger den linken Stock an die Stirn, Spitze nach oben, und schnippt ihn zum Ende nach vorn weg); **Hals-Gruß zurück** ✅ (`okNeckLiftAt` in `lib/stage/musicians.ts`: wenn der Stock nach vorn schnippt, hebt der Bassist auf dem Rückweg kurz den Hals seines Basses) | Der Schlagzeuger spielt danach einen kleinen Wirbel über die Toms – passt in den Demos nicht (Fill am Refrain-Ende läuft schon, siehe Abschnitt 15) | M |

### Stufe 18 – Spannung *(Plan, Stand 2026-12-15)*

Leitlinie: Ein Song ist auf der Bühne schon eine kleine Show (Stufe 10, 13, 16, 17). Was noch fehlt, ist die Spannung
über den ganzen Abend. Ein echtes Konzert lebt von drei Dingen:

- **Erwartung:** Warten, Licht aus, der erste Ton.
- **Überraschung:** Was nicht jedes Mal passiert.
- **Beteiligung:** Der Raum spielt mit.

Regeln für alle Bausteine:

- **Seltenes bleibt selten:** höchstens ein Überraschungsmoment je Song, wenige je Abend.
- **Reproduzierbar:** Gewählt wird aus einem festen Startwert (Track und Abend-Datum), nie aus der Uhr. In den Demos
  ist die Auswahl fest vorgegeben, die Screenshots bleiben stabil.
- **Leistungsbudget:** Jeder Moment baut auf vorhandene Teile (Licht, Publikums-Shader, Figuren, Crowdsurfer).
  Neue Lichter gibt es nicht.

Reihenfolge der Tabelle = empfohlene Reihenfolge: Der Stimmungspegel ist die Grundlage für vieles danach.

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ✅ **Stimmungspegel des Publikums über den Abend** – ein Wert, der über den Abend wächst und fällt, aus Abend-Protokoll (`lib/show/recap.ts`) und Phase (`lib/show/evening.ts`). Er steigt mit energiereichen Songs, Likes, Lieblingskünstlern, Jubel von der Fernbedienung und der Lautstärke im Raum (Mikrofon). Er sinkt bei übersprungenen Songs (die Menge murmelt, wenige Handys) und in langen Pausen. Er wirkt auf vier Dinge: die Halle füllt sich in den ersten Songs, die Rufe werden lauter, mehr Leute springen, und das große Programm muss man sich verdienen (Feuerwerk und Konfettiregen erst ab hohem Pegel). Im Rückblick erscheint er als Stimmungskurve des Abends | Umgesetzt: `lib/show/stimmung.ts` (Pegel 0..1 aus dem Abend-Gedächtnis, Start 0,6 = volle Halle wie bisher, steigt mit energiereichen Songs, Likes, Mitsingen und Zugabe-Rufen, sinkt bei übersprungenen Songs, kehrt je Song etwas zur Mitte zurück). Wirkung: unter 0,45 lichten sich die Reihen (bis 55 %) und Konfetti/Feuerwerk von Höhepunkt und Zugabe fallen aus; Springen und Rufe/Applaus skalieren mit dem Pegel; im Rückblick eine Stimmungskurve. Statt „Halle füllt sich“ leert sie sich bei schlechter Stimmung (Demos bleiben gleich). Demo: `?stimmung=0.1`. Außerdem steigt er mit Lieblingskünstlern (Favoriten), Jubel von der Fernbedienung (je Gerät einmal, höchstens vier) und Applaus im Raum nach dem Song (je gehörter Runde, höchstens drei); in Pausen zwischen zwei Songs kühlt die Menge ab (ab 90 s je Minute etwas, gedeckelt) | M |
| ✅ **Vorspann: Warten, Licht aus, Einsatz** – beim ersten Song des Abends (Phase „auftakt“). Im Intro: Saallicht an, die Bühne dunkel, die Band noch hinter der Bühne bzw. im Hubpodest; die Menge wird ungeduldig (erst klatschen wenige, dann alle, zuletzt doppelt so schnell). Dann ein Takt Dunkel: Kreischen, Hände hoch, Handylichter (bei Balladen Feuerzeuge). Mit dem Einsatz fahren Licht, Auftritt der Crew, Hubpodest und Drohnenflug los. Die Musik wird nicht verzögert. Dazu ein Roadie, der das Mikrofon prüft („Check, eins, zwei“), Sprechchöre mit dem Künstlernamen, und spätere Intros bauen das Bühnenbild auf | umgesetzt: `lib/stage/vorspann.ts` (`Choreography.vorspann`, Einsatz auf dem Takt; für den Auftritt bleiben drei Takte des Intros; Kurzfassung nur mit dem dunklen Takt bei Intros unter 8 s; ohne Platz kein Vorspann). Ohne Lyrics-Abschnitte zählt das geschätzte Intro. Dazu: Roadie mit Stirnlampe prüft ab drei Takten Warten das Mikrofon (zwei Klopfer, „Check, eins, zwei“, Daumen zum Mischpult; `lib/stage/vorspann-show.ts`, `components/stage/Roadie.tsx`), in den letzten zwei Takten des Wartens ruft die Menge den Künstlernamen im Takt mit Fäusten (Ton live über `stageInfo.opening`). Spätere Songs (Steigerung, Höhepunkt, Durchatmen) bauen im Intro das Bühnenbild auf: Traverse senkt sich, Moving Heads gehen von der Mitte nach außen auf den Schlag an, Wand und Laser zuletzt (`lib/stage/einrichten.ts`) | M |
| ✅ **Stromausfall** (seltener Moment) – mitten in der zweiten Strophe gehen Licht und LED-Wand aus, die Band hört auf zu tanzen. Die Menge singt im Schein der Handys weiter (Mitsing-Stimmen). Zum Refrain-Einsatz kommt alles mit einem Schlag zurück. Die Musik läuft weiter, aus ist nur die Bühne | Umgesetzt: `lib/stage/stromausfall.ts` – nur in Steigerung und Höhepunkt (12 % der Songs, eigene Zufallsfolge), ab der Mitte der zweiten Strophe (höchstens 8 Takte) bis zum Refrain, nur mit Gesang darin. Licht flackert im ersten Schlag und geht aus, LED-Wand, Laser und Live-Schirme dunkel; Tänzer in Ruhehaltung; Menge mit Handys und Armen oben, Kamera über die Köpfe; zum Refrain der Blitz des Wiedereinsatzes samt Jubel. Gesungen wird nur im Bild (kein Chor im Ton). Zum Ansehen `?demo=neonlicht&stromausfall=1&t=80000` | S |
| ✅ **Sänger geht ins Publikum** (seltener Moment) – in der Bridge über den Laufsteg in die Menge, ein Stück getragen (Technik der Crowdsurfer), zum letzten Refrain zurück auf der Bühne. Die Kamera folgt mit der Handkamera | Umgesetzt: `lib/stage/publikumsbad.ts` – nur in Steigerung und Höhepunkt (12 % der Songs, nicht bei Features, nicht über Mitsing-Moment oder Kostümwechsel), letzte Bridge ab sechs Takten. Der Lead geht an die Kante, dreht sich um und lässt sich rückwärts fallen; die Menge reißt die Hände hoch, fängt ihn (Blitz und Jubel) und trägt ihn hinaus und zurück, die Security hilft ihm hoch, zum Refrain-Einsatz steht er wieder am Platz. Statt eines Laufstegs (nicht jede Bühne hat einen) direkt von der Kante. Neue Einstellung „handkamera“ (wackelt, folgt ihm durch die Menge). Ansehen: `?demo=neonlicht&publikumsbad=1&t=117000` | M |
| ✅ **Gastauftritt** (seltener Moment) – bei Songs ohne Feature kommt im letzten Refrain eine Künstlerin oder ein Künstler aus „ähnliche Künstler“ (Last.fm) mit eigener Figur dazu. Bevorzugt jemand Passendes, den die Hörhistorie noch nicht kennt (wie „Neu für dich“). Der Name steht auf der LED-Wand, die Menge jubelt. Beide bewegen sich im Refrain synchron, statt nur nebeneinander zu stehen | Umgesetzt: `lib/stage/gastauftritt.ts` – nur in Steigerung und Höhepunkt (12 % der Songs, nicht bei Features), im letzten Refrain (mind. 4 Takte). Gast aus „Neu für dich“, sonst ähnlichen Künstlern, sonst „Special Guest“; Figur per `avatarForArtist`. Kommt einen Takt vorher von rechts, steht neben dem Lead und tanzt dessen Clips mit, geht nach dem Refrain ab; Namensschild über dem Kopf. Den Namen schreiben die Laser (die LED-Wand ist im Refrain von Leuchtschrift und Wandfoto verdeckt), zum Einsatz Blitz und Jubel. Ansehen: `?demo=funkenflug&gast=1&t=74600` | S |
| ✅ **Kostümwechsel** (seltener Moment) – Blackout in der Bridge, der Sänger kommt im neuen Look zurück (Outfit-Varianten aus Stufe 12), die Band wechselt passend mit, die Menge jubelt | Umgesetzt: `lib/stage/kostuem.ts` – nur in Steigerung und Höhepunkt (12 % der Songs, eigene Zufallsfolge), zu Beginn einer Bridge ab vier Takten. Zwei Takte dunkel (Schleier 0,9, Menge gespannt mit Handys), die Kamera zeigt das Publikum; in der Mitte bekommen Lead, Crew und Band ein anderes Outfit (Gäste behalten ihres), zum Ende ein Blitz samt Jubel. Zum Ansehen `?demo=neonlicht&kostuem=1&t=111950` | S |
| ✅ **Leuchtanzug** (seltener Moment) – zum zweiten Refrain geht das Licht aus, die Tänzer leuchten als tanzende Neon-Strichmännchen weiter (wie Crews in LED-Anzügen), dann kommt das Licht mit einem Schlag zurück | Umgesetzt: `lib/stage/leuchtanzug.ts` – nur in Steigerung und Höhepunkt (12 % der Songs, eigene Zufallsfolge), die ersten vier Takte des zweiten Refrains, nicht neben Stromausfall, Kostümwechsel, Publikumsbad, Gast oder Mitsing-Moment. Licht, Laser und LED-Wand aus, Schleier 0,94; `components/stage/NeonSuits.tsx` zeichnet über dem Schleier die Knochen jeder Figur (aus der echten Szene projiziert) als Linien mit Kopfkreis, jede Figur in einer eigenen Neonfarbe; die Musiker leuchten mit, ihre Instrumente (Gitarre, Bass, Schlagzeug, Keyboard, DJ-Pult) als Neon-Umrisse in ihrer Farbe (`lib/stage/neon-props.ts`). Kamera in der Totale, die Menge staunt mit Händen und Handys oben; zum Ende Blitz und Jubel. Zum Ansehen `?demo=neonlicht&leuchtanzug=1&t=90000` | S |
| ✅ **Akustik-Moment auf der B-Bühne** – bei einer Ballade spielen Sänger und Gitarrist auf einer kleinen Plattform mitten im Publikum. Nur ein Spot und Handylichter, die Menge rückt ringsum zusammen | Umgesetzt (Sänger): `lib/stage/akustik.ts` – bei Balladen auf Bühnen mit Laufsteg, nicht im Opener und nicht unter der Drohnen-Show. Im ersten ruhigen Teil nach dem ersten Refrain (Strophe, Bridge oder Outro, 8–16 Takte) geht der Lead über den Laufsteg auf die vorhandene B-Bühne. Strahler, Laser und Wand gehen aus, ein warmer Lichtkegel (leuchtendes Material, kein echtes Licht) fällt auf ihn; die Crew hält inne, die Menge hebt Handys und Feuerzeuge und wiegt sich. Ansehen: `?demo=abendrot&buehne=festival&abend=durchatmen&t=90000`. Gitarrist (`lib/stage/akustik-gitarre.ts`): auch ruhige Rock-Songs (Rock-Ballade) gehen hinaus; hat die Band einen Gitarristen, geht er einen Schlag nach dem Sänger mit, spielt links neben ihm, halb zu ihm gedreht, und geht einen Schlag vor ihm zurück | M |
| ✅ **Live-Wissen: Fan-Lieblinge, Rituale, Raritäten** – setlist.fm zeigt, wie oft und an welcher Stelle ein Song live läuft. Drei Fälle: (1) Spielt die Band ihn fast immer als letzten, bekommt er das Finale-Programm. (2) Ist er ein Fan-Liebling (unter den meistgespielten), singt die Menge ab der ersten Zeile mit. (3) Selten live gespielte Songs bekommen eine Einblendung („Rarität – zuletzt live 2014“) und ein überraschtes Publikum | Umgesetzt: Live-Statistik der letzten (bis zu 20) Konzerte an der Setlist des Leads (`liveStatsOf` in `lib/concerts/providers.ts`, Cache `setlist:v2:`), daraus `lib/show/live-wissen.ts`: **Finale** (≥ 3× gespielt, mindestens zur Hälfte als letzter Song) → großes Programm (`bigNight`); **Fan-Liebling** (in ≥ 80 % der Konzerte, unter den fünf meistgespielten) → die Menge singt ab der ersten Zeile bis zum ersten Refrain mit (höchstens 8 Zeilen, Handys hoch), zwei Takte über die Köpfe gefilmt; **Rarität** (höchstens einmal bei ≥ 10 Konzerten) → Ansage „Eine Rarität für euch … zuletzt live in Wien, März 2019“ und zwei Takte Jubel ab dem Einsatz, Kamera aufs Publikum. Ohne Zufall, nur an den Plan angehängt; ohne `SETLISTFM_API_KEY` und in Demos wie bisher, zum Ansehen `?live=finale\|liebling\|raritaet`. setlist.fm kennt nur die letzten 20 Konzerte je Abfrage – „zuletzt live 2014“ gibt es nur, wenn das im Fenster liegt | M |
| ✅ **Call-and-Response** – der Sänger singt vor, das Publikum antwortet | Umgesetzt: `lib/stage/rufe.ts` erkennt Antworten aus den Refrain-Lyrics mit Wort-Timing (Wörter in Klammern, direkt wiederholte Wörter, Ausrufe wie „Hey“/„Oh“, die im Refrain mehrfach vorkommen; ganze Ruf-Zeilen bleiben beim Sänger). Zur Antwort hält der Lead das Mikro hin, die Menge reißt die Arme hoch und singt, die Leuchtschrift zeigt die Antwort in Gold (die LED-Wand ist im Refrain verdeckt). Demo: Funkenflug ≈ 30–32 s und 76–78 s | M |
| ✅ **Eine Geschichte im Publikum** – ein Fan mit Schild arbeitet sich über den Abend Song für Song nach vorn (Schilderträger vorhanden). Zur Zugabe holt ihn der Sänger auf die Bühne, er tanzt einen Refrain mit und geht winkend ab | Umgesetzt: `lib/show/fan-geschichte.ts` – ab dem zweiten Song hält ein Schilderträger „DARF ICH MITTANZEN?“ hoch (nur er trägt diese Kachel); Stufe = Songs seit Abendbeginn bzw. seit dem letzten Bühnenbesuch (Abend-Gedächtnis), je Stufe ein Träger näher an der Bühne (5 Stufen). Zur Zugabe: Ansage „Du da vorne mit dem Schild – gleich holen wir dich rauf!“, im Takt vor dem letzten Refrain kommt er als Figur in Alltagskleidung von links (Technik des Gastauftritts, Namensschild „♥ Fan“), tanzt den Refrain synchron mit dem Lead, winkt einen Takt und geht ab; Blitz und Jubel zur Ankunft, sein Platz und Schild in der Menge sind leer. Danach beginnt ein neuer Fan von hinten. Ohne Zufall, Demos unverändert; ansehen mit `?demo=neonlicht&fan=3&t=43000` bzw. `?fan=zugabe&t=130000` | M |
| ✅ **Bühne nach Größe des Künstlers** – Newcomer spielen im Club vor 80 Leuten, Weltstars im Stadion | Umgesetzt: Hörer des Leads auf Last.fm (`artist.getinfo`, `info.reach`) → Club (< 150 000), Halle (< 1,5 Mio.), Stadion (`lib/stage/groesse.ts`); ohne Last.fm-Key zählen die Fans auf Deezer (öffentliche Künstlersuche, `nb_fan`; eigene Schwellen < 50 000 / < 800 000); im Club kommen 30 % der Leute und stehen dicht an der Bühne, in der Halle 65 %, Fahnen rücken mit. Nie mehr Leute als bisher; ohne beides (Demos) wie bisher, zum Ansehen `?groesse=club\|halle\|stadion`. Chart-Aufsteiger: steht der Song gerade in den weltweiten Deezer-Charts (`/chart/0/tracks`, Top 100, öffentlich, `info.reach.chartRank`), spielt ein Club-Künstler in der Halle (ins Stadion bringt es ihn nicht); der Platz erscheint auch im Fakten-Ticker. Spotify scheidet als Quelle aus (Follower und Popularität seit Februar 2026 im Entwicklungsmodus entfernt) | S |
| ✅ **Dein Song** – persönliche Meilensteine aus Last.fm: der meistgehörte Song oder das 100. Abspielen. Der Sänger widmet ihn („Der geht raus an …“, nur der Vorname aus dem Spotify-Profil), Schilder mit dem Namen in der Menge | Umgesetzt: `lib/show/widmung.ts` – das 10., 25., 50., 100. … Mal eines Songs (sonst der 100., 250. … Song des Künstlers) wird zur Widmung in der Ansage und zu einem Schild „Für Alex ♥“ in der Menge. Der Vorname kommt aus der eigenen Sitzung (`/api/now-playing`) und bleibt im Browser (`lib/personal/listener-name.ts`). Zum Ansehen `?widmung=song\|kuenstler\|top`. Ohne Meilenstein bekommt dein meistgehörter Song aller Zeiten die Widmung (Top-Songs von Last.fm, `user.topRank`): „Der hier geht raus an Alex – dein meistgehörter Song überhaupt“ | S |
| ✅ **Duell im Instrumentalteil** – Gitarre gegen Keyboard (oder DJ gegen Schlagzeug) im Wechsel je zwei Takte: Wer dran ist, tritt vor, das Licht wechselt die Seite, die Menge dreht die Köpfe mit. Zum Schluss spielen beide zusammen in der Mitte | Umgesetzt: `lib/stage/duell.ts` – Rock-Bands (Gitarre gegen Bass; Keyboard- und DJ-Bands haben nur einen Musiker) spielen ab dem zweiten Song in jedem zweiten Song (`DUELL_CHANCE`, eigener Zufall) statt der Soli des ersten Instrumentalteils ein Duell: Züge je zwei Takte, wer dran ist, tritt vor wie im Solo (Kamera und Verfolger über `soloAt`), der andere dreht sich zu ihm; die Strahler auf der anderen Seite gehen auf 20 %, die Menge dreht sich mit (ganzer Körper, `duelFace` im Publikums-Shader). Zum Schluss (mindestens zwei Takte) treten beide einander zugewandt vor das Schlagzeug, die Strahler blitzen. Ansehen: `?demo=funkenflug&duell=1&t=46000`. Mit Mikrofon folgt der Wechsel der gehörten Klangfarbe: Mitten und Höhen gegen Tiefen (dB), verglichen mit ihrem Mittel im Duell – deutlich heller ist die Gitarre, dunkler der Bass; hält das 250 ms an und war der andere mindestens einen Takt dran, wechselt der Zug (der eine tritt in einem halben Schlag zurück, der andere vor). Ohne klaren Unterschied bleibt das Raster der Züge, der gemeinsame Schluss bleibt am Ende des Solos | M |
| ✅ **Der Raum jubelt mit** – das Mikrofon hört nach dem Song in die Stille: Applaus und Rufe im Raum (breites Rauschen ohne Tonhöhe) lassen die Menge lauter und länger jubeln. Ist es laut genug, ruft sie „Zugabe!“, und der nächste Song wird zur Zugabe (heute nur per Alexa oder Fernbedienung). Die Publikumsgeräusche (`lib/live/crowd-sound.ts`) richten sich dann nach dem gehörten Applaus | Umgesetzt: `lib/audio/applause.ts` misst je Mikrofon-Bild Pegel und Flachheit zwischen 1 und 8 kHz (je Oktave, die Neigung von Mikrofon und Raum stört so kaum) gegen die gelernte Stille – die nur gelernt wird, solange keine Musik läuft (`Live.roomApplause`). `lib/live/raum-jubel.ts` hört nur nach einem ausgespielten Song, 0,8–30 s nach dem Ende der Musik und nie, während die eigene Menge zu hören ist (`crowdQuietAt`). Hält der Applaus 1,2 s an, antwortet die Menge (lauter, je lauter der Raum; jede Runde länger); hält er nach ihrer Antwort laut an (Spitze ≥ 0,5), klatscht sie im Takt mit „Zu-ga-be!“ und der Song bekommt `encoreAsked` (auch ohne Publikumsgeräusche). Nur live (`components/live/useRaumJubel.ts`). Folgepunkt: Spotify spielt meist sofort weiter – ohne Pause (Playlist-Ende, „Alexa, Pause“) gibt es nichts zu hören. Die Bühne zeigt den Applaus des Raums (`lib/stage/nachspiel.ts`): nach dem Song bleibt die Reihe stehen (früher sprangen alle in die Tanzplätze zurück), zu jeder Runde verbeugt sie sich noch einmal (der letzte Takt läuft erneut, mit Licht, Lasern und Publikum), zur Zugabe läuft der ganze Abgang mit Sprechchor; eine neue Runde wartet, bis die vorige fertig ist. Zum Ansehen `?nachspiel=<ms>` bzw. `zugabe:<ms>` an eine Demo am Songende | M |
| ✅ **Gäste-Handys im Publikum** – wer über `/fernbedienung` als Gast verbunden ist, steht als eigenes Handylicht vorn in der Menge (Name auf kleinem Schild). Handy schwenken schwenkt das Licht (Bewegungssensor), „Jubeln“ lässt die Figur springen. Bei mehreren Gästen läuft eine Lichtwelle von Gast zu Gast | Umgesetzt: `lib/show/gaeste-lichter.ts` – „🔦 Handylicht an“ auf der Fernbedienung (`components/remote/HandylichtSection.tsx`) schickt `handylicht` (an/aus, Name, Schwenk-Stufe in Dritteln aus den Drehraten des Bewegungssensors; iPhone fragt im Klick) und „🙌 Jubeln!“ `jubeln`, beide mit der Geräte-ID, beide für Gäste erlaubt. Gemeldet wird nur beim Stufenwechsel (frühestens alle 2,5 s) und sonst jede Minute; ohne Meldung geht der Gast nach 150 s. Auf der Bühne (`components/stage/GuestPhones.tsx`) stehen höchstens vier Gäste als eigene Figuren an festen Plätzen (`GUEST_SPOTS`, links vorn, rechts zwei Reihen tiefer – dort steht die Publikumskamera), Handylicht ohne echtes Licht, Namensschild von beiden Seiten lesbar; das Licht schwenkt im Takt (Weite nach Stufe), Jubeln = zwei Hüpfer, ab zwei Gästen läuft je Takt eine Lichtwelle von links nach rechts. Zum Ansehen `?gaeste=Anna,Ben` bzw. `?gaeste=3`. Der Handy-Bildschirm blitzt mit der Lichtwelle: der Schnappschuss trägt ab zwei Gästen deren Reihenfolge (kurze Kennungen statt Geräte-IDs), den Tanz-Schlag und das Raster der Bühne (`wave`); jedes Handy rechnet daraus selbst, wann die Welle bei ihm ist (`phoneWaveAt`, gleiche Formel wie auf der Bühne), dazwischen ist sein Bildschirm gedimmt | M |
| ✅ **Zugabe-Abstimmung** – vor der Zugabe zeigt die LED-Wand drei Kandidaten (meistgehörte Songs des Künstlers). Gäste stimmen über die Fernbedienung ab, mit Countdown auf der Wand; der Sieger kommt in die Spotify-Warteschlange | Umgesetzt: `lib/show/zugabe-abstimmung.ts` – kurz vor dem Ende eines Songs, nach dem die Zugabe käme (Abendphase, 45 s vor Schluss), startet der Bildschirm von selbst eine Abstimmung, aber nur mit offener Fernbedienung; „Zugabe!“ (Alexa, Fernbedienung) startet sie sofort. Kandidaten: die ersten drei Top-Songs des Künstlers (`/api/artist`), ohne den laufenden und heute schon gespielte. 25 s lang wählt jedes Gerät einen Song (Befehl `stimme` mit Geräte-ID, für Gäste erlaubt; die Wahl lässt sich ändern), der Schnappschuss zeigt allen nur die Zahlen. Danach gewinnt der Song mit den meisten Stimmen (Gleichstand: der weiter oben), er kommt in die Warteschlange (ohne Spotify-Adresse per Suche), und der laufende Song bekommt `encoreAsked`. Anzeige als Karte rechts im Bild (`components/hud/VoteCard.tsx`, Funktion „abstimmung“) statt auf der LED-Wand – die Wand gibt es nicht auf allen Bühnen, und im Refrain verdecken Leuchtschrift und Wandfoto sie. Zum Ansehen `?abstimmung=1\|sieger`. Sobald der Sieger feststeht, schreiben die Laser seinen Titel auf die Rückwand (`lib/stage/sieger-laser.ts`, wie der Name eines Gasts: ein Takt schreiben, zwei stehen, zwei Schläge ausblenden; nie in den Namen des Leads zum Schluss hinein), die Karte rückt dafür als schmale Zeile mit dem Ergebnis nach unten | M |

### Stufe 19 – Abwechslung *(Plan, Stand 2026-12-16)*

Ziel: nicht immer dieselben Bewegungen. Wichtig ist die Unterscheidung von **Wiedererkennung** und **Wiederholung**.
Gewollt bleiben die Refrain-Routine, die Signature-Momente der Bühnen und der Tanzstil einer Figur. Ungewollt ist,
was sich ohne Absicht wiederholt.

**Messung (Stand 2026-12-15):**

- **Auswahl über den Abend:** 12 simulierte Songs eines Genres, mit der bestehenden Vermeidung der Tänze der letzten
  zwei Songs. Dabei kommen 48 (Jazz/Soul) bis 101 (Dance-Pop) verschiedene Clips vor. Die zehn häufigsten Clips
  füllen 34–46 % der Tanzzeit. Nachmessung 2026-12-16 mit den neuen Clips (`tests/unit/variety.test.ts`, zehn
  Genres): 95–109 verschiedene Clips, die zehn häufigsten füllen 27–36 %; der häufigste Clip je Song bis 39 %,
  dieselbe Schleife bis 19,5-mal am Stück.
- **Schleifen in der Phrase:** Eine Phrase dauert 8 oder 16 Takte. 48 der 192 nutzbaren Mixamo-Clips sind nur einen
  Takt lang, die eingebauten `Dance_*`-Clips sind ebenfalls kurze Schleifen. Dieselbe Bewegung läuft so 4- bis
  16-mal hintereinander.
- **Ein Clip beherrscht den Song:** Die Refrain-Routine plus der Gleichtakt der Gruppe ergeben in Neonlicht 30 % der
  Tanzzeit für einen Clip (`Mixamo_Jump_alt`), in Funkenflug 32 % (`Mixamo_HipHopDancing_5_alt`). Seit der
  Refrain-Variation (2026-12-16): 15 % bzw. 18 %; über alle simulierten Abende höchstens 22 % statt 39 %, je Abend
  109–122 verschiedene Clips, die zehn häufigsten füllen 21–26 %. Seit „Schleifen brechen“: derselbe Clip höchstens
  5,9-mal am Stück statt 18-mal, je Abend 119–133 verschiedene Clips.
- **Show-Momente als Ritual:** Winken im Intro, Countdown vor dem ersten und letzten Refrain, Jubeln zu jedem Refrain,
  Abklatschen, Finale Rücken an Rücken, Mitsing-Moment, Namensrufe und Verbeugung sind reine Funktionen der
  Songstruktur. Sie laufen in jedem Song gleich ab: An einem Abend mit 12 Songs gibt es 24 Countdowns, und
  `Gesture_Wave` kommt in 12 von 12 Songs vor. Seit 2026-12-16 gemessen (`eveningMoments`); Countdown und Mitsing-Moment haben ein
  Abend-Budget (8 statt 24 Countdowns, 5 statt 12 Mitsing-Momente je Abend).
- **Dünnes Repertoire:** Auf Energie 3 (Höhepunkt) bleiben je Genre meist nur 3–8 nicht stilfremde Clips (Hip-Hop 14). Rock hat 3
  eigene Clips, Schlager und Folk keinen.

**Regeln für alle Bausteine:**

- **Reproduzierbar:** Abwechslung entsteht aus Startwerten (Track, Tagesform, Platz in der Setlist) und aus dem
  Gedächtnis des Abends (`lib/stage/setlist.ts`), nie aus der Uhr. Demos haben ein leeres Gedächtnis, die
  Screenshots bleiben stabil.
- **Variation statt Beliebigkeit:** Ein Wechsel geht auf etwas Verwandtes (gleiche Energie, ähnliche Bewegungsart
  aus `clip-traits.json`, Übergang nach Pose), nicht auf irgendetwas.
- **Keine Kosten je Bild:** Alles wird beim Planen entschieden. Im Shader ist es höchstens eine Uniform mehr.

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ✅ **Abwechslung messen und erzwingen** – Kennzahlen als Unit-Test über simulierte Abende je Genre: Anteil des häufigsten Clips je Song, längste Folge derselben Schleife, wie oft jeder Show-Moment je Abend kommt, Clips je Genre und Energie. Grenzwerte schützen vor Rückschritten, wie `clip-traits.test.ts`. Der Planer hält danach eine Obergrenze je Clip und Song ein (Anteil an der Tanzzeit) | ✅ Messen: `lib/dance/variety.ts` (Anteil des häufigsten Clips, längste Schleife, Clips je Abend, Repertoire je Genre und Energie), Grenzwerte auf dem heutigen Stand in `tests/unit/variety.test.ts` (10 Genres × 12 Songs). ✅ Obergrenze: Den häufigsten Clip stellte immer die Refrain-Routine – statt einer starren Grenze (gegen die gewollte Wiedererkennung) variiert der Planer den Refrain (Zeile „Refrain als Thema mit Variation“); Grenzwerte gesenkt auf 25 % je Song, 20 % in den Demos, ≥ 105 Clips je Abend, zehn häufigste ≤ 30 %. ✅ Show-Momente je Abend: `showMoments`/`eveningMoments` (Winken, Countdown, Höhepunkt, Abklatschen, Finale, Mitsingen, Abgang) über einen simulierten Abendbogen (Opener, Höhepunkt, Durchatmen, Zugabe) – außer dem Countdown kommt jedes Ritual in 12 von 12 Songs | S |
| ✅ **Schleifen brechen** – höchstens vier Wiederholungen derselben Schleife, dann ein verwandter Clip und zurück, nach dem Muster echter Choreografie in 8er-Zählung: A-A-B-A bzw. A-B-A-C. Kurze Clips (ein Takt) wechseln öfter, lange (5–8 Takte) laufen durch. Übergänge über die Pose (`lib/dance/poses.ts`) | ✅ `breakLoops` in `lib/dance/plan.ts`: nach `LOOP_MAX_REPEATS` Wiederholungen (auf ganze Takte, auch über Phrasengrenzen gezählt) ein verwandter Clip (ähnliche `clipSize`) für die halbe Grenze, dann zurück – A-A-B-A-A-C-A (seit den gespiegelten Clips A-A-B-A-A-Ā-A). Als Schritte in der Phrase (`Move.then`, Grund `schleife`), Formation, Kamera und Moment bleiben; im Gleichtakt und Kanon für alle zugleich, sonst je Figur; derselbe Clip bekommt im Song dieselben Partner (Refrains bleiben gleich). Endet der Teil ohnehin bald (Antwort im Refrain), läuft er lieber etwas länger als einen Partner für nur einen Takt einzuschieben. `tests/unit/loop-break.test.ts`, Grenzwert 6 Wiederholungen in `variety.test.ts` | M |
| ✅ **Gespiegelte Clips** – jeder Clip auch seitenverkehrt (Knochen links/rechts tauschen, Bewegung an der Mittelebene spiegeln). Das verdoppelt das Repertoire; Tänzer wechseln bei der Wiederholung auf „die andere Seite“, Paare tanzen spiegelbildlich | einmal beim Laden rechnen (Speicher prüfen), Fußkontakt (`components/stage/feet.ts`) mitspiegeln ✅ Spiegeln (`mirrorClip` in `lib/dance/mirror.ts`, `Move.mirror`/`Layer.mirror`): über Welt-Drehungen aus der Ruhehaltung jeder Figur, einmal je Figur und Clip beim ersten Abspielen (Speicher: eine Kopie je gespiegelt getanztem Clip); der Fußkontakt rechnet mit den Weltpositionen der Füße und braucht nichts Eigenes; Paare tanzen spiegelbildlich (Gruppenmuster); der zweite Refrain läuft seitenverkehrt (Thema mit Variation). ✅ Wiederholung auf der anderen Seite (`breakLoops`): jeder zweite Schleifen-Bruch tanzt dieselbe Figur seitenverkehrt statt eines verwandten Clips (A-A-B-A-A-Ā-A), ohne verwandten Clip jeder; Paare bleiben dabei Spiegelbilder, im Gleichtakt wechseln alle zugleich; `longestLoop` zählt die andere Seite als neue Folge; `tests/unit/loop-break.test.ts` | M |
| ✅ **Refrain als Thema mit Variation** – die Routine bleibt erkennbar, ändert sich aber je Refrain: (1) Grundform, (2) gespiegelt oder im Kanon, (3) Schlussrefrain größer (verwandter Clip mit mehr Armen/Sprung, `clipSize`). Der eine Clip sinkt so unter 20 % der Tanzzeit | ✅ (1) und (3): jede Refrain-Phrase beginnt mit der Routine und antwortet ab der Hälfte (auf einem Takt, je Teil ≥ `THEME_MIN_BARS`) mit einem verwandten Clip, fest je Song (ähnliche `clipSize`); im Schlussrefrain ein größerer als die Antwort davor (`rampFit`). Als zweiter Teil der Bewegung (`Move.then`, `partAt` in `lib/dance/evaluate.ts`), Formation, Kamera und Moment bleiben; eigener Zufall (`:thema`), Einstieg nach der Pose des Leads, die Gruppe folgt ein, zwei Schläge später; `tests/unit/chorus-theme.test.ts`. ✅ (2) gespiegelt (`MIRRORED_CHORUS` in `lib/dance/plan.ts`): der zweite Refrain tanzt Routine und Antwort seitenverkehrt, wenn danach noch ein Schlussrefrain kommt (bei nur zwei Refrains hat der zweite schon seine Steigerung); nur gemeinsam getanzt (Gleichtakt, Kanon), über zwei Schläge ins Spiegelbild und zurück übergeblendet; `tests/unit/chorus-mirror.test.ts` | S |
| ✅ **Neue Gruppenmuster** – außer synchron, Kanon, Solo und frei: **Paare** (zwei und zwei spiegelbildlich), **Frage–Antwort** (links zwei Takte, rechts antwortet), **Kontrast** (Lead groß, Crew halbes Tempo), **Halftime** in Bridges (Clip auf halber Geschwindigkeit im Schlagraster). Der Gleichtakt dauert höchstens 8 Takte am Stück | `momentFor` erweitern, Gewichte je Abschnitt ✅ Halftime (`Move.half`, `isHalftime` in `lib/dance/plan.ts`): jede getanzte Bridge (nicht das Solo) läuft auf halber Geschwindigkeit im Schlagraster – ein Clip-Schlag je zwei Song-Schläge; der Groove federt und nickt nur auf jedem zweiten Schlag (`grooveAt`), an den Grenzen steigen die Clips frisch ein. ✅ Frage–Antwort (Moment `frage`, `CALL_BARS` in `lib/dance/plan.ts`): in manchen Strophen tanzt die linke Seite zwei Takte ihre Figur von vorn, während die rechte atmet, dann antwortet die rechte mit ihrer eigenen Figur – im Wechsel bis zum Phrasenende; die Mitte (Lead) tanzt durch. Nur aus den Regeln, nicht von der KI-Regie. ✅ Gleichtakt höchstens 8 Takte am Stück (`UNISON_MAX_BARS`, `limitUnison` in `lib/dance/plan.ts`): ist eine Gleichtakt-Phrase länger, steigt die Crew beim letzten Wechsel davor (Antwort im Refrain, Schleifen-Bruch) als Welle ein – je Platz von links nach rechts einen Schlag später; gibt es keinen, kommt auf einem ganzen Takt ein verwandter Clip als Welle. Folgt im selben Abschnitt eine zweite Gleichtakt-Phrase, beginnt sie als Kanon; ein neuer Abschnitt steigt wieder gemeinsam ein. ✅ Kontrast (Moment `kontrast` in `lib/dance/plan.ts`): in manchen Strophen, Vorrefrains und ruhigen Instrumentalteilen tanzt der Lead die größte Figur seiner Auswahl in vollem Tempo, die Crew ihre auf halber Geschwindigkeit (Groove je Figur, `grooveAt` mit `id`); im Anlauf zieht die Crew wieder mit. Nur aus den Regeln, nicht von der KI-Regie. ✅ Paare (Moment `paare` in `lib/dance/plan.ts`, Spiegel-Clips in `lib/dance/mirror.ts`): in manchen Strophen, Vorrefrains und ruhigen Instrumentalteilen tanzen je zwei Figuren gleich weit links und rechts der Mitte dieselbe Figur, die rechte seitenverkehrt – gespiegelt über Welt-Drehungen aus der Ruhehaltung jeder Figur (ihre Knochenachsen sind links und rechts verschieden), einmal je Figur und Clip; Schleifen-Brüche wechseln beide gemeinsam, ins Spiegelbild wird über zwei Schläge übergeblendet. Singende Gäste tanzen nicht im Paar (sie tauschen beim Singen den Platz mit dem Lead); ohne Paar tanzt die Phrase frei. Nur aus den Regeln, nicht von der KI-Regie | M |
| ✅ **Show-Momente als Repertoire** – jedes Ritual hat mehrere Fassungen, und der Abend merkt sich, was schon lief (wie heute die Tänze, `avoidClips`): **Auftritt:** Winken, Faust, Hand aufs Herz, Pose im Gegenlicht. **Einsatz:** Countdown, stummer Blackout, Licht schlägt von hinten ein, Stille-Takt. **Jubeln:** Arme hoch, Sprung, Faust, Drehung. **Abklatschen:** High five, Faust, Schulter, Hüfte. **Finale:** Rücken an Rücken, Umarmung, Reihe Arm in Arm. **Abgang:** Verbeugung in Reihe, einzeln nacheinander, nur der Lead, Sprung. Große Momente bekommen ein Abend-Budget: der Countdown nur beim Opener, beim Höhepunkt der Setlist (`lib/show/evening.ts`) und bei der Zugabe, der Mitsing-Moment höchstens jeden dritten Song | Auswahl in `stageAt`/Plan aus Startwert und Abend-Gedächtnis; Demos ohne Gedächtnis zeigen die heutige Fassung ✅ Abend-Budget für den Countdown (`countdownPhase` in `lib/show/evening.ts`, Option `phase` von `planChoreography`): nur beim Opener, auf dem Höhepunkt und bei der Zugabe – 8 statt 24 je Abend; Demos ohne Gedächtnis zeigen ihn wie beim Opener. ✅ Abend-Budget für den Mitsing-Moment (`singAlongDue`, `SINGALONG_GAP`; der Abend merkt sich `singAlong` je Song): höchstens jeden dritten Song, bei der Zugabe immer – 5 statt 12 je Abend. ✅ Fassungen des Auftritts (`ENTRANCE_CLIPS` in `lib/dance/clips.ts`, Option `avoidEntrances`): der Opener winkt, danach wählt der Lead aus Winken, Siegerpose, Jubeln, Begrüßung, Dank und Handzeichen und meidet die Gesten der letzten zwei Songs – mehrere verschiedene Auftritte je Abend statt immer derselben Geste. Dabei behoben: in eingefrorenen Demos stand jede Figur ab dem dritten Bild in der Ruhehaltung (`forceMixerApply`, `lib/dance/mixer.ts`). ✅ Fassungen des Abgangs (`FAREWELL_CLIPS`, Option `avoidFarewells`): im vorletzten Takt winkt die Crew nur beim Opener und bei der Zugabe, sonst dankt, jubelt oder grüßt sie – nie wie in den letzten zwei Songs oder beim eigenen Auftritt; die Band in der Reihe macht mit. ✅ Fassungen der Verbeugung (`BOW_STYLES`, Option `avoidBows`): alle gemeinsam (Opener, Zugabe), als Welle durch die Reihe von links nach rechts oder nur der Lead tief, während die anderen mitnicken – reihum, nie wie in den letzten zwei Songs. ✅ Fassungen des Abklatschens (`highFiveKinds` in `lib/dance/gestures.ts`): das erste Mal im Song hoch über dem Kopf, danach wechselnd als Faust-Check auf Brusthöhe (Hände zur Faust) oder „Low five“ an der Hüfte – nie zweimal gleich hintereinander. ✅ Fassungen des Jubelns (`CHEER_KINDS`, `cheerKind` in `lib/dance/reactions.ts`): jede Figur wählt je Moment selbst – beide Arme hoch, die rechte Faust im Takt pumpen oder die Arme weit zum V; nie mehr die ganze Crew gleich. ✅ Fassungen des Einsatzes (`QUIET_CUES` in `lib/stage/climax.ts`, Option `avoidCues`): wo das Abend-Budget keinen Countdown erlaubt, bereitet ein stiller Takt den ersten großen Einsatz und das Finale vor statt gar nichts – stummer Blackout ohne Zahlen, Gegenlicht (im letzten Schlag schlägt die Wand hinter der Band warmweiß ein, `backlightAt`; Licht von vorn aus, die Band als Silhouette) oder Stille-Takt (das Licht bleibt auf dem letzten Schlag stehen, ohne Puls und Laser, `stillAt`; die Band hält inne) – reihum, nie wie in den letzten zwei Songs. ✅ Fassungen des Finales (`FINALE_KINDS`, Option `avoidFinales`): neben Rücken an Rücken und der Umarmung des Paars steht die ganze Crew als Reihe Arm in Arm (Schulter an Schulter, je Nachbar ein Arm um die Schulter, außen die Faust hoch, die Reihe wiegt sich im Takt; `rowNeighbours` in `lib/dance/gestures.ts`) – Opener, Zugabe und Demos wie bisher nach Energie, sonst die Reihe oder die passende Fassung des Paars im Wechsel; wäre der Weg in die Reihe zu weit, kommt das Paar zusammen. ✅ Sprung: als vierte Fassung des Jubelns (`cheerHopAt` in `lib/dance/reactions.ts`: beide Arme oben, ein Sprung je Schlag) und als vierte Fassung zum Schluss statt der Verbeugung (`bowJumpAt` in `lib/dance/evaluate.ts`: kurz in die Knie, dann springt die Reihe an den Händen gefasst gemeinsam hoch und ist gelandet, bevor die Hände hochgehen; die Band in der Reihe springt mit). ✅ Hüftstoß als vierte Fassung des Abklatschens (`hipBumpShift` in `lib/dance/gestures.ts`): die Reihe rückt enger zusammen, je zwei Nachbarn stoßen die Hüften zusammen und neigen den Oberkörper voneinander weg – die Paare nacheinander im Takt, die Mitte erst nach links, dann nach rechts. | M |
| ✅ **Publikum mit mehr Repertoire** – je Song und Abschnitt eine Fassung derselben Handlung: **Klatschen** über dem Kopf, vor der Brust, doppelt auf 2 und 4. **Springen** als Hüpfen, Pogo (Rock), Wippen (Balladen, ruhige Teile). **Hände** hoch, Faust pumpen, Wellen, Herz. Etwa jeder Fünfte tanzt in Grüppchen die nächste Fassung | umgesetzt: `crowdKindsAt` (`lib/stage/crowd.ts`, Hash aus Song und Abschnitt) setzt drei Uniforms im Publikums-Shader (`components/stage/crowd/shared.ts`), keine Kosten je Bild. Peace geht mit starren Armen ohne Finger nicht | M |
| ✅ **Handschrift je Song für Kamera und Licht** – heute hängt die Kamera nur am Abschnitt (Refrain: 5 Fassungen) und wiederholt sich von Song zu Song. Neu wählt jeder Song eine Handschrift: **ruhig** (lange Einstellungen, Kran), **dokumentarisch** (Handkamera, Publikum), **wild** (Schnitte, Untersicht). Dazu ein eigenes Gobo- und Farbset. Innerhalb des Songs bleibt es stimmig, der nächste Song meidet die vorige Handschrift | Startwert und `setlistStore` wie bei der Bühne ✅ `lib/stage/handschrift.ts`: ab dem zweiten Song des Abends eine Handschrift je Song (eigener Zufall, meidet die der letzten zwei Songs, `setlistStore`): Einstellungen des Abschnitts nach Stil gewichtet, ruhig ohne Schnitte in der Phrase, wild schon ab mittlerer Energie, dokumentarisch öfter Handkamera und über die Köpfe; Gobo-Set je Stil, ruhig in einer Farbe. Tänze bleiben gleich. Erster Song und Demos wie bisher, zum Ansehen `?handschrift=ruhig|dokumentarisch|wild`; `tests/unit/handschrift.test.ts` | S |
| ◐ **Lücken im Repertoire schließen** – gezielte Einkaufsliste statt mehr vom Gleichen: Energie 3 für alle Genres, Rock (Headbang, Luftgitarre, Stage-Stomp), Schlager/Volksmusik (Schunkeln, Discofox), Folk (Stampfen, Kreis), ruhige Clips für Balladen. Messen mit `npm run clips:analyze`, Sichtprüfung wie in Stufe 17 | ✅ 15 neue CMU-Aufnahmen (Hampelmann, Sprung mit Drehung, Hüpfen, Moonwalk, Roboter, Tier-Tänze, vier Tanz-Ausschnitte aus 15_04): Energie 3 von 31 auf 35 Clips, Energie 0 von 27 auf 30. Offen: Rock, Schlager, Folk – die CMU-Datenbank hat dafür nichts, Mixamo-Downloads braucht das Konto des Nutzers (`docs/MIXAMO.md`) | S |
| ✅ **Lieblingsbewegung je Figur** – Gegengewicht zur Abwechslung: Jede Figur hat ein, zwei Markenzeichen (z. B. Drehung mit Fingerzeig), die je Song höchstens einmal als Akzent kommen. Man erkennt die Person, ohne dass es sich wiederholt | ✅ `lib/dance/markenzeichen.ts`: aus der Figur-ID ein oder zwei von vier Markenzeichen – Drehung mit Fingerzeig ins Publikum, Salut von der Stirn nach außen, durch die Haare wischen, Kusshand (`applyMark` in `components/stage/Avatar.tsx`, eine Hand, bei Sängern die freie). Je Song kommt eines genau einmal über zwei Schläge, im freien Tanz mit Energie (kein Gleichtakt, kein Show-Moment, nicht in Intro, Bridge, Outro) auf der Eins eines geraden Takts – nie zwei Figuren im selben Takt, Vorrang vor dem Akzent der Grammatik. Eigener Zufall je Song, der Planer bleibt unberührt; `tests/unit/markenzeichen.test.ts`. Zu sehen in Neonlicht (Salut ≈ 64 s, Drehung ≈ 67,7 s) und im Instrumental (Kusshand ≈ 36,4 s) | S |

### Stufe 20 – Stil und Abendbogen *(Plan, Stand 2026-12-16)*

Leitlinie: weniger neue Effekte, mehr erkennbarer Stil. Ein Abend soll sich wie eine Show mit Handschrift anfühlen:
Songs gehen ineinander über, Motive kehren wieder, Figuren reagieren auf die Musik und aufeinander. Was schon in
Stufe 18 (Spannung) oder 19 (Abwechslung) steht, ist dort ergänzt und hier nicht doppelt aufgeführt. Es gelten die
Regeln von Stufe 18 und 19: reproduzierbar aus Startwerten, Seltenes bleibt selten, keine neuen Lichter.

**Größtes Potenzial:** Leitmotiv je Song, Übergänge zwischen Songs und Show-Profile. Bei den neuen Quellen:
fanart.tv, ListenBrainz, Discogs und Open-Meteo.

**Abendbogen und Regie**

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ✅ **Übergänge zwischen Songs** – die Bühne setzt beim Songwechsel nicht mehr ganz zurück: Licht, Publikum und Bühnenbild führen den Abendbogen fort. Große Sprünge in Tempo oder Stimmung gestaltet die Regie bewusst (Licht dimmt über, Menge beruhigt sich oder wird ungeduldig). Pausen und ein bewusster Abgang bleiben möglich | ✅ `lib/show/anschluss.ts`: folgt ein Song ohne lange Pause (`ANSCHLUSS_PAUSE_MS`, 20 s) auf einen ausgespielten, wählt der Abend-Tracker statt des Umbaus einen Anschluss aus Stimmung und Tempo (`bpm` im Abend-Gedächtnis): **fließend** (kurzer, lichter Schleier „Ohne Pause weiter“; die Traverse bleibt unten, kein Aufbau im Intro; das Licht steht schon zu 60 %, `FLIESSEND_LIGHT`; die Menge feiert durchs Intro weiter), **runter** (der Schleier blendet langsam über, Handys im Publikum, „Etwas ruhiger jetzt“; das Licht fährt über zwei Takte hoch; die Menge wiegt sich, niemand springt) oder **hoch** (die Menge ruft „Weiter! Weiter!“ und klatscht ungeduldig durchs Intro). Lange Pause, geskippter Song und erster Song: Umbau bzw. Vorspann wie bisher, die Zugabe behält ihre Rufe. Kein Zufall, der Planer bleibt sonst gleich; Demos zeigen es mit `?uebergang=fliessend|runter|hoch` (Einblendung) bzw. `?anschluss=…` (Bühne); `tests/unit/anschluss.test.ts`, E2E in `spotify.spec.ts` | M |
| ✅ **Leitmotiv je Song** – eine Farbe, Form oder Bewegung taucht im Intro auf, entwickelt sich im Refrain und kommt im Finale verändert zurück (z. B. ein Gobo-Muster, eine Handbewegung der Crew, eine Form auf der LED-Wand) | ✅ LED-Wand (`lib/stage/leitmotiv.ts`, Shader in `components/stage/StageSet.tsx`): je Song eine Form aus dem Startwert (Kreis, Raute, Dreieck, Stern, Blüte). Im Intro ab dem Einsatz ein kleiner Umriss, der im Takt atmet (Keim); in den Refrains pulst er im Takt, drei Echos laufen nach außen (Entfaltung); im letzten Refrain und Outro kehrt er gefüllt, größer und langsam drehend mit hellem Kern zurück (Verwandlung). Hat der Song nur einen Refrain, verwandelt erst das Outro; ohne Refrain tragen die Instrumentalteile das Motiv. Leuchtet in der Songfarbe über der gedämpften Wand, tritt zurück, solange das Schlagwort steht; eigener Zufall, Planer unberührt; `?leitmotiv=stern` gibt die Form vor; `tests/unit/leitmotiv.test.ts`. Im Licht: im Refrain wirft jede zweite Lampe die Form als Gobo (Kegel im Dunst und Lichtfleck, `lib/stage/lights.ts`, Shader in `components/stage/Lights.tsx`), im Finale alle. Die Crew zeichnet im dritten Takt jeder Entfaltung und Verwandlung die Form mit beiden Händen nach (von der Spitze über dem Kopf je eine Hälfte des Umrisses, im Finale größer und mit nach außen fliegenden Händen; Sänger mit der freien Hand; `Avatar.tsx`) | M |
| ✅ **Erster Refrain, letzter Refrain, Zugabe auf einen Blick** – der Unterschied ist sofort sichtbar (Licht, Menge, Kamera, Effekte). Outro und Abgang haben mindestens drei Fassungen | ✅ `lib/stage/refrain-gesicht.ts`: **erster** Refrain einfarbig (alle Lampen in der Farbe des Takts, drei Viertel des Rigs), höchstens die Hälfte der Menge springt; **weitere** zwei Farben im Wechsel wie bisher; **letzter** auf jeder „1“ ein Weißblitz über alle Lampen, alle Hände oben, alle springen; **Zugabe** (letzter Refrain des Zugabe-Songs) goldenes Licht, Handys hoch, alle wiegen sich. Kamera und Effekte trennten das Finale schon (Kameraflug, Konfetti); die Menge wechselt über zwei Takte. Ausklang in drei Fassungen je Song (Hash, kein Planer-Zufall): Verglimmen wie bisher, Spot (zwei warmweiße Kegel in der Mitte) und Glut (alle Kegel schwach in Orange); `?ausklang=…` zum Ansehen. Abgang hatte schon fünf Gesten (`FAREWELL_CLIPS`) und drei Finale-Fassungen (`FINALE_KINDS`); `tests/unit/refrain-gesicht.test.ts` | S |
| ✅ **Show-Profile** – Club, Festival, Wohnzimmer, Karaoke, Hochzeitsfeier: je ein Satz Regeln für Kamera, Effekte und Publikumsenergie. Dazu drei Bildmodi: „Lyrics im Vordergrund“, „Bühne im Vordergrund“, „ruhige Hintergrundshow“ | ✅ `lib/show/profil.ts`, geteilte Einstellungen `profil` und `bildmodus` (Einstellungen → „Show-Profil“, im Konto für alle Geräte). Je Profil: Handschrift für jeden Song (Club wild, Festival dokumentarisch, Wohnzimmer/Karaoke/Hochzeit ruhig), Verschiebung der Stimmung (Festival +0,25, Wohnzimmer −0,15), Bühnengröße (Club und Wohnzimmer klein, Festival Stadion), verbotene Effekte (Wohnzimmer, Karaoke und Hochzeit ohne Feuer; Club ohne Konfetti und Feuerwerk), Stroboskop (Wohnzimmer und Hochzeit aus) und das große Programm in jedem Song (Festival). Bildmodi: Lyrics im Vordergrund (25 % größer, Bühne abgedunkelt), Bühne im Vordergrund (Lyrics 75 %, keine Info-, Konzert- und Entdecken-Karten), ruhige Hintergrundshow (ohne Lyrics, Kopfzeile und Fortschritt, Kamera ruhig); „wie das Profil“ nimmt den Modus des Profils. „Standard“ ändert nichts (Demos); zum Ansehen `?profil=…`, `?bildmodus=…`; `tests/unit/profil.test.ts`, E2E in `settings.spec.ts` | M |
| ✅ **Mitsing-Ansicht** – Refrains tragen einen auffälligen Mitsingen-Hinweis; in längeren Pausen zeigt die Lyrics-Anzeige eine dezente Vorschau bis zum nächsten Einsatz. Bekannte Songs (Live-Wissen, Hörhistorie) sind ganz zum Mitsingen da | ✅ `components/lyrics/LyricsLayer.tsx`; bekannt (`lib/show/bekannt.ts`): Fan-Liebling laut Live-Wissen („Alle singen mit“) oder mindestens 50-mal gehört (Last.fm, „Kennst du – mitsingen“) – der Hinweis steht dann in jeder gesungenen Zeile, die Anzeige bleibt bei der ganzen Zeile (Karaoke statt Wort-Pop oder Schreibmaschine; Duett bleibt). Demos unverändert; `?bekannt=liebling|oft`, `tests/unit/zurueckhaltung.test.ts`, E2E in `lyrics-modes.spec.ts` | S |
| ✅ **Automatische Zurückhaltung** – ist die Beat-Erkennung unsicher, werden Licht und Tanz ruhiger, statt sichtbar danebenzuliegen. Technisches Tempo ist im Bild nur als Energie zu sehen, nie als Zahl | ✅ `lib/stage/zurueckhaltung.ts`: Sicherheit aus Mikrofon, Tempo-Verriegelung (`TempoLock`), Sicherheit des Beat-Trackers und bekanntem Tempo (ohne Mikrofon: Deezer bzw. Song-Gedächtnis sicher, geschätztes Tempo unsicher). Daraus eine über 1,5 s geglättete Ruhe: flacherer Lichtpuls (Köpfe, Wand, Laser, Lampen im Raum, Gegenlicht), die Köpfe gleiten statt auf jedem Schlag zu springen, kein Stroboskop, die Tänzer gehen bis zu 60 % in die Ruhehaltung. Bei sicherem Schlag und in Demos alles wie bisher; `tests/unit/zurueckhaltung.test.ts`. Offen: die BPM-Anzeige oben rechts zeigt das Tempo noch als Zahl | S |
| ✅ **Signature-Momente überlappen nie** – ein großer Bühnenmoment (`lib/stage/signature.ts`) fällt nie mit einem anderen großen Moment zusammen | ✅ `planStaging` gibt `planSignatures` die Fenster der anderen großen Momente (`bigMoments`: Stromausfall, Kostümwechsel, Publikumsbad, Gast, Fan auf der Bühne, Leuchtanzug, Duell, Akustik-Moment, Drohnen-Show); kein Signature-Moment überschneidet sich damit oder mit einem zweiten. Die Lichtwelle weicht in einen früheren Refrain aus, die anderen entfallen in diesem Song. Demos unverändert; Test in `tests/unit/show-arc.test.ts` | S |
| ○ **Gespeicherte Lieblingsmomente** – eine persönliche Regie-Notiz je Song, z. B. „beim letzten Refrain Konfetti“ oder „Bridge dunkel“. Gilt bei jedem Abspielen | im Konto speichern, setzen über die Fernbedienung (nur Rolle „konto“) | M |
| ○ **Highlight-Zeitlinie des Abends** – Höhepunkte, Zugaben, seltene Momente und von Hand markierte Momente landen im Rückblick. Das Gedächtnis des Abends merkt sich, welche Showmomente heute schon liefen | Abend-Protokoll (`lib/show/recap.ts`) | S |

**Figuren und Kamera**

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ○ **Hand-IK für Gitarre und Mikrofon** – Greifhand und Mikrofonhand sitzen sicher am Instrument, auch bei großen Bewegungen | wie der Fußkontakt (`components/stage/feet.ts`) als Zwei-Glied-IK, nur ab „mittel“, Kosten messen | M |
| ○ **Musiker reagieren auf Songdetails** – der Gitarrist tritt beim Solo vor, der Sänger holt vor Gesangseinsätzen Luft und hebt das Mikrofon, die Band schaut zum Schlagzeuger beim Fill. Das Schlagzeug spielt mit Mikrofon schon die gehörten Schläge | Solo und Einsätze aus Lyrics-Lücken und Abschnitten | M |
| ○ **Blicke und Reaktionen zwischen Figuren** – Kopf, Arme und Körper reagieren aufeinander: Blickkontakt beim Duett, Nicken zum Einsatz, Zuwenden beim Solo | Reaktionen (`lib/dance/reactions.ts`) erweitern | S |
| ✅ **Mimik nach Stimmung** – LED-Augen, Visier und Comic-Gesichter zeigen Zurückhaltung, Freude oder Spannung passend zu Songabschnitt und Reaktion, nicht nur zu Lautstärke und Beat | `expressionAt` in `lib/dance/life.ts`, verdrahtet in `components/stage/Avatar.tsx` aus Jubel, Energie und Pause | S |
| ○ **Schnittlänge nach Energie** – bei hoher Energie kurze, harte Schnitte; bei Balladen lange, ruhige Einstellungen. Dazu mehr dokumentarische Kamera statt Standard-Einstellungen | Handschrift je Song (Stufe 19) | S |
| ○ **Kamera aus dem Publikum** – mehr Winkel aus der Menge: über die Köpfe, aus der Handy-Perspektive, vom Rand der Halle | neue Kamerapositionen in der Kamera-Regie | S |
| ○ **Licht nach Künstler und Album** – die Licht-Handschrift passt zu Künstler, Genre oder Album-Ära, nicht nur zur Tageszeit | Daten aus Künstlerprofil und neuen Bildquellen (unten) | M |

**Bühneninhalte**

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ○ **Album- und Tourmotive** – wiedererkennbare Elemente eines Künstlers oder Albums prägen Farben, Bühnenmotive und Übergänge (Album-Ära als Look) | Bilder aus Cover Art Archive und fanart.tv | M |
| ○ **Erinnerungsobjekte** – Mikrofonständer, Gitarrengurt, Fahne oder Instrument mit Künstleridentität (Farbe, Logo) | Logo der Band ist schon da (Stufe 2) | M |
| ✅ **Stadion-Tafeln** – Sprechchöre, Countdown und Songtitel als große Einblendung auf der LED-Wand | Umgesetzt: `lib/stage/tafel.ts` (`tafelAt`) und `components/stage/StadionTafel.tsx` vor dem Wandbild – Sprechchor im Vorspann („MI-RA!“, jede Silbe auf ihrem Schlag), Titel und Künstler zwei Takte ab dem Einsatz, Countdown „3-2-1“ vor dem Einsatz nach einem bekannten Break, Antwort beim Call-and-Response in Gold. Demo: Neonlicht ≈ 2–4 s (Sprechchor), ≈ 6–10 s (Titel) | S |
| ○ **Saisonale Varianten** – Weihnachten, Silvester, Karneval, Sommerfestival: Deko, Farben, Konfetti-Formen | Datum wie beim Wetter (`lib/stage/weather.ts`) | S |
| ○ **Künstlerlogik und Tour-Rituale** – wer öfter läuft, entwickelt wiederkehrende Bewegungen und eine eigene Bühnenhandschrift: Begrüßung, Instrumentensolo, Schlussgeste je Künstler | Gedächtnis über Abende (Hörhistorie), Startwert aus dem Künstler | M |
| ○ **Werbetafeln mit Anlass** – Sponsoren- oder Vereinslogos nur in passenden Momenten (Pause, Umbau), nie dauerhaft | | S |

**Mehrere Menschen und Szenen**

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ○ **Rollen auf der Bühne trennen** – Roadie, Musiker, Hintergrundsänger und Publikum als eigene Rollen mit eigenen Regeln (wer darf wohin, wer tanzt, wer arbeitet) | Besetzung (`lib/avatars/casting.ts`) | M |
| ○ **DJ-Modus** – bei Songs ohne Liedstruktur Übergänge und Loops nach Energie und Lautstärke. Statt leerer Standposen ein Karussell aus Szenen mit Kamerawechseln | Erkennung „keine Struktur“ aus Abschnitten und Genre | M |
| ○ **Zuschauergruppen** – Bereiche im Publikum reagieren verschieden: eine Seite klatscht, die andere antwortet | Uniform je Bereich im Publikums-Shader | S |

**Lyrics**

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ○ **3D-Lyrics im Refrain** – Leuchtschrift in der Szene gibt es (Stufe 9). Neu: die Refrain-Rufe groß auf der LED-Wand und Lyrics als Teil des Bühnenbilds | Rufe aus Call-and-Response (Stufe 18) stehen gold in der Leuchtschrift und als Stadion-Tafel auf der Wand; offen: Lyrics als Teil des Bühnenbilds | M |
| ✅ **Mehr Darstellungen für Instrumentalteile** – längere Pausen bekommen einen Countdown zur nächsten Zeile statt leerer Leerraum. Songinfo, Leitmotiv und Live-Wissen bleiben als nächste Erweiterungen | Umgesetzt in `components/lyrics/LyricsLayer.tsx` (`lyrics-next-preview`); weitere Darstellungen offen | S |
| ○ **Text-Hierarchie** – Leadsänger, Crew und Publikum sind in den Lyrics klar zu unterscheiden (Größe, Farbe, Platz), Duette ordnet die Darstellung automatisch | Duett-Erkennung (`lib/dance/duet.ts`) | M |

**Daten und Musikverständnis**

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ○ **Stimmung aus mehreren Quellen** – Tonart, Genres, Erscheinungsjahr und Lyrics gemeinsam bewerten statt einzeln | reine Funktion, Gewichte per Test festhalten | M |
| ○ **Songtyp** – Disco, Ballade, Metal, Latin, Hip-Hop, Schlager, Akustik, Techno als eigene Einteilung neben dem Genre | | M |
| ○ **Instrumente erkennen** – Klavier, Gitarre, Schlagzeug, Synthesizer bestimmen Besetzung und Licht. Das Schlagzeug trennt das Mikrofon schon (Stufe 11) | zuerst aus Metadaten (Credits, Tags), später aus dem Klang | L |
| ○ **Live-Dynamik erkennen** – Breakdown, Fill, Solo, A cappella (Drops gibt es schon) | Mikrofon-Analyse (Abschnitt 7) | M |
| ○ **Songstruktur ohne Lyrics** – Strophe und Refrain auch ohne gute Lyrics finden (Wiederholungen im Klang) | | L |
| ○ **Repertoire-Editor** – für DJ-Sets, Live-Aufnahmen und lokale Songs Abschnitte und Höhepunkte von Hand markieren | im Konto speichern, Song-Gedächtnis | M |

**Neue Quellen** (jede mit Eintrag in `lib/setup/registry.ts` und `sourceUrl()`, Nutzungsbedingungen und Lizenz der Bilder prüfen)

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ○ **ListenBrainz** – Hörhistorie, weltweit beliebte Aufnahmen, Empfehlungen, Tags, Ähnlichkeiten, Künstler-Statistiken. Ersatz, wenn Last.fm oder seine Kontingente ausfallen | als zweite Quelle neben `lib/personal/lastfm.ts`, kostenlos | M |
| ○ **ReccoBeats** – Tempo, Tanzbarkeit, Energie, Stimmung, ähnliche Songs. Spotify gibt neuen Apps diese Werte nicht mehr | nur als Rückfall, nie als alleinige Quelle | S |
| ○ **Discogs** – Produzenten, Credits, Pressungen, Remixe, Samples, Biografien, gute Bilder | passt zu Genius und MusicBrainz; braucht einen Zugangsschlüssel | M |
| ○ **fanart.tv** – Künstlerlogos, Hintergründe, Banner, größere Bühnengrafiken, alternative Cover. Für LED-Wand und Infokarten besser als Flickr-Treffer | über die MusicBrainz-ID, braucht einen Schlüssel | S |
| ○ **Cover Art Archive** – Cover, Rückseiten und Release-Varianten zu MusicBrainz-Releases, ohne fremde Suchtreffer | kostenlos, ohne Schlüssel | S |
| ○ **Open-Meteo** – echtes Wetter am Heimatort für die Freiluftbühnen. Heute kommt das Wetter nur aus Song und Datum (`lib/stage/weather.ts`) | kostenlos, ohne Schlüssel; Heimatort steht schon in den Einstellungen | S |

**Oberfläche und Werkzeuge**

| Baustein | Stand / nächster Schritt | Aufwand |
|---|---|---|
| ○ **Designsystem** – einheitliche Komponenten für Karten, Chips, Dialoge und Status, gemeinsame Animationszeiten statt eigener CSS-Zeiten, Theme-Variablen für alle Bühnenfarben | schrittweise, Seite für Seite | M |
| ○ **Zustände für jede Seite** – leer, lädt, Fehler, offline | | M |
| ○ **Einstellungen mit Vorschau** – Änderungen sofort sehen, ohne Neustart | | M |
| ○ **Ein Debug-Panel für alles** – Datenquellen, Tempo, Lyrics, Cues und Licht an einer Stelle (das Panel gibt es, die Bühnendaten fehlen dort) | `components/debug/DebugPanel.tsx` | S |
| ○ **Rollen der Fernbedienung schärfen** – Gastgeber steuert Setlist und Effekte, Gäste stimmen nur ab oder jubeln | Gäste-Rechte (`lib/remote/permissions.ts`) prüfen, Liste in `tests/unit/remote-live.test.ts` | S |

Zielwerte Pi 5, 1280×800: höchstens 250 Zeichenaufrufe und 350.000 Dreiecke – gemessen liegen alle Bühnen
darunter (max. 140 bzw. 202.000 auf „mittel“). Bildraten-Ziele (60/45/30 fps) lassen sich erst auf dem Gerät prüfen.

**Empfohlene Reihenfolge:** Stufe 6 sobald Hardware da ist. Bis dahin aus Stufe 7 die kleinen Bausteine
(Lyrics-Cache, BPM-Startwert, Geocoding) und aus Stufe 8 „Song liken“, weil sie ohne Gerät testbar sind.

---

## 14. Offene Fragen

1. **Rechner:** Raspberry Pi 5 (8 GB) oder N100-Mini-PC? Beides wird unterstützt; die Wahl bestimmt die Standard-Qualitätsstufe.
2. **Display-Zeitplan:** ✅ als Einstellung gelöst (Ruhezeit pro Konto, Standard aus); die Pi-Bridge schaltet per HDMI ab, wenn in ihrer `config.json` Befehle stehen.
3. **Lyrics-Offset automatisch:** ✅ geklärt – stellt sich selbst ein (kleine Abweichung = Lautsprecher, langsam gelernt; große = nur dieser Song, im Song-Gedächtnis).
4. **Better-Lyrics-Schlüssel:** bei den Betreibern anfragen oder ohne Schlüssel bleiben?

### Geklärt
Raspberry Pi mit Chromium im Kiosk-Modus · Spotify-App und Premium · kein Apple-Developer-Zugang · inoffizielle Quellen
erwünscht · nur Deutsch · Feature-Songs mit mehreren Tänzern · Mikrofon vorhanden · Referenzformat 1280×800 ·
Referenz-Screenshots im Repo · Govee-Geräte alle per LAN · zentraler Song-Kontext · Last.fm (Spotify scrobbelt) ·
Konzerte: Wien, 200 km, oeticket inoffiziell · Flickr ohne Lizenzfilter · Schnappschuss für Alexa ohne Liedzeile,
mit Erscheinungsjahr, Meldung alle 15 s · Umschrift/Übersetzung als zweite Zeile.

---

## 15. Offene Punkte – Übersicht *(Stand 2026-12-16)*

Alles, was in den Abschnitten oben noch nicht umgesetzt ist, an einer Stelle (dazu die Prüfung von Sicherheit und Code in 12.5). Wird ein Punkt erledigt, hier streichen
und oben mit ✅ markieren; neue Folgepunkte der Bühne stehen weiter in der Spalte „Stand / nächster Schritt“ von Stufe 16,
17, 18, 19 und 20 und werden hier mit aufgenommen.

### Braucht das Gerät (Raspberry Pi)

| Punkt | Wo | Aufwand |
|---|---|---|
| Bildrate und Frame-Zeiten je Qualitätsstufe auf dem Pi messen, Standard-Qualität danach festlegen | Stufe 6, 12.1 | S |
| Partikel und Publikum nach dieser Messung einstellen | Stufe 13 | S |
| Govee: Segment-Lauflichter für RGBIC-Lampen (nur inoffizielle Befehle je Modell, braucht ein Gerät zum Prüfen) | Stufe 6 | M |

### Größere Bausteine

| Punkt | Wo | Aufwand |
|---|---|---|
| Alexa-Smart-Home-Gerät „Party-Modus“ (OAuth, eigener Smart-Home-Skill): Routine startet Playlist, mehr Tänzer, volle Lichtshow, Lampen auf Szene | Stufe 3, Stufe 8, 12.3 | L |
| Neue Grundmodelle (halb fertig): Die Quaternius- und FBX-Figuren sind importiert. Offen ist, sie auszubauen und weitere Pakete einzubinden | Stufe 12 | L |
| KI-generierte Wandbilder zum Songthema (Bildmodell, gecacht je Song) | Stufe 14 | L |
| Deutsche Übersetzung der Lyrics über einen Übersetzungsdienst – nur auf Wunsch (Kosten, Qualität) | 12.3 | M |
| Alexa startet Playlists sofort statt mit der nächsten Meldung des Dashboards (bis zu 1 min): Spotify-Anmeldung zusätzlich verschlüsselt auf dem Server halten – Sicherheitsfrage, nur auf Wunsch | Stufe 5, 12.3 | M |

### Bühne: nächste Schritte aus Stufe 16 (Realismus) und 17 (Tanz)

| Punkt | steht in der Zeile | Aufwand |
|---|---|---|
| Echte Fuß-IK in Tanz-Clips und Arm-Kollisionen – erst, wenn dort Rutschen auffällt; dann nur ab „mittel“ und mit Messung | Gehen ohne Rutschen | M |
| Tiefenschärfe und Bewegungsunschärfe – bisher zu teuer für den Pi | Bild: Filmkorn, Farbversatz | M |
| Schilderträger und Nachbar stoßen nach dem gemeinsamen Lachen kurz mit den Schultern aneinander – passt in den Demos nicht: das Lachen des Nachbarn dauert ≈ 80 ms und endet erst mit dem Dank; erst mit längerer Dank-Folge (`SIGN_CHAIN_BEATS`) | Tänzer individueller und Gruppe | M |
| Die Fotografen der Glitzer-Flocke zeigen das Foto dem Nachbarn – passt in den Demos nicht (Vorbeugen nur ≈ 130 ms deutlich, danach blieben ≈ 40–60 ms); erst mit längerem Stern-Finale | Duett-Dialog | M |
| Nach dem zitternden Schlussbecken schüttelt der Schlagzeuger kurz die Hand aus – passt in den Demos nicht: der Klaps liegt nur ≈ 60 ms vor dem Ende des gehaltenen Beckens, danach folgt das Hochreißen; erst mit längerem Schlussbecken | Stöcke treffen die Felle | M |
| Der Schlagzeuger spielt nach dem Hals-Gruß des Bassisten einen kleinen Wirbel über die Toms – passt in den Demos nicht: dort läuft schon der normale Fill am Refrain-Ende (Funkenflug 43 090–44 000 ms), ein zweiter Wirbel überdeckte ihn und das Crash der nächsten Phrase; erst mit längerer Kette nach dem Aufstampfen oder späterem Refrain-Ende | Bewegung nach Figur | M |

### Abwechslung: Stufe 19 (empfohlene Reihenfolge)

| Punkt | steht in der Zeile | Aufwand |
|---|---|---|
| Fehlende Clips für Rock, Schlager, Folk und Balladen (Mixamo-Downloads mit dem Konto des Nutzers); CMU ist ausgeschöpft | Lücken im Repertoire | S |

### Stil und Abendbogen: Stufe 20

| Punkt | steht in der Zeile | Aufwand |
|---|---|---|
| BPM-Anzeige oben rechts als Energie statt als Zahl | Automatische Zurückhaltung | S |
| Regie-Notizen je Song und Highlight-Zeitlinie im Rückblick | Gespeicherte Lieblingsmomente, Highlight-Zeitlinie | S–M |
| Figuren: Hand-IK, Mimik nach Stimmung, Reaktionen auf Songdetails und aufeinander | Hand-IK … Mimik nach Stimmung | S–M |
| Kamera: Schnittlänge nach Energie, Winkel aus dem Publikum; Licht nach Künstler und Album | Schnittlänge … Licht nach Künstler | S–M |
| Bühneninhalte: Album- und Tourmotive, Erinnerungsobjekte, Saison, Künstler-Rituale, Werbetafeln | Bühneninhalte | S–M |
| Rollen auf der Bühne, DJ-Modus mit Szenen-Karussell, Zuschauergruppen | Mehrere Menschen und Szenen | S–M |
| Lyrics: Refrain-Rufe auf der LED-Wand, Instrumentalteile, Text-Hierarchie | Lyrics | S–M |
| Musikverständnis: Stimmung aus mehreren Quellen, Songtyp, Instrumente, Live-Dynamik, Struktur ohne Lyrics, Repertoire-Editor | Daten und Musikverständnis | M–L |
| Neue Quellen: fanart.tv, ListenBrainz, Discogs, Open-Meteo (zuerst), dann Cover Art Archive, ReccoBeats | Neue Quellen | S–M |
| Oberfläche: Designsystem, Zustände je Seite, Einstellungs-Vorschau, Debug-Panel für Bühnendaten, Fernbedienungs-Rollen | Oberfläche und Werkzeuge | S–M |

### Sicherheit und Code (Prüfung 2026-12-15, siehe 12.5)

| Punkt | steht in der Zeile | Aufwand |
|---|---|---|
| Ein Schlüssel je Zweck (HKDF) – mit dem nächsten Wechsel von `SESSION_SECRET` | Ein Schlüssel je Zweck | S |
| „Überall abmelden“ (Generationszähler je Konto) | Sitzung widerrufbar | M |
| CSP mit Nonce statt `'unsafe-inline'` | Strengere CSP | M |
| Große Bühnen-Dateien aufteilen (Avatar, Musiker, Lichter), danach Zeilengrenze per Test | Große Dateien | M |
| Bühnen-Prüfrezepte aus AGENTS.md auslagern | AGENTS.md wächst | S |

### Betrieb und Pflege

| Punkt | Wo |
|---|---|
| Production: `ALLOWED_SPOTIFY_USERS` setzen (ohne Liste nimmt die Produktion keine neue Anmeldung an), Upstash verbinden | 12.4, 12.5 |
| Flickr ohne Lizenzfilter ist nur privat vertretbar – bei öffentlicher Nutzung wieder einschränken | 12.2 |
| Vercel-Kontingente (Bildoptimierer, Funktionsdauer, Hobby-Tarif) im Blick behalten | 12.4 |
| Inoffizielle Dienste: bei dauerhaftem Ausfall den Provider in `LYRICS_PROVIDERS` abschalten | 12.4 |

### Offene Fragen (siehe Abschnitt 14)

- Rechner: Raspberry Pi 5 (8 GB) oder N100-Mini-PC – bestimmt die Standard-Qualitätsstufe.
- Better-Lyrics-Schlüssel: bei den Betreibern anfragen oder ohne Schlüssel bleiben?
