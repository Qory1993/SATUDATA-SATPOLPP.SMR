const jumlah = (d, kunci) => kunci.reduce((s, x) => s + Number(d[x] || 0), 0);
const isian = (grup, daftar) => daftar.map(([kunci, judul, teks]) => ({ grup, kunci, judul: judul || kunci, teks }));
const hitung = (grup, judul, fn) => ({ grup, judul, hitung: fn });
const TW = ['tw1', 'tw2', 'tw3', 'tw4'], KONDISI = ['baik', 'rr', 'rb'];
const sama = (grup, x) => isian(grup, x.map((n) => [n]));
const MODUL = {
  pegawai: { nomor: 1, judul: 'Kepegawaian per unit kerja', tw: true, kolom: [
    ...sama('Status kepegawaian', ['PNS', 'PPPK', 'Non-ASN']), hitung('Status kepegawaian', 'Total', (d) => jumlah(d, ['PNS', 'PPPK', 'Non-ASN'])),
    ...sama('Golongan ruang (PNS)', ['Gol. I', 'Gol. II', 'Gol. III', 'Gol. IV']),
    ...sama('Tingkat pendidikan', ['< SMA', 'SMA', 'D3', 'S1/D4', 'S2', 'S3']),
    ...sama('Jenis kelamin', ['Laki-laki', 'Perempuan'])] },
  sarpras: { nomor: 2, judul: 'Sarana dan prasarana', tw: true, kolom: [
    ...isian('', [['satuan', 'Satuan', true]]),
    ...isian('Kondisi barang (unit)', [['baik', 'Baik'], ['rr', 'Rusak ringan'], ['rb', 'Rusak berat']]),
    hitung('Kondisi barang (unit)', 'Jumlah', (d) => jumlah(d, KONDISI)),
    hitung('', 'Kondisi baik (%)', (d) => jumlah(d, KONDISI) ? jumlah(d, ['baik']) / jumlah(d, KONDISI) * 100 : null),
    ...isian('', [['ket', 'Kepemilikan / keterangan', true]])] },
  anggaran: { nomor: 3, judul: 'Target dan realisasi anggaran (Rp)', kolom: [
    ...isian('', [['target', 'Target / pagu']]),
    ...isian('Realisasi', [['tw1', 'Triwulan I'], ['tw2', 'Triwulan II'], ['tw3', 'Triwulan III'], ['tw4', 'Triwulan IV']]),
    hitung('Realisasi', 'Total', (d) => jumlah(d, TW)),
    hitung('', 'Sisa anggaran', (d) => jumlah(d, ['target']) - jumlah(d, TW)),
    hitung('', 'Serapan (%)', (d) => Number(d.target) ? jumlah(d, TW) / d.target * 100 : null),
    ...isian('', [['ket', 'Keterangan', true]])] },
  linmas: { judul: 'Sebaran anggota Satlinmas per kecamatan', tw: true, kolom: isian('', [['anggota', 'Jumlah anggota']]) },
};

function kepalaTabel(tabel, kolom, kelola) {
  const atas = tabel.createTHead().insertRow(), bawah = tabel.tHead.insertRow();
  const tunggal = (teks) => atas.append(buat('th', teks, { rowSpan: 2 }));
  tunggal('No');
  tunggal('Uraian');
  let grup = null;
  kolom.forEach((c) => {
    if (!c.grup) { tunggal(c.judul); grup = null; return; }
    if (grup?.textContent !== c.grup) { grup = buat('th', c.grup, { colSpan: 0 }); grup.colSpan = 1; atas.append(grup); }
    else grup.colSpan += 1;
    bawah.append(buat('th', c.judul));
  });
  if (kelola) tunggal('Kelola');
}

async function tabelRekap(modul, profil, tahun, triwulan) {
  const m = MODUL[modul];
  const tw = m.tw ? triwulan : 0;
  const boleh = profil.role === 'admin' || profil.bidang_id === (modul === 'linmas' ? 5 : 1);
  const [baris, nilai] = await Promise.all([
    cek(db.from('sd_baris').select('id,nama').eq('modul', modul).order('id')),
    cek(db.from('sd_rekap').select('baris,data').eq('modul', modul).eq('tahun', tahun).eq('triwulan', tw))]);
  const data = Object.fromEntries(nilai.map((r) => [r.baris, r.data]));
  const kotak = buat('div', undefined, { className: 'rekap' });
  const muatUlang = async () => kotak.replaceWith(await tabelRekap(modul, profil, tahun, triwulan));
  const pesan = buat('p', '', { className: 'pesan', role: 'status' });
  const tabel = buat('table');
  kepalaTabel(tabel, m.kolom, boleh);
  const badan = tabel.createTBody();
  const kaki = tabel.createTFoot().insertRow();
  const segarkan = () => {
    const total = {};
    baris.forEach((b, n) => {
      const d = data[b.nama] || {};
      m.kolom.forEach((c, j) => {
        if (c.hitung) badan.rows[n].cells[j + 2].textContent = angka(c.hitung(d));
        else if (!c.teks) total[c.kunci] = (total[c.kunci] || 0) + Number(d[c.kunci] || 0);
      });
    });
    kaki.replaceChildren(buat('th', ''), buat('th', 'Jumlah total'),
      ...m.kolom.map((c) => buat('th', c.teks ? '' : angka(c.hitung ? c.hitung(total) : total[c.kunci]))),
      ...(boleh ? [buat('th', '')] : []));
  };

  const jendela = buat('dialog'), form = buat('form');
  form.innerHTML = '<h3></h3><label>Nama<input name="nama" required></label><p class="pesan galat"></p><button>Simpan</button> <button type="button">Batal</button>';
  form.lastElementChild.onclick = () => jendela.close();
  jendela.append(form);
  const bukaForm = (b) => {
    form.reset();
    form.querySelector('h3').textContent = b ? 'Ubah nama baris' : 'Tambah baris';
    form.querySelector('.galat').textContent = '';
    if (b) form.elements.nama.value = b.nama;
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const nama = form.elements.nama.value.trim();
      const { error } = await (b ? db.from('sd_baris').update({ nama }).eq('id', b.id) : db.from('sd_baris').insert({ modul, nama }));
      if (error) return void (form.querySelector('.galat').textContent = error.code === '23505' ? 'Nama itu sudah ada.' : 'Gagal: ' + error.message);
      jendela.close();
      await muatUlang();
    };
    jendela.showModal();
  };

  baris.forEach((b, no) => {
    const tr = badan.insertRow();
    tr.insertCell().textContent = no + 1;
    tr.insertCell().textContent = b.nama;
    m.kolom.forEach((c) => {
      const sel = tr.insertCell();
      if (c.hitung) return void (sel.className = 'total');
      const input = buat('input', undefined, { type: c.teks ? 'text' : 'number', min: 0, step: 'any', value: data[b.nama]?.[c.kunci] ?? '', disabled: !boleh });
      input.setAttribute('aria-label', `${b.nama}, ${c.grup} ${c.judul}`);
      if (c.teks) input.className = 'teks';
      input.onchange = async () => {
        if (input.validity.badInput || !input.checkValidity()) return void (pesan.textContent = 'Gagal: isi angka 0 atau lebih');
        const d = (data[b.nama] ||= {});
        d[c.kunci] = c.teks ? input.value.trim() : input.value === '' ? null : Number(input.value);
        const { error } = await db.from('sd_rekap').upsert({ modul, tahun, triwulan: tw, baris: b.nama, data: d }, { onConflict: 'modul,tahun,triwulan,baris' });
        pesan.textContent = error ? 'Gagal: ' + error.message : 'Tersimpan.';
        segarkan();
      };
      sel.append(input);
    });
    if (boleh) {
      const ubah = buat('button', 'Ubah', { type: 'button' });
      ubah.onclick = () => bukaForm(b);
      const hapus = buat('button', 'Hapus', { type: 'button' });
      hapus.onclick = async () => {
        if (hapus.textContent === 'Hapus') return void (hapus.textContent = 'Yakin? Semua periode');
        const { error } = await db.from('sd_baris').delete().eq('id', b.id);
        if (error) pesan.textContent = 'Gagal: ' + error.message;
        else await muatUlang();
      };
      tr.insertCell().append(ubah, hapus);
    }
  });
  segarkan();
  const gulir = buat('div', undefined, { className: 'gulir' });
  gulir.append(tabel);
  kotak.append(buat('h3', `${m.nomor ? m.nomor + '. ' : ''}${m.judul}, ${m.tw ? 'Triwulan ' + ['I', 'II', 'III', 'IV'][triwulan - 1] + ' ' : 'tahun '}${tahun}`));
  if (boleh) {
    const tambah = buat('button', 'Tambah baris', { type: 'button', className: 'tambah' });
    tambah.onclick = () => bukaForm();
    kotak.append(tambah);
  }
  kotak.append(pesan, gulir, jendela);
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
