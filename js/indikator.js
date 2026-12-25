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
  if (!bidang) return isi.replaceChildren(buat('p', 'Halaman ini diisi pada tahap berikutnya.'));
  isi.replaceChildren(buat('p', 'Memuat data…'));
  try {
    const admin = profil.role === 'admin';
    const bolehIsi = admin || profil.bidang_id === bidang;
    const ind = await cek(db.from('sd_indikator').select('*').eq('bidang_id', bidang).eq('aktif', true).order('id'));
    const nilai = await cek(db.from('sd_nilai').select('indikator_id,triwulan,realisasi')
      .eq('tahun', tahun).in('indikator_id', ind.map((i) => i.id)));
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
    const rumus = (i, tw) => {
      const a = data[i.pembilang_id]?.[tw], b = data[i.penyebut_id]?.[tw];
      return a == null || !Number(b) ? null : a / b * 100;
    };
    const total = (i) => {
      if (i.penyebut_id) {
        const jml = (id) => Object.values(data[id] || {}).reduce((s, v) => s + Number(v || 0), 0);
        return jml(i.penyebut_id) ? jml(i.pembilang_id) / jml(i.penyebut_id) * 100 : null;
      }
      const v = [1, 2, 3, 4].map((t) => data[i.id]?.[t]).filter((x) => x != null);
      if (!v.length) return null;
      return i.cara_hitung === 'jumlah' ? v.reduce((s, x) => s + Number(x), 0) : v.at(-1);
    };

    const tabel = buat('table');
    const kepala = tabel.createTHead().insertRow();
    ['Indikator', 'Satuan', 'TW I', 'TW II', 'TW III', 'TW IV', 'Total', ...(admin ? ['Kelola'] : [])]
      .forEach((h) => kepala.append(buat('th', h)));
    const badan = tabel.createTBody();
    const form = buat('form', undefined, { className: 'usul' });
    let diubah = null;

    ind.forEach((i) => {
      const baris = badan.insertRow();
      baris.insertCell().textContent = i.nama;
      baris.insertCell().textContent = i.satuan;
      const selTotal = buat('td', angka(total(i)), { className: 'total' });
      [1, 2, 3, 4].forEach((tw) => {
        const sel = baris.insertCell();
        if (i.penyebut_id) return void (sel.textContent = angka(rumus(i, tw)));
        const input = buat('input', undefined, { type: 'number', step: 'any', min: 0, value: data[i.id]?.[tw] ?? '', disabled: !bolehIsi });
        input.setAttribute('aria-label', `${i.nama}, triwulan ${tw}`);
        input.onchange = () => jalankan(async () => {
          if (input.validity.badInput || !input.checkValidity()) throw new Error('isi angka 0 atau lebih');
          await cek(db.from('sd_nilai').upsert(
            { indikator_id: i.id, tahun, triwulan: tw, realisasi: input.value === '' ? null : Number(input.value) },
            { onConflict: 'indikator_id,tahun,triwulan' }));
          (data[i.id] ||= {})[tw] = input.value === '' ? null : Number(input.value);
          ind.forEach((x, n) => {
            badan.rows[n].cells[6].textContent = angka(total(x));
            if (x.penyebut_id) [1, 2, 3, 4].forEach((t) => { badan.rows[n].cells[t + 1].textContent = angka(rumus(x, t)); });
          });
          pesan.textContent = 'Tersimpan.';
        });
        sel.append(input);
      });
      baris.append(selTotal);
      if (admin) {
        const sel = baris.insertCell();
        const ubah = buat('button', 'Ubah', { type: 'button' });
        ubah.onclick = () => {
          diubah = i.id;
          form.elements.nama.value = i.nama;
          form.elements.satuan.value = i.satuan;
          form.elements.cara.value = i.cara_hitung;
          form.querySelector('h3').textContent = 'Ubah indikator';
          form.elements.nama.focus();
        };
        const hapus = buat('button', 'Nonaktifkan', { type: 'button' });
        hapus.onclick = () => {
          if (hapus.textContent !== 'Yakin?') return void (hapus.textContent = 'Yakin?');
          jalankan(async () => {
            await cek(db.from('sd_indikator').update({ aktif: false }).eq('id', i.id));
            muatUlang();
          });
        };
        sel.append(ubah, hapus);
      }
    });

    const bungkus = buat('div', undefined, { className: 'gulir' });
    bungkus.append(tabel);
    const bagian = [label, pesan, bungkus];

    if (bolehIsi) {
      form.innerHTML = `<h3></h3>
        <label>Nama indikator<input name="nama" required></label>
        <label>Satuan<input name="satuan" list="satuan" required></label>
        <datalist id="satuan"></datalist>
        <label>Cara hitung total<select name="cara">
          <option value="jumlah">Jumlahkan TW I–IV</option>
          <option value="terakhir">Posisi triwulan terakhir</option></select></label>
        <button></button>`;
      form.querySelector('h3').textContent = admin ? 'Tambah indikator' : 'Usulkan indikator atau satuan baru';
      form.querySelector('button').textContent = admin ? 'Simpan indikator' : 'Kirim usulan';
      [...new Set(ind.map((i) => i.satuan))].forEach((s) => form.querySelector('datalist').append(new Option(s)));
      form.onsubmit = (ev) => {
        ev.preventDefault();
        const nilaiForm = { nama: form.elements.nama.value.trim(), satuan: form.elements.satuan.value.trim(), cara_hitung: form.elements.cara.value };
        jalankan(async () => {
          if (!nilaiForm.nama || !nilaiForm.satuan) throw new Error('nama dan satuan wajib diisi');
          if (!admin) await cek(db.from('sd_usulan').insert({ jenis: 'indikator', bidang_id: bidang, isi: nilaiForm }));
          else if (diubah) await cek(db.from('sd_indikator').update(nilaiForm).eq('id', diubah));
          else await cek(db.from('sd_indikator').insert({ ...nilaiForm, bidang_id: bidang }));
          muatUlang();
        });
      };
      bagian.push(form);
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
    isi.replaceChildren(...bagian);
  } catch (e) {
    if (nomor === urutanMuat) isi.replaceChildren(buat('p', 'Data tidak bisa dimuat: ' + e.message + '. Muat ulang halaman.'));
  }
}
