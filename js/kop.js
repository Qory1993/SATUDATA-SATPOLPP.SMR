const bacaKop = () => cek(db.from('sd_pengaturan').select('*').eq('id', 1).single());

function elemenKop(k) {
  const kop = buat('div', undefined, { className: 'kop' });
  if (k.logo) kop.append(buat('img', undefined, { src: k.logo, alt: 'Logo' }));
  const teks = buat('div');
  teks.append(buat('strong', k.instansi), buat('div', k.alamat), buat('div', k.situs));
  kop.append(teks);
  return kop;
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
      <label>Nama instansi<input name="instansi" required></label>
      <label>Alamat<input name="alamat"></label>
      <label>Situs<input name="situs"></label>
      <label>Logo (PNG atau JPG)<input name="berkas" type="file" accept="image/png,image/jpeg"></label>
      <p class="pesan" role="status"></p><button>Simpan</button> <button type="button">Hapus logo</button>`;
    ['instansi', 'alamat', 'situs'].forEach((n) => { form.elements[n].value = k[n]; });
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
        alamat: form.elements.alamat.value.trim(), situs: form.elements.situs.value.trim(), logo }).eq('id', 1);
      pesan.textContent = error ? 'Gagal: ' + error.message : 'Tersimpan.';
    };
    tampil();
    isi.replaceChildren(form, contoh);
  } catch (e) {
    if (nomor === urutanMuat) isi.replaceChildren(buat('p', 'Gagal memuat: ' + e.message));
  }
}
