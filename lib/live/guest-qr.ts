import { createStore } from "zustand/vanilla";
import { STANDARD_STUFE, type GastStufe } from "@/lib/remote/stufen";

/** QR-Code für Gäste auf dem Bildschirm (Befehl von der Fernbedienung); blendet sich nach `until` aus */
export const GUEST_QR_MS = 120_000;

export const guestQr = createStore<{ until: number; stufe: GastStufe; set: (on: boolean, stufe?: GastStufe) => void }>()(
  (set) => ({
    until: 0,
    stufe: STANDARD_STUFE,
    set: (on, stufe = STANDARD_STUFE) => set({ until: on ? Date.now() + GUEST_QR_MS : 0, stufe }),
  }),
);
