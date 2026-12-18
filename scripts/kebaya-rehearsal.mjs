import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

// Local synthetic database only. No hosted connections or real customer data.
const db = new PGlite();
const buyer='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const request='33333333-3333-4333-8333-333333333333';
const address={name:'Test',line:'Test street',postcode:'12345',phone:'000000000'};
async function identity(uid='',admin='') {
  await db.exec('reset role');
  await db.query("select set_config('test.uid',$1,false),set_config('test.admin',$2,false)",[uid,admin]);
  await db.exec('set role authenticated');
}
async function one(sql,args=[]) { return (await db.query(sql,args)).rows[0]; }
let checks=0;
async function check(name,fn) { await fn(); checks++; console.log('PASS '+name); }
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key); create table public.profiles(id uuid primary key, account_status text);
    grant usage on schema auth to authenticated, anon;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create function public.user_is_active_admin() returns boolean language sql stable as $$ select coalesce(current_setting('test.admin',true),'')='yes' $$;
    create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;`);
  await db.exec(await readFile('supabase/migrations/20261218220155_kebaya_commerce_checkpoint_03.sql','utf8'));
  await db.exec(await readFile('supabase/migrations/20261218222042_kebaya_expired_reservations.sql','utf8'));
  await db.query('insert into auth.users values($1),($2)',[buyer,other]);
  const product=(await one("insert into kebaya_products(name,published) values('Test kebaya',true) returning id")).id;
  const variant=(await one("insert into kebaya_variants(product_id,sku,size,colour,price_sen,stock) values($1,'TEST','M','Red',12500,2) returning id",[product])).id;
  await db.exec('update kebaya_settings set shipping_sen=800');
  const items=JSON.stringify([{variant_id:variant,quantity:2}]);
  async function checkout(key=request,cart=items) {
    return one('select kebaya_checkout($1::jsonb,$2::jsonb,null,$3::uuid) as id',[cart,JSON.stringify(address),key]);
  }
  await check('anonymous cannot checkout',async()=>{
    await db.exec('set role anon'); await assert.rejects(()=>checkout()); await db.exec('reset role');
  });
  await identity(buyer);
  let order;
  await check('server calculates price and reserves stock',async()=>{
    order=(await checkout()).id;
    assert.equal((await one('select total_sen from kebaya_orders where id=$1',[order])).total_sen,25800);
    assert.equal((await one('select stock from kebaya_variants where id=$1',[variant])).stock,0);
  });
  await check('repeat request is idempotent',async()=>assert.equal((await checkout()).id,order));
  await check('oversell rejected',async()=>await assert.rejects(()=>checkout('44444444-4444-4444-8444-444444444444')));
  await check('customer cannot change stock',async()=> {
    await db.query('update kebaya_variants set stock=50 where id=$1',[variant]);
    assert.equal((await one('select stock from kebaya_variants where id=$1',[variant])).stock,0);
  });
  await check('customer cannot release reservations',async()=>await assert.rejects(()=>one('select kebaya_release_expired($1)',[order])));
  await check('customer cannot fulfill',async()=>await assert.rejects(()=>one("select kebaya_fulfill($1,'PROCESSING','','')",[order])));
  await identity(other);
  await check('other customer cannot read order or lines',async()=>{
    assert.equal((await db.query('select * from kebaya_orders where id=$1',[order])).rows.length,0);
    assert.equal((await db.query('select * from kebaya_order_lines where order_id=$1',[order])).rows.length,0);
  });
  await check('return requires owned delivered paid order',async()=>await assert.rejects(()=>one('select kebaya_request_return($1,$2)',[order,'test'])));
  await identity(buyer,'yes');
  await check('admin cannot fulfill unpaid order',async()=>await assert.rejects(()=>one("select kebaya_fulfill($1,'PROCESSING','','')",[order])));
  await db.exec('reset role; set role service_role');
  await check('server claims payment once',async()=>{
    assert.equal((await one('select kebaya_claim_payment($1,$2) as ok',[order,buyer])).ok,true);
    assert.equal((await one('select kebaya_claim_payment($1,$2) as ok',[order,buyer])).ok,false);
  });
  await check('server binds bill',async()=>assert.equal((await one("select kebaya_bind_payment($1,'bill123') as ok",[order])).ok,true));
  await check('amount mismatch rejected',async()=>await assert.rejects(()=>one("select kebaya_record_payment($1,'bill123','event1',1,'PAID')",[order])));
  await check('verified payment recorded once',async()=>{
    assert.equal((await one("select kebaya_record_payment($1,'bill123','event1',25800,'PAID') as ok",[order])).ok,true);
    assert.equal((await one("select kebaya_record_payment($1,'bill123','event1',25800,'PAID') as ok",[order])).ok,false);
  });
  await identity(buyer,'yes');
  await check('paid fulfillment follows ordered states',async()=>{
    await one("select kebaya_fulfill($1,'PROCESSING','','')",[order]);
    await assert.rejects(()=>one("select kebaya_fulfill($1,'SHIPPED','','')",[order]));
    await one("select kebaya_fulfill($1,'SHIPPED','Test courier','TEST123')",[order]);
    await one("select kebaya_fulfill($1,'DELIVERED','','')",[order]);
    assert.equal((await one('select order_status from kebaya_orders where id=$1',[order])).order_status,'DELIVERED');
  });
  await identity(buyer);
  await check('owner can request return',async()=>assert.ok((await one("select kebaya_request_return($1,'Test reason') as id",[order])).id));
  await check('customer cannot record payment',async()=>await assert.rejects(()=>one("select kebaya_record_payment($1,'bill123','event2',25800,'PAID')",[order])));
  await identity(buyer,'yes');
  await check('delivered orders cannot be released',async()=>{
    // The first order is already delivered, so it must never be released.
    assert.equal((await one('select kebaya_release_expired($1) as ok',[order])).ok,false);
  });
  await db.exec('reset role');
  await db.exec('update kebaya_variants set stock=2');
  await identity(buyer);
  const expired=(await checkout('55555555-5555-4555-8555-555555555555',JSON.stringify([{variant_id:variant,quantity:1}]))).id;
  await db.exec('reset role');
  await db.query("update kebaya_orders set reserved_until=now()-interval '1 minute' where id=$1",[expired]);
  await identity(buyer,'yes');
  await check('expired reservation restores stock once',async()=>{
    assert.equal((await one('select kebaya_release_expired($1) as ok',[expired])).ok,true);
    assert.equal((await one('select kebaya_release_expired($1) as ok',[expired])).ok,false);
    assert.equal((await one('select stock from kebaya_variants where id=$1',[variant])).stock,2);
  });
  await db.exec('reset role');
  await identity(buyer);
  const linked=(await checkout('66666666-6666-4666-8666-666666666666',JSON.stringify([{variant_id:variant,quantity:1}]))).id;
  await db.exec('reset role; set role service_role');
  await one('select kebaya_claim_payment($1,$2)',[linked,buyer]);
  await db.exec('reset role');
  await db.query("update kebaya_orders set reserved_until=now()-interval '1 minute' where id=$1",[linked]);
  await identity(buyer,'yes');
  await check('provider-linked reservations require reconciliation',async()=>{
    assert.equal((await one('select kebaya_release_expired($1) as ok',[linked])).ok,false);
    assert.equal((await one('select stock from kebaya_variants where id=$1',[variant])).stock,1);
  });
  await db.exec('reset role');
  await check('isolated synthetic snapshot restores',async()=>{
    const snapshot=await db.dumpDataDir();
    const restored=new PGlite({loadDataDir:snapshot});
    try {
      const result=await restored.query('select total_sen,order_status from kebaya_orders where id=$1',[order]);
      assert.deepEqual(result.rows[0],{total_sen:25800,order_status:'DELIVERED'});
    } finally { await restored.close(); }
  });
  console.log('Synthetic checks passed: '+checks);
} finally { await db.close(); }
