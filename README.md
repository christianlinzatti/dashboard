# Sonic Stage

Lyric-Dashboard für ein 10-Zoll-Display (Raspberry Pi, Chromium im Kiosk-Modus):
zeigt den aktuellen Spotify-Song, Lyrics möglichst Wort für Wort und tanzende 3D-Avatare.

Konzept und Ausbaustufen: [`docs/KONZEPT.md`](docs/KONZEPT.md) · Architektur-Bewertung: [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md)

**Neu: Konzertkalender & Künstlerprofile** – `/konzerte` zeigt alle Termine deiner **Lieblingskünstler** und der
Künstler, denen du auf Spotify folgst, nach Monat gruppiert, mit **Umgebungskarte** (Heimatort in der Mitte, Ringe für
die Entfernung, ohne Kartendienst) und Filtern „In der Nähe“, „Gemerkt“ und nach **Lieblings-Genre**. `/kuenstler?name=…`
ist das **Künstlerprofil zum Folgen**: nächste Konzerte, populäre Songs (Spotify, sonst Last.fm), neue Releases
(„Neu“ bis 90 Tage) und die **Setlist-Historie** als Zeitleiste nach Jahr mit den oft gespielten Songs (setlist.fm).
**Favoriten-Sammlungen** für Künstler, Genres und einzelne Konzerte werden per Stern gemerkt und im Konto gespeichert
(alle Geräte). Für gemerkte Konzerte und die automatischen Konzert-Erinnerungen kommt eine **Benachrichtigung** am Vortag
und rund 3 Stunden vor Beginn (ohne Uhrzeit: 20 Uhr) – Kiosk und Kalenderseite prüfen jede Minute, jede Stufe einmal.
Erreichbar über Einstellungen und Fernbedienung (Künstlername antippen). Der Kalender wird auf dem Server
zusammengestellt (`/api/calendar`, je Anfrage höchstens 20 s, danach fragt die Seite selbst weiter) – auch mit 100
gefolgten Künstlern bleibt die Seite schnell. Im Profil: Top-Songs **abspielen** oder **in die Warteschlange**, auf
Spotify **folgen**, und eine **erwartete Setlist** fürs nächste Konzert (Songs, die in mindestens 30 % der letzten
Konzerte der aktuellen Tour kamen, in typischer Reihenfolge). Läuft ein Song eines Lieblingskünstlers, zeigt die Bühne
am Songanfang kurz **„★ Lieblingskünstler“** – mit dem nächsten Termin in der Nähe. Erinnerungen auch bei geschlossener
App und als Kalender-Abo: siehe [Push-Benachrichtigungen](#push-benachrichtigungen).

**Neu: importierte Figuren** – Held Max, Held Ben, Heldin Lea und Heldin Mia stammen aus den kostenlosen Paketen
„Universal Base Characters“ und „Modular Character Outfits – Fantasy“ von [Quaternius](https://quaternius.com) (CC0):
Kopf und Haare der Grundfiguren, dazu die Outfits Bauer und Waldläufer (je Mann/Frau, mit Farbvarianten).
`scripts/import-quaternius.mjs` überträgt das Unreal-Skelett auf das gemeinsame Avatar-Skelett (Grundhaltung angleichen,
Körper und Kleidung mitverformen, Gewichte umschreiben) – sie tanzen damit alle Tänze. Texturen werden in Eckpunktfarben
umgerechnet (kein Texturspeicher auf dem Pi), die Hände auf den Hautton des Kopfes gebracht; ausgeliefert je 0,25–0,45 MB
in einem Teil. Die Outfits behalten ihre Farben (`fixedOutfit` im Manifest, kein Umfärben). Neu bauen:
`node scripts/import-quaternius.mjs "<Universal Base Characters>" "<Modular Character Outfits>"`, danach
`npm run avatars` und die Vorschaubilder. Ohne Outfit-Paket bekommen die Figuren eine erzeugte Jacke und Hose.

**Neu: 30 weitere Figuren aus FBX-Paketen** – ebenfalls von Quaternius (CC0): „Ultimate Modular Men“ (Arbeiter, SWAT,
Anzug, Astronaut, Abenteurer, Strand, zweimal lässig, Bauer, König, Punk), „Ultimate Modular Women“ (Abenteurerin,
Soldatin, Gala, Business, Arbeiterin, Edeldame, Hexe, lässig, Punk, Sci-Fi), „Ultimate Animated Character Pack“ (vier
Männer, vier Frauen, die Frauen in der glatten Variante) und der „Animated Robot“. `scripts/import-fbx-figures.mjs`
liest die FBX-Dateien mit dem FBXLoader von three, erkennt das jeweilige Skelett (Hände und Finger unterscheiden sich je
Paket, der Roboter hat starre Teile an den Knochen) und überträgt es wie oben auf das gemeinsame Skelett; die
Materialfarben werden zu Eckpunktfarben (je 0,13–0,3 MB). Eingecheckt ist je Figur nur eine kleine Körperdatei
(`avatars/importiert/<id>.glb`: Gitter, Farben, Gewichte, Gelenkpositionen); die fertige Figur mit allen Tänzen baut
`scripts/build-imported-figures.mjs` beim Build (`prebuild`) nach `avatars/generated/` – neue Tänze kommen so ohne neuen
Import an. Neu importieren: `node scripts/import-fbx-figures.mjs <Ordner mit den FBX-Dateien>` (optional
`--nur=frau-hexe,…`), danach `npm run avatars` und die Vorschaubilder.

**Neu: Show-Profile** – Einstellungen → „Show-Profil“: Club (wilde Schnitte, enge Halle, Stroboskop), Festival (Handkamera,
Stadion, großes Programm in jedem Song), Wohnzimmer (ruhig, klein, sanfte Effekte), Karaoke (Lyrics groß, kein Feuer) oder
Hochzeit (Konfetti und Glitzer, nichts Brennendes, kein Stroboskop). Dazu der Bildmodus: Lyrics im Vordergrund, Bühne im
Vordergrund oder ruhige Hintergrundshow. Gilt auf allen Geräten.

**Neu: Bühneninhalte** – Die Bühne kennt Künstler und Kalender. Links und rechts rollen Tour-Banner mit dem Album-Cover ab,
Gitarre und Bass hängen an einem Gurt in der festen Farbe des Künstlers. Wen du oft hörst oder wem du folgst, der bekommt
eine eigene Fahne oder ein Tuch am Mikrofon und begrüßt und verabschiedet sich immer gleich. Im Advent stehen Tannen mit
Lichterkette, zu Silvester leuchtet alles golden, im Karneval hängen Wimpel, im Sommer auf Freiluftbühnen Lampions – samt
passendem Konfetti. Steht die Musik länger still, laufen auf der LED-Wand drei Werbetafeln erfundener Sponsoren.

**Neu: Charakter des Songs** – Die Show bewertet Klang, Tags, Genres, Tempo, Text und Erscheinungsjahr gemeinsam statt einzeln und
erkennt Ballade, Schlager, Disco, Metal, Latin, Hip-Hop, Akustik und Techno. Die Ballade einer Rockband bekommt so
Feuerzeuge statt Moshpit, Hip-Hop einen DJ, Latin den Strand.

**Neu: Band nach der Aufnahme** – Auf der Bühne stehen die Instrumente, die wirklich zu hören sind (Credits aus MusicBrainz
und Discogs, Zusätze im Titel, Tags): Popsongs mit echtem Schlagzeug bekommen eine Band, Jazz ein Trio, eine „Piano Version“ nur ein Klavier.
Läuft ein Remix („PNAU Remix“), steht statt der Band des Originals ein DJ am Pult, dazu Clubbühne und elektronisches
Licht, und die Crew tanzt vor allem House und Shuffle.

**Neu: Die Bühne hört mit** – Das Mikrofon erkennt, was die Band gerade macht. Im Breakdown geht das Licht zurück, Schlagzeug
und Bass ruhen, und wenn der Groove zurückkommt, leuchtet alles auf. Singt nur noch die Stimme, bleiben ein Spot und die
Handys der Menge. Bei einem Solo tritt der Musiker vor, bei einem Fill schaut die Band zum Schlagzeuger. Solo und
A cappella brauchen Lyrics mit Zeitstempeln. Ansehen ohne Mikrofon:
`?dynamik=breakdown|acappella|solo|schlagzeugsolo|fill` (Funkenflug, `&t=41000`).

**Neu: Refrain auch ohne Lyrics** – Mit Mikrofon merkt sich das Dashboard, welche Teile eines Songs sich wiederholen, und
findet so Strophe, Refrain und Bridge auch ohne (gute) Lyrics. Ab dem zweiten Abspielen sitzen Licht, Tanz und Effekte
auf dem echten Refrain. Gemerkt werden nur die Zeiten der Abschnitte, der Ton bleibt im Browser. Ansehen:
`?demo=neonlicht&struktur=1`.

**Neu: Echtes Wetter** – Regnet oder schneit es an deinem Heimatort, dann auch auf den Freiluftbühnen (Festival, Stadion,
Strand, Synthwave), leicht oder stark wie draußen. Songs über Regen oder Schnee behalten ihr eigenes Wetter. Die Daten
kommen von [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, für private Nutzung kostenlos, ohne Schlüssel): Der Browser
schickt nur den auf etwa 10 km gerundeten Ort. Abschaltbar unter `/einstellungen` → „Bühne & Fakten“. Ansehen:
`?wetter=regen-leicht|regen|schnee-leicht|schnee` auf einer Freiluftbühne (`&buehne=stadion`).

**Neu: Künstlerlogo auf der LED-Wand** – In Intro, Outro und Instrumentalteilen steht das Logo der Band jetzt gut lesbar über
der Crew. Fehlt ein Logo, erscheint der Name als Schriftzug in einer von drei Macharten, je Künstler immer derselben.
Ansehen: `?demo=neonlicht&t=11000&buehne=club&logo=1` bzw. `logo=block|kontur|schwung`.

**Neu: Wandbild zum Songthema** – In Strophe, Pre-Chorus und Bridge malt die LED-Wand, wovon der Text gerade singt: Meer, Stadt,
Straße, Berge oder eine Tanzfläche mit Discokugel, dazu Sterne, Regen, Feuerwerk oder ein Regenbogen, und mal ein Schiff, ein Herz,
eine Uhr, eine Krone oder Luftballons – in den Farben des Covers
und in Bewegung. Das geht ohne Schlüssel und ohne Kosten; mit KI-Regie kennt die Bühne auch das Thema, wenn der Text es nicht
beim Namen nennt. Im Refrain kommt das Bild näher und leuchtet im Takt: Strahlen drehen sich, Lichter gehen abwechselnd an, alle
zwei Takte im Wechsel mit Muster und Schlagwort. Singt ein Song von nichts Malbarem, bleibt das Künstlerfoto. Ansehen: `?demo=neonlicht&t=33000`, Refrain `&t=129000`, frei wählbar mit
`&songbild=strand,sonne,voegel`, aus mit `&songbild=0`.

**Neu: Das Publikum spielt mit** – Singt der Song vom Regen, gehen in der Menge Schirme auf, und manche ziehen Regencapes über (auch, wenn es
auf der Freiluftbühne regnet). Am Strand fliegen Wasserbälle und aufblasbare Flamingos, unter Sternen leuchten Handys, beim Feuerwerk
Wunderkerzen, und zu Luftballons steigen welche aus der Menge auf.

**Neu: Die Crew spielt mit** – Auch Sänger und Tänzer reagieren auf das Bild hinter ihnen: Im Regen tanzen sie mit Regenschirmen, am Strand
setzen sie Sonnenbrillen auf, beim Feuerwerk drehen sie sich zur Wand um und jubeln, und unter Sternen zeigen sie in den Himmel.

**Neu: Das Licht spielt mit** – Auch die Scheinwerfer passen zum Bild auf der Wand: warm beim Sonnenuntergang, kühl unter dem Mond, graublau
im Regen, bunt beim Regenbogen. Blitze schlagen auf dem Takt ein und erhellen die ganze Bühne, Raketen und Feuer werfen ihren Schein auf
Crew und Publikum. Die Lampen im Raum machen mit: dieselben Farben, beim Gewitter blitzen sie auf, beim Feuer flackern sie, beim
Feuerwerk leuchten sie in der Farbe der Raketen. Ist das Stroboskop abgeschaltet, wetterleuchtet es nur sanft.
Auf den Freiluftbühnen (Festival, Stadion, Strand, Synthwave) ziehen Gewitter und Feuerwerk auch am Himmel über Bühne und Publikum auf.
Ansehen: `?demo=neonlicht&t=63900&buehne=festival&songbild=stadt,gewitter`, `&t=65200&buehne=strand&songbild=stadt,feuerwerk`.

**Neu: Booklet-Fotos auf der LED-Wand** – In ruhigen Teilen (Intro, Instrumental, Bridge, Outro) zeigt die Wand im Wechsel mit
dem Logo Fotos aus dem Booklet des Albums, gescannt von Freiwilligen im [Cover Art Archive](https://coverartarchive.org/)
(kostenlos, ohne Schlüssel). Textseiten werden aussortiert, von gemischten Seiten bleibt der Ausschnitt mit dem Foto. Nicht
jedes Album hat ein gescanntes Booklet – dann bleibt alles wie bisher. Die Bilder gehören ihren Rechteinhabern; das passt für ein
privates Dashboard, nicht für eine öffentliche Seite. Ansehen (mit Beispielbildern): `?demo=neonlicht&booklet=1&t=157000`.

**Neu: Bühne nach Tageszeit** – Lichttemperatur und Bühnenstil folgen der Uhrzeit (Sonnenauf- und -untergang werden für den Heimatort aus
den Einstellungen berechnet): tagsüber neutral-kühles Licht und
offene Bühnen (Festival, Strand, Stadion), abends warm, in der Dämmerung Synthwave/Kathedrale, nachts Club, Weltraum,
Lagerhalle; der Hinterhof (Rap) und die Zeche (Deutschrock) passen immer. Passt die Genre-Bühne nicht, nimmt die Regie eine verwandte, die passt; Show-Bühnen und eine fest gewählte
Bühne bleiben. Gewechselt wird nur beim Songwechsel. Abschaltbar unter Einstellungen → „Bühne & Fakten“.
**Fakten-Ticker-Filter:** Trivia, Songwriting, Samples und Charts (Genius-Aufrufe, weltweite Last.fm-Hörer) einzeln
wählbar – gilt auf allen Geräten.

**Neu: Einstellungen** (`/einstellungen`, auch am Handy) – Heimatort und Umkreis für „Konzerte in deiner Nähe“.
Gilt pro Spotify-Konto auf allen Geräten und für Alexa; der Ort wird über OpenStreetMap gesucht. Ohne Einstellung gilt
`HOME_LOCATION`/`CONCERT_RADIUS_KM` (Standard Wien, 200 km). „Vorschau der Bühne zeigen“ blendet dort eine kleine Bühne
ein, die Show-Profil, Bildmodus, Fakten, Canvas und Avatar-Stil sofort zeigt; der Bildschirm übernimmt Änderungen in
wenigen Sekunden (Heimatort, Avatare und KI ab dem nächsten Song). Neue Konzertquelle: **Eventim Deutschland**. Alexa
kennt Song-Hintergründe: „Erzähl mir was über den Song“, „Was ist das für ein Sample?“.

**Neu: Fernbedienung 2.0** (`/fernbedienung`) – live über Server-Sent Events statt Abfragen alle 4 s, jede Aktion
sofort sichtbar und mit echter Quittung (✓ erst, wenn Spotify bzw. der Bildschirm sie ausgeführt hat), Lautstärke- und
Positionsregler, Warteschlange mit Suche, „bis hierher springen“ und „noch mal“, Lieblingssong per Herz, Anzeige
verbundener Geräte, **Gäste-Links** mit QR-Code (ohne Spotify-Konto, 12 h gültig, drei Stufen von „Mitfeiern“ bis „Show mitsteuern“, auf dem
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
sich Lichtstrahlen aus der Rosette; im Hinterhof gehen vor dem
Einsatz in den Plattenbauten die Lichter aus, dann werden die Fenster zum Equalizer; in der Zeche
kippen beim Einsatz zwei Gießpfannen, und flüssiges Eisen fließt; im Weltraum driften die Sterne, und beim Drop öffnet sich ein Portal, die Tänzer
schweben kurz. **Bühnenbereiche** (`lib/stage/zones.ts`): Rückwand zum Auftritt, Bandpodest im Solo, Laufsteg im
Instrumental ohne Solo, Publikum beim Mitsingen; im Finale kommen Gitarre und Bass nach vorn. Die **Kamera** bereitet
die Momente vor: vor einem Refrain die Totale, beim Einsatz der Sänger im Spot, dann ein Schnitt aufs Publikum; während
eines Signature-Moments zeigt eine eigene, ruhige Einstellung den Effekt (Tribüne, Aufblick, Panorama). Zum Testen
z. B. `/?demo=neonlicht&buehne=lagerhalle&t=120500`.

**Neu: Bühne** – Das Band-Logo (TheAudioDB) leuchtet in Intro, Outro und Instrumentalteilen über der LED-Wand;
Avatare von Künstlern, denen du folgst, winken zum Songstart. Die LED-Wand spielt in lauten Teilen ein Muster passend
zum Genre (Tunnel, Plasma, Wellen, Equalizer; `?wand=` legt es fest), im Refrain blinkt das Schlagwort des Refrains im
Takt auf. In Instrumentalteilen läuft eine La-Ola-Welle durch das Publikum. In der zweiten Strophe klatschen
manchmal linke und rechte Publikumshälfte im Wechsel. Bei Rap wippt die Menge mit einem Arm im Takt, und vor dem Refrain öffnet sie einen Kreis,
in den mit dem ersten Schlag alle springen; vor dem letzten gehen manchmal alle in die Hocke und springen gemeinsam hoch, im
vorletzten regnet es Geldscheine, und in der Strophe tanzt die Crew einen Cypher. Bei Techno stampft sie durch und springt erst beim Drop; folgt Techno auf Techno,
mischt der DJ ohne Verbeugung und Umbau durch. Auch zwischen zwei Deutschrap- oder Deutschrock-Songs geht es oft ohne Pause weiter: Der
DJ schneidet hart um, oder der Schlagzeuger zählt den nächsten Song mit den Stöcken ein. Wechselt die Richtung, zieht das Licht vor dem Techno-Song an, bis der Drop fällt; aus dem Techno
heraus bremst der DJ die Platte bis zum Stillstand. Techno und andere elektronische Songs ohne Gesang wechseln im
**DJ-Modus** durch Szenen (Pult, Tanzfläche, Menge, Licht, Lead), Songs mit vielen Hintergrundstimmen bekommen
Hintergrundsänger am Mikrofonständer. Im letzten Refrain hält der Sänger das
Mikrofon ins Publikum – „Alle zusammen!“, die Menge schwenkt gemeinsam die Arme. Die Band spielt sichtbar: Keyboarder
greifen in die Tasten, der DJ scratcht, Felle und Becken leuchten bei Treffern, Rock-Bands haben einen Bassisten.
Unter `/einstellungen` legst du für jeden Künstler einen eigenen Avatar und ein Outfit fest und stellst eine Ruhezeit
ein: Nachts wird der Bildschirm schwarz, solange keine Musik läuft (Antippen weckt ihn für fünf Minuten).
Mit eingeschaltetem Mikrofon merkt sich das Dashboard je Song die Drops, das Tempo, die Lage des Schlags und wo die Takte beginnen (**Song-Gedächtnis**): Beim
nächsten Mal zünden die Effekte punktgenau auf dem Drop – auch ohne Mikrofon –, und ab dem dritten Abspielen ist die Bühne fast von Anfang an im Takt. Hört es einen Dreiertakt (Walzer, langsamer
6/8), wechselt die Crew zum nächsten Abschnitt in den Walzer und tanzt ihn beim nächsten Mal von Anfang an. Songs ohne Lyrics (Techno, Instrumentals)
bekommen echte Abschnitte: aus Wiederholungen im Klang (Strophe, Refrain, Bridge) oder aus dem Energieverlauf (Intro,
Aufbau, Drop, Breakdown, Outro). Ist die Musik aus, zeigt der Startbildschirm
den **Rückblick auf den Abend** (Songs, Dauer, Höhepunkte, Zugabe, meistgespielter Künstler). Von dort holst du dir mit
„🎬 Video vom Höhepunkt“ die besten 15 Sekunden der Show als **Kurzvideo** aufs Handy (QR-Code, 24 Stunden abrufbar, ohne
Ton und Songtext): Die Bühne zeichnet sie erst in der Pause, die Show selbst wird davon nicht langsamer. Klatscht ihr nach dem
Song (Musik pausiert oder Playlist zu Ende), hört das Mikrofon mit: Die Menge jubelt zurück, und wer laut weiterklatscht,
bekommt die **Zugabe auf Zuruf** – der nächste Song wird zur Zugabe. Mit Mikrofon hört das
Dashboard das Schlagzeug heraus: Die Band spielt die echten Schläge, das Licht pulsiert auf der Bassdrum, die Snare zündet
im Refrain Flammen und die Hi-Hat lässt die Laser aufblitzen. Im Duell von Gitarre und Bass tritt vor, wer gerade zu
hören ist. Mit der Pi-Bridge geht der Bildschirm in der Ruhezeit
per HDMI wirklich aus (`bridge/README.md`). Der **Lyrics-Versatz** stellt sich mit Mikrofon selbst ein: kleine
Abweichungen lernt das Gerät als Lautsprecher-Verzögerung, verschobene Songversionen merkt es sich je Song; die ± in
der Steuerleiste kommen obendrauf. Die **Fernbedienung** fürs Handy (`/fernbedienung`, QR-Code über „Handy als
Fernbedienung“ in der Steuerleiste) steuert Wiedergabe, Bühne, Effekte auf Knopfdruck, Lampen, Lyrics-Versatz und
Bildschirm.

**Neu: Betrieb** – Fehler und alle 5 min eine Leistungsprobe (Bildrate, Qualitätsstufe, die längsten Hänger) landen im Kiosk-Protokoll
(Debug-Panel `?debug=1` und `/debug`; höchstens 100 Einträge, nach 7 Tagen gelöscht, mit „Leeren“ sofort). Bleibt das Bild kurz stehen, nennt das Debug-Panel unter „Hänger“ die Songstelle und den Grund: Bühne rechnet, anderes
JavaScript oder Grafikchip. Ein Watchdog in der Pi-Bridge startet den Kiosk neu, wenn das Dashboard hängt
(`bridge/README.md`). Burn-in-Schutz: Kopfzeile und Fortschritt wandern unmerklich, der Startbildschirm dunkelt nach 10 min
ab. Avatar-Dateien tragen eine Version, damit Updates trotz Jahres-Cache ankommen.

**Neu: Tempo-Startwert** – Zu jedem Song mit ISRC holt das Dashboard das Tempo von Deezer, sonst von ReccoBeats
(beide öffentlich, ohne Key, 180 Tage gecacht). ReccoBeats misst außerdem, wie energisch, akustisch und heiter die
Aufnahme klingt; das fließt in die Stimmung des Songs ein. Avatare und Licht tanzen damit vom ersten Takt an im richtigen Tempo, auch ohne Mikrofon. Mit Mikrofon
korrigiert der Startwert Oktavfehler (halbes/doppeltes Tempo). Oben rechts steht statt einer
BPM-Zahl die Energie des Songs als kleine Schallwelle; das Tempo als Zahl zeigt das Debug-Panel (`?debug=1`).

**Neu: Neu für dich** – Gegen Songende zeigt eine Karte bis zu drei Künstler, die ähnlich klingen und die du noch nicht
kennst: verwandte Künstler von Deezer (öffentliche API, ohne Key), ohne die Künstler des Songs, deine zuletzt gehörten
(Spotify) und die, denen du folgst. Mit ListenBrainz-Konto zählt deine ganze Hörhistorie: Wen du dreimal gehört hast,
der ist nicht mehr neu. Antippen öffnet das Künstlerprofil, „☆ Folgen“ folgt direkt bei Spotify. Derselbe
Tipp kommt im Fakten-Ticker und bei Alexa („Was klingt ähnlich?“). Ohne neue Anmeldung, ohne Last.fm.
„▶ Anhören“ hängt den bekanntesten Song des Künstlers an die Spotify-Warteschlange, „✕“ blendet ihn für immer aus.
Wer schon gezeigt wurde, rutscht ein paar Stunden nach hinten; wer zu mehreren gehörten Songs passt, nach vorn.
Entdeckte Künstler stehen im Rückblick des Abends und auf dem Startbildschirm („Neu entdeckt“), Alexa sagt auf
„Wer war der Tipp vorhin?“, wer zuletzt auf der Karte stand. Abschalten: Einstellungen → Bühne & Fakten.
Die Karte lässt auch deine meistgehörten Künstler weg (Spotify-Berechtigung `user-top-read`): nach dem Update einmal
abmelden und neu anmelden – vorher läuft alles wie gehabt, nur ohne diesen Filter.

Für die neue Alexa-Frage das Sprachmodell (`alexa/de-DE.json`) einmal in der Alexa-Entwicklerkonsole neu hochladen
und das Modell bauen.

**Neu: Ähnlich wie deine Lieblingskünstler** – Auf der Konzertseite stehen bis zu acht Künstler, die ähnlich klingen wie
die, die du dir gemerkt hast oder denen du folgst (Deezer, wer zu mehreren passt zuerst) – ohne die, die du schon kennst.
Dazu das nächste Konzert in deiner Nähe und „+ Kalender“, das den Künstler im Konzertkalender merkt.

**Neu: Umbaupause** – Hältst du die Musik an, bleibt die Bühne nicht stehen: Nach ein paar Sekunden geht das Saallicht
an, die Crew trinkt einen Schluck, plaudert und winkt, die Menge wartet (und wird mit der Zeit ungeduldig), und rechts
hängt die Setlist mit den nächsten Songs. Läuft die Musik weiter, stehen alle sofort wieder auf ihren Plätzen.
Mit „Publikumsgeräusche“ (Einstellungen) plaudert der Saal dabei leise und verstummt, sobald die Musik zurückkommt.

**Neu: Die Menge antwortet** – Mit „Publikumsgeräusche“ ist das Publikum jetzt auch während des Songs zu hören: Im Rap
antwortet es dem Sänger, jubelt beim Sprung in den Moshkreis und ruft „Hey! Hey!“ auf den Schlag (dafür braucht es das
Mikrofon), im Deutschrock singt es Arm in Arm mit, im Techno jubelt es zum Drop. Dazu raunt es nach einer Punchline, johlt und
pfeift vor dem Drop immer lauter und singt „Ohoho“, wenn die Band nach dem Refrain allein weiterspielt („Ohoho“ und Trillerpfeifen
kommen genau auf den Schlag und brauchen darum das Mikrofon).

**Neu: Stille vor dem Kick** – Reißt bei Hardtekk und Hard Techno die Bassdrum ab, frieren alle ein, und es wird dunkel bis auf das Pult. Mit dem ersten Kick
stampft die ganze Halle los. Gehört wird das mit dem Mikrofon; beim nächsten Mal kennt die Bühne die Stelle schon.

**Neu: Boxenwand** – Bei Hardtekk und Hard Techno stehen in der Fabrikhalle links und rechts vom Pult gestapelte Boxen. Ihre Membranen drücken mit jeder Bassdrum heraus,
in lauten Teilen rieselt Staub von den Stahlträgern, und das Bild ruckt auf der Eins ein winziges Stück.

**Neu: Bewegliche Lichtdecke** – Läuft Techno in der Fabrikhalle, hängen Leuchtstäbe an Seilen über Bühne und Menge. Bei jedem zweiten Drop senken sie sich vorher bis
knapp über die Köpfe, laufen als Welle durch die Halle und schnellen mit dem Drop nach oben.

**Neu: Rudern** – Ein Mal am Abend setzt sich im Deutschrock die ganze Menge in langen Reihen auf den Boden und rudert im Takt, die Tänzer sitzen vorn auf der
Bühne mit im Boot. Am Ende wird es doppelt so schnell, dann springen alle auf.

**Neu: DJ-Geräusche** – Wechselt der Abend ohne Pause die Musikrichtung, steigt vor Techno ein Rauschen an (nach Deutschrock ein
Trommelwirbel), und aus dem Techno heraus bremst der DJ hörbar die Platte. Beim Cut im Deutschrap scratcht er genau zur Handbewegung
(dafür braucht es das Mikrofon) und zieht die Platte zurück. Im
Deutschrock schlägt der Schlagzeuger im letzten Takt vier Mal die Stöcke aneinander (auch mit Mikrofon). Leise über dem Ende des Songs, Spotify bleibt
unverändert. Einschalten und probehören: Einstellungen → DJ-Geräusche.

**Neu: Jede Bühne klingt anders** – Applaus, Rufe und Gemurmel klingen im Raum der Bühne nach: im Hinterhof ein kurzes Echo
zwischen den Häusern, in der Zeche ein langer Nachhall zwischen den Hallen, im Stadion kommt es spät von den Tribünen zurück.
Die Musik bleibt unverändert. Zum Vergleichen: Einstellungen → Publikumsgeräusche → „Probehören auf der Bühne“.

**Neu: Ruhige Teile leben** – In langen ruhigen Strophen und Ausklängen wechselt das Licht alle rund 20 Sekunden sanft die
Stimmung: warm, kühl oder eine Lampe nach der anderen. Im Ausklang kommt ein stiller Moment dazu: Glut steigt vom
Bühnenboden auf, Glühwürmchen schweben über der Menge, oder eine einzelne Lampe wandert über die Köpfe.

**Neu: „Im Original von …“** – Läuft eine Coverversion, nennt die LED-Wand kurz nach dem Titel, von wem das Lied stammt und aus
welchem Jahr. Dazu leuchten die Lampen wie zu dessen Zeit (Glühlicht bis 1979, Neon bis 1992), und die Band verneigt sich. Auf
Bühnen ohne LED-Wand steht es im Fakten-Ticker. Ist das Original nicht eindeutig, sagt die Bühne lieber nichts.

**Neu: Regie lernt deinen Geschmack** – Was du likst, überspringst, von Hand umstellst oder auf der Fernbedienung zündest,
verschiebt langsam, welche Bühnen, Kamerafahrten und Effekte du siehst. Gäste zählen nicht mit. Unter `/einstellungen` steht,
was gelernt ist; dort kannst du alles vergessen lassen oder das Lernen ausschalten.

**Neu: Vorgriff auf den nächsten Song** – Steht der nächste Titel fest, kündigt ihn das Licht schon im Outro an: Scheinwerfer,
LED-Wand und die Lampen im Raum wandern in die Farben seines Covers, und die Band schaut kurz auf die Setliste.

**Neu: Albumabend** – Hörst du ein Album der Reihe nach, bleibt ab dem zweiten Song das Bühnenbild stehen, und es gibt keinen
Umbau mehr. Am Ende jedes Songs zeigt die LED-Wand die Titelliste und hakt ihn ab; das letzte Lied bekommt das große Finale.
Dafür muss das Album selbst laufen, nicht einzelne Songs daraus.

**Neu: Podcasts und Hörbücher** – Läuft kein Song, sondern eine Folge, wird aus der Halle ein Wohnzimmer: zwei Sessel, eine
Stehlampe, das Cover an der Wand, daneben die Kapitel (wenn der Begleittext Zeitmarken hat). Beim Hörbuch liest jemand vor.
Antippen zeigt Pause, 15 Sekunden zurück und 30 vor. Die Fernbedienung zeigt die Folge mit allen Kapiteln (ein Tipp springt
hin), Alexa antwortet auf „was läuft gerade“ mit Folge, Kapitel und Restzeit. Zum Ansehen: `/?gespraech=podcast` oder `/?gespraech=hoerbuch`.

**Neu: Soundcheck im Leerlauf** – Hört die Musik auf oder tippst du auf den Startbildschirm, lebt die leere Halle dahinter
drei Minuten lang in 3D: Ein Roadie prüft das Mikrofon, einer schiebt eine Kiste herein, der Schlagzeuger stimmt die Felle.
Startet ein Song, geht das Saallicht aus und die Show beginnt. Danach übernimmt wieder die sparsame Halle ohne 3D.

**Neu: Konzert aus deinen Lieblingssongs** – Auf `/playlists` macht „♥ Deine Lieblingssongs → 🎤 Als Konzert“ aus den Songs,
die du mit dem Herz gemerkt hast, eine Setlist mit Spannungsbogen: die neuesten 50 und bis zu 150 weitere quer durch deine Sammlung,
jeden Tag andere. Auch zusammen mit Playlists.

**Neu: Abend in einer Musikrichtung** – Beim Planen eines Konzerts wählst du „Techno“, „Deutschrap“, „Hip-Hop“ oder „Deutschrock“,
auch mehrere. Dann spielen nur Songs von passenden Künstlern, etwa ein Techno-Abend aus deinen Lieblingssongs. Die Richtung
kommt von Deezer (ohne Schlüssel) und gilt für den Künstler, nicht für den einzelnen Song. „Techno“ umfasst auch House und
Dance. Beim ersten Mal wächst die Setlist, während der Server die Künstler nachschlägt; danach sind sie 30 Tage gemerkt.
Ist jemand falsch einsortiert (Westernhagen steht bei Deezer unter Pop), öffnest du „Falsch einsortiert? Künstler zuordnen“ und
wählst die Richtung selbst. Das gilt für alle Konzerte und bleibt im Konto gespeichert.
Auch die Bühne zieht mit: Techno spielt den ganzen Abend in der Fabrikhalle (in der Auswahl „Lagerhalle“), Deutschrap und Hip-Hop im
Hinterhof, Deutschrock in der Zeche. Das gilt, solange die Bühne auf „automatisch“ steht; eine eigene Handschrift der Playlist geht vor.
Der erste Song eröffnet den Abend: „TECHNO-ABEND“ schreiben die Laser auf die Rückwand, „DEUTSCHRAP“ wird im Hinterhof gesprüht, „DEUTSCHROCK“
glüht in der Zeche wie Stahl, und mit dem Einsatz geht das Licht los. Bei mehr als zwei Richtungen entfällt der Schriftzug.
Zur Halbzeit (ab sechs Songs) steht „HALBZEIT“ auf der Rückwand, es knallt, und die Wand zeigt, wie viel schon gespielt ist und welche
drei Songs als Nächstes kommen; in der Fabrikhalle wird die Reihe der Leuchtröhren zum Fortschrittsbalken. Das gibt es bei jedem
Konzert, auch ohne Musikrichtung. Die Setlist legt dafür ihren ersten Höhepunkt genau in die Mitte.
Am Ende des letzten Songs kommt der Name noch einmal, und jede Bühne macht auf ihre Art Schluss: In der Fabrikhalle erlöschen die
Leuchtröhren, im Hinterhof gehen die Fenster aus, in der Zeche erkaltet der Stahl.
Dasselbe geht an der Fernbedienung (Abschnitt „Playlists“, mit Konto auch aus den Lieblingssongs) und per Alexa: „spiel ein
Techno Konzert aus meinen Lieblingssongs“. Dafür das Sprachmodell (`alexa/de-DE.json`) neu hochladen.

**Neu: Konzert aus deinen meistgehörten Songs** – Mit verbundenem ListenBrainz-Konto (`/einstellungen`) steht auf `/playlists` auch
„♫ Deine meistgehörten Songs → 🎤 Als Konzert“: die bis zu 60 Songs, die du am häufigsten hörst, allein oder zusammen mit
Playlists. Der Browser holt die Liste und schickt Titel und Künstler an deinen Server, der sie bei Spotify sucht (nicht deinen
Benutzernamen). Einmal Gehörtes zählt nicht, was es bei Spotify nicht gibt, fehlt.

**Neu: Konzert aus mehreren Playlists** – Auf `/playlists` tippst du unter „🎤 Konzert aus mehreren Playlists“ zwei bis fünf
gemerkte Playlists an. Daraus entsteht eine gemeinsame Setlist mit Spannungsbogen: aus jeder etwa gleich viele Songs,
doppelte nur einmal, auch Spotify und Deezer gemischt.

**Neu: Eigene Handschrift je Playlist** – Auf `/playlists` legst du mit „🎨 Handschrift“ für jede gemerkte Playlist eine
feste Bühne, ein Show-Profil und ein Motto fest, z. B. „Omas 80. Geburtstag“. Das gilt, solange die Playlist läuft, auch als
Konzert. Stellst du dabei die Bühne von Hand um, gilt deine Wahl. Das Motto erscheint nur auf dem Bildschirm.

**Neu: Playlists** – Auf der Seite `/playlists` (Link auf dem Startbildschirm) merkst du dir Playlists: aus deiner
Spotify-Bibliothek, per Link (Spotify oder Deezer, „Teilen → Link kopieren“) oder von Deezer – dort gibt es beliebte
Redaktions-Playlists und eine Suche (z. B. „Neuheiten“, „Indie“), zum Neues-Entdecken mit voller Songliste. Die Bibliothek
lässt sich durchsuchen und nach eigenen und gefolgten trennen; Antippen spielt eine Playlist, + merkt sie. „▶ Abspielen“
startet eine Playlist auf dem aktiven Spotify-Gerät, „Mischen“ in zufälliger Reihenfolge, „Songs“ klappt die Liste auf
(mit Suche, bis zu 200 Songs): einzelne Songs spielen oder an die Warteschlange hängen. Oben steht, was gerade läuft, an
welcher Stelle der Playlist und was als Nächstes kommt. „🎤 Als Konzert“ stellt aus den Songs eine **Setlist mit
Spannungsbogen** zusammen – Auftakt, Steigerung, Höhepunkt, Verschnaufpause, Finale, Zugabe – für 45 oder 90 Minuten oder
mit allen Songs; du siehst den Bogen vorher und kannst neu mischen, die Show auf der Bühne folgt ihm. Energie und Tempo
kommen von ReccoBeats; bei ganz neuen Songs fehlen sie oft, dann ist der Bogen geschätzt (steht dabei). Auf der Bühne
heißt es „Song 5 von 24“, und der letzte Song wird als solcher angesagt. Deezer-Songs sucht das Dashboard über die ISRC bei Spotify (bis zu 25 je Playlist). Die ersten
vier gemerkten stehen als Kacheln auf dem Startbildschirm, ein Tipp spielt sie; Alexa: „spiel meine Playlist …“,
„spiel die Playlist … als Konzert“, „wie viele Songs kommen noch?“ und „welche Playlists habe ich?“. Spotify gibt Apps seit Februar 2026 die Songs nur noch von eigenen und gemeinsamen
Playlists heraus – Spotify-eigene wie „Discover Weekly“ oder „Release Radar“ lassen sich per Link merken und abspielen,
aber nicht aufklappen. Für die Bibliothek braucht das Dashboard die Berechtigung `playlist-read-private`: **nach dem
Update einmal abmelden und neu anmelden** (die Seite bietet das an). Für Alexa das Sprachmodell neu hochladen.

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
  die Show mit den eingebauten Regeln; Genres und Stimmung kommen dann aus TheAudioDB und
  Last.fm; ohne Last.fm liefert ListenBrainz die Genres (offen, ohne Schlüssel).
- **Genius** (`GENIUS_ACCESS_TOKEN`): Song-Trivia im Fakten-Ticker – Hintergrund („About“), Produzenten, Songwriter,
  Samples und Aufrufe, je mit Kategorie für den Ticker-Filter. Mit `LASTFM_API_KEY` kommen weltweite Hörerzahlen dazu.
  Songtexte liefert die Genius-API nicht.
- **Discogs** (`DISCOGS_TOKEN`): wer den Song produziert, geschrieben und eingespielt hat („Es spielt Dan Wilson (Klavier)“), in
  welchem Studio das Album entstand und in wie vielen Ausgaben es erschienen ist. Läuft ein Remix, nennt der Ticker den Remixer („Remix von PNAU“), sonst bekannte
  Remixe des Songs („Remixe von Claptone und Fedde Le Grand“, Kategorie „Samples“). Den Token erzeugst du kostenlos auf
  discogs.com unter Settings → Developers. Was Genius schon nennt, kommt nicht doppelt. Verwendet werden nur die frei
  nutzbaren Angaben (CC0), keine Bilder. Die App nutzt die API von Discogs, gehört aber nicht zu Discogs.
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
(Kopfzeile und Namensschilder). **Last.fm ist optional** (die API braucht inzwischen ein Pro-Konto, `LASTFM_API_KEY` und
`LASTFM_USER`): ohne Schlüssel kommen „Zuletzt gehört“ und „Deine Woche“ von Spotify, ähnliche Künstler von Deezer –
es fehlen nur Hörzahlen, das Last.fm-Herz und die weltweiten Hörer im Ticker.
**Kostenlos geht das mit ListenBrainz:** unter `/einstellungen` → „Dein ListenBrainz-Konto“ den Benutzernamen eintragen
(kein Schlüssel). Dann kommen Hörzahlen, Herzen, „Zuletzt gehört“ und „Deine Woche“ von dort. Bei ListenBrainz unter
„Connect services“ Spotify verknüpfen, damit es mitzählt; ein vorhandener Last.fm-Verlauf lässt sich dort importieren.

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
Auf „hoch“ verschwimmt in Nahaufnahmen der Hintergrund wie bei einer Konzertkamera, aus der Menge gefilmt die Hände und Schilder vor der Linse.

**Neu: Hardware-Test** – Reicht ein Gerät für die Bühne? `/hardware` (auch über das Debug-Panel) spielt vier anspruchsvolle Stellen in allen
drei Stufen, genau in der Auflösung des geplanten oder des eigenen Bildschirms, und nennt die beste Stufe, die stabil läuft. Das Ziel (30, 45
oder 60 Bilder pro Sekunde) ist wählbar, jedes Kriterium steht mit Soll und Ist da. Ohne Anmeldung, also auch auf einem geliehenen Gerät; nichts
davon wird gesendet, das Ergebnis lässt sich als Text oder JSON speichern. Der Dauertest auf derselben Seite spielt 20 Minuten lang dieselbe
Songminute und zeigt Bildrate, Zeit je Bild und Hänger je Minute: Wird das Gerät warm und dadurch langsamer? „Was kostet „hoch“?“ schaltet
Bloom, Spiegelung, Publikum und die anderen Funktionen einzeln ab und zeigt, wie viele Millisekunden je Bild jede kostet (≈ 6 Minuten).
Nur ansehen, wie eine geringere Auflösung aussieht: `?demo=neonlicht&qualitaet=niedrig&dpr=0.5`.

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
| `…&bpm=180` | Demo in anderem Tempo ansehen (60–220 BPM); Gesang und Abschnitte bleiben an ihrer Stelle |
| `…&richtung=deutschrock` | Demo als andere Musikrichtung ansehen: Tänze, Bühne, Band und Publikum (`techno`, `deutschrap`, `hiphop`, `deutschrock`) |
| `…&remix=hardtekk` | Demo als „(Hardtekk Remix)“ ansehen, wie ihn der Titel verrät (`hardtekk`, `techno`, `hardstyle`) |
| `?demo=neonlicht&remix=hardtekk&bpm=160&buehne=lagerhalle` | Hardtekk in der Fabrikhalle mit der Boxenwand (mit `&boxen=1` auch bei anderer Musik) |
| `?demo=neonlicht&remix=hardtekk&bpm=160&buehne=lagerhalle&stille=1` | Stille vor dem Kick (0:46, 1:34 und 2:10) |
| `?demo=instrumental&buehne=lagerhalle&lichtdecke=1` | Techno in der Fabrikhalle, die Leuchtstäbe kommen vor jedem Drop herunter (0:29–0:44) |
| `…&richtung=deutschrap&doubletime=1` | Demo Neonlicht mit einer doppelt so schnell gerappten Stelle (1:15–1:22) |
| `…&richtung=deutschrock&rudern=1` | Demo Neonlicht, in der alle rudern (1:48–2:00) |
| `…&t=46000` | Songzeit einfrieren (ms) – für reproduzierbare Screenshots |
| `…&debug=1` | Debug-Panel: Kurzdiagnose, was die Bühne gerade tut und als Nächstes vorhat (Abschnitt, Kamera, Tempo, Lyrics, Licht, Effekte), Klang und der komplette Song-Kontext: scrollbar, Anhalten, Kopieren, als Datei, neuer Tab, Vollbild; „An Server“ / „Live“ schickt ihn an den Server |
| `/debug` | Zuletzt gesendeten Song-Kontext auf einem anderen Gerät ansehen (gleiches Spotify-Konto, eine Stunde gespeichert), mit Kurzdiagnose, Bühnendaten, KI-Regie (komplette Frage und Antwort) und Kiosk-Protokoll |
| `/hardware` | Hardware-Test: misst die Bildrate dieses Geräts in allen drei Qualitätsstufen (ohne Anmeldung, etwa drei Minuten) |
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
| `npm run build` | Produktiv-Build; prüft die Typen, komprimiert vorher die Avatare (`/avatars` → `/public/avatars`) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Unit-Tests (Vitest); mit `npx vitest run --coverage` inkl. Abdeckung und Mindestwerten |
| `npm run format` / `npm run format:check` | Prettier formatieren / prüfen |
| `npm run e2e` | Playwright-Tests inkl. Screenshot-Vergleich (vorher `npm run build`) |
| `npm run e2e:update` | Referenz-Screenshots neu erzeugen (nur im CI-Container – lokal den Workflow „Screenshots aktualisieren“ nutzen) |
| `npm run e2e:ohne-bilder` | Playwright-Tests ohne Screenshot-Vergleich – lokal aussagekräftig, weil Schriften auf jedem Rechner etwas anders aussehen |
| `npm run e2e:docker` | Playwright-Tests im selben Container wie in CI (Docker nötig), Screenshots pixelgenau vergleichbar |
| `npm run test:live` | echte Lyrics-Provider prüfen (Netzwerk) |
| `npm run mixamo` | heruntergeladene Mixamo-Tänze (`mixamo/*.fbx`), Mesh2Motion-Tänze (`mesh2motion/*.glb`), CMU-Aufnahmen (`cmu/*.bvh`) und Bandai-Namco-Tänze (`bandai/*.bvh`) für die Avatare umwandeln – siehe [docs/MIXAMO.md](docs/MIXAMO.md) |
| `npm run taenze` | selbst gebaute Tänze (Headbangen, Stampfen, Schunkeln, Discofox, Walzer …) aus `scripts/eigene-taenze/` schreiben – siehe [docs/MIXAMO.md](docs/MIXAMO.md#selbst-gebaute-tänze) |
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
- **Oberfläche** (`components/`): `Dashboard.tsx` setzt sich nur noch aus Containern zusammen – Laufzeit
  (`useKioskRuntime`), Datenquellen (`useLiveData`, Demos `useDemoSong`), Bühne (`StageArea`), Oberfläche
  (`HudArea`) und System (`SystemLayer`) in `components/dashboard/`. Jeder Bereich (Bühne, Lyrics, Infokarte,
  Konzerte, Steuerleiste …) hat eine eigene Fehler- und Leistungsgrenze (`Feature`): Ein Fehler legt nur diesen Bereich
  still und wird mit dem nächsten Song neu versucht; abgestürzte und langsame Bereiche zeigt die Kurzdiagnose.
- **Quellen-Lader** (`lib/song-context/source-loader.ts`): Lyrics, Infos, Regie, Persönliches und Tempo sind Quellen
  eines gemeinsamen Laders mit einheitlichen Zuständen (`loading` → `ok` | `missing` | `error` mit „neuer Versuch in …“),
  Abbruch beim Songwechsel und verworfenen veralteten Antworten.
- **API-Verträge** (`lib/api/contracts.ts`): Eingabe und Antwort jeder Daten-Route als Zod-Schema, gemeinsam für
  Server (`readQuery`, `respond` – zur Übersetzungszeit typisiert, außerhalb der Produktion auch zur Laufzeit geprüft)
  und Browser (`apiUrl`, `callApi` – prüft jede Antwort).
- **Register** (`lib/setup/registry.ts`): alle Umgebungsvariablen, Funktionen und externen Dienste. Provider bauen
  ihre Adressen über `sourceUrl()`; `.env.example`, die Tabelle unter [Konfiguration](#konfiguration) und die
  Einrichtungs-Diagnose (`/api/health`, Debug-Panel) entstehen daraus. Tests stellen sicher, dass jede gelesene
  Variable im Register steht, keine API-Adresse verstreut im Code liegt und die Doku aktuell ist.

## Qualitätssicherung (GitHub Actions)

| Workflow | Inhalt |
|---|---|
| `ci.yml` | Prettier, Lint, Typecheck, Unit-Tests mit Mindest-Abdeckung, Build (mit Cache) |
| `e2e.yml` | Playwright in Chromium, je Auflösung (1280×800, 1024×600, 1920×1200) auf bis zu sechs Rechner verteilt (Shards, 13 Jobs, ~15–20 min), dazu ein Gesamtergebnis „E2E gesamt“, im offiziellen Playwright-Container, Screenshot-Vergleich gegen `playwright/screenshots/`, Bericht als Artefakt |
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
- **Playlists:** die auf `/playlists` gemerkten als Kacheln – ein Tipp startet sie auf dem Spotify-Gerät des
  Bildschirms, 🎤 daneben als Konzert mit Spannungsbogen (mit Konto: „verwalten“ führt zur Seite). Läuft eine, steht
  darüber „Song 5 von 24“.
- **Lieblingssong:** Herz neben dem Titel – der Bildschirm speichert ihn und zeigt das Herz ebenfalls.
- **Regie-Notizen** (mit Konto): eigene Anweisungen zum laufenden Song – Ort wählen (z. B. „Letzter Refrain“, „Bridge“,
  „Genau hier“), dann einen Effekt der Bühne oder „Dunkel“. Sie gelten sofort und bei jedem Abspielen des Songs.
- **⭐ Moment markieren** (mit Konto): hält den Augenblick in der Highlight-Zeitlinie des Rückblicks fest.
- **Dein Handylicht:** „🔦 Handylicht an“ stellt dich als Figur mit erhobenem Handylicht vorn in die Menge der Bühne,
  dein Name (freiwillig) steht auf einem Schild. Schwenkst du das Handy, schwenkt das Licht im Takt mit (Bewegungssensor;
  das iPhone fragt beim Einschalten einmal nach), „🙌 Jubeln!“ lässt deine Figur springen, und bei mehreren Gästen läuft
  eine Lichtwelle von Handy zu Handy. Höchstens vier stehen vorn; der Bildschirm deines Handys leuchtet dabei mit und
  blitzt auf, wenn die Lichtwelle bei dir ankommt.
- **Zugabe-Abstimmung:** Kurz vor dem letzten Song vor der Zugabe (oder sofort nach „Zugabe!“) zeigt der Bildschirm
  drei Top-Songs des Künstlers mit Countdown; auf jedem Handy mit offener Fernbedienung erscheinen sie als Knöpfe. Nach
  25 Sekunden kommt der Song mit den meisten Stimmen in die Warteschlange und wird zur Zugabe – die Laser schreiben
  seinen Titel auf die Bühnenwand.
- **Mehrere Geräte:** Beliebig viele Handys mit demselben Spotify-Konto steuern gemeinsam; oben steht, wie viele
  Fernbedienungen offen sind (davon Gäste).
- **Gäste:** „Gäste einladen“ erzeugt einen Link mit QR-Code (oder zeigt ihn zwei Minuten groß auf dem Bildschirm) –
  ohne Spotify-Konto für den Gast. Vorher wählst du, was der Link erlaubt; er behält diese Stufe:

  | Stufe | Gäste dürfen |
  |---|---|
  | Mitfeiern | Handylicht im Publikum, jubeln, über die Zugabe abstimmen |
  | Songs wünschen (Standard) | dazu Songs suchen und wünschen – sie kommen in die Warteschlange, im geplanten Konzert an die passende Stelle |
  | Show mitsteuern | dazu Wiedergabe, Lautstärke, Position, gemerkte Playlists, Effekte, Foto und Zugabe |

  Wünsche sind begrenzt, weil Spotify Apps nichts aus der Warteschlange entfernen lässt: drei je Handy und 15
  insgesamt in zehn Minuten, denselben Song höchstens einmal pro Stunde. Gesucht wird bei Deezer, der Bildschirm
  findet den Song über die ISRC bei Spotify. Läuft ein geplantes Konzert, kommt der Wunsch dort dran, wo seine Energie
  passt (höchstens sechs Songs später); auf dem Handy steht dann, in wie vielen Minuten etwa. Ein angenommener Wunsch erscheint kurz auf dem Bildschirm („Anna wünscht
  sich …“, der Name ist freiwillig) und noch einmal, wenn der Song läuft; unter **Wünsche des Abends** siehst du mit
  Konto, wer sich was gewünscht hat und was schon lief. Die Bildmodi „Bühne im Vordergrund“ und „Ruhige
  Hintergrundshow“ zeigen keine Einblendung. Bühne, Regie-Notizen, Licht, Lyrics, Bildschirm, Lieblingssongs und die
  Warteschlange selbst bleiben immer dem Konto vorbehalten, Persönliches (Likes, Konzerte, Abend) sehen Gäste nicht.
  Soll jemand mehr dürfen, gib ihm einen Link mit höherer Stufe; soll jemand weniger dürfen, mach die alten Links
  ungültig. Der Link ist verschlüsselt und signiert (`SESSION_SECRET`), gilt 12 Stunden und lässt sich mit „Alle
  Gäste-Links ungültig machen“ sofort widerrufen. Nach dem ersten Öffnen verschwindet er aus der Adresszeile und
  bleibt nur auf dem Handy.
- **Als App:** Die Fernbedienung hat ein eigenes Manifest (`/fernbedienung.webmanifest`, Hochformat) – auf Android
  „Fernbedienung installieren“, auf dem iPhone „Teilen → Zum Home-Bildschirm“. Auch für Gäste: Der Link bleibt in der
  App gespeichert.

## Push-Benachrichtigungen

Konzert-Erinnerungen kommen ohne Einrichtung nur, solange das Dashboard oder `/konzerte` offen ist. Mit Web-Push
kommen sie auch aufs Handy, wenn die App zu ist: **am Vortag ab 10 Uhr** und **rund 3 Stunden vor Beginn** (ohne
Uhrzeit: 20 Uhr) – für jedes gemerkte Konzert (Stern im Kalender oder Künstlerprofil), jede Stufe einmal.

1. Schlüssel erzeugen: `npx web-push generate-vapid-keys` → `VAPID_PUBLIC_KEY` und `VAPID_PRIVATE_KEY` in Vercel
   eintragen, dazu `VAPID_SUBJECT` (z. B. `mailto:du@example.com`).
2. `CRON_SECRET` setzen (lange Zufallszeichenfolge). Vercel ruft `/api/cron/konzerte` dann täglich um 10:13 Uhr
   (Wiener Winterzeit; `vercel.json`) mit diesem Geheimnis auf – das reicht für die Vortags-Erinnerung.
3. Für die Erinnerung **3 Stunden vorher** braucht es einen stündlichen Aufruf (Vercel Hobby erlaubt nur tägliche
   Cron-Jobs): im GitHub-Repository das Secret `CRON_SECRET` und die Variable `APP_URL` (z. B.
   `https://sonic-display.vercel.app`) anlegen – dann ruft der Workflow „Konzert-Push“ den Lauf stündlich auf.
4. Auf dem Handy unter Einstellungen → „Benachrichtigungen“ → **Push auf diesem Gerät** einschalten (auf dem iPhone
   erst die App zum Home-Bildschirm hinzufügen). „Test senden“ prüft die Kette.

Zeitzone der Termine: `APP_TIMEZONE` (Standard `Europe/Vienna`). Bis zu 5 Geräte je Konto; abgemeldete Geräte fallen
beim nächsten Versand automatisch heraus. Nur Adressen der Push-Dienste der Browser (Google, Mozilla, Apple, Microsoft)
werden angenommen.

**Kalender-Abo:** Unter `/konzerte` → „Im Kalender abonnieren“ gibt es einen geheimen Link
(`/api/kalender/<link>.ics`) für Google-, Apple- oder Outlook-Kalender: gemerkte Konzerte mit Ort, Ticket-Link und
Erinnerung am Vortag und 3 Stunden vorher. „Neuer Link“ macht den alten ungültig; „Als Datei“ lädt die Termine einmalig.

## Konfiguration

Alle Umgebungsvariablen, Funktionen und externen Dienste stehen in einem Register (`lib/setup/registry.ts`). Daraus
entstehen diese Tabelle und `.env.example` (`npm run docs:setup`, ein Test hält beide aktuell) – und die
**Einrichtungs-Diagnose** zur Laufzeit: `/api/health` meldet je Funktion „aktiv“, „fehlt“ oder „aus“ mit den fehlenden
Variablen (nur Namen, nie Werte), und die Kurzdiagnose im Debug-Panel (`?debug=1`) bzw. unter `/debug` verlinkt den
passenden Abschnitt dieser Anleitung. 🔒 = geheim (nie im Browser, nie in Protokollen).

<!-- setup:begin (erzeugt aus lib/setup/registry.ts – npm run docs:setup) -->
| Funktion | Variable | Art | Wirkung |
|---|---|---|---|
| [Spotify-Anmeldung](#spotify-einrichten) | `SPOTIFY_CLIENT_ID` | Pflicht | Client-ID der Spotify-Developer-App |
| [Spotify-Anmeldung](#spotify-einrichten) | `SPOTIFY_CLIENT_SECRET` | Pflicht 🔒 | Client-Secret der Spotify-Developer-App |
| [Spotify-Anmeldung](#spotify-einrichten) | `SESSION_SECRET` | Pflicht 🔒 | Zufälliger Schlüssel (mind. 32 Zeichen) zum Verschlüsseln von Session-Cookie und Gäste-Links |
| [Spotify-Anmeldung](#spotify-einrichten) | `SPOTIFY_REDIRECT_URI` | optional | feste Callback-URL (Standard: <aktuelle Domain>/api/auth/callback) |
| [Spotify-Anmeldung](#spotify-einrichten) | `ALLOWED_SPOTIFY_USERS` | empfohlen | Kommagetrennte Spotify-User-IDs, die das Dashboard nutzen dürfen (in Produktion nötig: leer = keine neue Anmeldung; lokal leer = alle) |
| [Server-Cache (Upstash Redis)](#cache-upstash-redis--in-produktion-pflicht) | `UPSTASH_REDIS_REST_URL` | empfohlen | Upstash Redis REST-Adresse (oder KV_REST_API_URL vom Vercel-Marketplace) |
| [Server-Cache (Upstash Redis)](#cache-upstash-redis--in-produktion-pflicht) | `UPSTASH_REDIS_REST_TOKEN` | empfohlen 🔒 | Upstash Redis REST-Token (oder KV_REST_API_TOKEN) |
| [Server-Cache (Upstash Redis)](#cache-upstash-redis--in-produktion-pflicht) | `KV_REST_API_URL` | optional | vom Vercel-Marketplace gesetzt – gleichwertig zu UPSTASH_REDIS_REST_URL |
| [Server-Cache (Upstash Redis)](#cache-upstash-redis--in-produktion-pflicht) | `KV_REST_API_TOKEN` | optional 🔒 | vom Vercel-Marketplace gesetzt – gleichwertig zu UPSTASH_REDIS_REST_TOKEN |
| [Lyrics](#schnellstart) | `LYRICS_PROVIDERS` | Schalter | Lyrics-Quellen (Reihenfolge egal, Ranking: Wort-Sync vor Zeilen-Sync); nicht eingerichtete werden übersprungen |
| [Lyrics](#schnellstart) | `BETTER_LYRICS_API_KEY` | optional 🔒 | Better Lyrics (lyrics-api.boidu.dev) – ohne Key nur bereits gecachte Songs |
| [Spotify Canvas und Color-Lyrics](#spotify-einrichten) | `SPOTIFY_SP_DC` | optional 🔒 | sp_dc-Cookie aus open.spotify.com – schaltet Spotify Color-Lyrics und Canvas frei |
| [Spotify Canvas und Color-Lyrics](#spotify-einrichten) | `SPOTIFY_TOTP_SECRET` | optional 🔒 | TOTP-Secret (Zahlenfolge als JSON-Array) – ändert Spotify regelmäßig |
| [Spotify Canvas und Color-Lyrics](#spotify-einrichten) | `SPOTIFY_TOTP_VERSION` | optional | Version des TOTP-Secrets |
| [Band-Infos und Fotos](#betrieb-und-ausfallsicherheit) | `INFO_CONTACT` | empfohlen | Kontakt (z. B. E-Mail) im User-Agent für MusicBrainz/Wikimedia – weniger Drosselung |
| [Band-Infos und Fotos](#betrieb-und-ausfallsicherheit) | `THEAUDIODB_API_KEY` | optional 🔒 | TheAudioDB: leer = öffentlicher Test-Key; eigener Key für mehr Anfragen; 0 = aus |
| [Band-Infos und Fotos](#betrieb-und-ausfallsicherheit) | `GENIUS_ACCESS_TOKEN` | optional 🔒 | Genius Client Access Token – Trivia: Produzenten, Songwriter, Samples |
| [Band-Infos und Fotos](#betrieb-und-ausfallsicherheit) | `DISCOGS_TOKEN` | optional 🔒 | Discogs-Zugangstoken (discogs.com → Settings → Developers) – Mitwirkende, Musiker, Studios und Remixe im Fakten-Ticker |
| [Band-Infos und Fotos](#betrieb-und-ausfallsicherheit) | `FLICKR_API_KEY` | optional 🔒 | Flickr: Konzertfotos (neue Keys nur für Pro-Konten) |
| [Last.fm (optional, Pro-Konto: Hörzahlen)](#schnellstart) | `LASTFM_API_KEY` | optional 🔒 | Last.fm API-Key (zuletzt gehört, Hörzahlen, ähnliche Künstler, Charts im Fakten-Ticker) |
| [Last.fm (optional, Pro-Konto: Hörzahlen)](#schnellstart) | `LASTFM_USER` | optional | Last.fm-Benutzername |
| [Konzerte](#schnellstart) | `OETICKET` | Schalter | oeticket als Konzertquelle (ohne Key); 0 = aus |
| [Konzerte](#schnellstart) | `EVENTIM_DE` | Schalter | Eventim Deutschland über die Pi-Bridge (ohne Key); 0 = aus |
| [Konzerte](#schnellstart) | `TICKETMASTER_API_KEY` | optional 🔒 | Ticketmaster Discovery API |
| [Konzerte](#schnellstart) | `BANDSINTOWN_APP_ID` | optional 🔒 | Bandsintown (App-IDs nur für Künstler und Partner – sonst leer lassen) |
| [Konzerte](#schnellstart) | `SETLISTFM_API_KEY` | optional 🔒 | setlist.fm: „Zuletzt live … dieser Song war dabei“, Live-Wissen (Finale-Song, Fan-Liebling, Rarität) |
| [Konzerte](#schnellstart) | `HOME_LOCATION` | Schalter | Heimatort für „Konzerte in deiner Nähe“ (in /einstellungen je Konto änderbar) |
| [Konzerte](#schnellstart) | `HOME_LAT` | Schalter | Breitengrad des Heimatorts |
| [Konzerte](#schnellstart) | `HOME_LON` | Schalter | Längengrad des Heimatorts |
| [Konzerte](#schnellstart) | `CONCERT_RADIUS_KM` | Schalter | Umkreis in km |
| [Konzerte](#schnellstart) | `CONCERT_GEOCODING` | Schalter | Orte ohne Koordinaten über OpenStreetMap verorten; 0 = aus |
| [KI-Regie](#schnellstart) | `ANTHROPIC_API_KEY` | optional 🔒 | Claude schreibt je Song eine Regieanweisung (console.anthropic.com → API Keys) |
| [KI-Regie](#schnellstart) | `OPENAI_API_KEY` | optional 🔒 | alternativ OpenAI (genutzt, wenn kein ANTHROPIC_API_KEY gesetzt ist) |
| [KI-Regie](#schnellstart) | `SHOW_AI_PROVIDER` | optional | Anbieter fest wählen, wenn beide Schlüssel gesetzt sind: anthropic \| openai |
| [KI-Regie](#schnellstart) | `SHOW_AI_MODEL` | optional | Modell für die Regie (leer = Standard des Anbieters) |
| [Alexa-Skill](#schnellstart) | `ALEXA_SKILL_ID` | optional | Skill-ID des Alexa-Skills (alexa/README.md) |
| [Alexa-Skill](#schnellstart) | `ALEXA_SPOTIFY_USER` | optional | Spotify-User für Alexa (Standard: erster Eintrag in ALLOWED_SPOTIFY_USERS) |
| [Pi-Bridge (Lampen, Bildschirm, Eventim)](#raspberry-pi-kiosk) | `NEXT_PUBLIC_BRIDGE_URL` | optional | Adresse der Pi-Bridge (Standard ws://127.0.0.1:8787) |
| [Push-Benachrichtigungen (Konzerte)](#push-benachrichtigungen) | `VAPID_PUBLIC_KEY` | optional | Öffentlicher VAPID-Schlüssel für Web-Push (erzeugen: npx web-push generate-vapid-keys) |
| [Push-Benachrichtigungen (Konzerte)](#push-benachrichtigungen) | `VAPID_PRIVATE_KEY` | optional 🔒 | Privater VAPID-Schlüssel für Web-Push |
| [Push-Benachrichtigungen (Konzerte)](#push-benachrichtigungen) | `VAPID_SUBJECT` | optional | Kontakt für die Push-Dienste (mailto: oder https:) |
| [Push-Benachrichtigungen (Konzerte)](#push-benachrichtigungen) | `CRON_SECRET` | optional 🔒 | Geheimnis für den geplanten Lauf /api/cron/konzerte (Vercel Cron schickt es selbst mit) |
| [Push-Benachrichtigungen (Konzerte)](#push-benachrichtigungen) | `APP_TIMEZONE` | optional | Zeitzone der Konzerttermine für Push und Kalender-Abo (Standard Europe/Vienna) |

Externe Dienste (Adressen zentral in `SOURCES`, aufgerufen über `sourceUrl()`):

| Dienst | Funktion | Adresse | Schlüssel |
|---|---|---|---|
| Spotify Web API | Spotify-Anmeldung | `https://api.spotify.com/v1` | – |
| Spotify Accounts | Spotify-Anmeldung | `https://accounts.spotify.com` | – |
| Spotify Web-Player | Spotify Canvas und Color-Lyrics | `https://open.spotify.com` | `SPOTIFY_SP_DC` |
| Spotify spclient | Spotify Canvas und Color-Lyrics | `https://spclient.wg.spotify.com` | `SPOTIFY_SP_DC` |
| LRCLIB | Lyrics | `https://lrclib.net/api` | – |
| Better Lyrics | Lyrics | `https://lyrics-api.boidu.dev` | – |
| Musixmatch Desktop | Lyrics | `https://apic-desktop.musixmatch.com/ws/1.1` | – |
| NetEase | Lyrics | `https://music.163.com/api` | – |
| MusicBrainz | Band-Infos und Fotos | `https://musicbrainz.org/ws/2` | – |
| Wikidata | Band-Infos und Fotos | `https://www.wikidata.org` | – |
| Wikipedia (de) | Band-Infos und Fotos | `https://de.wikipedia.org` | – |
| Wikipedia (en) | Band-Infos und Fotos | `https://en.wikipedia.org` | – |
| Wikimedia Commons | Band-Infos und Fotos | `https://commons.wikimedia.org` | – |
| TheAudioDB | Band-Infos und Fotos | `https://www.theaudiodb.com/api/v1/json` | – |
| Genius | Band-Infos und Fotos | `https://api.genius.com` | `GENIUS_ACCESS_TOKEN` |
| Discogs | Band-Infos und Fotos | `https://api.discogs.com` | `DISCOGS_TOKEN` |
| Cover Art Archive | Band-Infos und Fotos | `https://coverartarchive.org` | – |
| Flickr | Band-Infos und Fotos | `https://api.flickr.com/services/rest` | `FLICKR_API_KEY` |
| Last.fm | Last.fm (optional, Pro-Konto: Hörzahlen) | `https://ws.audioscrobbler.com/2.0` | `LASTFM_API_KEY` |
| ListenBrainz | Band-Infos und Fotos | `https://api.listenbrainz.org/1` | – |
| Deezer | Tempo-Startwert (Deezer, ReccoBeats), „Neu für dich“ und Playlists (Deezer) | `https://api.deezer.com` | – |
| ReccoBeats | Tempo-Startwert (Deezer, ReccoBeats), „Neu für dich“ und Playlists (Deezer) | `https://api.reccobeats.com/v1` | – |
| Open-Meteo | Echtes Wetter auf Freiluftbühnen (Open-Meteo) | `https://api.open-meteo.com/v1` | – |
| Ticketmaster | Konzerte | `https://app.ticketmaster.com/discovery/v2` | `TICKETMASTER_API_KEY` |
| Bandsintown | Konzerte | `https://rest.bandsintown.com` | `BANDSINTOWN_APP_ID` |
| setlist.fm | Konzerte | `https://api.setlist.fm/rest/1.0` | `SETLISTFM_API_KEY` |
| OpenStreetMap Nominatim | Konzerte | `https://nominatim.openstreetmap.org` | – |
<!-- setup:end -->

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
- **Störungen auf den Handy-Seiten**: Lässt sich etwas nicht laden, steht dort der Grund mit „Erneut versuchen“; ist das
  Netz wieder da, lädt es von selbst nach. Stürzt eine Seite ab, lädt sie nach 30 s neu (bei jedem weiteren Absturz
  doppelt so lange, höchstens 10 min) – der Bildschirm braucht dafür niemanden.
- **Neue Fassungen kommen von selbst**: Nach einer Veröffentlichung lädt sich der Bildschirm neu, sobald zehn Minuten
  keine Musik lief und niemand getippt hat. Ausgenommen sind ein von Hand ausgeschalteter Bildschirm und Tablets im
  Vollbild (den verlören sie beim Neuladen).
- **Jede Abfrage hat eine Frist** (`lib/net/holen.ts`): Reißt das WLAN mitten in einer Anfrage ab, geht es nach
  höchstens 30 s normal weiter.
- **Offline-Speicher (Service Worker, `public/sw.js`)**: Startseite, Einstellungen, Fernbedienung, Konzerte und Playlists kommen ohne Netz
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
- Was gerade läuft, fragt der Bildschirm alle 3 s ab, ohne Musik alle 4 s, nach zehn Minuten Pause alle 10 s und nach
  zwei Stunden alle 20 s (Antippen fragt sofort). Ein Bildschirm braucht so etwa ein Drittel der 1 Mio. Aufrufe, die
  Vercel im kostenlosen Tarif pro Monat enthält.

## Spotify einrichten

1. Im [Spotify-Developer-Dashboard](https://developer.spotify.com/dashboard) die App öffnen → **Settings**.
2. Unter **Redirect URIs** eintragen (exakt, ohne Schrägstrich am Ende):
   - `https://<dein-projekt>.vercel.app/api/auth/callback` (Production)
   - `http://127.0.0.1:3000/api/auth/callback` (lokal; Spotify akzeptiert kein `localhost`)
3. In Vercel setzen:
   - `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` (aus der App)
   - `SESSION_SECRET` – zufällig, mind. 32 Zeichen, z. B. `openssl rand -base64 48`
   - `ALLOWED_SPOTIFY_USERS` – deine Spotify-User-ID (schützt das Dashboard vor fremden Konten). In Produktion
     nötig: ohne diese Liste nimmt das Dashboard keine neue Anmeldung an. Die ID steht auf spotify.com unter
     Konto → Kontoübersicht → Benutzername.
   - optional `SPOTIFY_REDIRECT_URI`, falls Preview-URLs auf die Production-Callback-URL zeigen sollen.
     Die Adresse muss zu einer Domain **dieses** Vercel-Projekts gehören, und das Dashboard muss über genau
     diese Domain geöffnet werden – sonst landet die Anmeldung auf einer anderen Seite oder scheitert am
     Sicherheits-Cookie. Im Zweifel leer lassen: dann gilt die Domain, über die du das Dashboard öffnest.
4. Dashboard öffnen → **Mit Spotify anmelden**. Die Anmeldung bleibt ein Jahr gültig (Refresh-Token im verschlüsselten Cookie).

Hinweis: Seit Februar 2026 schränkt Spotify Apps im Entwicklungsmodus ein. Pflicht für das Dashboard ist nur
„aktuell gespielter Song“. Lehnt Spotify die Player-Steuerung ab (403), zeigt die Steuerleiste das an – alles andere läuft weiter.

## Raspberry Pi (Kiosk)

**Am schnellsten mit dem Setup-Skript** (Raspberry Pi OS mit Desktop, Node ≥ 22.18, Projekt per `git clone` auf dem Pi):

```bash
sudo bash scripts/pi-setup.sh --url https://<dein-projekt>.vercel.app
```

Es installiert Chromium und die Schriften (inkl. Japanisch/Chinesisch/Koreanisch und Emoji), erteilt dem Dashboard
per Chromium-Richtlinie Mikrofon und Autoplay ohne Nachfrage, schaltet den Bildschirmschoner ab, richtet den Kiosk als
Benutzerdienst und die Pi-Bridge als Systemdienst ein – mit Watchdog und Display-Zeitplan (`wlr-randr`, Ausgang mit
`--ausgang` wählbar). Wiederholbar (z. B. nach neuer Adresse); `--trocken` zeigt nur an, was passieren würde,
`--ohne-bridge` lässt die Bridge weg. Danach neu starten und einmal `node bridge/setup.ts` für die Lampen.

Von Hand geht es so:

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
