import type { Metadata } from "next";
import { Equipe } from "@/components/telas/equipe";
import { equipe } from "@/lib/data";

export const metadata: Metadata = { title: "Equipe" };
export default async function Page() {
  return <Equipe {...await equipe()} />;
}
