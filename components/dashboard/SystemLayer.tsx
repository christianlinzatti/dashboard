"use client";

import type { QuietHours } from "@/lib/live/quiet-hours";
import type { SpotifyStatus } from "../spotify/useSpotifySync";
import { ConcertNotifier } from "../concerts/ConcertNotifier";
import { ConnectionWatch } from "../live/ConnectionWatch";
import { GuestQrOverlay } from "../live/GuestQrOverlay";
import { QuietHoursOverlay } from "../live/QuietHours";
import { DebugPanel } from "../debug/DebugPanel";
import { Feature } from "./Feature";

/** System-Container: Verbindungshinweise, Gäste-QR, Ruhezeit und Debug-Panel – unabhängig vom Song */
export function SystemLayer({
  live,
  spotify,
  quietHours,
  debug,
}: {
  live: boolean;
  spotify: SpotifyStatus;
  quietHours?: QuietHours;
  debug: boolean;
}) {
  return (
    <>
      <Feature name="verbindung">
        <ConnectionWatch live={live} spotify={spotify} />
      </Feature>
      {live && (
        <Feature name="gaeste-qr">
          <GuestQrOverlay />
        </Feature>
      )}
      {live && (
        <Feature name="konzert-benachrichtigung">
          <ConcertNotifier />
        </Feature>
      )}
      <Feature name="ruhezeit">
        <QuietHoursOverlay enabled={live} forced={quietHours} />
      </Feature>
      {debug && (
        <Feature name="debug">
          <DebugPanel />
        </Feature>
      )}
    </>
  );
}
