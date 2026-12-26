async function masuk(email, sandi) {
  if (!email.includes('@')) email = email.toLowerCase() + '@pidi.local';
  const { error } = await db.auth.signInWithPassword({ email, password: sandi });
  if (!error) return;
  throw new Error(error.message === 'Invalid login credentials'
    ? 'Nama pengguna atau kata sandi salah.'
    : 'Tidak bisa masuk: ' + error.message);
}

async function keluar() {
  await db.auth.signOut();
}

// null = belum login
async function profilSaya() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return null;
  const { data, error } = await db.from('profiles')
    .select('nama, role, bidang_id, aktif').eq('id', session.user.id).single();
  if (error) throw new Error('Profil tidak bisa dibaca. Coba muat ulang halaman.');
  let bidang = null;
  if (data.aktif && data.bidang_id) {
    const hasil = await db.from('bidang').select('nama').eq('id', data.bidang_id).single();
    bidang = hasil.data?.nama ?? null;
  }
  return { ...data, bidang };
}
