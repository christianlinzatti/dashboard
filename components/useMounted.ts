"use client";

import { useSyncExternalStore } from "react";

const nichts = () => () => undefined;

/** false auf dem Server und beim ersten Rendern im Browser, danach true */
export const useMounted = () =>
  useSyncExternalStore(
    nichts,
    () => true,
    () => false,
  );
