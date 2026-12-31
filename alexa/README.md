# Alexa-Skill „Sonic Stage“

Eigener (privater) Alexa-Skill. Er beantwortet Fragen zum laufenden Song und schaltet Lampen, Stroboskop
und Bühnenqualität des Dashboards.

| Beispiel | Wirkung |
|---|---|
| „Alexa, frag Sonic Stage, welcher Song läuft“ | Titel und Artists aus dem Dashboard |
| „Alexa, frag Sonic Stage, welcher Podcast läuft“ | Folge, Sendung, Kapitel und wie lange sie noch dauert (auch „welches Hörbuch läuft“, „welches Kapitel läuft“) |
| „Alexa, frag Sonic Stage, wer singt gerade“ | aktiver Sänger (bei Feature-Songs) |
| „Alexa, frag Sonic Stage, wie heißt das Motto“ | Motto der Show zum laufenden Song (KI-Regie, sonst aus Stimmung und Titel) |
| „Alexa, frag Sonic Stage, wann ist der Song erschienen“ | Erscheinungsjahr und Album (laut Spotify) |
| „Alexa, frag Sonic Stage, erzähl mir was über den Song“ | Produzenten, Songwriter, Samples (Genius, braucht `GENIUS_ACCESS_TOKEN`) |
| „Alexa, frag Sonic Stage, was ist das für ein Sample“ | nur Samples, Zitate und Coverversionen |
| „Alexa, frag Sonic Stage, wann spielen die in der Nähe“ | nächstes Konzert im Umkreis (sonst der nächste Termin überhaupt), mit Countdown |
| „Alexa, frag Sonic Stage, wann spielt Kai Vento live“ | dasselbe für einen bestimmten Artist des Songs |
| „Alexa, frag Sonic Stage, wie oft habe ich das gehört“ | Hörzahl (Last.fm), Lieblingssong (Spotify), Herz auf Last.fm |
| „Alexa, frag Sonic Stage, mag ich den Künstler“ | ob du dem Artist auf Spotify folgst und wie oft du ihn gehört hast |
| „Alexa, frag Sonic Stage, erzähl mir was über die Band“ | erster Satz aus Wikipedia und Kurzfakten |
| „Alexa, sag Sonic Stage, merk dir den Song“ | speichert den laufenden Song in den Spotify-Lieblingssongs (über das Dashboard); „entferne den Song“ nimmt ihn heraus |
| „Alexa, sag Sonic Stage Lampen aus“ | Govee-Lampen aus (über das Dashboard und die Pi-Bridge) |
| „Alexa, sag Sonic Stage Stroboskop aus“ | Strobe bei Drops aus |
| „Alexa, sag Sonic Stage Qualität niedrig“ | Bühnenqualität umstellen |
| „Alexa, sag Sonic Stage Bühne Weltraum“ | Bühne wechseln (Club, Festival, Synthwave, Jazz, Weltraum, Stadion, Strand, Lagerhalle, Kathedrale, Hinterhof, Zeche, automatisch) |
| „Alexa, sag Sonic Stage Konfetti“ | Effekt zünden: Konfetti, Feuerwerk, Flammen, Schaum, Nebel, Funkenfontänen, kalte Funken, Spiegelkugel – sofern die Bühne ihn hat |
| „Alexa, sag Sonic Stage Lyrics später“ | Lyrics 0,2 s später (oder „früher“) |
| „Alexa, sag Sonic Stage Bildschirm aus“ | Bildschirm schwarz (mit Pi-Bridge per HDMI aus) bis zum Antippen oder „Bildschirm an“ |
| „Alexa, frag Sonic Stage, wie war der Abend“ | Rückblick: wie viele Songs seit wann, Höhepunkt, Zugabe, meistgespielter Künstler – auch nach der Musik |
| „Alexa, frag Sonic Stage, wer war der Tipp vorhin“ | wer zuletzt auf der Karte „Neu für dich“ stand und wen du heute entdeckt hast (gefolgt, angehört) |
| „Alexa, sag Sonic Stage, spiel meine Playlist Radar Weekly“ | spielt eine auf der Seite Playlists gemerkte Playlist (Name darf ungefähr passen) auf dem aktiven Spotify-Gerät – über das Dashboard, darum mit bis zu einer Minute Verzögerung, wenn gerade nichts läuft |
| „Alexa, sag Sonic Stage, spiel die Playlist Radar Weekly als Konzert“ | dieselbe Playlist als Setlist mit Spannungsbogen (auch „mach aus der Playlist … ein Konzert“); gibt Spotify die Songs nicht heraus, läuft sie ganz normal |
| „Alexa, sag Sonic Stage, spiel ein Techno Konzert aus meinen Lieblingssongs“ | Konzert nur mit Songs dieser Musikrichtung (Techno, Deutschrap, Hip-Hop, Deutschrock, „Rap“ = Deutschrap und Hip-Hop), etwa 90 Minuten; auch „ein Konzert mit Deutschrap und Hip-Hop“ und „aus meinen meistgehörten Songs“ (ListenBrainz). Ohne Musikrichtung: „spiel ein Konzert aus meinen Lieblingssongs“ |
| „Alexa, sag Sonic Stage, spiel die Playlist Sommer als Techno Konzert“ | dasselbe mit einer gemerkten Playlist |
| „Alexa, frag Sonic Stage, wie viele Songs kommen noch“ | Platz in der laufenden Playlist, im Album oder Konzert und der nächste Song |
| „Alexa, frag Sonic Stage, welche Playlists habe ich“ | zählt die gemerkten Playlists auf und fragt, welche laufen soll |
| „Alexa, frag Sonic Stage, was klingt ähnlich“ | ähnliche Künstler zum laufenden Song (Last.fm, sonst „Neu für dich“ von Deezer), nach der Musik die Tipps aus dem Rückblick |

Nach dem Ändern von `de-DE.json` das Interaktionsmodell in der Alexa-Developer-Console neu einfügen und
„Build Model“ ausführen.

Befehle erreichen das Dashboard mit seiner nächsten Meldung an den Server: beim Abspielen nach höchstens 15 Sekunden,
sonst nach höchstens einer Minute (ist die Fernbedienung am Handy offen, in etwa zwei Sekunden). „Merk dir den Song“ gilt dem Song, der beim Sprechen lief – auch wenn er inzwischen
gewechselt hat. Wiedergabe-Befehle (nächster Song, Pause) sind deshalb bewusst nicht eingebaut (Ausnahme: eine gemerkte Playlist starten – da stört die Wartezeit nicht): dafür ist die
Verzögerung zu groß; Alexa steuert Spotify direkt.

## Einrichtung

1. [Alexa Developer Console](https://developer.amazon.com/alexa/console/ask) → **Skill erstellen**:
   Sprache Deutsch, Modell **Custom**, Hosting **Provision your own**.
2. **Interaction Model → JSON Editor:** Inhalt von `alexa/de-DE.json` einfügen, speichern, **Build Model**.
3. **Endpoint:** HTTPS, Standard-Region: `https://<dein-projekt>.vercel.app/api/alexa`,
   Zertifikatstyp „My development endpoint is a sub-domain of a domain that has a wildcard certificate…“.
4. **Skill-ID** (beginnt mit `amzn1.ask.skill.`) kopieren und in Vercel setzen:
   - `ALEXA_SKILL_ID` = die Skill-ID
   - optional `ALEXA_SPOTIFY_USER` = deine Spotify-User-ID (Standard: erster Eintrag in `ALLOWED_SPOTIFY_USERS`)
5. **Upstash Redis** muss in Vercel verbunden sein. Sonst sieht die Alexa-Anfrage den Stand des Dashboards
   nicht, weil sie auf einer anderen Serverless-Instanz landen kann.
6. Im Reiter **Test** auf „Development“ stellen. Der Skill ist dann auf deinen Echo-Geräten nutzbar,
   ohne Veröffentlichung.

## Sicherheit

Jede Anfrage wird nach Amazons Vorgaben geprüft (`lib/alexa/verify.ts`):
- Herkunft der Zertifikatskette
- Gültigkeit und Name `echo-api.amazon.com`
- Kette bis zu einer vertrauenswürdigen Wurzel
- SHA-256-Signatur über den Inhalt
- Zeitstempel höchstens 150 Sekunden alt
- Skill-ID

Anfragen anderer Absender werden mit 400 abgewiesen.

## Grenzen

- Ein Dashboard gehört genau einem Spotify-Nutzer. Account-Linking für mehrere Nutzer ist nicht eingebaut.
- Ein virtuelles Smart-Home-Gerät („Party-Modus“ für Alexa-Routinen) braucht einen eigenen Smart-Home-Skill
  mit OAuth und ist noch nicht umgesetzt.
