"use client";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Quando } from "@/components/topo";
import { Button, IconButton } from "@/components/ui/button";
import { Modal } from "@/components/ui/overlay";
import { Notice } from "@/components/ui/surface";
import { lerAvisos } from "@/lib/acoes";
import type { Aviso } from "@/lib/data/tipos";
import { contar } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

export function Avisos({ avisos }: { avisos: Aviso[] }) {
  const [open, setOpen] = useState(false);
  const [pendente, rodar] = useAcao();
  const novos = avisos.filter((a) => !a.lido).length;
  return (
    <Modal side="right" title="Notificações" note={novos ? contar(novos, "nova", "novas") : "Tudo lido"} open={open} onOpenChange={setOpen}
      trigger={<IconButton variant="primary" label={novos ? `Notificações, ${contar(novos, "nova", "novas")}` : "Notificações"} className="relative !size-9"><Bell />{novos > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-pill border-[1.5px] border-accent bg-on-accent" />}</IconButton>}>
      {avisos.length === 0 ? <Notice title="Nenhuma notificação">Avisos da equipe e dos seus créditos aparecem aqui.</Notice> : (
        <>
          <ul className="-mx-3 grid grid-cols-1 gap-0.5">
            {avisos.map((a) => (
              <li key={a.id}>
                <Link href={a.href} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-sunken">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-pill ${a.lido ? "" : "bg-accent"}`}><span className="sr-only">{a.lido ? "" : "Nova:"}</span></span>
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{a.titulo}</span><span className="block text-text-muted">{a.texto}</span></span>
                  <span className="text-text-muted"><Quando em={a.em} /></span>
                </Link>
              </li>
            ))}
          </ul>
          {novos > 0 && <Button className="mt-4 self-start" loading={pendente} onClick={() => rodar(() => lerAvisos())}>Marcar tudo como lido</Button>}
        </>
      )}
    </Modal>
  );
}
