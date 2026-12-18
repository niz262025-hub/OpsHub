-- Proposed isolated commerce schema. Rehearse before deployment.
begin;

create table public.kebaya_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 120)
);
create table public.kebaya_collections (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 120)
);
create table public.kebaya_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  description text not null default '',
  category_id uuid references public.kebaya_categories(id),
  collection_id uuid references public.kebaya_collections(id),
  image_url text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.kebaya_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.kebaya_products(id),
  sku text not null unique,
  size text not null,
  colour text not null,
  price_sen integer not null check (price_sen > 0),
  stock integer not null default 0 check (stock >= 0),
  low_stock integer not null default 3 check (low_stock >= 0),
  unique(product_id, size, colour)
);
create table public.kebaya_vouchers (
  code text primary key check (code = upper(code)),
  discount_sen integer not null check (discount_sen > 0),
  active boolean not null default false,
  expires_at timestamptz
);
create table public.kebaya_settings (
  id boolean primary key default true check (id),
  brand text not null default 'Kebaya',
  shipping_sen integer check (shipping_sen >= 0)
);
insert into public.kebaya_settings(id) values(true);
create table public.kebaya_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  address jsonb not null check (jsonb_typeof(address) = 'object')
);
create table public.kebaya_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  request_id uuid not null,
  address jsonb not null,
  subtotal_sen integer not null check (subtotal_sen > 0),
  shipping_sen integer not null check (shipping_sen >= 0),
  discount_sen integer not null default 0 check (discount_sen >= 0),
  total_sen integer not null check (total_sen >= 0),
  voucher text,
  payment_status text not null default 'PENDING' check (payment_status in ('PENDING','PAID','FAILED','CANCELLED','REFUNDED')),
  order_status text not null default 'RESERVED' check (order_status in ('RESERVED','PROCESSING','SHIPPED','DELIVERED','CANCELLED')),
  provider text,
  provider_reference text unique,
  tracking_number text,
  courier text,
  reserved_until timestamptz not null default (now() + interval '30 minutes'),
  created_at timestamptz not null default now(),
  unique(user_id, request_id)
);
create table public.kebaya_order_lines (
  order_id uuid not null references public.kebaya_orders(id),
  variant_id uuid not null references public.kebaya_variants(id),
  sku text not null,
  product_name text not null,
  size text not null,
  colour text not null,
  quantity integer not null check (quantity > 0),
  price_sen integer not null check (price_sen > 0),
  primary key(order_id, variant_id)
);
create table public.kebaya_payment_events (
  provider text not null,
  event_id text not null,
  order_id uuid not null references public.kebaya_orders(id),
  created_at timestamptz not null default now(),
  primary key(provider,event_id)
);
create table public.kebaya_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.kebaya_orders(id),
  user_id uuid not null references auth.users(id),
  reason text not null check (length(trim(reason)) between 1 and 2000),
  state text not null default 'REQUESTED' check (state in ('REQUESTED','APPROVED','REJECTED','REFUNDED')),
  created_at timestamptz not null default now()
);
create table public.kebaya_audit (
  id bigint generated always as identity primary key,
  actor_id uuid,
  entity text not null,
  operation text not null,
  created_at timestamptz not null default now()
);

-- All access starts closed. Explicit grants and RLS policies follow.
do $block$
declare t text;
begin
  foreach t in array array['kebaya_categories','kebaya_collections','kebaya_products','kebaya_variants',
    'kebaya_vouchers','kebaya_settings','kebaya_addresses','kebaya_orders','kebaya_order_lines',
    'kebaya_payment_events','kebaya_returns','kebaya_audit'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
  end loop;
end;
$block$;
grant select on public.kebaya_categories, public.kebaya_collections, public.kebaya_products,
  public.kebaya_variants, public.kebaya_settings to anon, authenticated;
create policy category_read on public.kebaya_categories for select using (true);
create policy collection_read on public.kebaya_collections for select using (true);
create policy product_read on public.kebaya_products for select using (published or public.user_is_active_admin());
create policy variant_read on public.kebaya_variants for select using (
  public.user_is_active_admin() or exists(select 1 from public.kebaya_products p where p.id=product_id and p.published)
);
create policy settings_read on public.kebaya_settings for select using (true);
grant insert,update,delete on public.kebaya_categories, public.kebaya_collections,
  public.kebaya_products, public.kebaya_variants, public.kebaya_vouchers, public.kebaya_settings to authenticated;
grant select on public.kebaya_vouchers, public.kebaya_audit to authenticated;
do $block$
declare t text;
begin
  foreach t in array array['kebaya_categories','kebaya_collections','kebaya_products','kebaya_variants',
    'kebaya_vouchers','kebaya_settings'] loop
    execute format('create policy admin_write on public.%I for all to authenticated using (public.user_is_active_admin()) with check (public.user_is_active_admin())',t);
  end loop;
end;
$block$;
create policy audit_read on public.kebaya_audit for select to authenticated using(public.user_is_active_admin());
grant select,insert,update,delete on public.kebaya_addresses to authenticated;
create policy address_own on public.kebaya_addresses for all to authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select on public.kebaya_orders, public.kebaya_order_lines, public.kebaya_returns to authenticated;
create policy order_read on public.kebaya_orders for select to authenticated
  using(user_id=auth.uid() or public.user_is_active_admin());
create policy line_read on public.kebaya_order_lines for select to authenticated using (
  exists(select 1 from public.kebaya_orders o where o.id=order_id)
);
create policy return_read on public.kebaya_returns for select to authenticated
  using(user_id=auth.uid() or public.user_is_active_admin());

create function public.kebaya_audit_write() returns trigger language plpgsql security definer
set search_path = '' as $fn$
begin
  insert into public.kebaya_audit(actor_id,entity,operation) values(auth.uid(),tg_table_name,tg_op);
  return null;
end;
$fn$;
revoke all on function public.kebaya_audit_write() from public, anon, authenticated;
do $block$
declare t text;
begin
  foreach t in array array['kebaya_categories','kebaya_collections','kebaya_products','kebaya_variants',
    'kebaya_vouchers','kebaya_settings','kebaya_orders','kebaya_returns'] loop
    execute format('create trigger audit_change after insert or update or delete on public.%I for each row execute function public.kebaya_audit_write()',t);
  end loop;
end;
$block$;

-- The caller supplies variant IDs and quantities only. Prices and shipping come from the database.
create function public.kebaya_checkout(items jsonb, shipping_address jsonb, voucher_code text, request_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $fn$
declare
  buyer uuid := auth.uid();
  existing_id uuid;
  result_id uuid := gen_random_uuid();
  item record;
  variant public.kebaya_variants;
  product public.kebaya_products;
  shipping integer;
  subtotal bigint := 0;
  discount integer := 0;
begin
  if buyer is null then raise exception 'Authentication required'; end if;
  if request_key is null then raise exception 'Request key required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(buyer::text || request_key::text,0));
  select id into existing_id from public.kebaya_orders where user_id=buyer and request_id=request_key;
  if found then return existing_id; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 50 then
    raise exception 'Invalid cart';
  end if;
  if jsonb_typeof(shipping_address) is distinct from 'object'
    or coalesce(length(trim(shipping_address->>'name')),0) not between 1 and 160
    or coalesce(length(trim(shipping_address->>'line')),0) not between 1 and 400
    or coalesce(length(trim(shipping_address->>'postcode')),0) not between 1 and 20
    or coalesce(length(trim(shipping_address->>'phone')),0) not between 1 and 30 then
    raise exception 'Invalid shipping address';
  end if;
  select shipping_sen into shipping from public.kebaya_settings where id=true;
  if shipping is null then raise exception 'Shipping rate not configured'; end if;
  if exists(select 1 from jsonb_to_recordset(items) as x(variant_id uuid, quantity integer)
    where variant_id is null or quantity is null or quantity not between 1 and 100) then
    raise exception 'Invalid cart item';
  end if;
  if (select count(distinct variant_id) from jsonb_to_recordset(items) as x(variant_id uuid, quantity integer))
    <> jsonb_array_length(items) then raise exception 'Duplicate variant'; end if;
  if nullif(trim(voucher_code),'') is not null then
    select discount_sen into discount from public.kebaya_vouchers
      where code=upper(trim(voucher_code)) and active and (expires_at is null or expires_at>now());
    if not found then raise exception 'Invalid voucher'; end if;
  end if;
  -- Stable lock order prevents conflicting carts from locking variants in opposite order.
  for item in select * from jsonb_to_recordset(items) as x(variant_id uuid, quantity integer) order by variant_id loop
    select * into variant from public.kebaya_variants where id=item.variant_id for update;
    if not found then raise exception 'Variant unavailable'; end if;
    select * into product from public.kebaya_products where id=variant.product_id and published;
    if not found or variant.stock < item.quantity then raise exception 'Insufficient stock'; end if;
    subtotal := subtotal + variant.price_sen::bigint * item.quantity;
  end loop;
  if subtotal > 2000000000 or subtotal + shipping > 2147483647 then raise exception 'Order amount too large'; end if;
  discount := least(discount,subtotal)::integer;
  insert into public.kebaya_orders(id,user_id,request_id,address,subtotal_sen,shipping_sen,discount_sen,total_sen,voucher)
    values(result_id,buyer,request_key,shipping_address,subtotal::integer,shipping,discount,
      (subtotal+shipping-discount)::integer,nullif(upper(trim(voucher_code)),''));
  for item in select * from jsonb_to_recordset(items) as x(variant_id uuid, quantity integer) order by variant_id loop
    select * into variant from public.kebaya_variants where id=item.variant_id;
    select * into product from public.kebaya_products where id=variant.product_id;
    update public.kebaya_variants set stock=stock-item.quantity where id=variant.id;
    insert into public.kebaya_order_lines values(result_id,variant.id,variant.sku,product.name,
      variant.size,variant.colour,item.quantity,variant.price_sen);
  end loop;
  return result_id;
end;
$fn$;
revoke all on function public.kebaya_checkout(jsonb,jsonb,text,uuid) from public, anon;
grant execute on function public.kebaya_checkout(jsonb,jsonb,text,uuid) to authenticated;

create function public.kebaya_request_return(order_key uuid, reason_text text) returns uuid
language plpgsql security definer set search_path = '' as $fn$
declare result_id uuid;
begin
  if auth.uid() is null or not exists(select 1 from public.kebaya_orders
    where id=order_key and user_id=auth.uid() and order_status='DELIVERED' and payment_status='PAID') then
    raise exception 'Order not eligible';
  end if;
  insert into public.kebaya_returns(order_id,user_id,reason) values(order_key,auth.uid(),reason_text) returning id into result_id;
  return result_id;
end;
$fn$;
revoke all on function public.kebaya_request_return(uuid,text) from public, anon;
grant execute on function public.kebaya_request_return(uuid,text) to authenticated;

-- Scoped staff permissions. Only existing active platform admins can assign roles.
create table public.kebaya_staff (
  user_id uuid primary key references auth.users(id),
  scope text not null check (scope in ('CATALOG','FULFILLMENT')),
  enabled boolean not null default true
);
alter table public.kebaya_staff enable row level security;
revoke all on public.kebaya_staff from anon, authenticated;
grant select,insert,update on public.kebaya_staff to authenticated;
create policy staff_admin on public.kebaya_staff for all to authenticated
  using(public.user_is_active_admin()) with check(public.user_is_active_admin());
create function public.kebaya_has_role(required_scope text) returns boolean language sql stable security definer
set search_path = '' as $fn$
  select coalesce(public.user_is_active_admin(),false) or exists(
    select 1 from public.kebaya_staff s join public.profiles p on p.id=s.user_id
    where s.user_id=auth.uid() and s.enabled and s.scope=required_scope and p.account_status='ACTIVE'
  );
$fn$;
revoke all on function public.kebaya_has_role(text) from public, anon;
grant execute on function public.kebaya_has_role(text) to authenticated;
do $block$
declare t text;
begin
  foreach t in array array['kebaya_categories','kebaya_collections','kebaya_products','kebaya_variants','kebaya_vouchers','kebaya_settings'] loop
    execute format('create policy catalog_write on public.%I for all to authenticated using (public.kebaya_has_role(''CATALOG'')) with check (public.kebaya_has_role(''CATALOG''))',t);
  end loop;
end;
$block$;
create policy fulfillment_orders on public.kebaya_orders for select to authenticated using(public.kebaya_has_role('FULFILLMENT'));
create policy fulfillment_returns on public.kebaya_returns for select to authenticated using(public.kebaya_has_role('FULFILLMENT'));
create policy catalog_vouchers_read on public.kebaya_vouchers for select to authenticated using(public.kebaya_has_role('CATALOG'));
create trigger staff_audit after insert or update on public.kebaya_staff for each row execute function public.kebaya_audit_write();

create function public.kebaya_review_return(return_key uuid, decision text) returns void
language plpgsql security definer set search_path = '' as $fn$
begin
  if not public.kebaya_has_role('FULFILLMENT') then raise exception 'Authorization required'; end if;
  if decision not in ('APPROVED','REJECTED') then raise exception 'Invalid decision'; end if;
  update public.kebaya_returns set state=decision where id=return_key and state='REQUESTED';
  if not found then raise exception 'Request unavailable'; end if;
end;
$fn$;
revoke all on function public.kebaya_review_return(uuid,text) from public, anon;
grant execute on function public.kebaya_review_return(uuid,text) to authenticated;

-- Admin can manage fulfillment only after a verified payment.
create function public.kebaya_fulfill(order_key uuid, next_state text, courier_name text, tracking text)
returns void language plpgsql security definer set search_path = '' as $fn$
declare current_order public.kebaya_orders;
begin
  if not public.kebaya_has_role('FULFILLMENT') then raise exception 'Admin required'; end if;
  select * into current_order from public.kebaya_orders where id=order_key for update;
  if not found or current_order.payment_status <> 'PAID' then raise exception 'Paid order required'; end if;
  if not ((current_order.order_status='RESERVED' and next_state='PROCESSING')
    or (current_order.order_status='PROCESSING' and next_state='SHIPPED')
    or (current_order.order_status='SHIPPED' and next_state='DELIVERED')) then
    raise exception 'Invalid transition';
  end if;
  if next_state='SHIPPED' and (nullif(trim(tracking),'') is null or nullif(trim(courier_name),'') is null) then
    raise exception 'Courier and tracking required';
  end if;
  update public.kebaya_orders set order_status=next_state,
    courier=coalesce(nullif(trim(courier_name),''),courier),
    tracking_number=coalesce(nullif(trim(tracking),''),tracking_number) where id=order_key;
end;
$fn$;
revoke all on function public.kebaya_fulfill(uuid,text,text,text) from public, anon;
grant execute on function public.kebaya_fulfill(uuid,text,text,text) to authenticated;
commit;

-- Storage policies are applied with the commerce schema after rehearsal.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('kebaya-product-images','kebaya-product-images',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy kebaya_image_read on storage.objects for select using (
  bucket_id='kebaya-product-images' and (
    public.user_is_active_admin() or exists(select 1 from public.kebaya_products p where p.published and p.image_url=name)
  )
);
create policy kebaya_image_admin on storage.objects for all to authenticated
  using(bucket_id='kebaya-product-images' and public.kebaya_has_role('CATALOG'))
  with check(bucket_id='kebaya-product-images' and public.kebaya_has_role('CATALOG'));
commit;

-- Provider writes are restricted to the trusted server. A failed bill creation
-- remains claimed for manual reconciliation to avoid duplicate bills.
begin;
create function public.kebaya_claim_payment(order_key uuid, buyer_key uuid)
returns boolean language plpgsql security definer set search_path = '' as $fn$
begin
  update public.kebaya_orders set provider='TOYYIBPAY_CREATING'
  where id=order_key and user_id=buyer_key and payment_status='PENDING'
    and order_status='RESERVED' and provider is null and reserved_until>now();
  return found;
end;
$fn$;
create function public.kebaya_bind_payment(order_key uuid, bill_code text)
returns boolean language plpgsql security definer set search_path = '' as $fn$
begin
  update public.kebaya_orders set provider='TOYYIBPAY',provider_reference=bill_code
  where id=order_key and provider='TOYYIBPAY_CREATING' and payment_status='PENDING'
    and bill_code ~ '^[A-Za-z0-9]+$';
  return found;
end;
$fn$;
create function public.kebaya_record_payment(order_key uuid, bill_code text, event_key text,
  verified_amount integer, verified_status text)
returns boolean language plpgsql security definer set search_path = '' as $fn$
declare o public.kebaya_orders;
begin
  if verified_status not in ('PAID','FAILED') or nullif(event_key,'') is null then raise exception 'Invalid event'; end if;
  select * into o from public.kebaya_orders where id=order_key for update;
  if not found or o.provider is distinct from 'TOYYIBPAY' or o.provider_reference is distinct from bill_code
    or o.total_sen is distinct from verified_amount then raise exception 'Payment mismatch'; end if;
  if exists(select 1 from public.kebaya_payment_events where provider='TOYYIBPAY' and event_id=event_key and order_id=order_key) then
    return false;
  end if;
  if o.payment_status <> 'PENDING' or o.order_status <> 'RESERVED' then raise exception 'Invalid payment transition'; end if;
  insert into public.kebaya_payment_events(provider,event_id,order_id) values('TOYYIBPAY',event_key,order_key);
  update public.kebaya_orders set payment_status=verified_status,
    order_status=case when verified_status='FAILED' then 'CANCELLED' else order_status end where id=order_key;
  if verified_status='FAILED' then
    update public.kebaya_variants v set stock=v.stock+l.quantity from public.kebaya_order_lines l
      where l.order_id=order_key and l.variant_id=v.id;
  end if;
  return true;
end;
$fn$;
revoke all on function public.kebaya_claim_payment(uuid,uuid), public.kebaya_bind_payment(uuid,text),
  public.kebaya_record_payment(uuid,text,text,integer,text) from public, anon, authenticated;
grant execute on function public.kebaya_claim_payment(uuid,uuid), public.kebaya_bind_payment(uuid,text),
  public.kebaya_record_payment(uuid,text,text,integer,text) to service_role;
commit;

-- Trusted server access for provider reconciliation.
grant all on public.kebaya_orders, public.kebaya_order_lines, public.kebaya_payment_events, public.kebaya_variants to service_role;
