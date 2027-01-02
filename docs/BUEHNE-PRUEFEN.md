# Bühne prüfen

Rezepte für alle, die an der Bühne arbeiten: welche Demo und welche Stelle etwas zeigt, wie man seltene Momente
erzwingt und welche Fallen es gibt. Vor einer Änderung nach dem Stichwort suchen (`grep -n -i "stichwort"
docs/BUEHNE-PRUEFEN.md`). Die Regeln, die immer gelten, stehen in [`AGENTS.md`](../AGENTS.md).

Schreibweise: „Neonlicht t ≈ 56 000“ heißt `?demo=neonlicht&t=56000` (die Demo hält bei dieser Millisekunde an).
Schalter wie `?logo=1` hängt man mit `&` an. Was die Bühne gerade tut, zeigt `?debug=1` im Abschnitt „Bühne“.

## Vorgehen

- **Sichtprüfung ohne passende Demo:** Nicht jede Bühnenregel kommt in einem Demo-Song vor (z. B. Besen bei Balladen –
  keine Demo hat eine Ballade mit Schlagzeug; keine Hintergrundstimmen im Refrain). Zum Anschauen die Bedingung lokal
  kurz erzwingen (`brushesFor`, `backingClapAt`), bauen, Screenshot, dann zurücksetzen und mit `git diff` prüfen, dass
  nichts davon im Commit landet. Wann was im Demo passiert: `planChoreography(fixtures.<song>)` in einem Wegwerf-Test
  ausgeben (Vitest unterdrückt `console.log` – in eine Datei im Scratchpad schreiben).
- Bleibt etwas unsichtbar: `npx next dev -p 3200` (lädt Änderungen ohne Build neu) mit `console.warn` der
  Weltposition. Flache Teile auf Kesseln oder Boden sieht die fast waagerechte Bühnenkamera nur als Linie.
- Kleine Teile, die durchs Bild fliegen (Stock, Plektrum): zum Orten kurz riesig machen – oben links verdeckt die
  Titel-Einblendung, oben verlässt ein hoher Bogen die nahe Kamera; Flugbahn flach zur Bildmitte legen.
- Unten in der Bildmitte verdecken Einblendungen (Künstler-Karte im Outro) das Publikum: für die Sichtprüfung im
  Playwright-Skript alle Elemente ohne Canvas per `page.evaluate` auf `visibility: hidden` setzen.
- Fehlen auf einem Bildschirmfoto Figuren und Seitenbildschirme, war die Seite noch nicht fertig geladen – die
  Aufnahme wiederholen, bevor man einen Fehler sucht.

## Was in den Demos fehlt

- Alle Demos sind Opener (Phase „auftakt“) und beginnen mit dem Vorspann (`lib/stage/vorspann.ts`): in Neonlicht bis ≈
  5,8 s Saallicht und Warten, im Instrumental bis ≈ 9,1 s; Abendrot hat keinen. Tests zu Auftritt, Hubpodest, Einlauf
  oder Eröffnungsflug rechnen ab `c.vorspann?.einsatzMs`, nicht ab 0 – und `phrases[0]` ist dort die Ruhe-Phrase.
- Kein Demo-Song hat einen Vorrefrain (Anlauf, `ANLAUF_BARS`): zum Prüfen die Abschnitte im Test umbauen wie in
  `tests/unit/anlauf.test.ts` (`withPrechorus`), nicht die Demo-Songs ändern – das trifft viele Bilder.
- Vorrefrain und ruhiges Instrumental hat keine Demo – Momente nur dort erscheinen in keinem Referenzbild.
- Seltene Momente (Stromausfall `lib/stage/stromausfall.ts`, Kostümwechsel `lib/stage/kostuem.ts`) gibt es nur in
  Steigerung/Höhepunkt, nie in Demos (Opener): zum Ansehen erzwingen (`?demo=neonlicht&stromausfall=1&t=80000`,
  Ausfall 73,5–88 s; `?kostuem=1&t=111950`, Dunkel 108–111,9 s; `?demo=funkenflug&gast=1&t=74600`, Gast 72–92 s;
  `?publikumsbad=1&t=117000`, in der Menge 110–122 s; `?leuchtanzug=1&t=90000`, Neon-Figuren 88–95,7 s;
  `?demo=funkenflug&duell=1&t=46000`, Duell 44–74 s, beide zusammen ab ≈ 69,5 s – dass sich die Menge mitdreht, sieht
  man nur an den Schildern (Köpfe sind von hinten Kugeln), dazu kurz im Director `crowdCut` im Duell erzwingen; die
  Band mit leuchtenden Instrumenten hat nur Funkenflug, dort liegt der Mitsing-Moment im zweiten Refrain – zum Ansehen
  in `planLeuchtanzug` die Kollision kurz übergehen, ≈ 74–81 s). Der Akustik-Moment hängt an Bühne und Abend, nicht am
  Zufall: `?demo=abendrot&buehne=festival&abend=durchatmen&t=90000` (draußen ≈ 68–102 s). Den Gitarristen dort zeigt
  keine Demo (Funkenflug hat nach dem ersten Refrain keinen ruhigen Teil von 8 Takten): zum Ansehen in
  `lib/stage/akustik.ts` kurz `"instrumental"` zu `CALM` nehmen, `?demo=funkenflug&buehne=festival&akustik=1&t=50500`
  (Kamera „bbuehne“). Den Zufall dafür aus einem eigenen `rng(…)`-Strom nehmen und das Ergebnis nur anhängen – Test
  „erzwungen ändert sich sonst nichts am Plan“. Im Blackout-Schleier (0,9) bleiben leuchtende Streifen der Figuren in
  der Nahaufnahme sichtbar – was im Dunkeln passieren soll, mit der Kamera wegschneiden.
- Songtyp (`lib/song-context/charakter.ts`) hat keine Demo –
  `?typ=ballade|schlager|disco|metal|latin|hiphop|akustik|techno`; Genre-Entscheidungen zur Band immer über
  `bandKindOf(song)`, nicht über `bandKind(genres)`, sonst fehlt der Typ.
- Instrumente (`lib/song-context/instrumente.ts`) hat keine Demo –
  `?instrumente=klavier,gitarre,bass,schlagzeug,synth` (wie Credits) oder `?instrumente=nur:klavier` (wie „Piano
  Version“), Remix (DJ statt Band, Club, elektronisches Licht, House-Tänze, `djRemix`) mit `?remix=1`; wer auf der
  Bühne steht, immer über `besetzungOf(song)`, nicht über `bandKindOf`. MusicBrainz antwortet aus der Cloud oft
  minutenlang „busy“ (auch als 200 mit `error`): mit wachsenden Pausen wiederholen, nicht als „gibt es nicht“ merken;
  `genres` ist bei `/isrc/` nicht erlaubt.
- Songstruktur aus dem Klang (`lib/song-memory/struktur.ts`): `?struktur=1` zeigt einen Demo-Song ohne Lyrics, sein
  Aufbau kommt aus dem Song-Gedächtnis (Neonlicht t ≈ 56 000). Abschnitte immer über `abschnitteOf(song)` lesen, nicht
  über `song.lyrics.sections` – außer es geht um den Text selbst.
- DJ-Modus (`lib/stage/dj-modus.ts`): im Instrumental bestimmen die Szenen Kamera und Plätze,
  `Phrase.camera`/`cut`/`solo` gelten dort nicht (`szeneAt`; `data-szene` am Canvas zeigt die Szene).

## Choreografie und Figuren

- Zum Ansehen in Neonlicht: Kontrast in der zweiten Strophe (12–27 s, Lead Mira in der Mitte), Frage–Antwort ≈ 78–86
  s, gespiegelter zweiter Refrain 88–108 s (nur Songs mit drei Refrains – Funkenflug hat zwei). Änderungen dort
  treffen die Referenzbilder bei 98 s (`buehne-festival-schaum`, `buehne-stadion`) – Screenshot-Workflow starten.
- Markenzeichen je Figur (`lib/dance/markenzeichen.ts`) liegen nur im freien Tanz – die Refrains der Demos tanzen im
  Gleichtakt; zu sehen in Neonlicht ≈ 64–72 s und im Instrumental ≈ 36,4 s (Zeiten per `planMarkenzeichen` ausgeben).
  Die Drehung dreht die ganze Figur (`rotation.y`): währenddessen hält der Fußkontakt die Füße nicht fest.
- Namensschilder laufen mit dem Kopf mit (`figur/schildplatz.ts`): Sängerin weit neben ihrem Platz in `?demo=neonlicht&t=22500`, Kopf über dem Bildrand in
  `?demo=neonlicht&t=24000&stil=chibi`. In angehaltenen Demos sitzen sie sofort, gedämpft folgen sie nur im laufenden Song.
  Zwei hintereinander (Schilder übereinander): `?demo=neonlicht&t=46000`.
- Namensschilder weichen der Schrift oben links aus (`lib/stage/schild.ts`; Zeilen melden sich mit `ref={schildFrei}` an): zu
  sehen in `?demo=neonlicht&t=24000&stil=chibi`, Kais Schild stünde sonst auf „Produziert von …“.
- Blicke und Einsätze (`lib/dance/blicke.ts`): Mikrofon am Mund in Neonlicht bei 12 450 ms (von vorn) und 109 950 ms
  (Kopf zum Partner gedreht), Blick zum Solisten in Funkenflug bei 45 600 ms (Gitarre) und 60 500 ms (Schlagzeug),
  Fill bei 43 400 ms.
- Hände an Dingen (Mikrofon, Gitarre) über `components/stage/griff.ts` führen, nicht über `reach` (zeigt nur in die
  Richtung, bis zu 11 cm daneben) und links/rechts über `arm.right`, nicht `sideOf` (gedreht stehen beide Schultern
  auf derselben Seite). Zum Ansehen im Dev-Server die Kamera kurz im Director nach `camera.lookAt` übersteuern und die
  Figuren austauschen: Chibi (kurze Arme), `figur-…` (Fäustlinge ohne Finger), `frau-`/`mann-…` (fremde Fingerachsen).
- Aus runden Bäuchen (Pinguin, Schneemann) hält `components/stage/rumpf.ts` das Mikrofon heraus (gemessenes
  Rumpfprofil; zum Ansehen Neonlicht t = 35 039 und 40 013 mit dieser Figur als Lead). Hände neuer Figuren immer an
  die Handknochen bauen und kurze Arme über `proportions.arms` lösen (Beispiel `dino-rex`) – sonst löst sich die Hand
  beim Beugen vom Arm.
- Paare gibt es nur ohne singende Gäste (Neonlicht hat einen): zu sehen in der Instrumental-Demo ab ≈ 139 s. Ob ein
  Spiegel-Clip stimmt, prüft `tests/unit/mirror.test.ts` an einer echten Figur – im Bild verdecken Kamerafahrt und
  Überlagerungen (Reaktionen, Lebendigkeit) den Vergleich.
- Hintergrundsänger (`lib/stage/rollen.ts`) hat keine Demo – `?demo=funkenflug&chor=1&t=14000`; gemeinsame Gesten der
  Crew immer über `mitGesten(order, chor)` besetzen, nicht über `choreo.order`.
- Was an der Hand hängt, dreht sich mit ihr und steht sonst steif ab – `Haengend` in `components/stage/Accessories.ts`
  hält es senkrecht (Nahaufnahme `?motive=tuch&t=12450`).
- Bewegliches Zubehör am Kopf (z. B. DJ-Kopfhörer, `addDjHeadphones`): Figuren wie der Roboter haben kaum Hals – „um
  den Hals“ landet sonst im Rumpf; Lage per `console.warn` der Weltposition gegen den Kopfknochen prüfen.

## Band

- Gitarrist: nur die Rockband in Funkenflug hat einen; zum Songende verdecken ihn die Tänzer – Gesten am Instrument
  zum Anschauen auf t ≈ 41 000 legen (Kamera von oben; dort steht er im Refrain mit dem Bassisten am gemeinsamen
  Mikrofon vor dem Schlagzeug, `sharedMicAt`). Dasselbe gilt für den Schlagzeuger (zum Schluss steht der Roboter vor
  ihm): Haltung im Aufruf von `playDrums` kurz fest vorgeben, bei t ≈ 41 000 ist das Kit von oben zu sehen.
- Das Schlussbecken (`finalChokeAt`.held) endet in beiden Demos schon ≈ 375 ms vor Songende, mitten im Lösen der Hände
  von den abgelegten Stöcken – neue Schlagzeuger-Gesten nach dem Kreuzen in dieses Fenster legen (Zeiten per
  Wegwerf-Test ausgeben).
- Der Leuchtring der Bassdrum sitzt auf dem Fell zum Schlagzeuger, von vorn unsichtbar.
- Den Duell-Wechsel nach der Klangfarbe (`hearDuell`) zeigt keine Demo: er braucht Mikrofon und laufende Musik
  (eingefrorene Demos hören nicht zu) – Verhalten in `tests/unit/duell.test.ts` mit gespielten Klangfarben prüfen.
- Live-Dynamik (`lib/stage/dynamik.ts`) braucht das Mikrofon – `?dynamik=breakdown|acappella|solo|schlagzeugsolo|fill`
  (Funkenflug t ≈ 41 000 von oben, a cappella auch Neonlicht t ≈ 64 000). Gehörtes, das wie geplant wirken soll, in
  `choreo.gehoert` eintragen (Director, `hoereDynamik`), nicht jede Leseseite einzeln anpassen.

## Publikum

- Publikums-Fassungen (Klatschen, Springen, Hände; `crowdKindsAt` in `lib/stage/crowd.ts`) hängen per Hash an Song und
  Abschnitt: jede Änderung an Hash, Liste oder Regel tauscht die Fassungen der Demos und trifft Referenzbilder mit
  Publikum (zuerst `buehne-festival-finale`) – Screenshot-Workflow starten.
- Effekte im Publikum um einen Weltpunkt (z. B. Hände im Laser-Lichtfleck, `SPOT_HAND_RADIUS`): sichtbar sind vor
  allem Leute näher an der Kamera, die direkt am Punkt verdeckt oft das Leuchten selbst – Radius im Dev-Server erst
  stark übertreiben, dann zurücknehmen; ob die Uniform ankommt, per `console.warn` im `useFrame` prüfen.
- Formen aus Punkten über der Menge (z. B. Funken-Herz) nicht direkt über `LASER_POINT` legen: die Schlusskamera steht
  nah dran, dort füllt ein Meter das halbe Bild – näher zur Bühne (z ≈ 5,5) liest sich die Form.
- Schildträger: aus der Publikumskamera verdeckt das eigene Schild den Kopf – Kopfgesten (Nicken, Drehen) dort
  zusätzlich am Schild zeigen (`FanSigns.tsx`).
- Fan-Schilder sind von beiden Seiten lesbar (die Rückseite spiegelt die Schrift zurück): eine halbe oder ganze
  Drehung sieht man darum nicht – die Rückseite leer zeichnen (`vBlank` in `components/stage/crowd/FanSigns.tsx`).
- Schulterklopfen u. ä. zwischen Leuten im Publikum: aus der Publikumskamera kaum zu sehen – im Dev-Server dasselbe
  Bild einmal mit, einmal ohne die Geste (Uniform auf 0) aufnehmen und die Differenz einfärben, das zeigt, wo die Arme
  sind.
- Nachbarn der Schilderträger (`gElbow`, `gNear` im Publikums-Shader) sucht `prep()` nur, solange eine der Uniforms in
  dessen Bedingung (`uFrontHold`, `uPat`, `uPatBack` …) aktiv ist – eine neue Geste dieser Nachbarn dort eintragen,
  sonst bleibt sie unsichtbar.
- Was `toWorld`/`prep()`/`armXform` im Publikums-Shader liest, muss in `shared` (`Crowd.tsx`) stehen: `peopleUniforms`
  gehen nur an Körper und Schilder, der Shader der Handys und Armbänder (`lightUniforms`) bekommt nur `shared` – sonst
  bleiben die Lichter stehen, während sich die Person bewegt (Beispiel: `uGlitterLean`).
  `tests/unit/crowd-shader.test.ts` prüft das und die Reihenfolge der Funktionen.
- `prep()` steht dort vor `hasPhone()` und den anderen Helfern: in `prep()` nur Uniforms und `r` lesen (GLSL kennt
  keine späteren Funktionen), Bedingungen wie „ohne Handy“ erst in `armAngle`/`armRoll` anwenden (Beispiel:
  `gFountCatch`).
- Arme im Publikum (`components/stage/crowd/shared.ts`) sind starr ohne Ellbogen (`ARM` ab `SHOULDER`, nur `armAngle`
  hoch und `armRoll` zur Mitte): Gesten am Kopf (Finger im Mund, Hand am Ohr) nur andeuten – Arm nach vorn oben vors
  Gesicht (z. B. `FOUNTAIN_WHISTLE_ANGLE`/`ROLL`), der gestreckte Arm reicht sonst über den Kopf hinaus.
- Die Funkenfontänen-Kette ab dem Schulterklopfen (Danke-Nicken, Abklatschen, Fäuste, Beifall, Winken, Verbeugung,
  Kusshand, Herz) braucht ein Paar aus `patPairs` (`lib/stage/sparks.ts`), einmal je Kette auf dem Höhepunkt des
  Zurückweichens bestimmt (Director, `stageAt`). Die Tänzer stehen dann oft noch im Gehen – Abstände zur Kanone nicht
  mit `positionsAt` allein ausrechnen (ohne Duett, Abklatschen usw. stimmen die Plätze nicht), sondern im Director per
  `console.warn` messen. Zum Ansehen: Neonlicht ≈ 43–50 s (Fäuste und Winken bei ≈ 46,5 s, Kamera „kreisfahrt“).
- Call-and-Response (`lib/stage/rufe.ts`) hat nur Funkenflug (≈ 30–32 s, 76–78 s). In `crowdAt` setzen spätere Regeln
  (Klatsch-Aufforderung, Anlauf) die Hände auf 0,3 – was Arme sicher hochreißen soll, nach diesen Regeln mischen.
- Zuschauergruppen (`lib/stage/gruppen.ts`): Neonlicht 60–75,5 s (links ≈ 61 500, rechts ≈ 65 500), sonst
  `?gruppen=1`.
- Techno-Tänze (`lib/dance/techno.ts`): `?demo=instrumental`; einen Tanz allein von vorn über den Line Dance (AGENTS.md, „Selbst gebaute Tänze“). Hakken, Jumpstyle
  und die fünf Hardtekk-Tänze nur mit hartem Genre: `?demo=neonlicht&remix=hardtekk&bpm=160`.
- Rap-Tänze (`lib/dance/rap.ts`): `?demo=neonlicht&typ=hiphop` – ohne den Schalter ist Neonlicht Pop und tanzt gemischt. Einen Tanz allein wie bei
  Techno über den Line Dance.
- Doubletime (`lib/show/doubletime.ts`, `lib/stage/doubletime.ts`): `?demo=neonlicht&richtung=deutschrap&doubletime=1`, t = 75 500–82 400 (Kai Vento rappt), „OHH!“ und
  Jubel bei 82 700. Erkennung (`lib/lyrics/silbentempo.ts`) an echten Songs messen: Zeiten über die eigenen Anbieter in `lib/lyrics/providers/` holen, nie einchecken.
- Deutschrock-Tänze (`lib/dance/deutschrock.ts`): keine Demo hat das Genre – `?demo=neonlicht&richtung=deutschrock` (`?deutschrock=1` erzwingt nur die
  Momente: Fahnen, Bengalos, Arm in Arm); einen Tanz allein über den Line Dance ansehen.
- Licht und Schnitt in schnellen Songs: `?demo=neonlicht&bpm=180&richtung=techno`, Aufbau t = 32 000–38 600, Einsatz 40 000; im Debug-Panel steht „Lichttempo“.
- Abschnitte neben dem Takt (wie in echten Songs): `?demo=neonlicht&bpm=110`; im Debug-Panel zeigt „Takt-Uhr“, wie weit der Teil neben dem Songraster liegt und wie weit der gehörte Schlag daneben ist.
- … und wie Licht, Kamera und Rufe dem gehörten Schlag folgen (Plan-Uhr): Playwright-Skript mit falschem Mikrofon (WAV mit Bassdrum in 127 BPM), Fenster 200×120, `ss_mic = "an"`
  im `localStorage`, `?demo=neonlicht&bpm=127&richtung=techno&mic=1&debug=1&qualitaet=niedrig`. Das Tempo rastet hier nur ein, wenn das Zeichnen abgeschaltet ist (im
  `addInitScript` `drawArrays`, `drawElements`, … von `WebGL2RenderingContext.prototype` durch leere Funktionen ersetzen), dann nach ≈ 8 s: Zeile „Takt-Uhr“.
- Anderes Tempo oder andere Richtung (`lib/song-context/demo-song.ts`): `?bpm=180` (60–220) und `?richtung=techno|deutschrap|hiphop|deutschrock` zu jeder
  Demo, auch zusammen; `?remix=hardtekk|techno|hardstyle` hängt „(Hardtekk Remix)“ an den Titel (`lib/song-context/titel-richtung.ts`, im Debug-Panel
  „Richtung laut Titel“), `?remix=1` ist ein Remix ohne bekannte Richtung. Die Zeiten von Lyrics und Abschnitten bleiben, der Takt ist neu – Stellen aus anderen Rezepten verschieben sich.
- Publikum bei Rap (`lib/stage/crowd-stile.ts`): `?demo=neonlicht&typ=hiphop`; Techno: `?demo=instrumental` (von der Bühne aus 51–55 s). Demos haben sonst
  keinen Songtyp, dort zählt nur das erste Genre – Neonlicht („dance pop, german hip hop“) bleibt darum Pop.
- Pits (`lib/stage/pits.ts`): Moshkreis `?demo=neonlicht&typ=hiphop&buehne=festival`, offen 86–88 s und 122–124 s, Sprung bei 88 000 und 124 000.
  Wall of Death `?demo=funkenflug&pit=wall`, offen ab 71 s, Zusammenprall 74 000–74 600. Circle Pit `?demo=funkenflug` 47,6–52,2 s. Bei anderer Musik
  erzwingt `?pit=kreis|wall` sie (`circle` nur bei Rock). Marken am Canvas: `data-crowd="moshkreis"`, `"wallofdeath"`, `"circlepit"`. Vom Bühnenrand aus (Kamera „publikum“) verdecken ihn Schilder und Laufsteg.
- Deutschrock (`lib/stage/fankurve.ts`, `lib/stage/arminarm.ts`): `?demo=neonlicht&deutschrock=1&buehne=lagerhalle` erzwingt alles. Arm in Arm 88–103,5 s
  (`data-crowd="schunkeln"`; Crew nah bei 93 500, Menge von der Bühne aus bei 98 000), Fahnen in allen Refrains, Bengalos 124–144 s (beste Kamera
  127,9–133,7 s). Neue Fahnenmuster: keine drei Streifen und keine Scheibe – bei rotem Cover sahen sie aus wie eine Landesflagge.
- Rudern (`lib/stage/rudern.ts`): `?demo=neonlicht&richtung=deutschrock&rudern=1`, 108–119,6 s (sechs Takte; Spurt ab 115 700, Sprung 119 600–120 100), acht Takte und
  die Crew von Nahem: `?demo=funkenflug&richtung=deutschrock&rudern=1`, 44–58,6 s. Marke `data-crowd="rudern"`. Der Hallenboden liegt etwa 1 m über den Füßen der
  Menge: wer sie tiefer setzt (`hop` in `shared.ts`), lässt sie im Boden verschwinden.
- Rap-Momente (`lib/stage/cypher.ts`, `pits.ts`, `geldregen.ts`): `?demo=neonlicht&typ=hiphop&rap=1&buehne=lagerhalle` erzwingt alle drei. Cypher
  60–75,5 s (Runden zu 3,87 s, je zur Hälfte am Boden: Freezes 62 500, 66 800, 70 200–70 900; Kamera von oben, unten, Seite, nah), Geldregen 91,9–108,6 s
  (beste Sicht 95–97,7 s, `data-crowd="geldregen"`), „Alle runter!“ ab 118,2 s (`"hocke"`, alle unten 122–124 s, Sprung 124 000–124 500; ab 122,1 s
  ist im Countdown fast alles dunkel). Die Crew in der Hocke von Nahem: im Playwright-Skript statt `Eigen_CabbagePatch` die Datei `Eigen_AlleRunter`
  ausliefern (Lead in der Mitte, t = 72 581). Scheine, die zu hoch fliegen, sieht man nicht: die Kamera `ueberkopf` steht nur 0,95 m hoch.
- Techno-Momente (`lib/stage/rave.ts`, `components/stage/crowd/Rave.tsx`): `?demo=instrumental&buehne=club`. Laserdecke 29,1–43,6 s (tief bei 32 000,
  hoch bei 39 500), Lichttunnel 43,6–50,9 s (Kamera `tunnel` ab 45,5 s; Lauf bei 46 400, wechselnde Tore bei 50 000), Laserfigur
  50,9–58,2 s (Kamera `tunnel` 52,7–56,4 s), noch einmal ab 145,5 s. `&laser=faecher|welle|gitter` legt die Figur fest (sonst hier erst Fächer,
  dann Welle). Bei anderer Musik erzwingt `?rave=1` alles. Der Mischpult-Turm steht bei z ≈ 14: eine Kamera mitten hinter der Menge muss davor bleiben.
- Bewegliche Lichtdecke (`lib/stage/lichtdecke.ts`, `components/stage/venues/Lichtdecke.tsx`): `?demo=instrumental&buehne=lagerhalle&lichtdecke=1` (Stäbe vor
  jedem Drop, sonst bei jedem zweiten). Herunter ab 29,1 s (Kamera `tunnel` bei 32 000 und 38 500), still im Countdown bei 42 300, Hochschnellen bei
  43 640–44 000 (die Kamera bleibt dafür hinten), Lauf mit dem Schlag ab 45,5 s. In der Nahaufnahme sieht man sie kaum, sie hängen darüber.
- Boxenwand (`lib/stage/boxenwand.ts`, `components/stage/venues/Boxenwand.tsx`): `?demo=neonlicht&remix=hardtekk&bpm=160&buehne=lagerhalle`. Membranen nah bei
  75 010 (draußen) und 75 300 (drin), von oben bei 98 000; Staub von vorn bei 57 000; ganze Wand aus der Menge bei 49 000. Im Breakdown (28–40 s) stehen sie
  still. Bei anderer Musik in der Fabrikhalle erzwingt sie `&boxen=1`.
- Stille vor dem Kick (`lib/stage/stille.ts`, `lib/audio/kick-stille.ts`): `?demo=neonlicht&remix=hardtekk&bpm=160&buehne=lagerhalle&stille=1` setzt sie in
  jeden langen Refrain: 46,0–49,0 s (im Lichttunnel, der dann ausgeht), 94,0–95,5 s (beide Sänger stehen vor dem Pult) und 130,0–133,0 s. Danach je 3 s
  Stampfen, der Blitz der Blinder direkt auf dem Kick (95 510). `data-stille` am Canvas: `still`, `alle stampfen`. Auf „niedrig“ gibt es keinen DJ, dann steht
  die Crew im Verfolger. Mit falschem Mikrofon: Titel mit „Hardtekk“, das Tempo im Song-Gedächtnis mitgeben, und auch die Antwort auf die Meldung ans
  Gedächtnis muss es enthalten – sonst springt das Tempo mitten im Song.
- Hinterhof (`components/stage/venues/Courtyard.tsx`): `?demo=neonlicht&typ=hiphop` wählt ihn von selbst, sonst `&buehne=hinterhof`. Ganze Kulisse 2,5 s,
  Graffiti und Lowrider 9 s, Fenster als Equalizer 126 s und von unten 137,1 s, bei Tag `&tageszeit=tag`. Rauschen einzelne Fenster, kommt ein
  Zufallswert aus einem interpolierten Varying – was je Haus gleich ist (`vN`, `vS`, `vSeed`), muss `flat` sein. Am Boden neben der Bühne steht überall
  Publikum (bis 115° zur Seite): Kulisse dort verschwindet, darum parken die Wagen auf den Containern.
- Laser auf den Hauswänden (`lib/stage/hauswand-laser.ts`): `?demo=neonlicht&typ=hiphop`, Refrains ab 40, 88 und 124 s (dort erst nach dem Equalizer).
  Häuser hinter der Bühne 45,8–49,6 s (Kamera `panorama`), hinter der Menge 44,5 s. `&laser=zacken|etagen|fenster` legt die Figur fest. Die
  Formeln stehen zweimal: im Fassaden-Shader und in `linieAt`/`umrahmt` für die Strahlen – nach Änderungen prüfen, dass die Strahlen auf den
  Linien enden. In die Lücken zwischen den Häusern darf kein Strahl zeigen, sonst geht er dort aus (`RICHTUNGEN`).
- Publikumsrufe (`lib/live/mitruf.ts`): Einstellungen → Publikumsgeräusche, „▶ Rap-Publikum“ usw. Welche Rufe an welcher Stelle kommen, steht unter
  `?debug=1` bei „Stimmen der Menge“ (Demo „Instrumental“ für Techno, `?demo=neonlicht&deutschrock=1&t=148500` für „Ohoho“). Aufnehmen ohne
  Lautsprecher: im Playwright-Skript `window.AudioContext` durch eine Klasse ersetzen, die einen `OfflineAudioContext` zurückgibt (`resume` leer),
  Knopf drücken, `startRendering()`, dann `ffmpeg … showspectrumpic`.
- … dieselben Rufe im Bild (`lib/stage/menge-rufe.ts`, `uRufe`/`uReakt` im Publikums-Shader): „Ohoho“ `?demo=neonlicht&deutschrock=1&buehne=zeche`
  t = 149 500 (über die Köpfe) und 152 300 (von vorn), vor dem Drop `?demo=instrumental` t = 41 500. Die Reaktion auf die Punchline liegt in den Demos
  nie in der Publikumskamera (Funkenflug 27 400, Neonlicht 28 000, je mit `typ=hiphop&rap=1`): im Playwright-Skript `shaderSource` abfangen,
  `uniform vec3 uReakt;` durch `const vec3 uReakt = vec3(1.0, 1.0, 0.3);` ersetzen und `?demo=instrumental&t=51300` ansehen. So geht es mit jeder Uniform.
- … und wie die Bühne darauf antwortet (`lib/stage/ruf-antwort.ts`): „Ohoho“ `?demo=neonlicht&deutschrock=1&buehne=zeche` t = 157 259 (Arme rechts, Mikrofon in
  der Menge), 158 227 (Arme links), 160 800 (Sängerin schwenkt mit); DJ `?demo=instrumental&t=37500`; Punchline `?demo=neonlicht&typ=hiphop&rap=1&t=28700`.
- … und die Wand (`lib/stage/wand-rufe.ts`): „Ohoho“ `?demo=neonlicht&deutschrock=1&buehne=zeche` t = 149 400 und 151 500; bis zum Drop `?demo=instrumental`
  t = 38 800 und 40 700 (Leuchtröhren der Fabrikhalle), mit `&buehne=club` t = 37 800 (Balken). Ab ≈ 41 800 schaut die Kamera von oben auf den Countdown am Boden.
  Rap (`?demo=neonlicht&typ=hiphop&rap=1&buehne=hinterhof`): „WUH!“ t = 28 300, „HEY!“ im Moshkreis t = 126 500; im Cypher (60–75 s) schaut die Kamera meist
  auf den Kreis, die Wand ist dort kaum im Bild.
- Einzelne erhobene Arme in der Menge gehen steil nach oben oder sind angezogen (`ARM_STEIL`, `faustZug` in `components/stage/crowd/shared.ts`), nie schräg
  nach vorn gestreckt: im Standbild sähe eine ganze Menge so nach einem Gruß aus. Neue Gesten mit einem Arm darum immer von vorn ansehen (t = 51 300).
- Raumklang (`lib/live/raumklang.ts`): `/einstellungen` → Publikumsgeräusche, Bühne wählen, „▶ Applaus“. Ohne Ohren prüfen: im Playwright-Skript
  `AudioContext.prototype.createConvolver` abfangen, `buffer` holen und einen Klatscher per `OfflineAudioContext` hindurchschicken. `ConvolverNode`
  nur mit `normalize = false`: sonst richtet sich die Lautstärke nach der Länge, und kurze Räume sind nicht zu hören.
- Laser in der Zeche (`lib/stage/zechen-laser.ts`): `?demo=neonlicht&buehne=zeche&deutschrock=1&t=46500`, `&laser=schlaegel|korb|rad` legt die
  Figur fest. Kamera `tunnel` 45,8–49,6 s, im letzten Refrain mit Bengalos 128,5 s. Die Theme-Angabe `lasers: false` bleibt: sie gilt nur den
  Laserkanonen (`Lasers.tsx`), darum ist `lights.lasers.on` hier immer aus – ob es dunkel ist, sagt `lichtFuerLaser`.
- Zeche (`components/stage/venues/Colliery.tsx`): `?demo=neonlicht&buehne=zeche&deutschrock=1` (Fahnen und Bengalos dazu). Hallen mit Schrift 2,5 s, Pfannen
  9 s, Abstich 124,6 s, Förderturm und Fackeln von unten 137,1 s. Glut in Shadern rot halten (Grün ≤ 0,5, Blau ≤ 0,1): heller als 1 kippt sie
  durch Tonwertkurve und Bloom ins Gelbe.
- Ansagen und Zwischenrufe je Richtung (`lib/show/ton.ts`, `lib/show/zwischenrufe.ts`): `?demo=neonlicht` mit `&typ=hiphop&rap=1`, `&deutschrock=1` (dazu
  `&pit=wall`) oder `&typ=techno`. Ansage bei 9 s, Motto bei 3 s. Zwischenrufe im Rap 36, 59, 83, 88,5, 119 und 124,8 s, im Deutschrock 36 und 89 s, im
  Techno (`?demo=instrumental`) 40,5 s. Mitsing-Einblendung 131 s. Was gerade gilt, steht unter `?debug=1` bei „Tonfall“ und „Zwischenruf“.
- Stimmen der Menge (`lib/live/mitruf.ts`): Demos sind stumm, unter `?debug=1` steht bei „Stimmen der Menge“, was live zu hören wäre. Anhören unter
  Einstellungen → Publikumsgeräusche → „▶ Menge ruft“. Klang messen: `window.AudioContext` per `addInitScript` durch einen
  `OfflineAudioContext` ersetzen, Knopf drücken, `startRendering()` – so kommt der ganze Ton in einer Sekunde als Zahlen heraus.
- DJ-Set (`lib/show/dj-set.ts`): `?demo=instrumental&abend=steigerung&anschluss=mix` zeigt beide Seiten – Anfang 0–7 s, Ende ab 232,7 s (`data-nahtlos="mix"`,
  Szene `pult`); ohne `anschluss` dasselbe Ende mit Verbeugung. Einblendung: `&uebergang=mix`. Mit echten Songs nur über nachgestellte Abfragen
  (`spotify.spec.ts`, „Übergabe“): der laufende Song muss vor 25 s beginnen, sonst bekommt er keinen Songtyp, und es wird nie gemischt.
- Cut und Einzählen zwischen zwei Songs (`lib/stage/uebergabe.ts`): `?demo=neonlicht&abend=steigerung&typ=hiphop&rap=1&anschluss=cut` bzw.
  `&typ=metal&deutschrock=1&buehne=zeche&anschluss=anzaehler` (`typ=metal` bringt die Band auf die Bühne). Einsatz bei 7 742 ms (`data-einsatz` am
  Element mit `data-theme`): Cut dunkel 7 300, gezählt wird 5 900–7 700, Knall 7 800; Ende ab 192 300, letzter Schlag 199 800.
- **Wechsel der Richtung** (`lib/stage/uebergabe.ts`): das Ende mit `?abgang=aufdrehen|wirbel|bremse`, der Anfang mit `?anschluss=drop`, in Neonlicht
  immer mit `&abend=steigerung`. Rap: `&typ=hiphop&rap=1`, Rock: `&deutschrock=1&typ=metal&buehne=zeche`, Techno: `&typ=techno&buehne=lagerhalle`.
  Ende t ≈ 192 500–199 900, Drop bei 7742 (`data-einsatz`). Titel: `?uebergang=drop`.
- DJ-Geräusche dazu (`lib/live/pult-ton.ts`): Demos sind stumm, unter `?debug=1` steht bei „DJ-Geräusch“, was live zu hören wäre. Anhören unter
  Einstellungen → DJ-Geräusche; messen wie die Stimmen der Menge (Knöpfe `dj-probe-scratch|stoecke|anstieg|wirbel|bremse`). Im E2E-Test ohne Mikrofon klingt beim
  Cut nur der lange Zug; er liegt in der letzten Sekunde – die nachgestellte Songzeit muss dafür laufen (`springe(…, true)` in `spotify.spec.ts`).
- Kreistanz (`lib/stage/kreistanz.ts`): nur bei Folk, Volksmusik u. ä., das hat keine Demo – `?demo=funkenflug&kreistanz=1`, 44–58,5 s
  (Aufstellen ab 42,2 s; nach links ≈ 45 300, Hände oben ≈ 49 500, nach rechts ≈ 54 000). Mit Gesang (ein Nachbar fasst den Sänger am
  Arm): `?demo=neonlicht&kreistanz=1`, 88–103,5 s. Wer Weg oder Schritte ändert: danach `npm run taenze`, sonst rutschen die Füße.
  Mit Mikrofon zeigt `&mic=1&debug=1` unter „Bühne“, wie weit der gehörte Schlag neben dem Plan liegt.
- Polonaise (`lib/stage/polonaise.ts`): nur bei Schlager, Karneval u. ä., das hat keine Demo – `?demo=funkenflug&polonaise=1`, 44–58,5 s
  (vorn vorbei ≈ 44 500, Kurve ≈ 47 000, hinten ≈ 50 500), mit Gesang `?demo=neonlicht&polonaise=1`, 88–103,5 s. Kleine und große Figuren
  zusammen: `&avatare=chibi-kai,frack-pinguin,atlas-prism`. Wer Weg oder Schritte ändert: danach `npm run taenze`.
- Dreivierteltakt (`lib/song-context/takt.ts`): hat keine Demo – `?demo=funkenflug&takt=3` (oder jede andere), Hm-klatsch-klatsch
  28–41 s, Schwung mit Beinen 41–44 s (hoch ≈ 41 000), Drehung ab 44 s. Mit `&debug=1` steht unter „Bühne“ „Tanzstil: Walzer (3/4)“.
- Gehörter Dreiertakt (`lib/audio/dreier.ts`): nur live, nicht in Demos. Playwright mit falschem Mikrofon (WAV eines Walzers, winziges
  Fenster), `page.route` auf `/api/now-playing` und `/api/song-memory`, `ss_mic = "an"` – nach 50–60 s Musik wechselt „Tanzstil“ zum
  nächsten Abschnitt auf „Walzer (3/4, gehört)“, am Songende meldet der Kiosk `dreier`. Ohne Mikrofon: `dreier` im Gedächtnis vorgeben
  (`tempo.spec.ts`).
  Einzelne Tänze von vorn: dem Line Dance unterschieben wie jeden selbst gebauten Tanz (AGENTS.md, „Neue Tanz-Clips messen“).
- Gemerkter Schlag (`lib/song-memory/raster.ts`): nur live mit Mikrofon. Playwright mit falschem Mikrofon (erzeugter Beat, Fenster 200×120), `page.route`
  auf `/api/now-playing` (Song Eins 52 s, Zwei 8 s, wieder Eins – Abstand ein Vielfaches des Schlags) und `/api/song-memory`: die Meldung nach Eins
  (`raster`) beim zweiten Mal mit `seen: 2` zurückgeben. Unter `?debug=1` steht „Gemerkter Schlag: bestätigt · … ms neben dem gehörten“.
- Eins im Takt (`lib/song-memory/einsen.ts`): `?demo=neonlicht&eins=2` (1–3) tut so, als lägen die Takte so viele Schläge später – alle Teile rücken mit,
  das Debug-Panel zeigt „Eins im Takt: aus dem Song-Gedächtnis“. Das Hören selbst nur live: wie beim gemerkten Schlag, aber mit echter Musik
  (ein erzeugter Beat hat keine Eins) und Song Eins mindestens 60 s; die Meldung enthält `eins`.
- Tango (`lib/song-context/tanzstil.ts`): hat keine Demo – `?demo=funkenflug&tanzstil=tango`, Ausfallschritt ≈ 36 000, Beinschwung und
  Promenade 46 000–48 000, vor dem roten Vorhang.
- Flamenco (wie Tango): `?demo=funkenflug&tanzstil=flamenco`, Pose und Konzertgitarre 46 000–48 000. Nur mit Gitarre, ohne Rockband:
  `?demo=neonlicht&tanzstil=flamenco`.
- Eigenheiten der Figuren (`lib/dance/eigenheiten.ts`): die Figuren der Demos haben keine (sonst änderten sich die
  Referenzbilder). `?demo=neonlicht&avatare=einhorn,figur-alex,figur-klara` zeigt sie bei t ≈ 115 742–119 613 (acht Schläge, am
  schönsten bei 118 000); statt `einhorn` jede andere auffällige Figur. Wo sie sonst liegen, steht im Debug-Panel (`?debug=1`,
  Abschnitt „Bühne“) unter den geplanten Momenten.
- Tanzarten (`lib/dance/tanzart.ts`): `?demo=neonlicht&avatare=einhorn,knochen-kalle,weihnachtsmann` bei 80 000–80 750 in Schritten von
  150 ms, ganze Figuren von vorn; mit `&debug=1` steht unter „Bühne“, wer wie tanzt. Große Köpfe (Hände, Gesicht, Hut):
  `&avatare=chibi-mika,chibi-kai,astro-nova` bei 14 000 (geduckt, nah), 62 000 und 80 000.
- Kraken am DJ-Pult (`krakeLegtAuf` in `lib/stage/band.ts`, in Demos nie von selbst): `?demo=instrumental&krake=1`, nah bei t ≈ 60 000.
- Lose Teile (`figur/schwung.ts`: Ohren, Schweife, Umhänge, Hüte): mit `t=…` sitzen sie immer in der Ruhelage – Schwung zeigt nur die
  laufende Demo. `?demo=neonlicht&avatare=chibi-pixel,vampir-vlad,fuchs-fritzi` ohne `t` in einem kleinen Fenster (480×300, sonst liegen
  Bilder über 250 ms auseinander und alles springt zurück), nach ≈ 25 s mehrere Aufnahmen kurz hintereinander.
- Garderobe (`lib/avatars/garderobe.ts`): Demos tragen keine Kostüme. `?garderobe=1` wählt nach Genre, `?garderobe=umhang` (oder
  `glitzerjacke`, `leuchtstreifen`, `federboa`, `goldkette`, `schal`, `halstuch`) erzwingt ein Stück; Strophe z. B. Neonlicht t = 24 000,
  Refrain t = 48 000 (auf dem Schlag am hellsten). Neue Stücke an allen Körpern ansehen: die Helden haben tiefe Schultern, Chibis
  keinen Hals, Mäntel stehen weit ab. Von nah schräg von vorn ansehen – von weitem fällt nicht auf, wenn eine Kette stückweise in der Brust steckt.
- Line Dance (`lib/stage/linedance.ts`): nur bei Country u. ä., das hat keine Demo – `?demo=funkenflug&linedance=1&avatare=cowboy-joe`,
  44–58,5 s (kreuzen ≈ 44 500, klatschen ≈ 45 400, Hut ≈ 46 400, Drehung ≈ 46 800, von oben ≈ 52 000), mit Gesang
  `?demo=neonlicht&linedance=1`, 88–103,5 s. Wer Weg, Drehung oder Schritte ändert: danach `npm run taenze`.
- Paartanz (`lib/stage/paartanz.ts`): im Walzer – `?demo=funkenflug&takt=3&paartanz=1`, 44–54,9 s (rechts vorn ≈ 45 000,
  von oben ≈ 48 000, links ≈ 51 000), mit Gesang `?demo=neonlicht&takt=3&paartanz=1`, 88–99,6 s. Weiter auseinander, beide Hände vorn:
  `&avatare=atlas-prism,chibi-kai,chibi-pixel` (oder `dino-rex`). Wer Weg, Drehung oder Abstand ändert: danach `npm run taenze`. Im Tango:
  `?demo=funkenflug&tanzstil=tango&paartanz=1`, 44–58,5 s (Ausfallschritt ≈ 45 300 rechts und ≈ 52 800 links, hinter dem Lead ≈ 50 800),
  mit Gesang `?demo=neonlicht&tanzstil=tango&paartanz=1`, 88–103 s. Im Discofox `?demo=funkenflug&typ=schlager&paartanz=1`, 44–58,5 s
  (Drehung unter dem Arm ≈ 45 300–46 200 rechts und ≈ 52 600–53 500 links), mit Gesang `?demo=neonlicht&typ=schlager&paartanz=1`, 88–103 s
  (Drehung ≈ 89 400–90 400). Rock’n’Roll zu zweit: `?demo=funkenflug&paartanz=rocknroll`, 44–58,5 s (Kicks 44 000, 44 900, 51 270 und
  52 180, Drehung unter dem Arm ≈ 47 000–48 000 und ≈ 54 300–55 300), mit Chibis ohne Handfassung. Salsa und
  Bachata: `&paartanz=salsa` (Drehung ≈ 49 000–50 800 und ≈ 56 300–58 000) und `&paartanz=bachata` (≈ 45 400–47 000 und ≈ 52 700–54 300).
  Cha-Cha-Cha: `&paartanz=chacha` (Drehung ≈ 46 000–47 500 und ≈ 53 200–54 800, am besten bei 53 540). Ob die Beine bis zu den Füßen reichen, misst nur
  `tests/unit/paartango.test.ts` – im Bild fällt ein rutschender Fuß kaum auf.
- Nahaufnahmen von Chibis (`lib/stage/kopf.ts`): `?demo=neonlicht&avatare=chibi-pixel,chibi-fuchsi,chibi-kai` bei 14 000 (geduckt),
  24 000 und 41 500 (aufrecht), Kamera und LED-Wände; zum Vergleich eine normale Figur als erste (`atlas-prism`).
- Stimmungspegel (`lib/show/stimmung.ts`): Demos stehen immer auf `STIMMUNG_START` (nur der eigene Song im
  Gedächtnis), Wirkungen müssen dort genau 1 bzw. „wie bisher“ ergeben, sonst ändern sich alle Referenzbilder mit
  Publikum. Andere Pegel zum Ansehen mit `?stimmung=0.1` bzw. `=1`; das Abend-Gedächtnis hält nur 6 Songs (`KEEP`).
- Bühnengröße (`lib/stage/groesse.ts`) greift nur mit Reichweite (`info.reach`: Hörer auf Last.fm, sonst Fans auf
  Deezer) – Demos haben keine, zum Ansehen `?groesse=club|halle`; die Totale im Vorspann (Neonlicht t ≈ 1000) zeigt
  die ganze Menge. Chart-Aufsteiger (`info.reach.chartRank`, weltweite Deezer-Charts) heben nur den Club zur Halle –
  im Bild wie `?groesse=halle`.
- Geschichte im Publikum (`lib/show/fan-geschichte.ts`) hat keine Demo (nur der eigene Song im Gedächtnis) –
  `?fan=1…5` bzw. `?fan=zugabe`. Sein Schild liest man im Publikumsschnitt (Neonlicht t ≈ 43 000) nur auf mittleren
  Stufen (Stufe 1 steht weit hinten, Stufe 5 unter dem Bildrand); zum Finden kurz alle anderen Schilder im Shader
  ausblenden. Auf der Bühne ≈ 122–148 s (Winken ≈ 144–146 s). Namensschilder in `Html` hängen erst nach dem Rendern
  ein – bei angehaltener Szene ein Bild nachfordern (`OnMount` mit `invalidate` in `Avatar.tsx`), sonst bleiben sie
  unsichtbar.
- Gäste-Handys im Publikum (`lib/show/gaeste-lichter.ts`) gibt es nur live – zum Ansehen `?gaeste=Anna,Ben` bzw.
  `?gaeste=3` (Neonlicht t ≈ 1000 Totale, t ≈ 43 000 Publikumskamera). Neue Figuren im Publikum nicht vor die
  Publikumskamera (`PUBLIKUM_CAM`, Bühnenkante rechts) stellen: dort füllt eine Figur mit Licht das halbe Bild.
- Das Nachspiel (Applaus des Raums auf der Bühne, `lib/stage/nachspiel.ts`) braucht Mikrofon und eine Pause nach dem
  Song – zum Ansehen `?demo=funkenflug&t=100000&nachspiel=600` (Runde: Verbeugung) bzw. `nachspiel=zugabe:600`. Ab dem
  Songende rechnet der Director mit `durationMs − 1` (Schlusspose statt Tanzplätze); was nach dem Ende anders aussehen
  soll, über `Frame.after` bzw. eine Runde lösen, nicht über `t ≥ durationMs`.

## Licht, Dunst, LED-Wand

- **Tiefenschärfe** (`lib/stage/tiefenschaerfe.ts`, nur „hoch“): Neonlicht t = 20 000 (nah), Pulsar (`instrumental`) t = 129 000, Funkenflug t = 60 000
  (Schlagzeug-Solo), jeweils `&qualitaet=hoch`; `&schaerfe=0` zum Vergleich, `&schaerfe=1` auch in „mittel“. Marke `data-schaerfe` am Canvas. Vordergrund (Marke `vorn`):
  Hoshizora 17 000 (Rand) und 90 500 (über den Köpfen), Pulsar 15 500 (Handy) und 88 000 (Totale), Neonlicht 69 000 (Arme vor der Handkamera). Der Hintergrund
  wird nach der Tiefe unscharf: Durchsichtiges ohne `depthWrite` (Lichtkegel, Funken) verschwimmt mit dem, was dahinter liegt. Bildraten nur an einer Stelle
  vergleichen, an der die Marke die ganze Zeit gleich bleibt (weit: 45–56 s). Referenzbilder, die die ganze Crew zeigen sollen, mit `&schaerfe=0`.

- Helligkeit im Blackout: über dem Bild liegt ein HTML-Schleier (`blackoutRef`, Deckkraft = `lf.blackout`) – mehr
  Wandhelligkeit allein kommt dagegen nicht an (Beispiel Gegenlicht: `BACKLIGHT_VEIL` in `lib/stage/lights.ts`).
- Die Mitte des Schleiers ist nur zu 25 % deckend (radialer Verlauf): was wirklich schwarz sein soll, selbst abdecken
  (`NeonSuits` füllt seine Leinwand vor den Linien schwarz).
- Scheinwerferkegel (`Lights.tsx`) zielen auf die Bühne und reichen nicht bis über die vorderen Reihen – Licht im
  Publikumsstaub oder -nebel darum im Partikel-Shader selbst zeichnen (Bahnen von der Traverse aus, `Smoke.tsx`).
- Weiße, große Leucht-Sprites (Hof des Laser-Lichtflecks) überstrahlen im Nachglühen (Bloom) das ganze Bild – Blitze
  nur im kleinen Kern weiß machen, den Hof farbig lassen.
- Selbstleuchtende Teile (`meshBasicMaterial`, z. B. Stirnlampe des Roadies) erscheinen aus der fernen Drohnenkamera
  im Vorspann schwarz: der Szenennebel deckt sie zu – dort `fog={false}` setzen. Roadie und Sprechchor sieht man in
  der Instrumental-Demo (≈ 1–5 s), das Bühnenbild späterer Songs mit `?abend=steigerung`. Die Übergangs-Bilder
  (`uebergang-umbau`, `uebergang-zugabe`) zeigen spätere Songs im Intro – Änderungen am Aufbau
  (`lib/stage/einrichten.ts`) treffen sie.
- Punktwolken (`<points>`, z. B. Glitzer) haben ihre Größe in Metern: unter ~0,08 m sind die Punkte in der Totale kaum
  ein Pixel.
- Staub nach dem Refrain-Sprung (`chorusDustAt`, Bahnen, Funkenregen, Glut) gibt es nur nach einem Anlauf – keine Demo
  hat einen. Zum Ansehen in `Smoke.tsx` den Staub kurz erzwingen (Neonlicht: Höhepunkt bei 40 000 ms, Landung ≈ 40 490
  ms). Die Mitte der letzten Bahn (Regen, Glut) liegt in der Publikumskamera rechts außerhalb des Bilds: zum Prüfen
  dort `inRay` kurz weglassen. Zeitfenster gegen die Staubdauer prüfen (Test in `tests/unit/anlauf.test.ts`) – früher
  war der Staub beim Regen schon verweht.
- Licht nach Künstler und Album (`lib/stage/licht-stil.ts`) gilt auch in Demos:
  `?licht=pop|rock|elektronik|hiphop|seele| akustik`, `?aera=gluehlicht|neon`, `?muster=wechsel|haelften|mitte`
  (Neonlicht t ≈ 130 000 von vorn). Neue Genre-Regeln dort treffen die Demos und ihre Referenzbilder.
- Text auf der LED-Wand liest man im Refrain kaum: Leuchtschrift (`ChorusSign`) und Wandfoto liegen davor – Namen u.
  ä. lieber von den Lasern schreiben lassen (`LaserWriting`, Beispiel `gastLaserAt`).
- Stadion-Tafeln (`lib/stage/tafel.ts`) liegen in Neonlicht ≈ 1,9–3,9 s (Sprechchor) und ≈ 5,8–9,7 s (Titel) – neue
  Tafeln oder geänderte Zeiten dort treffen die frühen Referenzbilder. Themen ohne LED-Wand zeigen keine Tafel.
- Das Leitmotiv auf der LED-Wand (`lib/stage/leitmotiv.ts`) sieht man in Neonlicht am besten bei t ≈ 11 000 (Keim), 56
  000 (Refrain) und 150 000 (Outro, gefüllt) – in den Refrains liegen Tafel, Leuchtschrift und Laser-Herz davor. Die
  Wand wird am Ende stark gedämpft (`* 0.45`): neue helle Inhalte erst danach addieren, sonst bleiben sie grau. Die
  Handgeste der Crew dazu sieht man am besten in Hoshizora ≈ 55,6–57,5 s (Dreieck, frontal); in Neonlicht schneidet
  die Kamera dann oft ins Publikum. Sie liegt im dritten Takt der Strecke: in den ersten beiden jubelt die Crew
  (`reactionAt`, bis acht Schläge) und die Geste käme nie an. Das Gobo im Dunst zeigt am deutlichsten ein Vergleich
  `&leitmotiv=stern` gegen `&leitmotiv=kreis` (Funkenflug t ≈ 80 000, Kegel oben).
- Künstlerlogo (`lib/stage/logo.ts`) hat keine Demo – `?logo=1` (Bild) bzw. `?logo=block|kontur|schwung` (Schriftzug),
  Club, Neonlicht t ≈ 11 000 und 155 000. Werte, die im `useFrame` langsam nachlaufen (`+= … * 0.06`), bleiben in
  eingefrorenen Demos fast bei 0 stehen (zu wenige Bilder) – dort sofort setzen (`frozen`), sonst sucht man den Fehler
  in der Farbe.
- Bühneninhalte haben keine Demo: `?saison=weihnachten|silvester|karneval|sommerfestival` (Totale Neonlicht t ≈ 1000,
  Konfetti t ≈ 138 500), `?motive=1|fahne|tuch` (Banner und Fahne Neonlicht t ≈ 9000, Gurt Funkenflug t ≈ 47 000),
  `?ritual=1`, `?werbung=1…6`. Rechts hinten (x ≈ 4,5) stünde eine Fahne in der Totale genau vor dem Album-Banner.

## Abendbogen und Songende

- **Umbaupause** (`lib/stage/umbaupause.ts`): `?demo=neonlicht&t=60000&pause=<ms>` friert die Pause ein. Einstellungen je
  13 s ab 4000: 9000 weit (Lead trinkt), 23000 Gespräch, 36000 Lead, 49000 Menge, 62000 Seite; La-Ola ≈ 26000,
  ungeduldiges Klatschen ≈ 70000. Den Ablauf (Pause drücken, weiter) zeigt nur der Live-Betrieb: Playwright mit
  `page.route` auf `/api/now-playing` (`state: "playing"` → `"paused"`). Marke am Canvas: `data-umbau`.
- **Soundcheck im Leerlauf** (`lib/stage/soundcheck.ts`): `/?soundcheck=<ms>` (ohne `demo`, auch ohne Anmeldung) friert ihn
  ein. Runde 48 s: 9500 Mikrofon mit Pegel, 15800 Daumen hoch, 30500 Kiste kommt, 79500 Kiste wird abgeholt; Schlagzeuger
  je Fell 7 s (900 schlägt, 5000 dreht nach). Mit gefülltem Startbildschirm ansehen (`page.route` auf `/api/recent`).
- **Gemurmel** (`lib/live/gemurmel.ts`): nur live mit `crowdSound: true` in `ss_settings`; anhören unter Einstellungen →
  Publikumsgeräusche → „▶ Pause im Saal“. Messen: `AudioNode.prototype.connect` per `addInitScript` umhängen und einen
  `AnalyserNode` neben `destination` legen, Chromium mit `--autoplay-policy=no-user-gesture-required`.
- **Programm** (Playlist, Album, Konzert; `lib/playlists/programm.ts`): Demos kennen keins, zum Ansehen `?programm=1`
  (Song 2 von 5) oder `?programm=letzter`, am besten zusammen mit `pause=20000` (Setlist) oder am Songende (Übergang).
- **Abend in einer Musikrichtung** (`abendBuehne` in `lib/playlists/stil.ts`): `?programm=1&richtungen=techno` (auch `deutschrap`, `hiphop`,
  `deutschrock`, mit Komma mehrere) – Neonlicht steht damit in der Fabrikhalle, im Hinterhof oder in der Zeche.
- **Eröffnung des Abends** (`lib/stage/eroeffnung.ts`): `?demo=neonlicht&programm=erster&richtungen=techno` (auch `deutschrap`,
  `deutschrock`, `deutschrap,hiphop`) – t = 4600 (Name entsteht), 6000 (Einsatz), 8500 (steht), 11 500 (Songtitel). Ohne Vorspann:
  `demo=abendrot`, t = 1200 und 5000. Marke `data-abend` neben `data-theme`, Zeile „Eröffnung“ unter `?debug=1`.
- **Finale des Abends** (`lib/stage/abendfinale.ts`): `?demo=neonlicht&programm=letzter&richtungen=deutschrap` – t = 192 600 (Name entsteht),
  195 500 (steht), 198 300 (Verbeugung), 199 900 (Fenster aus, Stahl kalt); Techno erst ab 196 100 (Laser, 197 200 Rahmen). Nach dem Song:
  t = 199 999 mit `pause=20000`. Marke `data-abendfinale`, Zeile „Finale des Abends“ unter `?debug=1`.
- **Halbzeit des Konzerts** (`lib/stage/halbzeit.ts`): `?demo=neonlicht&programm=halbzeit&richtungen=deutschrap` (auch ohne `richtungen`) –
  t = 183 500 (Schriftzug entsteht), 184 800 (Knall), 190 200 (Balken voll, Songs kommen), 194 000 (Tafel ganz). `richtungen=techno`:
  ohne LED-Wand schreiben die Laser den Stand, die Leuchtröhren sind der Balken. Marke `data-halbzeit`, Zeile „Halbzeit“ unter `?debug=1`.
  Am oberen Rand der LED-Wand verdecken hängende Scheinwerfer die Stellen bei 27 % und 73 % der Breite – Schrift dort in die Mitte.
- **Gelernter Geschmack** (`lib/show/geschmack.ts`): Demos nur mit `?geschmack=synthwave:1,festival:-1,co2:1` (Bühnen,
  Handschriften, Effekte, Werte −1..1) – Neonlicht wechselt damit vom Festival zu Synthwave. Eine Handschrift wirkt nur, wo der
  Planer eine wählt (nicht im ersten Song). Unter `?debug=1` steht „Geschmack: …“ im Abschnitt „Bühne“.
- **Coverversion** (`lib/stage/original.ts`): `?original=Künstler|Jahr|Titel` (`|` als `%7C`) – Funkenflug t = 10 300 (Band verneigt sich
  bis 11 000), Neonlicht t = 16 000. Jahr bis 1979 warmes Licht, 1980–1992 Neon. Abendrot und Hoshizora haben keine LED-Wand. Marke am
  Canvas: `data-original`.
- **Vorgriff auf den nächsten Song** (`lib/stage/vorgriff.ts`): Demos nur mit `?vorgriff=1` – Neonlicht t = 192 500 (Farben von
  Abendrot), 199 000 (halb Danke-Licht), Funkenflug t = 94 500 (lila statt orange). Marke am Canvas: `data-vorgriff`.
- **Wandbild zum Songthema** (`lib/stage/songbild.ts`): Neonlicht t = 14 000 (Straße, Herz), 33 000 und 111 000 (Stadt), Funkenflug 10 000–26 000
  (Straße, Sonne, Auto). Refrain (näher, Strahlen, Leitmotiv davor): Neonlicht 53 500 (von der Seite) und 129 000 (Totale, letzter Refrain),
  Funkenflug 35 500; dazwischen je zwei Takte Muster und Schlagwort. Neues Motiv: Liste und Wörter in `songbild-worte.ts`, Maske in `songbild-malen.ts`, Himmel im
  Shader (Nummer = Platz in `himmelArten`), dann nah und in der Totale ansehen. Frei wählbar: `songbild=<ort>,<himmel>,<zeichen>` (Listen in `songbild-worte.ts`), `songbild=0` aus – so auch
  prüfen, ob eine Abweichung vom Wandbild kommt. Die Live-Bildschirme verdecken links und rechts je ein Fünftel, unter dem Horizont stehen
  Band und Tänzer: Wichtiges in die Mitte, oben. Unter `?debug=1` steht „Wandbild: …“. Nur Bühnen mit LED-Wand (Club, Festival, Stadion).
  Neue deckende Flächen auf der Wand brauchen `renderOrder={-1}`, sonst verschwinden Lichtkegel und Dunst dahinter.
- **Publikum reagiert auf das Wandbild** (`lib/stage/bild-publikum.ts`): Neonlicht mit `songbild=stadt,regen` (Schirme, Capes), `strand,sonne`
  (Bälle, Flamingos), `stadt,feuerwerk,ballons` (Wunderkerzen, Ballons), `huegel,sterne` (Handylichter). Menge von vorn t = 43 000, von der
  Bühne aus 47 000, von hinten 129 000; bei 63 000 sind die Zuschauergruppen dran, da bleiben Handys und Wunderkerzen unten. Marke am Canvas:
  `data-crowd-bild`. Schirme klappen in `Schirme.tsx` zu, wo sie der Kamera die Tänzer verdecken – neue Dinge über der Menge ebenso prüfen.
- **Crew reagiert auf das Wandbild** (`lib/stage/bild-crew.ts`): `songbild=stadt,regen` in Neonlicht t = 12 000–19 700 (nah) und 47 700–55 400
  (Publikum im Rücken), am besten in Funkenflug t = 8000–15 200 (alle drei von vorn: 9500 über dem Kopf, 11 300 drehen, 13 000 Schulter).
  Neonlicht `strand,sonne`: 12 900 (im Haar), ab 14 500 auf; `stadt,feuerwerk`: 33 300; `huegel,sterne`: 34 000. Marke `data-crew-bild`. Immer
  auch mit Chibis ansehen (`avatare=chibi-mika,chibi-fuchsi,mietz-katze`): ihr Schirm hat einen längeren Stiel, sonst steckt das Dach im Kopf.
  Drehungen der ganzen Figur (`g.rotation.y`) um die Hüfte ausgleichen: im Tanz steht sie oft neben ihrem Platz und schwenkte sonst weg.
- **Licht zum Wandbild** (`lib/stage/bild-licht.ts`): Neonlicht mit `songbild=stadt,gewitter`, Blitze t = 35 240 (nah; davor 35 100) und 63 900
  (aus der Menge); `strand,sonne` und `wald,feuer` 33 300; `stadt,feuerwerk` 33 200–33 900; `huegel,regenbogen` 24 000. Marke `data-bild-licht`.
  Von hinten im Refrain steht die Kamera auf der Bühne: dort sieht man den Schein nur auf der Menge.
  Am Himmel: dazu `buehne=festival|stadion|strand|synthwave`; Gewitter 63 900 und (über der Menge) 43 900, Feuerwerk 65 200 und 43 900.
  Am Tag (`tageszeit=tag`) fehlt das Feuerwerk dort mit Absicht.
  Lampen im Raum ohne echte Lampen: `tests/unit/raumlicht.test.ts` spielt eine Strecke durch die Bridge-Logik (`LampController`) und
  liefert Farbe und Helligkeit je Lampe – bei neuen Lampen-Effekten auch die Befehle je Lampe und Sekunde ansehen (Grenze 20, Ziel < 12).
- **Albumabend** (`lib/stage/albumabend.ts`): `?demo=neonlicht&t=194000&programm=album` (Song 3 von 5, Titel schon abgehakt),
  `programm=albumende` (letzter Song). Die Liste steht nur auf Bühnen mit LED-Wand, vor dem Abgang (danach Laser-Schrift).
- **Handschrift einer Playlist** (`lib/playlists/stil.ts`): `?programm=1&stil=<bühne>,<profil>,<motto>`, Teile dürfen leer
  bleiben (`stil=,,Omas 80.`). Motto groß nur beim ersten Song (`programm=erster`), sonst in der Zeile darunter und in der Pause.
- **Kein Bild steht zu lange** (`ohneStillstand`): Abendrot t ≈ 62 000–142 000 (Ausklang: Totale, Seite, über die Köpfe,
  halbnah im Wechsel), Neonlicht ab 144 000. Bei eingefrorener Zeit direkt nach einem Wechsel ist die Fahrt erst am Anfang.
- **Licht in ruhigen Teilen und stille Momente** (`lib/stage/ruhelicht.ts`, Marke `data-ruhelicht` am Canvas): Abendrot
  t = 94 000 (warm, Glühwürmchen), 120 000 (wandernde Lampe), 134 000 (kühl), 160 000 (Glut); Hoshizora 108 000 (Glut);
  Neonlicht 172 000. Bestimmter Moment mit `?stillermoment=glut|gluehwuermchen|lampe`. Mehrere Seiten gleichzeitig zu
  fotografieren täuscht: ohne geladene Tänzer sieht ein stehendes Bild aus, als wackelte es.
- Das Finale endet hart mit dem Song (danach rendert nichts mehr): Laser-Herz und Stern laufen in `COLLAPSE_BEATS`
  (3,5 Schläge), die Dank-Folge der Schilderträger in `SIGN_CHAIN_BEATS` (letzter Takt). Neue Gesten darin nicht als
  Bruchteil eines Bruchteils timen, ohne die echte Dauer in ms zu prüfen (Test „im Demo lange genug zu sehen“ in
  `tests/unit/pauses.test.ts`) – früher lief der Stern nur in den letzten ≈ 15 ms.
- Übergänge ohne Umbau (`lib/show/anschluss.ts`) gibt es nur zwischen zwei echten Songs – zum Ansehen die Einblendung
  mit `?uebergang=fliessend|runter|hoch|mix`, die Bühne mit `?anschluss=…&abend=steigerung` (Demos sind sonst Opener mit
  Vorspann); im Intro von Abendrot (t ≈ 1–8 s) klatscht die Menge bei „hoch“.
- Gesicht des Refrains (`lib/stage/refrain-gesicht.ts`) in Neonlicht: erster Refrain t ≈ 46 000, letzter ≈ 137 000
  (vor ≈ 136 s singt die Menge still mit, `singAlong`), Zugabe dazu `&abend=zugabe`, Ausklang ≈ 152 000 mit
  `&ausklang=verglimmen|spot|glut` – im Outro ist das Licht stark gedimmt, neue Fassungen brauchen eine eigene
  Helligkeit.
- Handschrift je Song (`lib/stage/handschrift.ts`) hat keine Demo (erster Song des Abends) – zum Ansehen
  `?handschrift=ruhig|dokumentarisch|wild` an die Demo-Adresse hängen; Referenzbilder ändern sich dadurch nicht.
- Winkel aus der Menge (`lib/dance/schnitt.ts`): „handy“ in Funkenflug mit `?handschrift=dokumentarisch` bei t = 40
  000, „rand“ bei 34 500. In einem ersten Standbild kann die Szene noch schwarz sein (`data-drawcalls` = 1) – länger
  warten.
- Die Zurückhaltung bei unsicherem Schlag (`lib/stage/zurueckhaltung.ts`) greift nur mit Mikrofon oder ohne bekanntes
  Tempo – Demos haben alle `bpmHint`; zum Ansehen im Director kurz eine feste Ruhe setzen.

## Wissen, Lyrics und Mitmachen

- Live-Wissen (`lib/show/live-wissen.ts`) hat keine Demo (die Setlist von Neonlicht hat keine Statistik) –
  `?live=finale|liebling|raritaet`; Mitsingen in Neonlicht ab 12,5 s (über die Köpfe bei ≈ 14,5 s), Rarität ≈ 5,8–9,7
  s.
- Widmungen (`lib/show/widmung.ts`) hat keine Demo (Neonlicht: 37× gehört) – `?widmung=song|kuenstler|top`; den
  Vornamen des Hörers nie in Songdaten, Server-Protokolle oder KI-Aufrufe geben (nur `useListenerName` im Browser).
- Mitsing-Ansicht für bekannte Songs (`lib/show/bekannt.ts`) hat keine Demo (Neonlicht: 37× gehört, Schwelle 50) –
  `?bekannt=liebling|oft` (Neonlicht t ≈ 112 000, Bridge).
- Rollen im Songtext (`lib/lyrics/rollen.ts`): Antwort der Menge in Funkenflug `&t=31000&lyrics=karaoke`, gemeinsame
  Zeile in Neonlicht `&t=139000&lyrics=duett`, Bridge-Zeile auf der LED-Wand t ≈ 112 500, letzte Zeile ≈ 141–145 s,
  Pause mit Notiz 106 000. Die Rufe zählen nur Wörter mit Text (`rufWords`), `line.words` kann auch leere enthalten.
- Regie-Notizen (`lib/show/regie-notiz.ts`) und Showmomente hat keine Demo –
  `?notiz=bridge:dunkel,letzter-refrain:konfetti, stelle@12000:co2` (ohne Leerzeichen; Neonlicht: Bridge t ≈ 112 000).
  Die Highlight-Zeitlinie steht nur im Rückblick (`ss_abend` mit `momente` füllen wie in `dashboard.spec.ts`); Demos
  schreiben nichts ins Protokoll.
- Show-Profile und Bildmodi (`lib/show/profil.ts`) stehen in Demos auf „Standard“ – zum Ansehen
  `?profil=club|festival| wohnzimmer|karaoke|hochzeit` bzw. `?bildmodus=lyrics|buehne|hintergrund` (Neonlicht t ≈ 20
  000 Strophe, 56 000 Refrain). Ein Profil, das „Standard“ verändert, ändert alle Referenzbilder – neue Regeln nur für
  die anderen Profile.
- Die Zugabe-Abstimmung (`lib/show/zugabe-abstimmung.ts`) startet nur live mit offener Fernbedienung – die Karte zum
  Ansehen mit `?abstimmung=1` (läuft) bzw. `?abstimmung=sieger` (Laser-Schrift steht dann dauerhaft, gut zu sehen in
  Neonlicht t ≈ 60 000 und Funkenflug t ≈ 20 000).
- Songwünsche der Gäste (`lib/live/wuensche.ts`) gibt es nur live – die Karte zum Ansehen mit `?wunsch=Anna` bzw.
  `?wunsch=laeuft:Anna` (steht dann dauerhaft).
- Kurzvideo (`lib/video/`): gibt es nur nach echter Wiedergabe, Demos merken sich nichts. Den ganzen Ablauf spielt
  `playwright/tests/kurzvideo.spec.ts` durch; `?videobilder=20` macht das Video kurz. Nur die Aufnahme ansehen: in einer
  Seite der eigenen Adresse einen Rahmen auf `/aufnahme` öffnen und nach `bereit` den `Auftrag` schicken (`vorlage` aus
  `planChoreography` und `planEffects` einer Demo), das Ergebnis mit `ffmpeg … tile=3x3` als Übersicht ansehen. Neues auf der
  Bühne, das Songtext anschreibt, muss über `zumAnschreiben` laufen. Ob zwei Aufnahmen gleich sind, an den rohen Bildern
  prüfen (`VideoFrame` überschreiben) – die fertigen Dateien unterscheiden sich immer, der Kodierer arbeitet nicht gleich.
- Gesprächsbühne (`lib/gespraech/`): `/?gespraech=podcast|hoerbuch&t=<ms>` (ohne `demo`, auch ohne Anmeldung) friert sie an
  dieser Stelle der Folge ein. Alle 75 s eine andere Kameraeinstellung, alle 9 s kann das Wort wechseln.
