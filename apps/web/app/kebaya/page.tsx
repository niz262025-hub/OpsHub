import Link from 'next/link';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { productImage } from '@/lib/kebaya-data';
import { formatMYR } from '@/lib/kebaya';

export default async function KebayaHome() {
  const db = await createSupabaseServerClient();
  const [products, variants, settings] = await Promise.all([
    db.from('kebaya_products').select('*').eq('published',true).order('created_at',{ascending:false}),
    db.from('kebaya_variants').select('product_id,price_sen,stock'),
    db.from('kebaya_settings').select('brand').eq('id',true).maybeSingle()
  ]);
  if (products.error || variants.error) return <main><p className="notice">Katalog belum tersedia. Semak konfigurasi staging.</p></main>;
  const cards = await Promise.all((products.data ?? []).map(async p => {
    const options = (variants.data ?? []).filter((v: {product_id:string; price_sen:number; stock:number}) => v.product_id === p.id);
    return { ...p, options, image: await productImage(p.image_url) };
  }));
  return <main><div className="hero"><small>KOLEKSI FESYEN</small>
    <h1>{settings.data?.brand ?? 'Kebaya'}</h1><p>Terokai koleksi kebaya dan pilih saiz serta warna kegemaran.</p></div>
    <section><h2>Katalog</h2><div className="grid">{cards.map(p => <article className="card" key={p.id}>
      {p.image && <img src={p.image} alt={p.name}/>}
      <h3>{p.name}</h3><p>{p.description}</p>
      {p.options.length > 0 && <p>{formatMYR(Math.min(...p.options.map((v: {price_sen:number}) => v.price_sen)))}</p>}
      <Link href={'/kebaya/product/'+p.id}>Lihat produk</Link>
    </article>)}</div>{cards.length === 0 && <p>Tiada produk diterbitkan.</p>}</section>
  </main>;
}
