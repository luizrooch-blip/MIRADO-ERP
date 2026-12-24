"use client";
import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/surface";
import { criarConta, criarEspaco, entrar, esqueci, novaSenha } from "@/lib/acesso";
import { irDoZero, tentar } from "@/lib/usar-acao";

type Tipo = "entrar" | "criar" | "esqueci" | "senha" | "comecar";
type Campo = "nome" | "email" | "senha";
const telas: Record<Tipo, { titulo: string; nota: string; botao: string; campos: Campo[] }> = {
  entrar: { titulo: "Entre na sua conta", nota: "Continue de onde parou.", botao: "Entrar", campos: ["email", "senha"] },
  criar: { titulo: "Crie sua conta", nota: "Leva menos de um minuto.", botao: "Criar conta", campos: ["nome", "email", "senha"] },
  esqueci: { titulo: "Esqueceu a senha?", nota: "Enviamos um link para você criar outra.", botao: "Enviar link", campos: ["email"] },
  senha: { titulo: "Crie uma senha nova", nota: "Os outros aparelhos vão precisar entrar de novo.", botao: "Salvar senha", campos: ["senha"] },
  comecar: { titulo: "Dê um nome ao seu espaço", nota: "Pode ser o nome da empresa, do time ou o seu. Dá para mudar depois.", botao: "Começar", campos: ["nome"] },
};

const semAviso = () => () => {};
export function Formulario({ tipo, voltar, linkVencido, provisorio }: { tipo: Tipo; voltar?: string; linkVencido?: boolean; provisorio?: boolean }) {
  const t = telas[tipo], nova = tipo === "criar" || tipo === "senha";
  const [erros, setErros] = useState<Partial<Record<Campo, string>>>({});
  const [erro, setErro] = useState("");
  const [pronto, setPronto] = useState("");
  const [pendente, iniciar] = useTransition();
  // Antes de a página ficar pronta, o botão não envia: senão o navegador poria a senha no endereço.
  const pronta = useSyncExternalStore(semAviso, () => true, () => false);
  // Enquanto o endereço é lido, o formulário aparece travado: ele é trocado por outro, e o que se digitasse sumiria.
  const com = (href: string) => (voltar ? `${href}?voltar=${encodeURIComponent(voltar)}` : href);

  if (pronto) return <div role="status"><h1 className="wide text-xl font-semibold">Confira seu e-mail</h1><p className="mt-1 text-text-muted">{pronto} Se não achar, olhe no spam.</p><p className="mt-6"><Link href={com("/entrar")} className="font-semibold underline underline-offset-4">Voltar para Entrar</Link></p></div>;
  return (
    <>
      <h1 className="wide text-xl font-semibold">{t.titulo}</h1>
      <p className="mt-1 mb-6 text-text-muted">{t.nota}</p>
      {linkVencido && <div className="mb-4"><Notice tone="error" title="Este link não vale mais">Ele venceu ou já foi usado. Se você já confirmou, é só entrar.</Notice></div>}
      <form method="post" noValidate className="grid gap-4" onSubmit={(e) => {
        e.preventDefault();
        const forma = e.currentTarget, f = new FormData(forma), v = (c: Campo) => String(f.get(c) ?? "");
        const ruim: Record<Campo, string | undefined> = {
          nome: v("nome").trim() ? undefined : tipo === "comecar" ? "Preencha o nome do espaço." : "Preencha seu nome.",
          email: /^\S+@\S+\.\S+$/.test(v("email").trim()) ? undefined : "Complete o e-mail, como nome@empresa.com.",
          senha: v("senha").length >= (nova ? 8 : 1) ? undefined : nova ? "A senha tem pelo menos 8 caracteres." : "Preencha a senha.",
        };
        setErros(Object.fromEntries(t.campos.map((c) => [c, ruim[c]])));
        setErro("");
        const primeiro = t.campos.find((c) => ruim[c]);
        if (primeiro) { forma.querySelector<HTMLInputElement>(`[name=${primeiro}]`)?.focus(); return; }
        iniciar(async () => {
          const d = { nome: v("nome"), email: v("email"), senha: v("senha"), voltar };
          const r = await tentar<Awaited<ReturnType<typeof entrar | typeof criarConta | typeof novaSenha>>>(() => tipo === "entrar" ? entrar(d) : tipo === "criar" ? criarConta(d) : tipo === "esqueci" ? esqueci(d) : tipo === "senha" ? novaSenha(d) : criarEspaco(d));
          if (!r.ok) setErro(r.erro); else if (tipo === "entrar") await irDoZero(String(r.valor)); else if (tipo === "senha" || tipo === "comecar") await irDoZero("/"); else if (typeof r.valor === "string") setPronto(r.valor);
        });
      }}>
        <fieldset disabled={provisorio} className={provisorio ? "contents [&_:disabled]:opacity-100" : "contents"}>
        {t.campos.includes("nome") && <Input label={tipo === "comecar" ? "Nome do espaço" : "Nome"} name="nome" maxLength={80} autoComplete={tipo === "comecar" ? "organization" : "name"} error={erros.nome} />}
        {t.campos.includes("email") && <Input label="E-mail" name="email" type="email" autoComplete="email" error={erros.email} />}
        {t.campos.includes("senha") && <Input label={tipo === "senha" ? "Senha nova" : "Senha"} name="senha" type="password" maxLength={72} autoComplete={nova ? "new-password" : "current-password"} hint={nova ? "Pelo menos 8 caracteres." : undefined} error={erros.senha} />}
        {erro && <p role="alert" className="font-medium text-danger">{erro}</p>}
        <Button type={pronta && !provisorio ? "submit" : "button"} variant="primary" size="lg" loading={pendente} className="mt-2">{t.botao}</Button>
        </fieldset>
      </form>
      {tipo === "entrar" && <p className="mt-6"><Link href="/esqueci" className="underline underline-offset-4">Esqueci a senha</Link></p>}
      {tipo === "criar" && <p className="mt-6 text-text-muted">Ao criar a conta, você concorda com a <Link href="/privacidade" className="underline underline-offset-4">política de privacidade</Link>.</p>}
      {(tipo === "entrar" || tipo === "criar" || tipo === "esqueci") && <p className="mt-4">{tipo === "entrar" ? "Ainda não tem conta? " : "Já tem conta? "}<Link href={com(tipo === "entrar" ? "/criar-conta" : "/entrar")} className="font-semibold underline underline-offset-4">{tipo === "entrar" ? "Criar conta" : "Entrar"}</Link></p>}
    </>
  );
}
