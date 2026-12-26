const ID_BIDANG = { Sekretariat: 1, ...BIDANG_MENU };
let urutanTabel = 0;

const jumlahKolom = (baris, id) => {
  const isi = baris.map((b) => b.data[id]).filter((v) => v != null && v !== '');
  const angkaSemua = isi.every((v) => !Number.isNaN(Number(v)));
  return isi.length && angkaSemua ? angka(isi.reduce((s, v) => s + Number(v), 0)) : '';
};

// Kolom lama dipertahankan menurut nama; jika jumlahnya sama, perubahan dianggap ganti nama
function susunKolom(teks, lama = []) {
  const nama = [...new Set(teks.split('\n').map((t) => t.trim()).filter(Boolean))];
  return nama.map((n, i) => ({ nama: n,
    id: lama.find((k) => k.nama === n)?.id ?? (nama.length === lama.length && !nama.includes(lama[i].nama) ? lama[i].id : crypto.randomUUID()) }));
}

async function tabelKhusus(halamanNama, profil, tahun = new Date().getFullYear(), tw = Math.floor(new Date().getMonth() / 3) + 1) {
  const nomor = ++urutanTabel;
  const wadah = document.getElementById('tabel-khusus');
  wadah.replaceChildren();
  const bidang = ID_BIDANG[halamanNama];
  if (!bidang) return;
  const admin = profil.role === 'admin', boleh = admin || profil.bidang_id === bidang;
  const ulang = (t = tahun, q = tw) => tabelKhusus(halamanNama, profil, t, q);
  try {
    const tabel = await cek(db.from('sd_tabel').select('*').eq('bidang_id', bidang).order('id'));
    const semua = tabel.length ? await cek(db.from('sd_tabel_baris').select('*').in('tabel_id', tabel.map((t) => t.id))
      .eq('tahun', tahun).eq('triwulan', tw).order('id')) : [];
    if (nomor !== urutanTabel) return;
    const pesan = buat('p', '', { className: 'pesan', role: 'status' });
    const jalankan = async (kerja, muat = true) => {
      try { await kerja(); pesan.textContent = 'Tersimpan.'; if (muat) await ulang(); } catch (e) { pesan.textContent = 'Gagal: ' + e.message; }
    };
    const tombol = (teks, aksi, yakin) => {
      const b = buat('button', teks, { type: 'button' });
      b.onclick = () => { if (yakin && b.textContent === teks) b.textContent = yakin; else aksi(); };
      return b;
    };
    const jendela = buat('dialog'), form = buat('form');
    jendela.append(form);
    const bukaForm = (t) => {
      form.innerHTML = '<h3></h3><label>Nama tabel<input name="nama" required></label><label>Nama kolom (satu per baris)<textarea name="kolom" rows="6" required></textarea></label><p class="pesan"></p><button>Simpan</button> <button type="button">Batal</button>';
      form.querySelector('h3').textContent = t ? 'Ubah tabel' : 'Buat tabel';
      form.elements.nama.value = t?.nama ?? '';
      form.elements.kolom.value = t?.kolom.map((k) => k.nama).join('\n') ?? '';
      form.lastElementChild.onclick = () => jendela.close();
      form.onsubmit = async (ev) => {
        ev.preventDefault();
        const isi = { nama: form.elements.nama.value.trim(), kolom: susunKolom(form.elements.kolom.value, t?.kolom) };
        try {
          await cek(t ? db.from('sd_tabel').update(isi).eq('id', t.id) : db.from('sd_tabel').insert({ ...isi, bidang_id: bidang }));
          jendela.close();
          await ulang();
        } catch (e) { form.querySelector('.pesan').textContent = 'Gagal: ' + e.message; }
      };
      jendela.showModal();
    };

    const bagian = [];
    if (tabel.length) {
      const y = new Date().getFullYear();
      const pT = buat('select'), pQ = buat('select');
      [y + 1, y, y - 1, y - 2].forEach((t) => pT.append(new Option(t, t)));
      [1, 2, 3, 4].forEach((q) => pQ.append(new Option('Triwulan ' + q, q)));
      pT.value = tahun; pQ.value = tw;
      pT.onchange = pQ.onchange = () => ulang(Number(pT.value), Number(pQ.value));
      bagian.push(buat('h3', 'Tabel tambahan'), pT, pQ, pesan);
    }
    tabel.forEach((t) => {
      const baris = semua.filter((b) => b.tabel_id === t.id);
      const el = buat('table');
      const kepala = el.createTHead().insertRow();
      ['No', ...t.kolom.map((k) => k.nama), ...(boleh ? ['Kelola'] : [])].forEach((h) => kepala.append(buat('th', h)));
      const badan = el.createTBody(), kaki = el.createTFoot().insertRow();
      const segarkan = () => kaki.replaceChildren(buat('th', 'Total'), ...t.kolom.map((k) => buat('th', jumlahKolom(baris, k.id))), ...(boleh ? [buat('th', '')] : []));
      baris.forEach((b, n) => {
        const tr = badan.insertRow();
        tr.insertCell().textContent = n + 1;
        t.kolom.forEach((k) => {
          const input = buat('input', undefined, { value: b.data[k.id] ?? '', disabled: !boleh });
          input.setAttribute('aria-label', `${k.nama}, baris ${n + 1}`);
          input.onchange = () => jalankan(async () => {
            b.data[k.id] = input.value.trim();
            await cek(db.from('sd_tabel_baris').update({ data: b.data }).eq('id', b.id));
            segarkan();
          }, false);
          tr.insertCell().append(input);
        });
        if (boleh) tr.insertCell().append(tombol('Hapus', () => jalankan(() => cek(db.from('sd_tabel_baris').delete().eq('id', b.id))), 'Yakin?'));
      });
      segarkan();
      const gulir = buat('div', undefined, { className: 'gulir' });
      gulir.append(el);
      bagian.push(buat('h4', t.nama), gulir);
      if (boleh) bagian.push(tombol('Tambah baris', () => jalankan(() => cek(db.from('sd_tabel_baris').insert({ tabel_id: t.id, tahun, triwulan: tw })))));
      if (admin) bagian.push(tombol('Ubah tabel/kolom', () => bukaForm(t)),
        tombol('Hapus tabel', () => jalankan(() => cek(db.from('sd_tabel').delete().eq('id', t.id))), 'Yakin? Semua data tabel hilang'));
    });
    if (admin) bagian.push(buat('p'), tombol('Buat tabel baru', () => bukaForm()), jendela);
    wadah.replaceChildren(...bagian);
  } catch (e) {
    if (nomor === urutanTabel) wadah.replaceChildren(buat('p', 'Tabel tambahan gagal dimuat: ' + e.message));
  }
}
