import { createSupabaseServerClient } from '@/lib/supabase-server';

export async function GET() {
  const db=await createSupabaseServerClient();
  const {data:{user}}=await db.auth.getUser();
  if (!user) return new Response('Unauthorized',{status:401});
  const {data:allowed,error:roleError}=await db.rpc('kebaya_has_role',{required_scope:'FULFILLMENT'});
  if (roleError || allowed!==true) return new Response('Forbidden',{status:403});
  const totals=new Map<string,{count:number;sen:number}>();
  let last='';
  const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'});
  for (;;) {
    let query=db.from('kebaya_orders').select('id,total_sen,created_at').eq('payment_status','PAID').order('id').limit(500);
    if (last) query=query.gt('id',last);
    const {data,error}=await query;
    if (error || !data) return new Response('Report unavailable',{status:503});
    for (const row of data) {
      const parts=dateFormat.formatToParts(new Date(row.created_at));
      const part=(type:string)=>parts.find(p=>p.type===type)?.value ?? '';
      const day=part('year')+'-'+part('month')+'-'+part('day');
      const total=totals.get(day) ?? {count:0,sen:0};
      total.count++; total.sen+=Number(row.total_sen); totals.set(day,total);
    }
    if (data.length<500) break;
    last=String(data[data.length-1].id);
  }
  const csv=['date,paid_orders,amount_myr',...[...totals.entries()].sort(([a],[b])=>a.localeCompare(b))
    .map(([day,t])=>day+','+t.count+','+(t.sen/100).toFixed(2))].join('\n');
  return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8',
    'Content-Disposition':'attachment; filename="kebaya-sales.csv"','Cache-Control':'private, no-store'}});
}
