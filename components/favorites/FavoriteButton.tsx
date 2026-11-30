"use client";

import { useFavorites } from "@/lib/favorites-store";

/** Stern zum Merken/Entfernen (Künstler, Genre oder Konzert) – sofort sichtbar, gespeichert im Konto */
export function FavoriteButton({
  active,
  onToggle,
  label,
  size = "md",
  testId,
}: {
  active: boolean;
  onToggle: () => void;
  label: string;
  size?: "sm" | "md";
  testId?: string;
}) {
  const busy = useFavorites((s) => s.status === "laedt");
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      aria-pressed={active}
      aria-label={active ? `${label} aus den Favoriten entfernen` : `${label} merken`}
      title={active ? "Gemerkt – zum Entfernen tippen" : "Merken"}
      className={`shrink-0 rounded-full font-semibold transition-colors ${
        size === "sm" ? "min-h-10 min-w-10 px-2 text-lg" : "min-h-12 px-4 text-lg"
      } ${active ? "bg-amber-300 text-black" : "bg-white/10 text-white"}`}
      data-testid={testId}
    >
      {active ? "★" : "☆"}
      {size === "md" && <span className="ml-2">{active ? "Gemerkt" : "Merken"}</span>}
    </button>
  );
}
