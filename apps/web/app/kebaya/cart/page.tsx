import { createSupabaseServerClient } from '@/lib/supabase-server';
import { CartForm } from '../CartControls';
import { saveAddress } from '@/lib/kebaya-actions';
export default async function Cart() {
  const db = await createSupabaseServerClient();
  const { data: { user } } = await db.auth.getUser();
  const { data } = user ? await db.from('kebaya_addresses').select('address').eq('user_id',user.id) : { data: [] };
  const addresses = (data ?? []).map(x => x.address as Record<string,string>);
  return <main><h1>Troli</h1><CartForm signedIn={!!user} addresses={addresses}/>
    {user && <details><summary>Simpan alamat baharu</summary><form action={saveAddress} className="stack card">
      {Object.entries({name:'Nama',line:'Alamat',postcode:'Poskod',phone:'Telefon'}).map(([k,label]) =>
        <label key={k}>{label}<input name={k} required maxLength={400}/></label>)}<button>Simpan</button>
    </form></details>}</main>;
}
