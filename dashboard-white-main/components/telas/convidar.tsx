"use client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { convidar } from "@/lib/acoes";
import { nomesPapel, type Papel } from "@/lib/data/tipos";
import { useAcao } from "@/lib/usar-acao";

export const papeis = Object.keys(nomesPapel) as Papel[];
/** Por que não dá para convidar, ou vazio se dá. */
export const semLugar = (ocupados: number, lugares: number) => ocupados < lugares ? "" : lugares === 1 ? "Mude de plano em Cobrança para convidar alguém." : "Remova alguém para convidar outra pessoa.";

export function Convidar({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [pendente, rodar] = useAcao();
  return (
    <Modal title="Convidar pessoa" note="A pessoa recebe um link por e-mail, válido por 7 dias." open={open} onOpenChange={onOpenChange}>
      <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); rodar(() => convidar(String(f.get("email")), String(f.get("papel"))), { depois: (saiu) => { onOpenChange(false); if (saiu) toast("Convite enviado"); else toast.error("O convite foi criado, mas o e-mail não saiu. Vamos tentar de novo."); } }); }}>
        <Input label="E-mail" name="email" type="email" required />
        <Select label="Papel" name="papel" defaultValue="membro">{papeis.map((p) => <option key={p} value={p}>{nomesPapel[p]}</option>)}</Select>
        <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Convidar</Button>
      </form>
    </Modal>
  );
}
