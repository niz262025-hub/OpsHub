'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { randomUUID } from 'node:crypto';
import { createSupabaseServerClient } from './supabase-server';

async function authenticated() {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.auth.getUser();
  if (error || !data.user) throw new Error('Sila log masuk dahulu.');
  return { db, user: data.user };
}

async function admin(scope: 'OWNER' | 'CATALOG' | 'FULFILLMENT' = 'OWNER') {
  const { db } = await authenticated();
  const { data, error } = scope === 'OWNER' ? await db.rpc('user_is_active_admin') : await db.rpc('kebaya_has_role',{required_scope:scope});
  if (error || data !== true) throw new Error('Akses admin diperlukan.');
  return db;
}

function field(form: FormData, name: string) {
  return String(form.get(name) ?? '').trim();
}

export async function kebayaLogin(form: FormData) {
  const db = await createSupabaseServerClient();
  const email = field(form, 'email');
  const password = String(form.get('password') ?? '');
  const result = field(form, 'mode') === 'register'
    ? await db.auth.signUp({ email, password, options: { data: { customer_registration: true, full_name: field(form,'name') || 'Customer' } } })
    : await db.auth.signInWithPassword({ email, password });
  if (result.error) redirect('/kebaya/login?error=auth');
  if (!result.data.session) redirect('/kebaya/login?notice=confirm');
  redirect('/kebaya');
}

export async function kebayaLogout() {
  const db = await createSupabaseServerClient();
  await db.auth.signOut();
  redirect('/kebaya');
}

export async function kebayaCheckout(input: { variant_id: string; quantity: number }[], address: Record<string,string>, voucher: string, request: string) {
  const { db } = await authenticated();
  const { data, error } = await db.rpc('kebaya_checkout', {
    items: input, shipping_address: address, voucher_code: voucher || null, request_key: request
  });
  if (error || !data) return { error: error?.message ?? 'Checkout gagal.' };
  return { orderId: String(data) };
}

export async function saveAddress(form: FormData) {
  const { db, user } = await authenticated();
  const address = Object.fromEntries(['name','line','postcode','phone'].map(k => [k,field(form,k)]));
  const { error } = await db.from('kebaya_addresses').insert({ user_id: user.id, address });
  if (error) throw new Error(error.message);
  revalidatePath('/kebaya/cart');
}

export async function requestReturn(form: FormData) {
  const { db } = await authenticated();
  const { error } = await db.rpc('kebaya_request_return', { order_key: field(form,'order'), reason_text: field(form,'reason') });
  if (error) throw new Error(error.message);
  revalidatePath('/kebaya/orders');
}

export async function adminSave(form: FormData) {
  const kind = field(form,'kind');
  const db = await admin('CATALOG');
  const id = field(form,'id');
  let table: string;
  let values: Record<string, string | number | boolean | null>;
  const number = (key: string) => {
    const raw = field(form,key);
    const n = Number(raw);
    if (!raw || !Number.isSafeInteger(n) || n < 0 || n > 2000000000) throw new Error('Nombor tidak sah.');
    return n;
  };
  switch (kind) {
    case 'category': case 'collection':
      table = kind === 'category' ? 'kebaya_categories' : 'kebaya_collections';
      values = { name: field(form,'name') }; break;
    case 'product':
      table = 'kebaya_products';
      values = { name: field(form,'name'), description: field(form,'description'),
        category_id: field(form,'category_id') || null, collection_id: field(form,'collection_id') || null,
        published: form.get('published') === 'on' };
      break;
    case 'variant':
      table = 'kebaya_variants';
      values = { product_id: field(form,'product_id'), sku: field(form,'sku'), size: field(form,'size'),
        colour: field(form,'colour'), price_sen: number('price_sen'), stock: number('stock'), low_stock: number('low_stock') };
      break;
    case 'voucher':
      table = 'kebaya_vouchers';
      values = { code: field(form,'code').toUpperCase(), discount_sen: number('discount_sen'),
        active: form.get('active') === 'on', expires_at: field(form,'expires_at') || null };
      break;
    case 'settings':
      table = 'kebaya_settings';
      values = { brand: field(form,'brand'), shipping_sen: number('shipping_sen') }; break;
    default: throw new Error('Jenis rekod tidak sah.');
  }
  // Table names and fields are selected exclusively by the server.
  const query = id || kind === 'settings'
    ? db.from(table).update(values).eq(kind === 'voucher' ? 'code' : 'id', kind === 'settings' ? true : id)
    : db.from(table).insert(values);
  const { error } = await query;
  if (error) throw new Error(error.message);
  revalidatePath('/kebaya', 'layout');
}

export async function uploadProductImage(form: FormData) {
  const db = await admin('CATALOG');
  const product = field(form,'product');
  const file = form.get('image');
  const extensions: Record<string,string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  if (!(file instanceof File) || !extensions[file.type] || file.size < 1 || file.size > 900000
    || !/^[0-9a-f-]{36}$/i.test(product)) throw new Error('Fail atau produk tidak sah.');
  const path = product + '/' + randomUUID() + '.' + extensions[file.type];
  const { error } = await db.storage.from('kebaya-product-images').upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  const update = await db.from('kebaya_products').update({ image_url: path }).eq('id', product);
  if (update.error) throw new Error(update.error.message);
  revalidatePath('/kebaya', 'layout');
}

export async function fulfill(form: FormData) {
  const db = await admin('FULFILLMENT');
  const { error } = await db.rpc('kebaya_fulfill', { order_key: field(form,'order'),
    next_state: field(form,'state'), courier_name: field(form,'courier'), tracking: field(form,'tracking') });
  if (error) throw new Error(error.message);
  revalidatePath('/kebaya', 'layout');
}

export async function startToyyibPayment(form: FormData) {
  const { paymentConfig, toyyibApi } = await import('./kebaya-payment-server');
  const { db, user } = await authenticated();
  const config=paymentConfig();
  if (!config) throw new Error('Sandbox pembayaran belum dikonfigurasi.');
  const id=field(form,'order');
  const {data:order,error}=await db.from('kebaya_orders').select('id,total_sen,provider,provider_reference')
    .eq('id',id).eq('user_id',user.id).maybeSingle();
  if (error || !order) throw new Error('Pesanan tidak ditemui.');
  if (order.provider==='TOYYIBPAY' && /^[A-Za-z0-9]+$/.test(order.provider_reference ?? '')) {
    redirect('https://dev.toyyibpay.com/'+order.provider_reference);
  }
  const claim=await config.db.rpc('kebaya_claim_payment',{order_key:id,buyer_key:user.id});
  if (claim.error || claim.data!==true) throw new Error('Pembayaran sedang diproses atau tempahan tamat.');
  const result=await toyyibApi('createBill',{
    userSecretKey:config.secret,categoryCode:config.category,billName:'Kebaya order',
    billDescription:'Kebaya order',billPriceSetting:'1',billPayorInfo:'0',billAmount:String(order.total_sen),
    billExternalReferenceNo:id,billReturnUrl:config.origin+'/kebaya/orders/'+id,
    billCallbackUrl:config.origin+'/api/kebaya/toyyibpay'
  });
  const code=Array.isArray(result) && typeof result[0]?.BillCode==='string' ? result[0].BillCode : '';
  if (!/^[A-Za-z0-9]+$/.test(code)) throw new Error('Bil tidak dapat disahkan. Hubungi admin.');
  const bound=await config.db.rpc('kebaya_bind_payment',{order_key:id,bill_code:code});
  if (bound.error || bound.data!==true) throw new Error('Rujukan bil memerlukan semakan admin.');
  redirect('https://dev.toyyibpay.com/'+code);
}

export async function reviewReturn(form: FormData) {
  const db=await admin('FULFILLMENT');
  const {error}=await db.rpc('kebaya_review_return',{return_key:field(form,'id'),decision:field(form,'decision')});
  if (error) throw new Error(error.message);
  revalidatePath('/kebaya','layout');
}

export async function assignStaff(form: FormData) {
  const db=await admin();
  const {error}=await db.from('kebaya_staff').upsert({
    user_id:field(form,'user_id'),scope:field(form,'scope'),enabled:form.get('enabled')==='on'
  },{onConflict:'user_id'});
  if (error) throw new Error(error.message);
  revalidatePath('/kebaya','layout');
}

export async function releaseExpired(form: FormData) {
  const db=await admin('FULFILLMENT');
  const {data,error}=await db.rpc('kebaya_release_expired',{order_key:field(form,'order')});
  if (error || data!==true) throw new Error('Tempahan tidak layak dilepaskan. Semak pembayaran dahulu.');
  revalidatePath('/kebaya','layout');
}
