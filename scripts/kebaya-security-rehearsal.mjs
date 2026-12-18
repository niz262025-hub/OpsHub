import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const db=new PGlite({extensions:{pgcrypto}});
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$;
    create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner uuid);
    create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
    alter table storage.objects enable row level security;`);
  for (const file of (await readdir('supabase/migrations')).filter(x=>x.endsWith('.sql') && !x.startsWith('202612')).sort()) {
    // PostgreSQL requires enum additions to commit before they are used.
    if (file.startsWith('202609010001')) await db.exec("alter type user_role add value if not exists 'CUSTOMER'");
    await db.exec(await readFile('supabase/migrations/'+file,'utf8'));
  }
  await db.exec(await readFile('supabase/migrations/20261218220149_kebaya_legacy_rpc_hardening.sql','utf8'));
  for (const name of ['adjust_product_inventory_for_order(uuid,integer)','order_inventory_locked(uuid,integer)',
    'create_customer_profile_for_user(uuid,text,text,text,text)','bootstrap_staging_admin(uuid)']) {
    for (const role of ['anon','authenticated']) {
      const r=await db.query('select has_function_privilege($1,$2,\'EXECUTE\') as allowed',[role,'public.'+name]);
      assert.equal(r.rows[0].allowed,false,role+' '+name);
    }
  }
  for (const [role,expected] of [['anon',false],['authenticated',true]]) {
    const r=await db.query("select has_function_privilege($1,'public.create_order_for_product(uuid,uuid,integer)','EXECUTE') as allowed",[role]);
    assert.equal(r.rows[0].allowed,expected);
  }
  console.log('PASS legacy migration replay and security grants (10 assertions)');
} finally { await db.close(); }
