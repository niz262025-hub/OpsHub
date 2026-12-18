import Link from 'next/link';
import type { Metadata } from 'next';
import { kebayaLogout } from '@/lib/kebaya-actions';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const metadata: Metadata = {
  title: { default: 'Kebaya | OpsHub', template: '%s | Kebaya' },
  description: 'Terokai koleksi kebaya, pilihan saiz dan warna di butik OpsHub.',
};

export default async function KebayaLayout({ children }: { children: React.ReactNode }) {
  const db = await createSupabaseServerClient();
  const { data } = await db.auth.getUser();
  return <div className="kebaya">
    <style>{`
      .kebaya{min-height:100vh;background:#fffaf5;color:#352824;font-family:system-ui,sans-serif}
      .kebaya *{box-sizing:border-box}.kebaya header,.kebaya main{max-width:1150px;margin:auto;padding:20px}
      .kebaya header,.kebaya nav,.kebaya .row{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
      .kebaya header{justify-content:space-between;border-bottom:1px solid #e6d8ca}
      .kebaya a{color:#733c48;text-decoration:none}.kebaya a:hover{text-decoration:underline}
      .kebaya h1,.kebaya h2,.kebaya h3{font-family:Georgia,serif}.kebaya h1{font-size:clamp(2rem,5vw,4rem);margin:.4em 0}
      .kebaya .hero{background:#f0dfd7;border-radius:20px;padding:clamp(22px,5vw,64px);margin-bottom:24px}
      .kebaya .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:16px}
      .kebaya .card{background:white;border:1px solid #e6d8ca;border-radius:14px;padding:16px;min-width:0}
      .kebaya img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:10px;background:#eedfd5}
      .kebaya button,.kebaya .button{background:#733c48;color:white;border:0;padding:10px 16px;border-radius:8px;cursor:pointer;display:inline-block}
      .kebaya input,.kebaya select,.kebaya textarea{font:inherit;padding:9px;border:1px solid #cbbdb3;border-radius:7px;max-width:100%;background:white;color:#352824}
      .kebaya form.stack,.kebaya label{display:grid;gap:7px}.kebaya form.stack{gap:12px}.kebaya label{font-size:.92rem}
      .kebaya section{margin:24px 0}.kebaya small{color:#705e56}.kebaya .notice{padding:12px;background:#f2e5cf;border-radius:8px}
      .kebaya details{margin:10px 0}.kebaya summary{cursor:pointer;font-weight:600}
    `}</style>
    <header><Link href="/kebaya"><strong>OpsHub · Kebaya</strong></Link>
      <nav><Link href="/kebaya/cart">Troli</Link><Link href="/kebaya/orders">Pesanan</Link>
        <Link href="/kebaya/admin">Admin</Link>
        {data.user ? <form action={kebayaLogout}><button>Log keluar</button></form> : <Link href="/kebaya/login">Log masuk</Link>}
      </nav>
    </header>
    {children}
    <footer style={{maxWidth:1150,margin:"auto",padding:20}}><Link href="/kebaya/policies">Dasar kedai</Link></footer>
  </div>;
}
