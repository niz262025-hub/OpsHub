-- Staging proposal. Review and rehearse before applying.
begin;

-- The order function owns this internal stock adjustment. Never expose it as an RPC.
create or replace function public.adjust_product_inventory_for_order(p_product_id uuid, p_quantity integer)
returns void language plpgsql security definer set search_path = public as $function$
declare previous_setting text;
begin
  if p_quantity is null or p_quantity <= 0 then raise exception 'Invalid quantity'; end if;
  previous_setting := current_setting('app.allow_product_inventory_adjustment', true);
  perform set_config('app.allow_product_inventory_adjustment', 'true', true);
  update public.products set quantity = quantity - p_quantity, updated_at = now()
    where id = p_product_id and quantity >= p_quantity;
  if not found then raise exception 'Insufficient inventory'; end if;
  perform set_config('app.allow_product_inventory_adjustment', coalesce(previous_setting, 'false'), true);
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_order_for_product(p_buyer_id uuid, p_product_id uuid, p_quantity integer)
 RETURNS orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  product_row public.products;
  created_order public.orders;
  order_total numeric(12,2);
begin
  if auth.uid() is null or not public.user_is_customer(auth.uid()) then
    raise exception 'Active customer authentication required';
  end if;

  if p_buyer_id is null then
    raise exception 'Buyer is required';
  end if;

  if auth.uid() is not null and auth.uid() <> p_buyer_id then
    raise exception 'Buyer mismatch';
  end if;

  select *
    into product_row
    from public.products
    where id = p_product_id
    for update;

  if product_row.id is null then
    raise exception 'Product not found';
  end if;

  if product_row.status <> 'PUBLISHED' or product_row.is_public = false then
    raise exception 'Product is not available for purchase';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Order quantity must be greater than zero';
  end if;

  if product_row.quantity < p_quantity then
    raise exception 'Insufficient inventory for this product';
  end if;

  order_total = public.calculate_order_total(product_row.price, p_quantity);

  insert into public.orders (
    buyer_id,
    seller_id,
    product_id,
    quantity,
    unit_price,
    subtotal,
    total,
    currency,
    order_status,
    payment_status
  ) values (
    p_buyer_id,
    product_row.seller_id,
    product_row.id,
    p_quantity,
    product_row.price,
    order_total,
    order_total,
    'USD',
    'PENDING_PAYMENT',
    'PENDING'
  ) returning * into created_order;

  perform public.adjust_product_inventory_for_order(product_row.id, p_quantity);

  return created_order;
end;
$function$
;

revoke all on function public.adjust_product_inventory_for_order(uuid, integer) from public, anon, authenticated;
revoke all on function public.order_inventory_locked(uuid, integer) from public, anon, authenticated;
revoke all on function public.create_customer_profile_for_user(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.bootstrap_staging_admin(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_staging_admin(uuid) to service_role;
revoke all on function public.create_order_for_product(uuid, uuid, integer) from public, anon;
grant execute on function public.create_order_for_product(uuid, uuid, integer) to authenticated;
commit;

