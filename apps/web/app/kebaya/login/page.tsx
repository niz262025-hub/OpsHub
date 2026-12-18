import { kebayaLogin } from '@/lib/kebaya-actions';
export default async function Login({ searchParams }: { searchParams: Promise<{error?:string;notice?:string}> }) {
  const p = await searchParams;
  return <main><h1>Akaun pelanggan</h1>
    {p.error && <p role="alert">Log masuk atau pendaftaran gagal.</p>}
    {p.notice && <p className="notice">Semak e-mel untuk pengesahan akaun.</p>}
    <form className="stack card" action={kebayaLogin}>
      <label>Nama untuk pendaftaran<input name="name" autoComplete="name" maxLength={160}/></label>
      <label>E-mel<input name="email" type="email" required autoComplete="email"/></label>
      <label>Kata laluan<input name="password" type="password" required minLength={8} autoComplete="current-password"/></label>
      <div className="row"><button name="mode" value="login">Log masuk</button><button name="mode" value="register">Daftar</button></div>
    </form></main>;
}
