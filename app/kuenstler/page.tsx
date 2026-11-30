import type { Metadata } from "next";
import { ArtistProfilePage } from "@/components/artist/ArtistProfilePage";

export const metadata: Metadata = { title: "Künstler – Sonic Stage" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.slice(0, 120);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const id = one(q.id);
  return <ArtistProfilePage name={one(q.name) ?? ""} id={id && /^[A-Za-z0-9]{10,40}$/.test(id) ? id : undefined} />;
}
