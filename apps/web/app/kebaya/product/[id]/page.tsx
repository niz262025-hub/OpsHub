import { createSupabaseServerClient } from '@/lib/supabase-server';
import { productImage } from '@/lib/kebaya-data';
import { formatMYR } from '@/lib/kebaya';
import { AddVariant } from '../../CartControls';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

export async function generateMetadata({ params }: { params: Promise<{id:string}> }): Promise<Metadata> {
  const {id}=await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { robots: { index:false } };
  const db=await createSupabaseServerClient();
  const {data}=await db.from('kebaya_products').select('name,description').eq('id',id).eq('published',true).maybeSingle();
  return data ? {title:data.name,description:String(data.description ?? '').slice(0,160)}
    : {robots:{index:false}};
}


export default async function Product({ params }: { params: Promise<{id:string}> }) {
  const { id } = await params;
  const db = await createSupabaseServerClient();
  const { data: p } = await db.from('kebaya_products').select('*').eq('id',id).eq('published',true).maybeSingle();
  if (!p) notFound();
  const { data: variants } = await db.from('kebaya_variants').select('*').eq('product_id',id);
  const image = await productImage(p.image_url);
  return <main><article className="card"><div className="grid"><div>{image && <img src={image} alt={p.name}/>}</div>
    <div><h1>{p.name}</h1><p>{p.description}</p><h2>Pilih variasi</h2>
    {(variants ?? []).map(v => <section className="card" key={v.id}><p>{v.size} · {v.colour} · {formatMYR(v.price_sen)}</p>
      <small>Stok {v.stock}</small><AddVariant stock={v.stock} item={{variantId:v.id,name:p.name,size:v.size,
        colour:v.colour,priceSen:v.price_sen,quantity:1}}/></section>)}
    </div></div></article></main>;
}
