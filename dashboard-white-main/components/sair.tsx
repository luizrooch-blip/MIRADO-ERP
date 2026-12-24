"use client";
import { LogOut } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { sair } from "@/lib/acesso";
import { irDoZero, tentar } from "@/lib/usar-acao";

export function Sair() {
  const [indo, iniciar] = useTransition();
  return <button type="button" aria-label="Sair" title="Sair" disabled={indo} onClick={() => iniciar(async () => { const r = await tentar(sair); if (r.ok) await irDoZero("/entrar"); else toast.error(r.erro); })} className="grid size-8 place-items-center rounded-pill hover:bg-sunken disabled:opacity-45"><LogOut aria-hidden className="size-4" /></button>;
}
