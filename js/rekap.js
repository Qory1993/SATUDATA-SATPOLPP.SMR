const UNIT = ['Sekretariat', 'Bidang PPUD', 'Bidang Trantibum', 'Bidang Linmas', 'Bidang SDA'];
const KEC = [['Samarinda Kota', 5], ['Samarinda Ilir', 5], ['Samarinda Ulu', 8], ['Samarinda Seberang', 6], ['Samarinda Utara', 8],
  ['Sungai Kunjang', 7], ['Sungai Pinang', 5], ['Sambutan', 5], ['Palaran', 5], ['Loa Janan Ilir', 5]];
const k = (kunci, judul, teks) => ({ kunci, judul, teks });
const jumlah = (d, kunci) => kunci.reduce((s, x) => s + Number(d[x] || 0), 0);
const MODUL = {
  pegawai: { judul: 'Kepegawaian per unit kerja', awal: UNIT, tw: true,
    kolom: ['PNS', 'PPPK', 'Non-ASN', 'Gol. I', 'Gol. II', 'Gol. III', 'Gol. IV', '< SMA', 'SMA', 'D3', 'S1/D4', 'S2', 'S3', 'Laki-laki', 'Perempuan'].map((x) => k(x, x)),
    hitung: [['Total pegawai', (d) => jumlah(d, ['PNS', 'PPPK', 'Non-ASN'])]] },
  sarpras: { judul: 'Sarana dan prasarana', tw: true, tambah: true,
    awal: ['Gedung Kantor Utama', 'Posko / Pos Penjagaan', 'Gudang Barang Bukti', 'Mobil Patroli Roda 4', 'Truk Dalmas',
      'Kendaraan Roda 4 Pimpinan / Sekretariat', 'Sepeda Motor Patroli', 'Tameng Dalmas', 'Helm & Body Protector', 'Tongkat T / Pentungan Karet',
      'Tenda Posko / Peleton', 'Borgol, Megaphone, Senter Lalu Lintas', 'Handy Talky (HT)', 'Radio RIG / Base Station',
      'Komputer / Laptop & Printer', 'CCTV / Kamera Dokumentasi'],
    kolom: [k('satuan', 'Satuan', true), k('baik', 'Baik'), k('rr', 'Rusak ringan'), k('rb', 'Rusak berat'), k('ket', 'Kepemilikan / keterangan', true)],
    hitung: [['Jumlah', (d) => jumlah(d, ['baik', 'rr', 'rb'])], ['Baik (%)', (d) => { const t = jumlah(d, ['baik', 'rr', 'rb']); return t ? jumlah(d, ['baik']) / t * 100 : null; }]] },
  anggaran: { judul: 'Target dan realisasi anggaran (Rp)', tambah: true,
    awal: ['Subbag Umum dan Kepegawaian', 'Subbag Program', 'Subbag Keuangan', 'Trantibum: Operasional dan Pengendalian', 'Trantibum: Kerja Sama',
      'PPUD: Penyelidikan dan Penyidikan', 'PPUD: Pembinaan, Pengawasan, Penyuluhan', 'SDA: Pelatihan Dasar', 'SDA: Teknis Fungsional',
      'Linmas: Satlinmas', 'Linmas: Bina Potensi Masyarakat'],
    kolom: [k('target', 'Target / pagu'), k('tw1', 'Realisasi TW I'), k('tw2', 'TW II'), k('tw3', 'TW III'), k('tw4', 'TW IV'), k('ket', 'Keterangan', true)],
    hitung: [['Realisasi', (d) => jumlah(d, ['tw1', 'tw2', 'tw3', 'tw4'])], ['Sisa', (d) => jumlah(d, ['target']) - jumlah(d, ['tw1', 'tw2', 'tw3', 'tw4'])],
      ['Persentase (%)', (d) => Number(d.target) ? jumlah(d, ['tw1', 'tw2', 'tw3', 'tw4']) / d.target * 100 : null]] },
  linmas: { judul: 'Sebaran anggota Satlinmas per kecamatan', tw: true,
    awal: KEC.map(([n, j]) => `${n} (${j} kelurahan)`), kolom: [k('anggota', 'Jumlah anggota')], hitung: [] },
};

async function tabelRekap(modul, profil, tahun, triwulan) {
  const m = MODUL[modul];
  const tw = m.tw ? triwulan : 0;
  const boleh = profil.role === 'admin' || profil.bidang_id === (modul === 'linmas' ? 5 : 1);
  const semua = await cek(db.from('sd_rekap').select('baris,tahun,triwulan,data').eq('modul', modul));
  const data = {};
  semua.filter((r) => r.tahun === tahun && r.triwulan === tw).forEach((r) => { data[r.baris] = r.data; });
  const daftar = [...new Set([...m.awal, ...semua.map((r) => r.baris)])];
  const kotak = buat('div', undefined, { className: 'rekap' });
  const pesan = buat('p', '', { className: 'pesan', role: 'status' });
  const tabel = buat('table');
  const kepala = tabel.createTHead().insertRow();
  ['Uraian', ...m.kolom.map((c) => c.judul), ...m.hitung.map((h) => h[0])].forEach((h) => kepala.append(buat('th', h)));
  const badan = tabel.createTBody();
  const kaki = tabel.createTFoot().insertRow();
  const segarkan = () => {
    const total = {};
    daftar.forEach((nama, n) => {
      const d = data[nama] || {};
      m.hitung.forEach((h, j) => { badan.rows[n].cells[1 + m.kolom.length + j].textContent = angka(h[1](d)); });
      m.kolom.filter((c) => !c.teks).forEach((c) => { total[c.kunci] = (total[c.kunci] || 0) + Number(d[c.kunci] || 0); });
    });
    kaki.replaceChildren(buat('th', 'Jumlah total'),
      ...m.kolom.map((c) => buat('th', c.teks ? '' : angka(total[c.kunci]))),
      ...m.hitung.map((h) => buat('th', angka(h[1](total)))));
  };
  daftar.forEach((nama) => {
    const baris = badan.insertRow();
    const judul = baris.insertCell();
    judul.textContent = nama;
    m.kolom.forEach((c) => {
      const input = buat('input', undefined, { type: c.teks ? 'text' : 'number', min: 0, step: 'any', value: data[nama]?.[c.kunci] ?? '', disabled: !boleh });
      input.setAttribute('aria-label', `${nama}, ${c.judul}`);
      if (c.teks) input.className = 'teks';
      input.onchange = async () => {
        if (input.validity.badInput || !input.checkValidity()) return void (pesan.textContent = 'Gagal: isi angka 0 atau lebih');
        const d = (data[nama] ||= {});
        d[c.kunci] = c.teks ? input.value.trim() : input.value === '' ? null : Number(input.value);
        const { error } = await db.from('sd_rekap').upsert({ modul, tahun, triwulan: tw, baris: nama, data: d }, { onConflict: 'modul,tahun,triwulan,baris' });
        pesan.textContent = error ? 'Gagal: ' + error.message : 'Tersimpan.';
        segarkan();
      };
      baris.insertCell().append(input);
    });
    m.hitung.forEach(() => baris.insertCell());
    if (boleh && m.tambah && !m.awal.includes(nama)) {
      const hapus = buat('button', 'Hapus', { type: 'button' });
      hapus.onclick = async () => {
        if (hapus.textContent === 'Hapus') return void (hapus.textContent = 'Yakin? Semua periode');
        const { error } = await db.from('sd_rekap').delete().eq('modul', modul).eq('baris', nama);
        if (error) pesan.textContent = 'Gagal: ' + error.message;
        else kotak.replaceWith(await tabelRekap(modul, profil, tahun, triwulan));
      };
      judul.append(hapus);
    }
  });
  segarkan();
  const gulir = buat('div', undefined, { className: 'gulir' });
  gulir.append(tabel);
  kotak.append(buat('h3', m.judul + (m.tw ? '' : ` ${tahun}`)), pesan, gulir);
  if (boleh && m.tambah) {
    const tombol = buat('button', 'Tambah baris', { type: 'button', className: 'tambah' });
    const jendela = buat('dialog');
    const form = buat('form');
    form.innerHTML = '<h3>Tambah baris</h3><label>Nama<input name="nama" required></label><p class="pesan galat"></p><button>Simpan</button> <button type="button">Batal</button>';
    form.lastElementChild.onclick = () => jendela.close();
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const nama = form.elements.nama.value.trim();
      const { error } = !nama || daftar.includes(nama) ? { error: { message: 'nama kosong atau sudah ada' } }
        : await db.from('sd_rekap').insert({ modul, tahun, triwulan: tw, baris: nama });
      if (error) return void (form.querySelector('.galat').textContent = 'Gagal: ' + error.message);
      jendela.close();
      kotak.replaceWith(await tabelRekap(modul, profil, tahun, triwulan));
    };
    tombol.onclick = () => { form.reset(); jendela.showModal(); };
    jendela.append(form);
    kotak.append(tombol, jendela);
  }
  return kotak;
}

async function halamanRekap(daftarModul, profil, tahun) {
  const bagian = buat('div');
  const pilih = buat('select');
  ['I', 'II', 'III', 'IV'].forEach((r, n) => pilih.append(new Option('Triwulan ' + r, n + 1)));
  pilih.value = Math.floor(new Date().getMonth() / 3) + 1;
  const isiTabel = buat('div');
  let nomor = 0;
  const muat = async () => {
    const ini = ++nomor;
    try {
      const tabel = await Promise.all(daftarModul.map((m) => tabelRekap(m, profil, tahun, Number(pilih.value))));
      if (ini === nomor) isiTabel.replaceChildren(...tabel);
    } catch (e) {
      if (ini === nomor) isiTabel.replaceChildren(buat('p', 'Data tidak bisa dimuat: ' + e.message));
    }
  };
  pilih.onchange = muat;
  bagian.append(pilih, isiTabel);
  await muat();
  return bagian;
}
