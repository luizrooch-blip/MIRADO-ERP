"use server";
import { fazer } from "@/lib/resultado";
import * as pg from "@/lib/servidor/pagamento";
import { limitar } from "@/lib/servidor/limite";
import { quemAdministra } from "@/lib/servidor/sessao";

const quem = async () => { const s = await quemAdministra(); await limitar(`pagar:${s.ws}`, 15, 300); return s; };
export const assinar = async () => fazer(async () => pg.paginaDeAssinatura(await quem()), false);
export const comprarCreditos = async (n: number) => fazer(async () => pg.paginaDeCreditos(await quem(), n), false);
export const gerirCartao = async () => fazer(async () => pg.paginaDoCartao((await quem()).espaco.stripe_customer_id), false);
export const cancelarPlano = async () => fazer(async () => { const s = await quem(); await pg.cancelarAssinatura(s.ws, s.espaco.stripe_subscription_id); });
