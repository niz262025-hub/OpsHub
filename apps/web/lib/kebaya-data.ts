import { createSupabaseServerClient } from './supabase-server';

export async function productImage(path: string | null) {
  if (!path) return null;
  const db = await createSupabaseServerClient();
  const { data } = await db.storage.from('kebaya-product-images').createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
