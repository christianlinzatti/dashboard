"use client";

import { useFavorites } from "@/lib/favorites-store";
import { knopf } from "../ui/stil";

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
      className={`${knopf(active ? "favorit" : "neben", size === "sm" ? "rund" : "m")} shrink-0`}
      data-testid={testId}
    >
      {active ? "★" : "☆"}
      {size === "md" && <span className="ml-2">{active ? "Gemerkt" : "Merken"}</span>}
    </button>
  );
}
