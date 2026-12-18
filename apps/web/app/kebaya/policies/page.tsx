import type { Metadata } from 'next';
export const metadata: Metadata = { title:'Dasar kedai', robots:{index:false,follow:false} };
export default function Policies() {
  return <main><h1>Dasar kedai</h1>
    <p className="notice">Draf untuk semakan pemilik. Lengkapkan butiran sebelum pelancaran.</p>
    <section><h2>Privasi</h2><p>Maklumat hubungan dan alamat digunakan untuk memproses pesanan, penghantaran dan permintaan sokongan. Penyedia pembayaran mengendalikan maklumat pembayaran melalui saluran mereka.</p>
      <p>Butiran pengawal data, tempoh penyimpanan dan saluran permintaan privasi perlu dilengkapkan oleh pemilik.</p></section>
    <section><h2>Terma pembelian</h2><p>Harga dan caj penghantaran dipaparkan semasa checkout. Pengesahan pembayaran dibuat melalui penyedia pembayaran. Hubungi kedai jika terdapat kesilapan pesanan.</p></section>
    <section><h2>Penghantaran</h2><p>Status dan nombor penjejakan dipaparkan dalam sejarah pesanan apabila tersedia. Kawasan liputan, anggaran masa dan kadar penghantaran perlu disahkan oleh pemilik.</p></section>
    <section><h2>Pulangan dan bayaran balik</h2><p>Hantar permohonan melalui halaman pesanan. Permohonan tertakluk kepada semakan kedai. Tempoh kelayakan, kos pemulangan dan kaedah bayaran balik perlu ditetapkan sebelum jualan dibuka.</p></section>
    <section><h2>Hubungi kedai</h2><p>Nama perniagaan dan saluran sokongan belum ditetapkan.</p></section>
  </main>;
}
