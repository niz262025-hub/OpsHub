export type CartItem = { variantId: string; name: string; size: string; colour: string; priceSen: number; quantity: number };

export function formatMYR(sen: number) {
  return 'RM ' + (sen / 100).toFixed(2);
}

export function validCart(value: unknown): value is CartItem[] {
  if (!Array.isArray(value) || value.length > 50) return false;
  const ids = new Set<string>();
  return value.every((item: unknown) => {
    if (!item || typeof item !== 'object') return false;
    const x = item as CartItem;
    if (typeof x.variantId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x.variantId)
      || ids.has(x.variantId) || !Number.isInteger(x.quantity) || x.quantity < 1 || x.quantity > 100
      || !Number.isSafeInteger(x.priceSen) || x.priceSen < 1
      || typeof x.name !== 'string' || typeof x.size !== 'string' || typeof x.colour !== 'string') return false;
    ids.add(x.variantId);
    return true;
  });
}

export function checkoutItems(cart: CartItem[]) {
  return cart.map(({ variantId, quantity }) => ({ variant_id: variantId, quantity }));
}
