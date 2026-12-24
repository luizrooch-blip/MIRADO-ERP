import type { Metadata } from "next";
import { Configuracoes } from "@/components/telas/configuracoes";
import { conta } from "@/lib/data";

export const metadata: Metadata = { title: "Configurações" };
export default async function Page() {
  return <Configuracoes conta={await conta()} />;
}
