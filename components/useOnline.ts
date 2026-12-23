"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** navigator.onLine als Zustand (reagiert auf online/offline) */
export const useOnline = () =>
  useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

/** Ruft `tun` auf, sobald das Netz wieder da ist */
export function useNachOnline(tun?: () => void) {
  const ref = useRef(tun);
  useEffect(() => {
    ref.current = tun;
  });
  useEffect(() => {
    const los = () => ref.current?.();
    window.addEventListener("online", los);
    return () => window.removeEventListener("online", los);
  }, []);
}
