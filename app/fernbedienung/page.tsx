import type { Metadata } from "next";
import { RemotePage } from "@/components/remote/RemotePage";

export const metadata: Metadata = {
  title: "Fernbedienung · Sonic Stage",
  // eigenes Manifest: installiert startet die App direkt als Fernbedienung (Hochformat, Gäste-Link bleibt im Speicher)
  manifest: "/fernbedienung.webmanifest",
  appleWebApp: { capable: true, title: "Fernbedienung", statusBarStyle: "black-translucent" },
};

export default function Page() {
  return <RemotePage />;
}
