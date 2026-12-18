-- Only release expired reservations for which no provider bill was started.
-- Provider-linked reservations require verified reconciliation before release.
create function public.kebaya_release_expired(order_key uuid) returns boolean
language plpgsql security definer set search_path = '' as $fn$
declare o public.kebaya_orders; line record;
begin
  if not public.kebaya_has_role('FULFILLMENT') then raise exception 'Admin required'; end if;
  select * into o from public.kebaya_orders where id=order_key for update;
  if not found or o.order_status<>'RESERVED' or o.payment_status<>'PENDING'
    or o.provider is not null or o.reserved_until>now() then return false; end if;
  for line in select variant_id,quantity from public.kebaya_order_lines
    where order_id=order_key order by variant_id loop
    update public.kebaya_variants set stock=stock+line.quantity where id=line.variant_id;
    if not found then raise exception 'Missing variant'; end if;
  end loop;
  update public.kebaya_orders set order_status='CANCELLED',payment_status='CANCELLED' where id=order_key;
  return true;
end;
$fn$;
revoke all on function public.kebaya_release_expired(uuid) from public,anon;
grant execute on function public.kebaya_release_expired(uuid) to authenticated;
