import type { Uebergabe } from "./auswahl";
import type { EveningPhase } from "./evening";
import type { Ton } from "./ton";

/** Vorlagen für die Ansagen (lib/show/announce.ts): `{t}` = Songtitel, `{s}` = Stadt, `{p}` = Name der Playlist */
export type Lines = { mitStadt: string[]; ohne: string[] };
export type Anlass = EveningPhase | "lieblingssong";

export const LINES: Record<Anlass, Lines> = {
  auftakt: {
    mitStadt: [
      "Servus {s}! Schön, dass ihr da seid – los geht's mit „{t}“!",
      "Guten Abend, {s}! Seid ihr bereit? Das hier ist „{t}“!",
      "{s}, was für ein Anblick! Wir fangen an mit „{t}“!",
    ],
    ohne: ["Servus! Schön, dass ihr da seid – los geht's mit „{t}“!", "Guten Abend! Seid ihr bereit? Das hier ist „{t}“!"],
  },
  steigerung: {
    mitStadt: ["Weiter geht's, {s} – „{t}“!", "{s}, ich will eure Hände sehen! „{t}“!", "Den nächsten kennt ihr, {s}: „{t}“!"],
    ohne: ["Weiter geht's – „{t}“!", "Ich will eure Hände sehen! „{t}“!", "Den nächsten kennt ihr: „{t}“!", "Hier kommt „{t}“!"],
  },
  hoehepunkt: {
    mitStadt: ["Jetzt wird's laut, {s}! „{t}“!", "{s}, alle springen – „{t}“!"],
    ohne: ["Jetzt wird's laut! „{t}“!", "Alle springen – „{t}“!", "Lauter! „{t}“!"],
  },
  durchatmen: {
    mitStadt: ["Wir machen's mal ein bisschen ruhiger, {s} … „{t}“.", "Handys raus, Lichter an, {s} – „{t}“."],
    ohne: ["Wir machen's mal ein bisschen ruhiger … „{t}“.", "Handys raus, Lichter an – „{t}“."],
  },
  zugabe: {
    mitStadt: ["Ihr wollt noch einen? Bitte schön, {s} – „{t}“!", "Zugabe! Danke, {s} – „{t}“!"],
    ohne: ["Ihr wollt noch einen? Bitte schön – „{t}“!", "Zugabe! Danke euch – „{t}“!"],
  },
  lieblingssong: {
    mitStadt: ["Den hier liebt ihr, {s}, oder? „{t}“!", "{s}, singt mit – „{t}“!"],
    ohne: ["Den hier liebt ihr, oder? „{t}“!", "Singt mit – „{t}“!"],
  },
};

/** Der Rapper fordert die Menge, die Deutschrock-Band singt mit ihr, der DJ braucht nur ein paar Worte */
export const TON_LINES: Record<Ton, Record<Anlass, Lines>> = {
  rap: {
    auftakt: {
      mitStadt: [
        "{s}, was geht ab? Macht mal Lärm! Das hier ist „{t}“!",
        "Yo {s}! Wo sind die Hände? Erster Track: „{t}“!",
        "{s}, heute Abend gehört uns die Bude. „{t}“!",
      ],
      ohne: [
        "Was geht ab? Macht mal Lärm! Das hier ist „{t}“!",
        "Yo! Wo sind die Hände? Erster Track: „{t}“!",
        "Heute Abend gehört uns die Bude. „{t}“!",
      ],
    },
    steigerung: {
      mitStadt: [
        "DJ, mach an! {s}, das ist „{t}“!",
        "{s}, Hände hoch und im Takt nicken – „{t}“!",
        "Wer von euch kann den Text, {s}? „{t}“!",
      ],
      ohne: [
        "DJ, mach an! Das ist „{t}“!",
        "Hände hoch und im Takt nicken – „{t}“!",
        "Wer von euch kann den Text? „{t}“!",
        "Nächster Track, gleiche Energie: „{t}“!",
      ],
    },
    hoehepunkt: {
      mitStadt: ["{s}, jetzt bleibt keiner mehr stehen! „{t}“!", "Macht Platz in der Mitte, {s}! „{t}“!"],
      ohne: [
        "Jetzt bleibt keiner mehr stehen! „{t}“!",
        "Macht Platz in der Mitte! „{t}“!",
        "Ich will den Boden wackeln sehen! „{t}“!",
      ],
    },
    durchatmen: {
      mitStadt: ["Kurz runterkommen, {s}. Hört mal zu … „{t}“.", "{s}, der hier kommt von ganz innen … „{t}“."],
      ohne: ["Kurz runterkommen. Hört mal zu … „{t}“.", "Der hier kommt von ganz innen … „{t}“."],
    },
    zugabe: {
      mitStadt: ["{s}, ihr habt wohl noch nicht genug? Einer noch: „{t}“!", "Zugabe für {s}! DJ, noch einen – „{t}“!"],
      ohne: ["Ihr habt wohl noch nicht genug? Einer noch: „{t}“!", "Zugabe! DJ, noch einen – „{t}“!"],
    },
    lieblingssong: {
      mitStadt: ["Den könnt ihr Wort für Wort, {s}! „{t}“!", "{s}, ich fang an, ihr macht weiter: „{t}“!"],
      ohne: ["Den könnt ihr Wort für Wort! „{t}“!", "Ich fang an, ihr macht weiter: „{t}“!"],
    },
  },
  deutschrock: {
    auftakt: {
      mitStadt: [
        "Moin {s}! Kehlen geölt? Dann los: „{t}“!",
        "{s}, heute singen wir, bis die Stimme weg ist! „{t}“!",
        "Schön, wieder bei euch zu sein, {s}! Wir legen los mit „{t}“!",
      ],
      ohne: [
        "Moin! Kehlen geölt? Dann los: „{t}“!",
        "Heute singen wir, bis die Stimme weg ist! „{t}“!",
        "Schön, wieder bei euch zu sein! Wir legen los mit „{t}“!",
      ],
    },
    steigerung: {
      mitStadt: ["Fäuste hoch, {s} – und jetzt alle: „{t}“!", "{s}, den singen wir zusammen: „{t}“!", "Gitarren an, {s}! „{t}“!"],
      ohne: [
        "Fäuste hoch – und jetzt alle: „{t}“!",
        "Den singen wir zusammen: „{t}“!",
        "Gitarren an! „{t}“!",
        "Ein Lied für die, die immer da sind: „{t}“!",
      ],
    },
    hoehepunkt: {
      mitStadt: ["{s}, ich will euch bis auf die Straße hören! „{t}“!", "Passt aufeinander auf, {s} – jetzt wird's wild! „{t}“!"],
      ohne: ["Ich will euch bis auf die Straße hören! „{t}“!", "Passt aufeinander auf – jetzt wird's wild! „{t}“!"],
    },
    durchatmen: {
      mitStadt: [
        "Der ist für alle, die heute nicht dabei sein können, {s} … „{t}“.",
        "{s}, nehmt den in den Arm, der neben euch steht … „{t}“.",
      ],
      ohne: [
        "Der ist für alle, die heute nicht dabei sein können … „{t}“.",
        "Nehmt den in den Arm, der neben euch steht … „{t}“.",
      ],
    },
    zugabe: {
      mitStadt: ["Habt ihr noch Stimme, {s}? Dann einer für den Heimweg: „{t}“!", "Danke, {s}! Einer geht noch: „{t}“!"],
      ohne: ["Habt ihr noch Stimme? Dann einer für den Heimweg: „{t}“!", "Danke euch! Einer geht noch: „{t}“!"],
    },
    lieblingssong: {
      mitStadt: ["{s}, hier braucht ihr mich gar nicht: „{t}“!", "Aus voller Kehle, {s}! „{t}“!"],
      ohne: ["Hier braucht ihr mich gar nicht: „{t}“!", "Aus voller Kehle! „{t}“!"],
    },
  },
  techno: {
    auftakt: {
      mitStadt: ["{s}. Licht aus, Bass an. „{t}“.", "Guten Abend, {s}. Wir bleiben heute länger. „{t}“."],
      ohne: ["Licht aus, Bass an. „{t}“.", "Guten Abend. Wir bleiben heute länger. „{t}“."],
    },
    steigerung: {
      mitStadt: ["Weiter, {s}. „{t}“.", "{s}. Nicht reden, tanzen. „{t}“."],
      ohne: ["Weiter. „{t}“.", "Nicht reden, tanzen. „{t}“.", "Bleibt drin. „{t}“."],
    },
    hoehepunkt: {
      mitStadt: ["Jetzt gibt's kein Zurück, {s}. „{t}“.", "{s}. Ganz nach vorn. „{t}“."],
      ohne: ["Jetzt gibt's kein Zurück. „{t}“.", "Alle nach vorn. „{t}“."],
    },
    durchatmen: {
      mitStadt: ["Kurz Luft holen, {s}. „{t}“.", "Augen zu, {s}. „{t}“."],
      ohne: ["Kurz Luft holen. „{t}“.", "Augen zu. „{t}“."],
    },
    zugabe: {
      mitStadt: ["Einen noch, {s}. Dann wird's hell. „{t}“.", "Das Licht bleibt aus, {s}. „{t}“."],
      ohne: ["Einen noch. Dann wird's hell. „{t}“.", "Das Licht bleibt aus. „{t}“."],
    },
    lieblingssong: {
      mitStadt: ["Den kennt ihr am ersten Schlag, {s}. „{t}“."],
      ohne: ["Den kennt ihr am ersten Schlag. „{t}“."],
    },
  },
};

/** Playlist, Album oder Konzert: der erste Song eröffnet sie, der letzte ist wirklich der letzte. */
export const PROGRAMM: Record<"erster" | "letzter", Lines> = {
  erster: {
    mitStadt: [
      "Guten Abend, {s}! Heute spielen wir „{p}“ – los geht's mit „{t}“!",
      "Servus {s}! „{p}“, von Anfang bis Ende. Hier kommt „{t}“!",
    ],
    ohne: [
      "Guten Abend! Heute spielen wir „{p}“ – los geht's mit „{t}“!",
      "Servus! „{p}“, von Anfang bis Ende. Hier kommt „{t}“!",
    ],
  },
  letzter: {
    mitStadt: ["{s}, das ist unser letzter Song – gebt noch einmal alles! „{t}“!", "Einer geht noch, {s}! Zum Schluss: „{t}“!"],
    ohne: ["Das ist unser letzter Song – gebt noch einmal alles! „{t}“!", "Einer geht noch! Zum Schluss: „{t}“!"],
  },
};

/** Der erste Song nach einem Richtungswechsel (lib/show/dj-set.ts), nach der Art seines Anfangs; im Mix wechselt nichts */
export const WECHSEL_LINES: Partial<Record<Uebergabe, string[]>> = {
  drop: ["Genug geredet – jetzt wird getanzt! „{t}“!", "Bass rein, Licht aus: „{t}“!", "Ab jetzt nur noch geradeaus: „{t}“!"],
  cut: ["Beat runter, Mikro an: „{t}“!", "Jetzt gibt's was auf die Ohren – „{t}“!", "Köpfe hoch, jetzt wird gerappt: „{t}“!"],
  anzaehler: ["Stecker rein, Verstärker auf elf: „{t}“!", "Jetzt gibt's Gitarren! „{t}“!", "Ab hier wird mitgesungen: „{t}“!"],
};
