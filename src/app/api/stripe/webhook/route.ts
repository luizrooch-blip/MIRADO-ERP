import {
  processStripeWebhookEvent,
  StripeWebhookError,
} from '../../../../lib/stripe/service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('stripe-signature');
    const result = await processStripeWebhookEvent(rawBody, signature);
    return Response.json(result, { status: 200 });
  } catch (error) {
    const status = error instanceof StripeWebhookError ? error.status : 500;
    const message =
      error instanceof Error ? error.message : 'Falha ao processar webhook Stripe.';
    console.error('[stripe/webhook] Evento rejeitado:', message);
    return Response.json({ received: false, error: message }, { status });
  }
}
