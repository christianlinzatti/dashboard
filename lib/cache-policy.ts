/**
 * Alle Cache-Haltedauern an einem Ort (Sekunden bzw. Millisekunden).
 * Ausgelegt auf den kostenlosen Upstash-Tarif (256 MB, 500 000 Befehle/Monat):
 * große Einträge werden komprimiert, der Dashboard-Stand wird sparsam gemeldet.
 */
const DAY = 24 * 3600;

export const CACHE_TTL = {
  /** Lyrics ändern sich praktisch nie; neue Provider erzeugen ohnehin einen neuen Schlüssel */
  lyricsFound: 180 * DAY,
  /** „Keine Lyrics“ – später können Provider sie nachliefern */
  lyricsMissing: 3 * DAY,
  /** Wikipedia-Texte und Fotos ändern sich langsam */
  infoFound: 30 * DAY,
  infoMissing: 3 * DAY,
  /** eine Quelle ausgefallen (z. B. Wikipedia drosselt Rechenzentrums-IPs): bald neu versuchen */
  infoPartial: 2 * 3600,
  /** Konzerttermine: neue Termine/Ausverkauft-Status ändern sich laufend */
  concerts: 12 * 3600,
  /** Teilergebnis (eine Konzert-Quelle ausgefallen/gesperrt): bald neu versuchen, aber nicht bei jedem Song */
  concertsPartial: 30 * 60,
  /** letzte Setlist einer Tour */
  setlist: 3 * DAY,
  /** Künstlerprofil (populäre Songs, Releases): neue Releases sollen am selben Tag auftauchen */
  artistProfile: 6 * 3600,
  /** Setlist-Historie eines Künstlers */
  setlistHistory: DAY,
  /** Tempo-Startwert (Deezer): gefunden / unbekannt */
  tempoFound: 180 * DAY,
  tempoMissing: 30 * DAY,
  /** Mitwirkende einer Aufnahme (MusicBrainz): gefunden / keine eingetragen – Freiwillige tragen sie nach */
  creditsFound: 180 * DAY,
  creditsMissing: 30 * DAY,
  /** Verwandte Künstler (Deezer) zum Song: gefunden / Song bzw. Künstler unbekannt */
  discoverRelated: 30 * DAY,
  discoverMissing: 3 * DAY,
  /** Playlists von Deezer (beliebt, Suche, Songs) – Redaktionslisten wechseln wöchentlich */
  playlistsDeezer: 6 * 3600,
  /** Songs einer Spotify-Playlist oder eines Albums für das Programm auf der Bühne (je Song nachgesehen) */
  programmListe: 10 * 60,
  /** zuletzt gestartetes Programm aus einzelnen Songs (Konzert, Deezer-Playlist) – so lange kann ein Abend dauern */
  programmLaufend: 12 * 3600,
  /** gemessener Klang der Songs einer Playlist („als Konzert“), unbekannte werden danach neu gefragt */
  playlistKlang: 30 * DAY,
  /** gelernter Geschmack des Kontos (lib/show/geschmack.ts), bei jedem Song verlängert */
  geschmack: 400 * DAY,
  /** Genres/Stimmung (TheAudioDB, Last.fm) und KI-Regieanweisung je Song */
  showTags: 30 * DAY,
  /** Genres und Bilder eines Künstlers (Spotify, sonst Last.fm/TheAudioDB) – ändern sich selten */
  artistMeta: 7 * DAY,
  /** nichts gefunden: früher neu versuchen */
  artistMetaMissing: DAY,
  showTagsPartial: 3600,
  showBrief: 30 * DAY,
  /** KI hat abgelehnt: nicht bei jedem Abspielen neu fragen */
  showBriefMissing: 3 * DAY,
  /** KI hat Unbrauchbares geliefert (kaputtes JSON): ein neuer Versuch klappt oft – beim nächsten Abspielen am selben Abend */
  showBriefInvalid: 3600,
  /** Koordinaten von Konzertorten (Nominatim): Städte bewegen sich nicht */
  geoFound: 365 * DAY,
  geoMissing: 30 * DAY,
  /** Hörstand für Alexa – persönliche Daten, bewusst kurz */
  snapshot: 2 * 3600,
  /** nicht abgeholte Befehle verfallen */
  commands: 5 * 60,
  /** Song-Kontext aus dem Debug-Panel (zum Ansehen auf einem anderen Gerät) – nur kurz aufheben */
  debugContext: 3600,
  /** Song-Gedächtnis (gemessene Drops und Tempo je Song, pro Konto): lange, wird bei jedem Hören verlängert */
  songMemory: 365 * DAY,
  /** Regie-Notizen je Song und Konto: gut ein Jahr, bei jeder Änderung verlängert */
  regieNotizen: 400 * DAY,
} as const;

/** Wie oft das Dashboard seinen Stand meldet (Songwechsel, Abschnitt, Pause zusätzlich sofort). */
export const REPORT_INTERVAL_MS = { playing: 15_000, idle: 60_000 } as const;

/** Ab welchem Alter Alexa den Stand als „Dashboard nicht aktiv“ wertet (> längstes Meldeintervall). */
export const SNAPSHOT_STALE_MS = 90_000;
