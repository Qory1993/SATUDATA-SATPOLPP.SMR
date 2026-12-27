const bacaKop = () => cek(db.from('sd_pengaturan').select('*').eq('id', 1).single());

function elemenKop(k) {
  const kop = buat('div', undefined, { className: 'kop' });
  if (k.logo) kop.append(buat('img', undefined, { src: k.logo, alt: 'Logo' }));
  const teks = buat('div');
  teks.append(buat('strong', k.instansi), buat('div', k.alamat), buat('div', k.situs));
  kop.append(teks);
  return kop;
}

function elemenTtd(k, tanggal) {
  const blok = buat('div', undefined, { className: 'ttd' });
  const tgl = new Date((tanggal || new Date().toLocaleDateString('sv')) + 'T00:00:00')
    .toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  blok.append(buat('div', `${k.ttd_lokasi}, ${tgl}`), buat('div', k.ttd_jabatan),
    buat('div', k.ttd_nama || '........................................', { className: 'nama-ttd' }),
    buat('div', 'NIP. ' + k.ttd_nip));
  return blok;
}

// Perkecil gambar agar ringan disimpan
async function kecilkanLogo(berkas) {
  if (!['image/png', 'image/jpeg'].includes(berkas.type)) throw new Error('Logo harus PNG atau JPG');
  const gambar = await createImageBitmap(berkas);
  const skala = Math.min(1, 300 / Math.max(gambar.width, gambar.height));
  const kanvas = buat('canvas', undefined, { width: Math.round(gambar.width * skala), height: Math.round(gambar.height * skala) });
  kanvas.getContext('2d').drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
  return kanvas.toDataURL('image/png');
}

async function halamanPengaturan(nomor) {
  const isi = document.getElementById('isi');
  try {
    const k = await bacaKop();
    if (nomor !== urutanMuat) return;
    let logo = k.logo;
    const form = buat('form');
    form.innerHTML = `<h3>Kop laporan</h3>
      <label>Nama instansi (Enter untuk baris baru)<textarea name="instansi" rows="3" required></textarea></label>
      <label>Alamat<input name="alamat"></label>
      <label>Situs<input name="situs"></label>
      <label>Logo (PNG atau JPG)<input name="berkas" type="file" accept="image/png,image/jpeg"></label>
      <h3>Penanda tangan laporan</h3>
      <label>Lokasi<input name="ttd_lokasi"></label>
      <label>Jabatan<input name="ttd_jabatan"></label>
      <label>Nama<input name="ttd_nama"></label>
      <label>NIP<input name="ttd_nip" inputmode="numeric"></label>
      <p class="pesan" role="status"></p><button>Simpan</button> <button type="button">Hapus logo</button>`;
    const TTD = ['ttd_lokasi', 'ttd_jabatan', 'ttd_nama', 'ttd_nip'];
    ['instansi', 'alamat', 'situs', ...TTD].forEach((n) => { form.elements[n].value = k[n]; });
    form.querySelector('h3').textContent = 'Kop laporan';
    const pesan = form.querySelector('.pesan'), contoh = buat('div');
    const tampil = () => contoh.replaceChildren(elemenKop({ instansi: form.elements.instansi.value,
      alamat: form.elements.alamat.value, situs: form.elements.situs.value, logo }));
    form.oninput = tampil;
    form.elements.berkas.onchange = async () => {
      const f = form.elements.berkas.files[0];
      if (!f) return;
      try { logo = await kecilkanLogo(f); pesan.textContent = 'Klik Simpan untuk memakai logo ini.'; tampil(); }
      catch (e) { pesan.textContent = e.message; }
    };
    form.lastElementChild.onclick = () => { logo = null; form.elements.berkas.value = ''; pesan.textContent = 'Klik Simpan untuk menghapus logo.'; tampil(); };
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const { error } = await db.from('sd_pengaturan').update({ instansi: form.elements.instansi.value.trim(),
        alamat: form.elements.alamat.value.trim(), situs: form.elements.situs.value.trim(), logo,
        ...Object.fromEntries(TTD.map((n) => [n, form.elements[n].value.trim()])) }).eq('id', 1);
      pesan.textContent = error ? 'Gagal: ' + error.message : 'Tersimpan.';
    };
    tampil();
    isi.replaceChildren(kelolaPengguna(), form, contoh);
  } catch (e) {
    if (nomor === urutanMuat) isi.replaceChildren(buat('p', 'Gagal memuat: ' + e.message));
  }
}
