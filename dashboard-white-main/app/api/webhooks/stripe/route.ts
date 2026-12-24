import { lerAvisoDoStripe, tratarAvisoDoStripe } from "@/lib/servidor/pagamento";

export async function POST(req: Request) {
  let ev;
  try { ev = lerAvisoDoStripe(await req.text(), req.headers.get("stripe-signature") ?? ""); } catch { return new Response("assinatura inválida", { status: 400 }); }
  try { await tratarAvisoDoStripe(ev); } catch (e) { console.error("Stripe:", ev.type, e instanceof Error ? e.message : ""); return new Response("tente de novo", { status: 500 }); }
  return new Response("ok");
}
