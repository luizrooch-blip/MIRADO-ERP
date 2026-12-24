import { createHash } from "node:crypto";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/surface";
import { Aviso } from "@/lib/aviso";
import { ip, limitar } from "@/lib/servidor/limite";
import { pessoa } from "@/lib/servidor/sessao";
import { semRestricao } from "@/lib/servidor/supabase";
import { Aceitar } from "./aceitar";

export const metadata: Metadata = { title: "Convite", referrer: "no-referrer", robots: { index: false } };

async function Convite({ params }: { params: PageProps<"/convite/[codigo]">["params"] }) {
  const { codigo } = await params, p = await pessoa();
  const cheio = await limitar(`convite-ip:${await ip()}`, 30, 300).then(() => false, (e) => { if (e instanceof Aviso) return true; throw e; });
  if (cheio) return <Notice title="Muitas tentativas seguidas">Espere uns minutos e abra o convite de novo.</Notice>;
  const { data } = await semRestricao().from("invitations").select("email,w:workspaces(name)").eq("token_hash", createHash("sha256").update(codigo).digest("hex")).is("accepted_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
  const c = data as unknown as { email: string; w: { name: string } } | null;
  if (!c) return <Notice title="Este convite não vale mais" action={<ButtonLink href="/">Ir para o início</ButtonLink>}>Ele venceu ou já foi usado. Peça outro a quem convidou você.</Notice>;
  const volta = `?voltar=${encodeURIComponent(`/convite/${codigo}`)}`;
  return (
    <>
      <h1 className="wide text-xl font-semibold">Entre em {c.w.name}</h1>
      <p className="mt-1 mb-6 text-text-muted">O convite foi enviado para {c.email}.</p>
      {!p ? <div className="flex flex-wrap gap-3"><ButtonLink href={`/criar-conta${volta}`} variant="primary" size="lg">Criar conta</ButtonLink><ButtonLink href={`/entrar${volta}`} size="lg">Já tenho conta</ButtonLink></div> : p.email.toLowerCase() === c.email ? <Aceitar codigo={codigo} /> : <Notice title="Este convite é para outro e-mail" action={<Aceitar sair />}>Você entrou como {p.email}.</Notice>}
    </>
  );
}
export default function Page({ params }: PageProps<"/convite/[codigo]">) { return <Suspense fallback={<Skeleton className="h-32" />}><Convite params={params} /></Suspense>; }
