import type { Metadata } from "next";
import { Modelos } from "@/components/telas/modelos";
import { modelos, podeEditar } from "@/lib/data";

export const metadata: Metadata = { title: "Modelos" };
export default async function Page() {
  const [lista, edita] = await Promise.all([modelos(), podeEditar()]);
  return <Modelos lista={lista} edita={edita} />;
}
