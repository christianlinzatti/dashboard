/**
 * Weihnachtslieder erkennt man am Genre oder am Titel – die Quellen führen „Last Christmas“ nur als Pop. „Santa“ allein reicht nicht:
 * „Santa Maria“, „Santana“ und „Santa Monica“ haben mit Weihnachten nichts zu tun.
 */
const WEIHNACHTEN =
  /christmas|x-?mas|weihnacht|jingle bell|sleigh|\bsanta('s|’s)?\b(?! (maria|fe|monica|cruz|ana|barbara|luc[ií]a|teresa|rosa|clara|catalina)\b)|nikolaus|christkind|rudolph|silent night|stille nacht|navidad|let it snow|winter wonderland|tannenbaum|leise rieselt|kinderlein|kling,? glöckchen/i;

export const istWeihnachtslied = ({ title, genres }: { title: string; genres: readonly string[] }) =>
  [title, ...genres].some((x) => WEIHNACHTEN.test(x));
