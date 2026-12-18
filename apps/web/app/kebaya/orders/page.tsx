import Link from 'next/link';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { formatMYR } from '@/lib/kebaya';
export default async function Orders() {
  const db = await createSupabaseServerClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return <main><Link href="/kebaya/login">Log masuk untuk melihat pesanan</Link></main>;
  const { data, error } = await db.from('kebaya_orders').select('id,total_sen,order_status,payment_status,created_at')
    .eq('user_id',user.id).order('created_at',{ascending:false});
  return <main><h1>Pesanan saya</h1>{error && <p role="alert">Pesanan tidak dapat dimuatkan.</p>}
    {(data ?? []).map(o => <article className="card" key={o.id}><Link href={'/kebaya/orders/'+o.id}>{o.id}</Link>
      <p>{o.order_status} · {o.payment_status} · {formatMYR(o.total_sen)}</p></article>)}</main>;
}
