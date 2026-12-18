import { createHash, timingSafeEqual } from 'node:crypto';

export function validToyyibHash(secret: string, status: string, order: string, reference: string, received: string) {
  if (!secret || !status || !order || !reference || !/^[a-f0-9]{32}$/i.test(received)) return false;
  const expected = createHash('md5').update(secret + status + order + reference + 'ok').digest();
  return timingSafeEqual(expected, Buffer.from(received,'hex'));
}

export function ringgitToSen(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction=''] = value.split('.');
  const sen = Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return Number.isSafeInteger(sen) && sen <= 2147483647 ? sen : null;
}

export function verifiedToyyibTransaction(rows: unknown, order: string, total: number) {
  if (!Array.isArray(rows)) return null;
  let failed=false;
  for (const row of rows) {
    if (!row || typeof row !== 'object' || row.billExternalReferenceNo !== order
      || ringgitToSen(row.billpaymentAmount) !== total) continue;
    if (row.billpaymentStatus === '1') return 'PAID' as const;
    if (row.billpaymentStatus === '3') failed=true;
  }
  return failed ? 'FAILED' as const : null;
}
