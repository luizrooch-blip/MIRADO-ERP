"use client";
import { Copy, Trash2, Upload } from "lucide-react";
import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Topo } from "@/components/topo";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Select, Switch } from "@/components/ui/field";
import { Modal, Tabs } from "@/components/ui/overlay";
import { Avatar, Badge, Sheet } from "@/components/ui/surface";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { desligarDuasEtapas, excluirConta, iniciarDuasEtapas, ligarDuasEtapas, sairDeTudo, trocarEmail, trocarEspaco, trocarSenha } from "@/lib/acesso";
import { salvarConta, salvarFoto } from "@/lib/acoes";
import { nomesIdioma, type Conta, type Idioma } from "@/lib/data/tipos";
import { reduzirFoto } from "@/lib/foto";
import { irDoZero, tentar, useAcao } from "@/lib/usar-acao";

const chaves: [keyof Conta["avisos"], string, string][] = [["semanal", "Resumo semanal", "Um e-mail toda segunda-feira"], ["creditos", "Créditos acabando", "Quando restarem menos de 10%, para quem administra"], ["equipe", "Novidades da equipe", "Quando alguém editar um documento seu"]];
const campo = (e: React.FormEvent<HTMLFormElement>) => { const f = new FormData(e.currentTarget); return (c: string) => String(f.get(c) ?? ""); };

function Linha({ titulo, nota, children }: { titulo: string; nota: string; children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4"><div><p className="font-semibold">{titulo}</p><p className="text-text-muted">{nota}</p></div>{children}</div>;
}

const Codigo = ({ label = "Código do aplicativo" }: { label?: string }) => <Input label={label} name="codigo" inputMode="numeric" autoComplete="one-time-code" required maxLength={7} hint="Os 6 números que aparecem no aplicativo agora." />;

/** Ligar pede a senha, mostra o desenho para o aplicativo ler e só vale depois do primeiro código certo. */
function DuasEtapas({ ligada }: { ligada: boolean }) {
  const [janela, setJanela] = useState(false);
  const [dados, setDados] = useState<{ id: string; chave: string; qr: string } | null>(null);
  const [pendente, rodar] = useAcao();
  const abrir = (o: boolean) => { setJanela(o); if (!o) setDados(null); };
  return (
    <>
      <Linha titulo="Verificação em duas etapas" nota="Além da senha, um código do seu celular">
        <div className="flex items-center gap-3"><Badge tone={ligada ? "success" : "neutral"}>{ligada ? "Ligada" : "Desligada"}</Badge><Button onClick={() => abrir(true)}>{ligada ? "Desligar" : "Ligar"}</Button></div>
      </Linha>
      <Modal title={ligada ? "Desligar a verificação?" : dados ? "Leia com o aplicativo" : "Ligar a verificação"} note={ligada ? "Sua conta volta a pedir só a senha." : dados ? "Serve qualquer aplicativo de códigos, como Google Authenticator ou 1Password." : "Para começar, confirme sua senha."} open={janela} onOpenChange={abrir}>
        {dados ? (
          <form key="codigo" method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const v = campo(e); rodar(() => ligarDuasEtapas({ id: dados.id, codigo: v("codigo") }), { aviso: "Verificação em duas etapas ligada", depois: () => abrir(false) }); }}>
            {/* Sempre no branco, também no modo escuro: sem a margem clara, a câmera não lê. */}
            <Image src={dados.qr} alt="Código QR para o aplicativo" width={200} height={200} unoptimized style={{ background: "white" }} className="justify-self-center rounded-md p-2" />
            <div className="rounded-md bg-sunken p-3"><p className="text-text-muted">Não consegue ler? Digite esta chave no aplicativo. Guarde uma cópia: ela é o que salva se você perder o celular.</p><p className="mt-2 flex items-center gap-2"><code className="min-w-0 flex-1 font-semibold wrap-anywhere">{dados.chave}</code><IconButton size="sm" label="Copiar chave" onClick={() => navigator.clipboard.writeText(dados.chave).then(() => toast("Chave copiada"), () => toast.error("O navegador não deixou copiar."))}><Copy /></IconButton></p></div>
            <Codigo />
            <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Ligar verificação</Button>
          </form>
        ) : (
          <form key="senha" method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const v = campo(e); if (ligada) rodar(() => desligarDuasEtapas({ senha: v("senha"), codigo: v("codigo") }), { aviso: "Verificação desligada", depois: () => abrir(false) }); else rodar(() => iniciarDuasEtapas({ senha: v("senha") }), { depois: setDados }); }}>
            <Input label="Sua senha" name="senha" type="password" required maxLength={72} autoComplete="current-password" />
            {ligada && <Codigo />}
            <Button type="submit" variant={ligada ? "danger" : "primary"} loading={pendente} className="justify-self-end">{ligada ? "Desligar verificação" : "Continuar"}</Button>
          </form>
        )}
      </Modal>
    </>
  );
}

function Foto({ conta }: { conta: Conta }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [pendente, rodar] = useAcao();
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name={conta.nome} foto={conta.foto} size={64} />
      <Button loading={pendente} onClick={() => entrada.current?.click()}><Upload />{conta.foto ? "Trocar foto" : "Enviar foto"}</Button>
      {conta.foto && <Button variant="ghost" disabled={pendente} onClick={() => rodar(() => salvarFoto(""), { aviso: "Foto removida" })}><Trash2 />Tirar foto</Button>}
      <input ref={entrada} type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="Foto de perfil" onChange={async (e) => {
        const a = e.target.files?.[0];
        e.target.value = "";
        if (!a) return;
        try { const f = await reduzirFoto(a); rodar(() => salvarFoto(f), { aviso: "Foto salva" }); } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não deu certo. Tente de novo."); }
      }} />
    </div>
  );
}

function Seguranca({ duas }: { duas: boolean }) {
  const [pendente, rodar] = useAcao();
  const [excluir, setExcluir] = useState(false);
  const [indo, iniciar] = useTransition();
  return (
    <div className="grid grid-cols-1 gap-6">
      <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const v = campo(e), forma = e.currentTarget; rodar(() => trocarSenha({ atual: v("atual"), nova: v("nova"), codigo: v("codigo") }), { aviso: "Senha trocada", depois: () => forma.reset() }); }}>
        <Input label="Senha atual" name="atual" type="password" required maxLength={72} autoComplete="current-password" />
        <Input label="Senha nova" name="nova" type="password" required minLength={8} maxLength={72} autoComplete="new-password" hint="Pelo menos 8 caracteres. Os outros aparelhos saem da conta." />
        {duas && <Codigo />}
        <Button type="submit" loading={pendente} className="justify-self-end">Trocar senha</Button>
      </form>
      <DuasEtapas ligada={duas} />
      <Linha titulo="Sair de todos os aparelhos" nota="Inclusive deste"><Button loading={indo} onClick={() => iniciar(async () => { const r = await tentar(sairDeTudo); if (r.ok) await irDoZero("/entrar"); else toast.error(r.erro); })}>Sair de tudo</Button></Linha>
      <Linha titulo="Excluir a conta" nota="Apaga seus dados e não dá para desfazer"><Button variant="danger" onClick={() => setExcluir(true)}>Excluir conta</Button></Linha>
      <Modal title="Excluir a conta?" note="Seu perfil e suas conversas são apagados. Se você estiver sozinho no espaço, tudo o que há nele também é, e a assinatura é cancelada." open={excluir} onOpenChange={setExcluir}>
        <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const v = campo(e); iniciar(async () => { const r = await tentar(() => excluirConta({ senha: v("senha"), codigo: v("codigo") })); if (r.ok) await irDoZero("/entrar"); else toast.error(r.erro); }); }}>
          <Input label="Sua senha" name="senha" type="password" required maxLength={72} autoComplete="current-password" />
          {duas && <Codigo />}
          <Button type="submit" variant="danger" loading={indo} className="justify-self-end">Excluir para sempre</Button>
        </form>
      </Modal>
    </div>
  );
}

function Chave({ campo, label, hint, inicial }: { campo: keyof Conta["avisos"]; label: string; hint: string; inicial: boolean }) {
  const [ligada, setLigada] = useState(inicial);
  const [, rodar] = useAcao();
  return <Switch label={label} hint={hint} checked={ligada} onCheckedChange={(v) => { setLigada(v); rodar(() => salvarConta({ avisos: { [campo]: v } }), { aviso: "Preferência salva", falhou: () => setLigada(!v) }); }} />;
}

export function Configuracoes({ conta }: { conta: Conta }) {
  const [pendente, rodar] = useAcao();
  const [email, setEmail] = useState(false);
  const [, iniciar] = useTransition();
  return (
    <>
      <Topo titulo="Configurações" />
      <Sheet className="max-w-2xl"><Tabs label="Configurações" items={[
        { value: "geral", label: "Geral", content: (
          <div className="grid grid-cols-1 gap-6">
            <Foto conta={conta} />
            <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const v = campo(e); rodar(() => salvarConta({ nome: v("nome"), idioma: v("idioma") as Idioma, espaco: conta.papel === "admin" ? v("espaco") : undefined }), { aviso: "Alterações salvas" }); }}>
              <Input label="Seu nome" name="nome" required maxLength={80} defaultValue={conta.nome} />
              <Select label="Idioma das respostas da IA" name="idioma" defaultValue={conta.idioma} hint="As telas continuam em português.">{(Object.keys(nomesIdioma) as Idioma[]).map((i) => <option key={i} value={i}>{nomesIdioma[i]}</option>)}</Select>
              <Input label="Nome do espaço" name="espaco" required maxLength={80} defaultValue={conta.espaco} readOnly={conta.papel !== "admin"} hint={conta.papel === "admin" ? undefined : "Só quem administra pode mudar."} />
              <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Salvar alterações</Button>
            </form>
            <Linha titulo="E-mail" nota={conta.email}><Button onClick={() => setEmail(true)}>Trocar e-mail</Button></Linha>
            {conta.espacos.length > 1 && <div className="border-t pt-4"><Select label="Espaço atual" value={conta.espacoId} onChange={(e) => { const id = e.target.value; iniciar(async () => { const r = await tentar(() => trocarEspaco(id)); if (r.ok) await irDoZero("/"); else toast.error(r.erro); }); }}>{conta.espacos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Select></div>}
            <Linha titulo="Aparência" nota="Claro ou escuro, neste aparelho"><ThemeToggle /></Linha>
          </div>
        ) },
        { value: "avisos", label: "Notificações", content: <div className="divide-y">{chaves.map(([c, l, h]) => <Chave key={c} campo={c} label={l} hint={h} inicial={conta.avisos[c]} />)}</div> },
        { value: "seguranca", label: "Segurança", content: <Seguranca duas={conta.duasEtapas} /> },
      ]} /></Sheet>
      <Modal title="Trocar e-mail" note="Enviamos um link de confirmação para o e-mail atual e para o novo." open={email} onOpenChange={setEmail}>
        <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const v = campo(e); rodar(() => trocarEmail({ email: v("email"), senha: v("senha"), codigo: v("codigo") }), { aviso: "Confira os dois e-mails", depois: () => setEmail(false) }); }}>
          <Input label="E-mail novo" name="email" type="email" required maxLength={200} autoComplete="email" />
          <Input label="Sua senha" name="senha" type="password" required maxLength={72} autoComplete="current-password" />
          {conta.duasEtapas && <Codigo />}
          <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Enviar links</Button>
        </form>
      </Modal>
    </>
  );
}
