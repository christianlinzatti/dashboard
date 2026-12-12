import type { Metadata } from "next";
import { PlaylistsPage } from "@/components/playlists/PlaylistsPage";

export const metadata: Metadata = { title: "Playlists – Sonic Stage" };

export default function Page() {
  return <PlaylistsPage />;
}
