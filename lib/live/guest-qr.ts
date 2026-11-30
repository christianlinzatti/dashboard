import { createStore } from "zustand/vanilla";

/** QR-Code für Gäste auf dem Bildschirm (Befehl von der Fernbedienung); blendet sich nach `until` aus */
export const GUEST_QR_MS = 120_000;

export const guestQr = createStore<{ until: number; set: (on: boolean) => void }>()((set) => ({
  until: 0,
  set: (on) => set({ until: on ? Date.now() + GUEST_QR_MS : 0 }),
}));
