import type { Metadata } from "next";
import { ConcertCalendar } from "@/components/concerts/ConcertCalendar";

export const metadata: Metadata = { title: "Konzerte – Sonic Stage" };

export default function Page() {
  return <ConcertCalendar />;
}
