import { paymentConfig, toyyibApi } from '@/lib/kebaya-payment-server';
import { validToyyibHash, verifiedToyyibTransaction } from '@/lib/kebaya-toyyib';

export async function POST(request: Request) {
  const config=paymentConfig();
  if (!config) return new Response('Unavailable',{status:503});
  let form: FormData;
  try { form=await request.formData(); } catch { return new Response('Invalid',{status:400}); }
  const value=(key:string)=>typeof form.get(key)==='string' ? String(form.get(key)) : '';
  const order=value('order_id'), code=value('billcode'), status=value('status'), ref=value('refno');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(order)
    || !/^[A-Za-z0-9]+$/.test(code) || !['1','2','3'].includes(status)
    || !validToyyibHash(config.secret,status,order,ref,value('hash'))) return new Response('Invalid',{status:401});
  const {data:row,error}=await config.db.from('kebaya_orders').select('total_sen,provider,provider_reference')
    .eq('id',order).maybeSingle();
  if (error || !row || row.provider!=='TOYYIBPAY' || row.provider_reference!==code) return new Response('Mismatch',{status:409});
  try {
    const rows=await toyyibApi('getBillTransactions',{userSecretKey:config.secret,billCode:code});
    const verified=verifiedToyyibTransaction(rows,order,row.total_sen);
    // An unsuccessful attempt does not prove the bill cannot be paid later.
    // Keep its stock reserved until the provider bill is reconciled.
    if (status!=='1' || verified!=='PAID')
      return new Response('Pending verification',{status:202});
    const result=await config.db.rpc('kebaya_record_payment',{order_key:order,bill_code:code,
      event_key:code+':'+ref+':'+status,verified_amount:row.total_sen,verified_status:verified});
    return new Response(result.error ? 'Reconciliation required' : 'OK',{status:result.error?409:200});
  } catch { return new Response('Provider unavailable',{status:502}); }
}
