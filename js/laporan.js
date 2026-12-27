const HALAMAN_BIDANG = ['Sekretariat', 'Trantibum', 'PPUD', 'SDA', 'Linmas'];
const ROMAWI = ['I', 'II', 'III', 'IV'];
const utamaInd = (i) => i.satuan === '%' || i.satuan === 'Rasio';
const bulat = (v) => v == null ? '' : Math.round(v * 100) / 100;

async function dataTahun(tahun) {
  const [ind, nilai] = await Promise.all([
    cek(db.from('sd_indikator').select('*').order('urutan').order('id')),
    cek(db.from('sd_nilai').select('indikator_id,triwulan,realisasi').eq('tahun', tahun))]);
  const peta = Object.fromEntries(ind.map((i) => [i.id, i]));
  const data = {};
  nilai.forEach((n) => { (data[n.indikator_id] ||= {})[n.triwulan] = n.realisasi; });
  const rumus = (i, ambil) => {
    const a = ambil(i.pembilang_id), a2 = i.pembilang2_id ? ambil(i.pembilang2_id) : 0, b = ambil(i.penyebut_id);
    return a == null || a2 == null || !Number(b) ? null : (Number(a) + Number(a2)) / b * i.pengali;
  };
  const perTw = (i, tw) => i.penyebut_id ? rumus(i, (id) => data[id]?.[tw]) : data[i.id]?.[tw] ?? null;
  const total = (i, sampai = 4) => {
    if (i.penyebut_id) return rumus(i, (id) => peta[id] ? total(peta[id], sampai) : null);
    const v = [1, 2, 3, 4].slice(0, sampai).map((t) => data[i.id]?.[t]).filter((x) => x != null);
    if (!v.length) return null;
    return i.cara_hitung === 'jumlah' ? v.reduce((s, x) => s + Number(x), 0) : Number(v.at(-1));
  };
  const daftar = (bidang) => {
    const a = ind.filter((i) => i.bidang_id === bidang && i.aktif), hasil = [];
    a.filter(utamaInd).forEach((p, n) => {
      hasil.push([`${n + 1}`, p]);
      a.filter((c) => !utamaInd(c) && c.induk_id === p.id).forEach((c, m) => hasil.push([`${n + 1}.${m + 1}`, c]));
    });
    a.filter((i) => !hasil.some((h) => h[1] === i)).forEach((i, n) => hasil.push([`L.${n + 1}`, i]));
    return hasil;
  };
  return { daftar, perTw, total };
}

// Setiap tabel laporan: { judul, kepala, baris }
async function susunLaporan(bidang, tahun, tw) {
  const d = await dataTahun(tahun);
  const tabel = [];
  const periode = tw ? [tw] : [1, 2, 3, 4]; // tw 0 = tahunan
  for (const nama of bidang) {
    const id = BIDANG_MENU[nama];
    if (id) tabel.push({ judul: `Indikator ${label(nama)}`,
      kepala: ['No', 'Indikator', 'Sub indikator', 'Satuan', ...periode.map((t) => 'Triwulan ' + ROMAWI[t - 1]), ...(tw ? [] : ['Total'])],
      baris: d.daftar(id).map(([no, i]) => [no, utamaInd(i) ? i.nama : '', utamaInd(i) ? '' : i.nama, i.satuan,
        ...periode.map((t) => bulat(d.perTw(i, t))), ...(tw ? [] : [bulat(d.total(i))])]) });
    const khusus = await cek(db.from('sd_tabel').select('*').eq('bidang_id', ID_BIDANG[nama]).order('id'));
    for (const t of khusus) {
      const isi = await cek(db.from('sd_tabel_baris').select('triwulan,data').eq('tabel_id', t.id).eq('tahun', tahun).order('id'));
      for (const q of periode) {
        const baris = isi.filter((r) => r.triwulan === q);
        if (baris.length) tabel.push({ judul: `${t.nama}, Triwulan ${ROMAWI[q - 1]}`, kepala: ['No', ...t.kolom.map((k) => k.nama)],
          baris: baris.map((r, n) => [n + 1, ...t.kolom.map((k) => r.data[k.id] ?? '')]) });
      }
    }
    for (const modul of nama === 'Sekretariat' ? ['pegawai', 'sarpras', 'anggaran'] : nama === 'Linmas' ? ['linmas'] : []) {
      const m = MODUL[modul];
      let kolom = m.kolom;
      if (!m.tw && tw) { // anggaran per triwulan
        const n = 'tw' + tw;
        kolom = [...m.kolom.filter((c) => c.kunci === 'target' || c.kunci === n),
          { grup: '', judul: 'Serapan triwulan ini (%)', hitung: (r) => Number(r.target) ? Number(r[n] || 0) / r.target * 100 : null },
          ...m.kolom.filter((c) => c.kunci === 'ket')];
      }
      const [baris, isi] = await Promise.all([
        cek(db.from('sd_baris').select('nama').eq('modul', modul).order('id')),
        cek(db.from('sd_rekap').select('baris,triwulan,data').eq('modul', modul).eq('tahun', tahun))]);
      for (const t of m.tw ? periode : [0]) {
        const peta = Object.fromEntries(isi.filter((r) => r.triwulan === t).map((r) => [r.baris, r.data]));
        if (!tw && m.tw && !Object.keys(peta).length) continue;
        tabel.push({ judul: (m.nomor ? m.nomor + '. ' : '') + m.judul + (t ? `, Triwulan ${ROMAWI[t - 1]}` : ''),
          kepala: ['No', 'Uraian', ...kolom.map((c) => c.grup ? `${c.grup}: ${c.judul}` : c.judul)],
          baris: baris.map((b, no) => [no + 1, b.nama, ...kolom.map((c) => {
            const r = peta[b.nama] || {};
            return c.hitung ? bulat(c.hitung(r)) : r[c.kunci] ?? '';
          })]) });
      }
    }
  }
  return tabel;
}

function elemenTabel(t) {
  const indikator = t.judul.startsWith('Indikator');
  const tabel = buat('table', undefined, { className: 'lapor' + (t.kepala.length > 10 && !indikator ? ' padat' : '') });
  const atas = tabel.createTHead().insertRow(), bawah = tabel.tHead.insertRow();
  let grup = null;
  t.kepala.forEach((h) => {
    const [g, sub] = h.split(': ');
    if (!sub) { atas.append(buat('th', h, { rowSpan: 2 })); grup = null; return; }
    if (grup?.textContent === g) grup.colSpan += 1;
    else { grup = buat('th', g); atas.append(grup); }
    bawah.append(buat('th', sub));
  });
  const badan = tabel.createTBody();
  t.baris.forEach((b) => {
    const tr = badan.insertRow();
    if (indikator && b[1]) tr.className = 'utama';
    b.forEach((v, n) => {
      const sel = tr.insertCell();
      sel.textContent = typeof v === 'number' ? (n ? angka(v) : v) : v === '' ? (indikator && n < 3 ? '' : '-') : v;
      sel.className = n === 0 ? 'no' : n === 1 || (indikator && n === 2) ? 'uraian' : 'angka';
    });
  });
  const gulir = buat('div', undefined, { className: 'gulir' });
  gulir.append(tabel);
  return gulir;
}

function pilihan(opsi, awal) {
  const s = buat('select');
  opsi.forEach(([nilai, teks]) => s.append(new Option(teks, nilai)));
  s.value = awal;
  return s;
}
const pilihanTahun = () => {
  const y = new Date().getFullYear();
  return pilihan([y + 1, y, y - 1, y - 2].map((t) => [t, t]), y);
};
const twSekarang = () => Math.floor(new Date().getMonth() / 3) + 1;

function halamanLaporan(nomor) {
  const bidang = pilihan([['', 'Semua bidang'], ...HALAMAN_BIDANG.map((n) => [n, label(n)])], '');
  const tahun = pilihanTahun();
  const tw = pilihan([[0, 'Tahunan'], ...ROMAWI.map((r, n) => [n + 1, 'Triwulan ' + r])], twSekarang());
  const excel = buat('button', 'Unduh Excel', { type: 'button' });
  const cetak = buat('button', 'Cetak / simpan PDF', { type: 'button' });
  const alat = buat('div', undefined, { className: 'alat' });
  const tanggal = buat('input', undefined, { type: 'date', value: new Date().toLocaleDateString('sv') });
  tanggal.setAttribute('aria-label', 'Tanggal tanda tangan');
  alat.append(bidang, tahun, tw, tanggal, excel, cetak);
  const lembar = buat('div');
  let tabel = [], ke = 0;
  const muat = async () => {
    const ini = ++ke;
    excel.disabled = cetak.disabled = true;
    lembar.replaceChildren(buat('p', 'Memuat data…'));
    try {
      const [hasil, k] = await Promise.all([susunLaporan(bidang.value ? [bidang.value] : HALAMAN_BIDANG, Number(tahun.value), Number(tw.value)), bacaKop()]);
      if (ini !== ke || nomor !== urutanMuat) return;
      tabel = hasil;
      const kop = elemenKop(k);
      const judulLaporan = buat('p', Number(tw.value) ? `Laporan data triwulan ${ROMAWI[tw.value - 1]} tahun ${tahun.value}` : `Laporan data tahunan ${tahun.value}`, { className: 'judul-laporan' });
      lembar.replaceChildren(kop, judulLaporan, ...tabel.map((t) => {
        const bagian = buat('section', undefined, { className: 'bagian' });
        bagian.append(buat('h3', t.judul), elemenTabel(t));
        return bagian;
      }), elemenTtd(k, tanggal.value));
      excel.disabled = cetak.disabled = false;
    } catch (e) {
      if (ini === ke) lembar.replaceChildren(buat('p', 'Gagal memuat: ' + e.message));
    }
  };
  [bidang, tahun, tw, tanggal].forEach((s) => { s.onchange = muat; });
  cetak.onclick = () => window.print();
  excel.onclick = () => {
    if (!window.XLSX) return alert('Pustaka Excel gagal dimuat. Muat ulang halaman.');
    const buku = XLSX.utils.book_new();
    tabel.forEach((t, n) => XLSX.utils.book_append_sheet(buku, XLSX.utils.aoa_to_sheet([t.kepala, ...t.baris]),
      `${n + 1} ${t.judul}`.replace(/[\\/?*[\]:]/g, '').slice(0, 31)));
    XLSX.writeFile(buku, `PIDI_${bidang.value || 'Semua'}_${tahun.value}_${Number(tw.value) ? 'TW' + tw.value : 'Tahunan'}.xlsx`);
  };
  document.getElementById('isi').replaceChildren(alat, lembar);
  muat();
}

function ukuran(persen, teks) {
  const ns = 'http://www.w3.org/2000/svg';
  const buatSvg = (tag, attr) => {
    const e = document.createElementNS(ns, tag);
    Object.entries(attr).forEach(([k, v]) => e.setAttribute(k, v));
    return e;
  };
  const svg = buatSvg('svg', { viewBox: '0 0 120 68', class: 'ukur', role: 'img', 'aria-label': teks });
  const busur = (warna, isi) => buatSvg('path', { d: 'M10 60a50 50 0 0 1 100 0', pathLength: 100, stroke: warna, 'stroke-dasharray': `${isi} 200` });
  svg.append(busur('#dde0e6', 100));
  if (persen > 0) svg.append(busur('#b80f22', Math.min(100, persen)));
  const t = buatSvg('text', { x: 60, y: 60 });
  t.textContent = teks;
  svg.append(t);
  return svg;
}

function kepalaBidang(nama, angkaRingkas) {
  const kotak = buat('div', undefined, { className: 'kepala-bidang' });
  const judul = buat('h3');
  judul.append(ikon(nama), label(nama));
  kotak.append(judul, ...angkaRingkas.map(([label, nilai]) => {
    const d = buat('div', label);
    d.append(buat('b', nilai));
    return d;
  }));
  return kotak;
}

async function halamanDashboard(nomor, tahun = new Date().getFullYear()) {
  const isi = document.getElementById('isi');
  const pilih = pilihanTahun();
  pilih.value = tahun;
  pilih.setAttribute('aria-label', 'Tahun');
  pilih.onchange = () => halamanDashboard(nomor, Number(pilih.value));
  try {
    const [d, anggaran] = await Promise.all([dataTahun(tahun),
      cek(db.from('sd_rekap').select('data').eq('modul', 'anggaran').eq('tahun', tahun))]);
    if (nomor !== urutanMuat) return;
    const jml = (kunci) => anggaran.reduce((s, r) => s + kunci.reduce((t, k) => t + Number(r.data[k] || 0), 0), 0);
    const pagu = jml(['target']), serap = jml(['tw1', 'tw2', 'tw3', 'tw4']);
    const bagian = [pilih, kepalaBidang('Sekretariat', [['Pagu anggaran', angka(pagu)], ['Realisasi', angka(serap)],
      ['Serapan', pagu ? angka(serap / pagu * 100) + '%' : '-']])];
    Object.entries(BIDANG_MENU).forEach(([nama, id]) => {
      const semua = d.daftar(id).map(([, i]) => i), utama = semua.filter(utamaInd), masukan = semua.filter((i) => !i.penyebut_id);
      const terisi = masukan.filter((i) => d.total(i) != null).length;
      const kisi = buat('div', undefined, { className: 'kisi' });
      utama.forEach((i) => {
        const kartu = buat('div', undefined, { className: 'kartu' });
        const nilai = d.total(i);
        kartu.append(buat('p', i.nama), i.satuan === '%'
          ? ukuran(nilai || 0, nilai == null ? 'Belum ada' : angka(nilai) + '%')
          : buat('strong', nilai == null ? 'Belum ada data' : angka(nilai)));
        const grafik = buat('div', undefined, { className: 'grafik' });
        const tw = [1, 2, 3, 4].map((t) => d.perTw(i, t));
        const maks = Math.max(...tw.map((v) => v || 0), i.satuan === '%' ? 100 : 0) || 1;
        tw.forEach((v, n) => {
          const kolom = buat('div');
          const jalur = buat('span'), batang = buat('i');
          batang.style.height = Math.min(100, (v || 0) / maks * 100) + '%';
          jalur.append(batang);
          kolom.append(buat('b', v == null ? '-' : angka(v)), jalur, buat('div', 'Triwulan ' + ROMAWI[n]));
          grafik.append(kolom);
        });
        kartu.append(grafik);
        kisi.append(kartu);
      });
      bagian.push(kepalaBidang(nama, [['Indikator', semua.length], ['Sudah diisi', `${terisi} dari ${masukan.length}`]]), kisi);
    });
    isi.replaceChildren(...bagian);
  } catch (e) {
    if (nomor === urutanMuat) isi.replaceChildren(buat('p', 'Gagal memuat: ' + e.message));
  }
}

async function cari(kata) {
  const q = kata.trim().toLowerCase();
  if (!q) return;
  const nomor = ++urutanMuat;
  const isi = document.getElementById('isi');
  document.getElementById('judul').textContent = `Hasil pencarian "${kata.trim()}"`;
  try {
    const [ind, baris] = await Promise.all([
      cek(db.from('sd_indikator').select('bidang_id,nama,definisi,satuan').eq('aktif', true)),
      cek(db.from('sd_baris').select('modul,nama'))]);
    if (nomor !== urutanMuat) return;
    const cocok = (...t) => t.join(' ').toLowerCase().includes(q);
    const hasil = [
      ...ind.filter((i) => cocok(i.nama, i.definisi, i.satuan))
        .map((i) => [Object.keys(BIDANG_MENU).find((n) => BIDANG_MENU[n] === i.bidang_id), i.nama]),
      ...baris.filter((b) => cocok(b.nama, MODUL[b.modul].judul))
        .map((b) => [b.modul === 'linmas' ? 'Linmas' : 'Sekretariat', `${MODUL[b.modul].judul}: ${b.nama}`])];
    const daftar = buat('ul');
    hasil.forEach(([hal, teks]) => {
      const li = buat('li');
      const a = buat('a', `${label(hal)}: ${teks}`, { href: '#' + String(hal).toLowerCase() });
      a.onclick = () => [...document.querySelectorAll('#menu a')].find((m) => m.dataset.kunci === hal)?.click();
      li.append(a);
      daftar.append(li);
    });
    isi.replaceChildren(hasil.length ? daftar : buat('p', 'Tidak ada yang cocok. Coba kata lain.'));
  } catch (e) {
    if (nomor === urutanMuat) isi.replaceChildren(buat('p', 'Gagal mencari: ' + e.message));
  }
}
