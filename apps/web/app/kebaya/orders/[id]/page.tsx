import { createSupabaseServerClient } from '@/lib/supabase-server';
import { formatMYR } from '@/lib/kebaya';
import { requestReturn, startToyyibPayment } from '@/lib/kebaya-actions';
import { ClearCart } from '../../CartControls';
import { notFound } from 'next/navigation';
export default async function Order({params,searchParams}: {params: Promise<{id:string}>; searchParams: Promise<{created?:string}>}) {
  const {id} = await params; const db=await createSupabaseServerClient();
  const {data:{user}}=await db.auth.getUser(); if (!user) notFound();
  const {data:o}=await db.from('kebaya_orders').select('*').eq('id',id).eq('user_id',user.id).maybeSingle();
  if (!o) notFound();
  const {data:lines}=await db.from('kebaya_order_lines').select('*').eq('order_id',id);
  return <main>{(await searchParams).created === '1' && <ClearCart/>}<h1>Pengesahan pesanan</h1><article className="card"><p>{o.id}</p>
    <p>{o.order_status} · {o.payment_status}</p>{(lines ?? []).map(l => <p key={l.variant_id}>{l.product_name} · {l.size} · {l.colour} × {l.quantity}</p>)}
    <p>Subtotal {formatMYR(o.subtotal_sen)} · Penghantaran {formatMYR(o.shipping_sen)} · Diskaun {formatMYR(o.discount_sen)}</p>
    <strong>Jumlah {formatMYR(o.total_sen)}</strong><p>Tracking: {o.tracking_number ?? 'Belum tersedia'}</p>
    {o.payment_status === 'PENDING' && <><p className="notice">Pembayaran belum disahkan.</p>
      <form action={startToyyibPayment}><input type="hidden" name="order" value={id}/><button>Bayar melalui ToyyibPay sandbox</button></form></>}
    {o.order_status==='DELIVERED' && o.payment_status==='PAID' && <form className="stack" action={requestReturn}>
      <input type="hidden" name="order" value={id}/><label>Sebab pemulangan<textarea name="reason" required maxLength={2000}/></label>
      <button>Mohon pemulangan</button></form>}
  </article></main>;
}
