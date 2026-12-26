/**
 * Normalizes and validates Brazilian WhatsApp phone numbers (+55 DDD 9XXXX-XXXX or landline).
 */
export function normalizeBrWhatsapp(raw: string): {
  valid: boolean;
  digits: string;
  formatted: string;
  waUrl: string;
} {
  const onlyDigits = String(raw || '').replace(/\D/g, '');
  let digits = onlyDigits;
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  const valid =
    (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) ||
    (!digits.startsWith('55') && digits.length >= 11 && digits.length <= 15);

  let formatted = raw.trim();
  if (digits.startsWith('55') && digits.length === 13) {
    formatted = `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  } else if (digits.startsWith('55') && digits.length === 12) {
    formatted = `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 8)}-${digits.slice(8)}`;
  }

  return {
    valid,
    digits,
    formatted,
    waUrl: `https://wa.me/${digits}`,
  };
}

export function formatWhatsappInputMask(raw: string): string {
  const d = raw.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
