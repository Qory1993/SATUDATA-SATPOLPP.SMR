const BIDANG_PILIHAN = [[1, 'Sekretariat'], [3, 'Trantibum'], [2, 'PPUD'], [4, 'SDA'], [5, 'Linmas'], [0, 'Pimpinan (hanya lihat)']];

async function panggilPengguna(body) {
  const { data, error } = await db.functions.invoke('sd-pengguna', { body });
  if (error) {
    const rinci = await error.context?.json?.().catch(() => null);
    throw new Error(rinci?.error || error.message);
  }
  return data;
}

function kelolaPengguna() {
  const kotak = buat('div', undefined, { className: 'pengguna' });
  const pesan = buat('p', '', { className: 'pesan', role: 'status' });
  const daftar = buat('div', undefined, { className: 'gulir' });
  const pilihBidang = (awal) => {
    const s = buat('select');
    BIDANG_PILIHAN.forEach(([id, n]) => s.append(new Option(n, id)));
    if (awal !== undefined) s.value = awal ?? 0;
    return s;
  };
  const jalankan = async (kerja, sukses) => {
    pesan.textContent = 'Memproses…';
    try { await kerja(); await muat(); pesan.textContent = sukses; } catch (e) { pesan.textContent = 'Gagal: ' + e.message; }
  };
  const muat = async () => {
    const data = await panggilPengguna({ aksi: 'daftar' });
    const tabel = buat('table');
    const kepala = tabel.createTHead().insertRow();
    ['Nama pengguna', 'Bidang', 'Aktif', 'Kata sandi baru'].forEach((h) => kepala.append(buat('th', h)));
    const badan = tabel.createTBody();
    data.forEach((u) => {
      const tr = badan.insertRow();
      tr.insertCell().textContent = u.pengguna || u.nama;
      const bidang = pilihBidang(u.bidang_id);
      const aktif = buat('input', undefined, { type: 'checkbox', checked: u.aktif });
      aktif.setAttribute('aria-label', `Aktif: ${u.pengguna}`);
      const ubah = () => jalankan(() => panggilPengguna({ aksi: 'ubah', id: u.id, bidang_id: bidang.value, aktif: aktif.checked }), 'Tersimpan.');
      bidang.onchange = aktif.onchange = ubah;
      tr.insertCell().append(bidang);
      tr.insertCell().append(aktif);
      const sandi = buat('input', undefined, { type: 'password', autocomplete: 'new-password', minLength: 8 });
      sandi.setAttribute('aria-label', `Kata sandi baru: ${u.pengguna}`);
      const ganti = buat('button', 'Ganti', { type: 'button' });
      ganti.onclick = () => jalankan(() => panggilPengguna({ aksi: 'sandi', id: u.id, sandi: sandi.value }), 'Kata sandi diganti.');
      tr.insertCell().append(sandi, ganti);
    });
    daftar.replaceChildren(data.length ? tabel : buat('p', 'Belum ada akun.'));
  };

  const form = buat('form');
  form.innerHTML = `<h3>Tambah akun</h3>
    <label>Nama pengguna<input name="pengguna" autocomplete="off" required></label>
    <label>Kata sandi (minimal 8 karakter)<input name="sandi" type="password" autocomplete="new-password" minlength="8" required></label>
    <label>Bidang</label><button>Tambah akun</button>`;
  const bidangBaru = pilihBidang();
  bidangBaru.setAttribute('aria-label', 'Bidang');
  form.querySelector('button').before(bidangBaru);
  form.onsubmit = (ev) => {
    ev.preventDefault();
    jalankan(async () => {
      await panggilPengguna({ aksi: 'tambah', pengguna: form.elements.pengguna.value, sandi: form.elements.sandi.value, bidang_id: bidangBaru.value });
      form.reset();
    }, 'Akun ditambahkan.');
  };
  kotak.append(buat('h3', 'Kelola pengguna'), pesan, daftar, form);
  muat().catch((e) => { pesan.textContent = 'Gagal memuat: ' + e.message; });
  return kotak;
}
