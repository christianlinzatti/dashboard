import { useEffect } from "react";
import { create } from "zustand";

const NAME_KEY = "ss_gast_name";
const store = create<{ name: string }>(() => ({ name: "" }));

/**
 * Name des Gasts (freiwillig, bleibt auf dem Handy gemerkt): steht auf dem Schild seiner Figur und an seinen
 * Songwünschen – beide Eingabefelder zeigen denselben Namen.
 */
export function useGastName(): [string, (v: string) => void] {
  const name = store((s) => s.name);
  // erst nach dem Rendern lesen (kein localStorage auf dem Server)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const alt = localStorage.getItem(NAME_KEY);
        if (alt) store.setState({ name: alt });
      } catch {
        /* privater Modus */
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const set = (v: string) => {
    store.setState({ name: v });
    try {
      localStorage.setItem(NAME_KEY, v);
    } catch {
      /* privater Modus */
    }
  };
  return [name, set];
}
