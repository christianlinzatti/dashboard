/**
 * Was ein Gäste-Link erlaubt – der Gastgeber wählt die Stufe beim Erzeugen, sie steckt versiegelt im Link
 * (lib/remote/access.ts). Jede Stufe darf alles der vorigen. Welche Befehle dazugehören: lib/remote/permissions.ts.
 */
export const gastStufen = ["mitfeiern", "wuenschen", "mitsteuern"] as const;
export type GastStufe = (typeof gastStufen)[number];

/** ohne Auswahl (z. B. ein Bildschirm mit älterem Programmstand) */
export const STANDARD_STUFE: GastStufe = "wuenschen";

export const isGastStufe = (s: unknown): s is GastStufe => gastStufen.includes(s as GastStufe);

export const STUFEN: Record<GastStufe, { label: string; darf: string; gast: string; frage: string; qr: string }> = {
  mitfeiern: {
    label: "Mitfeiern",
    darf: "Handylicht im Publikum, jubeln und über die Zugabe abstimmen. Musik und Show bleiben bei dir.",
    gast: "Du feierst mit: Handylicht, Jubeln und die Abstimmung über die Zugabe.",
    frage: "Mitfeiern?",
    qr: "Mit dem Handy scannen – Handylicht im Publikum, jubeln, über die Zugabe abstimmen.",
  },
  wuenschen: {
    label: "Songs wünschen",
    darf: "Wie „Mitfeiern“, dazu Songs suchen und wünschen – sie kommen hinten in die Warteschlange (höchstens drei je Handy in zehn Minuten).",
    gast: "Du kannst mitfeiern und dir Songs wünschen – ✓ heißt: der Song hängt an der Warteschlange.",
    frage: "Song wünschen?",
    qr: "Mit dem Handy scannen – Songs wünschen, jubeln, über die Zugabe abstimmen.",
  },
  mitsteuern: {
    label: "Show mitsteuern",
    darf: "Wie „Songs wünschen“, dazu Wiedergabe, Lautstärke, Playlists, Effekte, Foto und Zugabe – nicht Bühne, Licht oder Bildschirm.",
    gast: "Du steuerst Musik, Lautstärke und Effekte über den Bildschirm – ✓ heißt: er hat es ausgeführt.",
    frage: "Musik mitsteuern?",
    qr: "Mit dem Handy scannen – Lautstärke, Songs und Effekte.",
  },
};
