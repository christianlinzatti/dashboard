"use client";

import { useEffect, useRef } from "react";
import type { Group } from "three";
import type { NeonShape } from "@/lib/stage/neon-props";
import { neonProps } from "./neon-figures";

/**
 * Meldet die Neon-Umrisse eines Instruments für den Leuchtanzug-Moment an (`NeonSuits` zeichnet sie). Die leere Gruppe
 * liegt im Raum des Instruments und folgt ihm (Podest, Hand des Gitarristen, Ständer); unsichtbare Instrumente
 * erscheinen nicht.
 */
export function NeonOutline({ owner, shapes }: { owner: string; shapes: readonly NeonShape[] }) {
  const ref = useRef<Group>(null);
  useEffect(() => {
    const obj = ref.current;
    if (!obj) return;
    const entry = { owner, obj, shapes };
    neonProps.add(entry);
    return () => void neonProps.delete(entry);
  }, [owner, shapes]);
  return <group ref={ref} />;
}
