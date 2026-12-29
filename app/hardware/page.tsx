import type { Metadata } from "next";
import { HardwareTest } from "@/components/hardware/HardwareTest";

export const metadata: Metadata = { title: "Hardware-Test – Sonic Stage" };

export default function Page() {
  return <HardwareTest />;
}
