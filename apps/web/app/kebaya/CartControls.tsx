'use client';
import { useEffect, useState } from 'react';
import { type CartItem, validCart, formatMYR, checkoutItems } from '@/lib/kebaya';
import { kebayaCheckout } from '@/lib/kebaya-actions';
import { useRouter } from 'next/navigation';

const key = 'opshub-kebaya-cart-v1';
function read(): CartItem[] {
  try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); return validCart(value) ? value : []; }
  catch { return []; }
}
function write(items: CartItem[]) { localStorage.setItem(key, JSON.stringify(items)); }
export function AddVariant({ item, stock }: { item: CartItem; stock: number }) {
  const [message,setMessage] = useState('');
  return <div><button disabled={stock < 1} onClick={() => {
    const cart = read(); const existing = cart.find(x => x.variantId === item.variantId);
    if (existing) { if (existing.quantity >= Math.min(stock,100)) { setMessage('Had stok dicapai.'); return; } existing.quantity++; }
    else { if (cart.length >= 50) { setMessage('Troli penuh.'); return; } cart.push(item); }
    write(cart); setMessage('Ditambah ke troli.');
  }}>Tambah ke troli</button> <span role="status">{message}</span></div>;
}
export function ClearCart() {
  useEffect(() => { localStorage.removeItem(key); sessionStorage.removeItem('kebaya-request'); }, []);
  return null;
}
export function CartForm({ signedIn, addresses }: { signedIn: boolean; addresses: Record<string,string>[] }) {
  const [cart,setCart] = useState<CartItem[]>([]);
  const [address,setAddress] = useState<Record<string,string>>({name:'',line:'',postcode:'',phone:''});
  const [voucher,setVoucher] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const router = useRouter();
  useEffect(() => setCart(read()), []);
  function change(items: CartItem[]) { setCart(items); write(items); sessionStorage.removeItem('kebaya-request'); }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!cart.length || busy) return;
    setBusy(true); setError('');
    let request = sessionStorage.getItem('kebaya-request');
    if (!request) { request = crypto.randomUUID(); sessionStorage.setItem('kebaya-request',request); }
    try {
      const result = await kebayaCheckout(checkoutItems(cart),address,voucher,request);
      if ('error' in result) setError(result.error ?? 'Checkout gagal.');
      else router.push('/kebaya/orders/'+result.orderId+'?created=1');
    } catch { setError('Checkout gagal. Sila cuba semula.'); }
    finally { setBusy(false); }
  }
  return <><section className="card"><h2>Item</h2>{cart.map(x => <div className="row" key={x.variantId}>
    <span>{x.name} · {x.size} · {x.colour}</span><span>{formatMYR(x.priceSen)}</span>
    <input aria-label="Kuantiti" type="number" min="1" max="100" value={x.quantity}
      onChange={e => { const quantity=Number(e.target.value); if(Number.isInteger(quantity)&&quantity>=1&&quantity<=100)
        change(cart.map(y => y.variantId===x.variantId ? {...y,quantity} : y)); }}/>
    <button onClick={() => change(cart.filter(y => y.variantId!==x.variantId))}>Buang</button>
  </div>)}{!cart.length && <p>Troli kosong.</p>}
  <p>Anggaran subtotal {formatMYR(cart.reduce((n,x) => n+x.priceSen*x.quantity,0))}</p></section>
  {signedIn ? <form className="stack card" onSubmit={submit}><h2>Alamat penghantaran</h2>
    {addresses.length > 0 && <label>Alamat disimpan<select defaultValue="" onChange={e => {
      const a=addresses[Number(e.target.value)]; if(a) setAddress(a);
    }}><option value="" disabled>Pilih alamat</option>{addresses.map((a,i)=><option key={i} value={i}>{a.line} {a.postcode}</option>)}</select></label>}
    {Object.entries({name:'Nama',line:'Alamat penuh',postcode:'Poskod',phone:'Telefon'}).map(([k,label]) =>
      <label key={k}>{label}<input required value={address[k] ?? ''} onChange={e => {
        setAddress({...address,[k]:e.target.value}); sessionStorage.removeItem('kebaya-request');
      }}/></label>)}
    <label>Kod baucar<input value={voucher} onChange={e => {setVoucher(e.target.value);sessionStorage.removeItem('kebaya-request');}}/></label>
    {error && <p role="alert">{error}</p>}<button disabled={busy || !cart.length}>Cipta pesanan</button>
  </form> : <p><a href="/kebaya/login">Log masuk untuk checkout</a></p>}</>;
}
