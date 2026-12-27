const BIDANG_MENU = { Trantibum: 3, PPUD: 2, SDA: 4, Linmas: 5 };
let urutanMuat = 0;

function buat(tag, teks, attr = {}) {
  const e = Object.assign(document.createElement(tag), attr);
  if (teks !== undefined) e.textContent = teks;
  return e;
}
const angka = (v) => v === null || v === undefined ? '' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: 2 });

async function cek(janji) {
  const { data, error } = await janji;
  if (error) throw new Error(error.message);
  return data;
}

async function halaman(nama, profil, tahun = new Date().getFullYear()) {
  const nomor = ++urutanMuat;
  const isi = document.getElementById('isi');
  const bidang = BIDANG_MENU[nama];
  if (nama === 'Pengaturan' && profil.role === 'admin') return halamanPengaturan(nomor);
  if (nama === 'Data Integrasi') return halamanIntegrasi(nomor);
  if (nama === 'Dashboard') return halamanDashboard(nomor);
  if (nama === 'Pelaporan') return halamanLaporan(nomor);
  if (nama === 'Sekretariat') {
    const pilihT = buat('select');
    for (let t = new Date().getFullYear() + 1; t >= 2024; t--) pilihT.append(new Option(t, t, false, t === tahun));
    pilihT.onchange = () => halaman(nama, profil, Number(pilihT.value));
    const rekap = await halamanRekap(['pegawai', 'sarpras', 'anggaran'], profil, tahun);
    if (nomor === urutanMuat) isi.replaceChildren(pilihT, rekap);
    return;
  }
  if (!bidang) return isi.replaceChildren(buat('p', 'Halaman ini diisi pada tahap berikutnya.'));
  isi.replaceChildren(buat('p', 'Memuat data…'));
  try {
    const admin = profil.role === 'admin';
    const bolehIsi = admin || profil.bidang_id === bidang;
    const ind = await cek(db.from('sd_indikator').select('*').eq('bidang_id', bidang).eq('aktif', true).order('urutan').order('id'));
    const utama = (i) => i.satuan === '%' || i.satuan === 'Rasio';
    const urut = [], nomorInd = {};
    ind.filter(utama).forEach((p, n) => {
      urut.push(p); nomorInd[p.id] = `${n + 1}`;
      ind.filter((c) => !utama(c) && c.induk_id === p.id).forEach((c, m) => { urut.push(c); nomorInd[c.id] = `${n + 1}.${m + 1}`; });
    });
    ind.filter((i) => !urut.includes(i)).forEach((i, n) => { urut.push(i); nomorInd[i.id] = `L.${n + 1}`; });
    ind.splice(0, ind.length, ...urut);
    const rujukan = ind.flatMap((i) => [i.pembilang_id, i.pembilang2_id, i.penyebut_id]).filter((x) => x && !ind.some((i) => i.id === x));
    const luar = rujukan.length ? await cek(db.from('sd_indikator').select('*').in('id', rujukan)) : [];
    const semuaInd = Object.fromEntries([...ind, ...luar].map((i) => [i.id, i]));
    const nilai = await cek(db.from('sd_nilai').select('indikator_id,triwulan,realisasi')
      .eq('tahun', tahun).in('indikator_id', Object.keys(semuaInd)));
    const usulan = await cek(db.from('sd_usulan').select('*').eq('bidang_id', bidang).order('id', { ascending: false }).limit(20));
    if (nomor !== urutanMuat) return;
    const muatUlang = (t = tahun) => halaman(nama, profil, t);
    const pesan = buat('p', '', { className: 'pesan', role: 'status' });
    const jalankan = async (kerja) => {
      pesan.textContent = '';
      try { await kerja(); } catch (e) { pesan.textContent = 'Gagal: ' + e.message; }
    };

    const pilihTahun = buat('select');
    for (let t = new Date().getFullYear() + 1; t >= 2024; t--) pilihTahun.append(new Option(t, t, false, t === tahun));
    pilihTahun.onchange = () => muatUlang(Number(pilihTahun.value));
    const label = buat('label', 'Tahun ');
    label.append(pilihTahun);

    const data = {};
    nilai.forEach((n) => { (data[n.indikator_id] ||= {})[n.triwulan] = n.realisasi; });
    const hasil = (i, ambil) => {
      const a = ambil(i.pembilang_id), a2 = i.pembilang2_id ? ambil(i.pembilang2_id) : 0, b = ambil(i.penyebut_id);
      return a == null || a2 == null || !Number(b) ? null : (Number(a) + Number(a2)) / b * i.pengali;
    };
    const rumus = (i, tw) => hasil(i, (id) => data[id]?.[tw]);
    const total = (i) => {
      if (i.penyebut_id) return hasil(i, (id) => semuaInd[id] ? total(semuaInd[id]) : null);
      const v = [1, 2, 3, 4].map((t) => data[i.id]?.[t]).filter((x) => x != null);
      if (!v.length) return null;
      return i.cara_hitung === 'jumlah' ? v.reduce((s, x) => s + Number(x), 0) : v.at(-1);
    };

    const tabel = buat('table');
    const kepala = tabel.createTHead().insertRow();
    ['No', 'Indikator', 'Sub indikator', 'Definisi operasional', 'Satuan', 'Triwulan I', 'Triwulan II', 'Triwulan III', 'Triwulan IV', 'Total', ...(admin ? ['Kelola'] : [])]
      .forEach((h) => kepala.append(buat('th', h)));
    const badan = tabel.createTBody();
    const form = buat('form');
    const jendela = buat('dialog');
    jendela.append(form);
    const judulForm = admin ? 'Tambah indikator' : 'Usulkan indikator atau satuan baru';
    const bukaForm = (i) => {
      form.reset();
      diubah = i?.id ?? null;
      if (i) {
        form.elements.nama.value = i.nama;
        form.elements.definisi.value = i.definisi || '';
        form.elements.satuan.value = i.satuan;
        form.elements.cara.value = i.cara_hitung;
        form.elements.induk.value = i.induk_id ?? '';
      }
      form.querySelector('h3').textContent = i ? 'Ubah indikator' : judulForm;
      form.querySelector('.galat').textContent = '';
      jendela.showModal();
    };
    let diubah = null;

    ind.forEach((i, no) => {
      const baris = badan.insertRow();
      baris.insertCell().textContent = nomorInd[i.id];
      const selUtama = baris.insertCell(), selSub = baris.insertCell();
      const selNama = utama(i) ? selUtama : selSub;
      selNama.textContent = i.nama;
      selNama.className = 'nama';
      if (utama(i)) baris.className = 'utama';
      if (i.penyebut_id) selNama.append(buat('small', 'Terisi otomatis dari: ' + [i.pembilang_id, i.pembilang2_id, i.penyebut_id]
        .filter(Boolean).map((id) => semuaInd[id]?.nama).join('; ')));
      baris.append(buat('td', i.definisi || '', { className: 'definisi' }));
      baris.insertCell().textContent = i.satuan;
      const selTotal = buat('td', angka(total(i)), { className: 'total' });
      [1, 2, 3, 4].forEach((tw) => {
        const sel = baris.insertCell();
        if (i.penyebut_id) { sel.className = 'otomatis'; sel.textContent = angka(rumus(i, tw)); return; }
        const input = buat('input', undefined, { type: 'number', step: 'any', min: 0, value: data[i.id]?.[tw] ?? '', disabled: !bolehIsi });
        input.setAttribute('aria-label', `${i.nama}, triwulan ${tw}`);
        input.onchange = () => jalankan(async () => {
          if (input.validity.badInput || !input.checkValidity()) throw new Error('isi angka 0 atau lebih');
          await cek(db.from('sd_nilai').upsert(
            { indikator_id: i.id, tahun, triwulan: tw, realisasi: input.value === '' ? null : Number(input.value) },
            { onConflict: 'indikator_id,tahun,triwulan' }));
          (data[i.id] ||= {})[tw] = input.value === '' ? null : Number(input.value);
          ind.forEach((x, n) => {
            badan.rows[n].cells[9].textContent = angka(total(x));
            if (x.penyebut_id) [1, 2, 3, 4].forEach((t) => { badan.rows[n].cells[t + 4].textContent = angka(rumus(x, t)); });
          });
          pesan.textContent = 'Tersimpan.';
        });
        sel.append(input);
      });
      baris.append(selTotal);
      if (admin) {
        const sel = baris.insertCell();
        const ubah = buat('button', 'Ubah', { type: 'button' });
        ubah.onclick = () => bukaForm(i);
        const hapus = buat('button', 'Nonaktifkan', { type: 'button' });
        hapus.onclick = () => {
          if (hapus.textContent !== 'Yakin?') return void (hapus.textContent = 'Yakin?');
          jalankan(async () => {
            await cek(db.from('sd_indikator').update({ aktif: false }).eq('id', i.id));
            muatUlang();
          });
        };
        const buang = buat('button', 'Hapus', { type: 'button' });
        buang.onclick = () => {
          if (buang.textContent === 'Hapus') return void (buang.textContent = 'Yakin? Angka ikut terhapus');
          jalankan(async () => {
            await cek(db.rpc('sd_hapus_indikator', { p_id: i.id }));
            muatUlang();
          });
        };
        sel.append(ubah, hapus, buang);
      }
    });

    const bungkus = buat('div', undefined, { className: 'gulir' });
    bungkus.append(tabel);
    const bagian = [label, pesan, bungkus];

    if (bolehIsi) {
      form.innerHTML = `<h3></h3>
        <label>Nama indikator<input name="nama" required></label>
        <label>Definisi operasional<textarea name="definisi" rows="3" required></textarea></label>
        <label>Satuan<input name="satuan" list="satuan" required></label>
        <datalist id="satuan"></datalist>
        <label>Cara hitung total<select name="cara">
          <option value="jumlah">Jumlahkan Triwulan I–IV</option>
          <option value="terakhir">Posisi triwulan terakhir</option></select></label>
        <label>Indikator utama (untuk sub indikator)<select name="induk"><option value="">Tidak ada</option></select></label>
        <p class="pesan galat" role="alert"></p>
        <button></button> <button type="button" class="batal">Batal</button>`;
      form.querySelector('.batal').onclick = () => jendela.close();
      form.querySelector('button').textContent = admin ? 'Simpan indikator' : 'Kirim usulan';
      [...new Set(ind.map((i) => i.satuan))].forEach((s) => form.querySelector('datalist').append(new Option(s)));
      ind.filter(utama).forEach((p) => form.elements.induk.append(new Option(p.nama, p.id)));
      form.onsubmit = (ev) => {
        ev.preventDefault();
        const nilaiForm = { nama: form.elements.nama.value.trim(), definisi: form.elements.definisi.value.trim(), satuan: form.elements.satuan.value.trim(), cara_hitung: form.elements.cara.value };
        nilaiForm.induk_id = ['%', 'Rasio'].includes(nilaiForm.satuan) ? null : Number(form.elements.induk.value) || null;
        (async () => {
          if (!nilaiForm.nama || !nilaiForm.satuan) throw new Error('nama dan satuan wajib diisi');
          if (!admin) await cek(db.from('sd_usulan').insert({ jenis: 'indikator', bidang_id: bidang, isi: nilaiForm }));
          else if (diubah) await cek(db.from('sd_indikator').update(nilaiForm).eq('id', diubah));
          else await cek(db.from('sd_indikator').insert({ ...nilaiForm, bidang_id: bidang }));
          jendela.close();
          muatUlang();
        })().catch((e) => { form.querySelector('.galat').textContent = 'Gagal: ' + e.message; });
      };
      const tambah = buat('button', judulForm, { type: 'button', className: 'tambah' });
      tambah.onclick = () => bukaForm();
      bagian.splice(1, 0, tambah);
      bagian.push(jendela);
    }

    if (usulan.length) {
      const daftar = buat('ul');
      usulan.forEach((u) => {
        const li = buat('li', `${u.isi.nama} (${u.isi.satuan}): ${u.status} `);
        if (admin && u.status === 'menunggu') [['Setujui', true], ['Tolak', false]].forEach(([teks, setuju]) => {
          const b = buat('button', teks, { type: 'button' });
          b.onclick = () => jalankan(async () => {
            await cek(db.rpc('sd_putuskan_usulan', { p_id: u.id, p_setuju: setuju }));
            muatUlang();
          });
          li.append(b);
        });
        daftar.append(li);
      });
      bagian.push(buat('h3', 'Usulan'), daftar);
    }
    if (nama === 'Linmas') bagian.push(await halamanRekap(['linmas'], profil, tahun));
    if (nomor !== urutanMuat) return;
    isi.replaceChildren(...bagian);
  } catch (e) {
    if (nomor === urutanMuat) isi.replaceChildren(buat('p', 'Data tidak bisa dimuat: ' + e.message + '. Muat ulang halaman.'));
  }
}
