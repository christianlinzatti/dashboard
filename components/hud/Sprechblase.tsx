import type { ReactNode } from "react";
import { schildFrei } from "@/lib/stage/schild";
import { glas } from "../ui/buehne";

/** Was der Sänger sagt: Blase oben links, unter Titel und Abzeichen */
export function Sprechblase({
  wer,
  sichtbar,
  laut,
  children,
  ...rest
}: {
  wer: string;
  sichtbar: boolean;
  /** kurzer Ruf: größer, sofort da */
  laut?: boolean;
  children: ReactNode;
} & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <div
      className={`${glas} pointer-events-none absolute left-[3vmin] top-[19vmin] max-w-[min(62vw,720px)] rounded-tl-sm px-[2vmin] py-[1vmin] transition-opacity ${laut ? "duration-(--dauer-kurz)" : "duration-(--dauer-lang)"}`}
      // Namensschilder weichen aus, solange die Blase zu sehen ist
      ref={sichtbar ? schildFrei : undefined}
      style={{ opacity: sichtbar ? 1 : 0 }}
      data-visible={sichtbar}
      aria-live="polite"
      {...rest}
    >
      <div className="text-b-fuss font-semibold uppercase tracking-[0.2em]" style={{ color: "var(--c-accent, #ff4fd8)" }}>
        {wer}
      </div>
      <div className={`mt-[0.3vmin] leading-snug ${laut ? "text-b-gross font-black" : "text-b-betont font-semibold"}`}>
        {children}
      </div>
    </div>
  );
}
