/**
 * Real EMVCo BR Code (PIX Copia e Cola) payload builder with CRC16-CCITT (0xFFFF / 0x1021).
 * Complies with Banco Central do Brasil Manual de Padrões para Iniciação do Pix.
 */

function stripAccentsAndClean(value: string, maxLen: number, fallback: string): string {
  const cleaned = (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 .-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface PixBrCodeInput {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amount: number;
  txId: string;
}

export function buildPixBrCode({
  pixKey,
  merchantName,
  merchantCity,
  amount,
  txId,
}: PixBrCodeInput): string {
  const normalizedKey = pixKey.trim();
  const safeName = stripAccentsAndClean(merchantName, 25, 'ATELIE').toUpperCase();
  const safeCity = stripAccentsAndClean(merchantCity, 15, 'SAO PAULO').toUpperCase();
  const safeTxId =
    (txId || '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 25) || '***';
  const amountStr = Number(amount).toFixed(2);

  const gui = tlv('00', 'br.gov.bcb.pix');
  const key = tlv('01', normalizedKey);
  const merchantAccountInfo = tlv('26', `${gui}${key}`);

  const additionalData = tlv('62', tlv('05', safeTxId));

  const payloadWithoutCrc =
    tlv('00', '01') +
    merchantAccountInfo +
    tlv('52', '0000') +
    tlv('53', '986') +
    (Number(amount) > 0 ? tlv('54', amountStr) : '') +
    tlv('58', 'BR') +
    tlv('59', safeName) +
    tlv('60', safeCity) +
    additionalData +
    '6304';

  const crc = computeCrc16Ccitt(payloadWithoutCrc);
  return `${payloadWithoutCrc}${crc}`;
}
