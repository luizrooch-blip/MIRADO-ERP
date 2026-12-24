import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConversaAberta } from "@/components/conversa/aberta";
import { conversa } from "@/lib/data";

export const metadata: Metadata = { title: "Conversa" };
export default async function Page({ params }: PageProps<"/conversas/[id]">) {
  const c = await conversa((await params).id);
  if (!c) notFound();
  return <ConversaAberta key={c.id} conversa={c} />;
}
