import { createSupabaseServerClient } from '@/lib/supabase-server';
import { adminSave, uploadProductImage, fulfill, reviewReturn, assignStaff, releaseExpired } from '@/lib/kebaya-actions';
import { formatMYR } from '@/lib/kebaya';
import Link from 'next/link';

function Field({name,label,value='',type='text'}: {name:string;label:string;value?:string|number;type?:string}) {
  return <label>{label}<input name={name} type={type} defaultValue={value} required={type==='number'}/></label>;
}
function Pick({name,label,items,value=''}: {name:string;label:string;items:{id:string;name:string}[];value?:string}) {
  return <label>{label}<select name={name} defaultValue={value}><option value="">Pilih</option>
    {items.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>;
}
export default async function Admin() {
  const db=await createSupabaseServerClient();
  const {data:{user}}=await db.auth.getUser();
  const {data:allowed}=user ? await db.rpc('user_is_active_admin') : {data:false};
  const [catalogResult,fulfillResult]=user ? await Promise.all([
    db.rpc('kebaya_has_role',{required_scope:'CATALOG'}),
    db.rpc('kebaya_has_role',{required_scope:'FULFILLMENT'})
  ]) : [{data:false},{data:false}];
  const catalog=catalogResult.data===true, fulfillment=fulfillResult.data===true, owner=allowed===true;
  if (!catalog && !fulfillment && !owner) return <main><h1>Admin</h1><p>Akses admin diperlukan.</p><Link href="/kebaya/login">Log masuk</Link></main>;
  const tables=['kebaya_products','kebaya_variants','kebaya_categories','kebaya_collections','kebaya_orders',
    'kebaya_vouchers','kebaya_settings','kebaya_audit','kebaya_returns'] as const;
  const results=await Promise.all(tables.map(t=>db.from(t).select('*').limit(500)));
  if (results.some(r=>r.error)) return <main><p role="alert">Data admin tidak dapat dimuatkan.</p></main>;
  const [products,variants,categories,collections,orders,vouchers,settings,audit,returns]=results.map(r=>r.data ?? []);
  const [staff,customers]=owner ? await Promise.all([
    db.from('kebaya_staff').select('*'),db.from('profiles').select('id,full_name,email,account_status').eq('role','CUSTOMER').limit(500)
  ]) : [{data:[]},{data:[]}];
  const low=variants.filter(v=>v.stock<=v.low_stock);
  const productOptions=products.map(p=>({id:p.id,name:p.name}));
  const paid=orders.filter(o=>o.payment_status==='PAID');
  return <main><h1>Portal admin Kebaya</h1>
    {fulfillment && <p><a href="/api/kebaya/sales-report">Muat turun laporan jualan CSV</a></p>}
    <section className="grid">{[['Produk',products.length],['Pesanan',orders.length],['Stok rendah',low.length],
      ['Jualan disahkan',formatMYR(paid.reduce((n,o)=>n+Number(o.total_sen),0))]].map(([label,n])=>
      <article className="card" key={label}><small>{label}</small><h2>{n}</h2></article>)}</section>
    {catalog && <><section><h2>Kategori dan koleksi</h2>{(['category','collection'] as const).map(kind=>
      <details key={kind}><summary>{kind==='category'?'Kategori':'Koleksi'}</summary>
        {(kind==='category'?categories:collections).map(x=><form className="stack card" key={x.id} action={adminSave}>
          <input type="hidden" name="kind" value={kind}/><input type="hidden" name="id" value={x.id}/>
          <Field name="name" label="Nama" value={x.name}/><button>Simpan</button></form>)}
        <form className="stack card" action={adminSave}><input type="hidden" name="kind" value={kind}/>
          <Field name="name" label="Nama baharu"/><button>Tambah</button></form></details>)}</section>
    <section><h2>Produk</h2>{[...products, null].map((p,i)=><details key={p?.id ?? 'new'}>
      <summary>{p?.name ?? 'Produk baharu'}</summary><form className="stack card" action={adminSave}>
        <input type="hidden" name="kind" value="product"/><input type="hidden" name="id" value={p?.id ?? ''}/>
        <Field name="name" label="Nama" value={p?.name ?? ''}/>
        <label>Deskripsi<textarea name="description" defaultValue={p?.description ?? ''}/></label>
        <Pick name="category_id" label="Kategori" items={categories} value={p?.category_id ?? ''}/>
        <Pick name="collection_id" label="Koleksi" items={collections} value={p?.collection_id ?? ''}/>
        <label><input type="checkbox" name="published" defaultChecked={p?.published ?? false}/> Terbitkan</label>
        <button>Simpan produk</button></form>
      {p && <form className="stack card" action={uploadProductImage}><input type="hidden" name="product" value={p.id}/>
        <label>Imej (maksimum 900 KB)<input name="image" type="file" accept="image/jpeg,image/png,image/webp" required/></label><button>Muat naik</button></form>}
      <small>{i<products.length?'Rekod sedia ada':'Rekod baharu'}</small></details>)}</section>
    <section><h2>Variasi dan inventori</h2>{[...variants,null].map(v=><details key={v?.id ?? 'new'}>
      <summary>{v ? v.sku+' · '+v.stock+' unit' : 'Variasi baharu'}</summary>
      <form className="stack card" action={adminSave}><input type="hidden" name="kind" value="variant"/>
        <input type="hidden" name="id" value={v?.id ?? ''}/>
        <Pick name="product_id" label="Produk" items={productOptions} value={v?.product_id ?? ''}/>
        <Field name="sku" label="SKU" value={v?.sku ?? ''}/><Field name="size" label="Saiz" value={v?.size ?? ''}/>
        <Field name="colour" label="Warna" value={v?.colour ?? ''}/>
        <Field name="price_sen" label="Harga dalam sen" type="number" value={v?.price_sen ?? 0}/>
        <Field name="stock" label="Stok" type="number" value={v?.stock ?? 0}/>
        <Field name="low_stock" label="Had stok rendah" type="number" value={v?.low_stock ?? 3}/><button>Simpan variasi</button>
      </form></details>)}</section>
    <section><h2>Baucar</h2>{[...vouchers,null].map(v=><details key={v?.code ?? 'new'}>
      <summary>{v?.code ?? 'Baucar baharu'}</summary><form className="stack card" action={adminSave}>
        <input type="hidden" name="kind" value="voucher"/><input type="hidden" name="id" value={v?.code ?? ''}/>
        <Field name="code" label="Kod" value={v?.code ?? ''}/><Field name="discount_sen" label="Diskaun dalam sen" type="number" value={v?.discount_sen ?? 0}/>
        <label><input name="active" type="checkbox" defaultChecked={v?.active ?? false}/> Aktif</label>
        <Field name="expires_at" label="Tamat tempoh (ISO, pilihan)" value={v?.expires_at ?? ''}/><button>Simpan</button>
      </form></details>)}</section>
    <section><h2>Tetapan kedai</h2><form className="stack card" action={adminSave}>
      <input type="hidden" name="kind" value="settings"/><Field name="brand" label="Nama kedai" value={settings[0]?.brand ?? 'Kebaya'}/>
      <Field name="shipping_sen" label="Caj penghantaran tetap dalam sen" type="number" value={settings[0]?.shipping_sen ?? 0}/>
      <button>Simpan tetapan</button></form></section>
    </>}
    {fulfillment && <><section><h2>Pesanan dan penghantaran</h2>{orders.map(o=><article className="card" key={o.id}>
      <p>{o.id} · {formatMYR(o.total_sen)} · {o.payment_status} · {o.order_status}</p>
      <p>{o.courier} {o.tracking_number}</p>
      {o.order_status==='RESERVED' && o.payment_status==='PENDING' && !o.provider
        && new Date(o.reserved_until).getTime()<=Date.now() && <form action={releaseExpired}>
          <input type="hidden" name="order" value={o.id}/><button>Lepaskan stok tempahan tamat</button></form>}
      {o.payment_status==='PAID' && ['RESERVED','PROCESSING','SHIPPED'].includes(o.order_status) &&
        <form className="stack" action={fulfill}><input type="hidden" name="order" value={o.id}/>
          <input type="hidden" name="state" value={({RESERVED:'PROCESSING',PROCESSING:'SHIPPED',SHIPPED:'DELIVERED'} as Record<string,string>)[String(o.order_status)] ?? ''}/>
          <Field name="courier" label="Kurir"/><Field name="tracking" label="Nombor tracking"/><button>Kemas kini status</button></form>}
    </article>)}</section>
    <section><h2>Permohonan pulangan</h2>{returns.map(r=><article className="card" key={r.id}>
      <p>{r.order_id} · {r.state} · {r.reason}</p>{r.state==='REQUESTED' && <form action={reviewReturn} className="row">
        <input type="hidden" name="id" value={r.id}/><button name="decision" value="APPROVED">Lulus</button>
        <button name="decision" value="REJECTED">Tolak</button></form>}</article>)}</section></>}
    {owner && <><section><h2>Pelanggan</h2>{(customers.data ?? []).map(c=><p key={c.id}>
      {c.full_name} · {c.email} · {c.account_status}</p>)}</section>
    <section><h2>Peranan staf</h2>{[...(staff.data ?? []),null].map(s=><form className="stack card" action={assignStaff} key={s?.user_id ?? 'new'}>
      <label>ID pengguna<input name="user_id" required defaultValue={s?.user_id ?? ''}/></label>
      <label>Peranan<select name="scope" defaultValue={s?.scope ?? 'CATALOG'}><option>CATALOG</option><option>FULFILLMENT</option></select></label>
      <label><input name="enabled" type="checkbox" defaultChecked={s?.enabled ?? true}/> Aktif</label><button>Simpan peranan</button>
    </form>)}</section>
    <section><h2>Audit</h2>{audit.map(a=><p key={a.id}>{a.created_at} · {a.actor_id} · {a.entity} {a.operation}</p>)}</section></>}
  </main>;
}
