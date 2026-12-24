import type { Metadata } from "next";
import { Prompts } from "@/components/telas/prompts";
import { podeEditar, prompts } from "@/lib/data";

export const metadata: Metadata = { title: "Prompts" };
export default async function Page() {
  const [lista, edita] = await Promise.all([prompts(), podeEditar()]);
  return <Prompts lista={lista} edita={edita} />;
}
