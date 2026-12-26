async function halamanIntegrasi(nomor) {
  const isi = document.getElementById('isi');
  isi.replaceChildren(buat('p', 'Mengambil data dari e-Monev…'));
  const { data, error } = await db.functions.invoke('sd-emonev');
  if (nomor !== urutanMuat) return;
  if (error) {
    const rinci = await error.context?.json?.().catch(() => null);
    return isi.replaceChildren(buat('p', 'Gagal: ' + (rinci?.error || error.message)));
  }
  const tahunAda = [...new Set([...data.target, ...data.realisasi].map((r) => Number(r.tahun)))].sort((a, b) => b - a);
  if (!tahunAda.length) return isi.replaceChildren(buat('p', 'Belum ada target atau realisasi terverifikasi di e-Monev.'));
  const pilih = buat('select');
  tahunAda.forEach((t) => pilih.append(new Option(t, t)));
  const lembar = buat('div');
  const tampil = () => {
    const tahun = Number(pilih.value);
    const periode = data.periode.filter((p) => Number(p.tahun) === tahun).sort((a, b) => a.urutan - b.urutan);
    const ambil = (daftar, i, p, kolom) => daftar.find((r) => r.indikator_id === i.id && r.periode_id === p.id && Number(r.tahun) === tahun)?.[kolom] ?? '';
    const tabel = buat('table');
    const kepala = tabel.createTHead().insertRow();
    ['No', 'Indikator', 'Satuan', ...periode.flatMap((p) => [`${p.nama}: target`, `${p.nama}: realisasi`])]
      .forEach((h) => kepala.append(buat('th', h)));
    const badan = tabel.createTBody();
    data.indikator.forEach((i, n) => {
      const tr = badan.insertRow();
      [n + 1, i.nama, i.satuan, ...periode.flatMap((p) => [ambil(data.target, i, p, 'target_nilai'), ambil(data.realisasi, i, p, 'realisasi_nilai')])]
        .forEach((v) => { tr.insertCell().textContent = v; });
    });
    const gulir = buat('div', undefined, { className: 'gulir' });
    gulir.append(tabel);
    lembar.replaceChildren(gulir);
  };
  pilih.onchange = tampil;
  isi.replaceChildren(pilih, lembar);
  tampil();
}
