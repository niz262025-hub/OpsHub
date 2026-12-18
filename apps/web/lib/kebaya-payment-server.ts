import 'server-only';
import { createClient } from '@supabase/supabase-js';

export function paymentConfig() {
  // Sandbox is the only supported environment in this candidate.
  const secret=process.env.TOYYIBPAY_SANDBOX_SECRET;
  const category=process.env.TOYYIBPAY_SANDBOX_CATEGORY;
  const origin=process.env.KEBAYA_PUBLIC_ORIGIN;
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url=process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (process.env.KEBAYA_PAYMENTS_MODE !== 'sandbox' || !secret || !category || !origin || !service || !url) return null;
  let parsed: URL;
  try { parsed=new URL(origin); } catch { return null; }
  if (parsed.protocol!=='https:' || parsed.pathname!=='/' || parsed.search || parsed.hash) return null;
  return {secret,category,origin:parsed.origin, db:createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}})};
}

export async function toyyibApi(method: 'createBill' | 'getBillTransactions', data: Record<string,string>) {
  const response=await fetch('https://dev.toyyibpay.com/index.php/api/'+method,{
    method:'POST',body:new URLSearchParams(data),cache:'no-store',signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Provider unavailable');
  return response.json() as Promise<unknown>;
}
