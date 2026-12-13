// Frontend Satu Data Satpol PP Samarinda.
// Isi API_URL dengan URL Web App Google Apps Script (berakhiran /exec). Jangan menaruh password/token rahasia di file ini.
const API_URL = 'https://script.google.com/macros/s/AKfycbyfwP3vkhah_M7WMN_l0kSlh7bE41h3iJgYxEqERKxa2uOxyXZfEvd315svXrdtTEfr/exec';

const S = { token: sessionStorage.getItem('sd_token') || '', user: null, units: [], page: 'dashboard' };
const $ = (q, r = document) => r.querySelector(q);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isV = () => S.user && ['admin', 'subbag_program'].includes(S.user.role);
const year = () => $('#yearFilter').value;
const fmt = n => n === null || n === undefined ? '—' : Number(n).toLocaleString('id-ID', { maximumFractionDigits: 4 });

const pageNames = {
  dashboard: 'Dashboard', indikator: 'Data Indikator', realisasi: 'Realisasi Kinerja', verifikasi: 'Verifikasi Data',
  pejabat: 'Data Pejabat & PJ', katalog: 'Katalog Data', sektoral: 'Input Data Sektoral', statistik: 'Statistik Sektoral', laporan: 'Laporan'
};
const pageSubs = {
  katalog: 'Katalog standar jenis data Satpol PP. Bidang dapat mengusulkan data baru.',
  sektoral: 'Laporan nilai data per bidang/seksi, periode, dan tahun.',
  statistik: 'Rekap data yang telah diverifikasi.'
};

/* ---------- API ---------- */
async function api(action, payload = {}) {
  if (!API_URL) throw new Error('Backend belum dihubungkan (isi API_URL di script.js).');
  const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token: S.token, payload }) });
  const out = await res.json();
  if (!out.ok) {
    if (out.code === 'AUTH') { doLogout(true); }
    throw new Error(out.message || 'Permintaan gagal');
  }
  return out.data;
}

/* ---------- UI util ---------- */
function toast(msg, err) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3800);
}
function fld(label, name, type = 'text', val = '', o = {}) {
  const req = o.required ? ' required' : '';
  let inp;
  if (type === 'select') inp = `<select name="${name}"${req}>${(o.opts || []).map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  else if (type === 'area') inp = `<textarea name="${name}" maxlength="500"${req}>${esc(val)}</textarea>`;
  else inp = `<input name="${name}" type="${type}" value="${esc(val)}"${type === 'number' ? ' min="0" step="any"' : ''}${req}>`;
  return `<div class="form-row"><label>${esc(label)}</label>${inp}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</div>`;
}
function modal(title, html, onSubmit, okText = 'Simpan') {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<form class="modal"><h3>${esc(title)}</h3>${html}<div class="modal-foot"><button type="button" class="btn" data-x>Batal</button><button class="btn primary" type="submit">${esc(okText)}</button></div></form>`;
  document.body.appendChild(ov);
  const f = $('form', ov), close = () => ov.remove();
  $('[data-x]', ov).onclick = close;
  f.onsubmit = async e => {
    e.preventDefault();
    const b = $('button[type=submit]', f); b.disabled = true;
    try { await onSubmit(Object.fromEntries(new FormData(f)), f); close(); }
    catch (x) { toast(x.message, true); b.disabled = false; }
  };
  return ov;
}
const badge = s => `<span class="badge st-${String(s).toLowerCase()}">${esc(s)}</span>`;
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
const unitsBy = j => S.units.filter(u => String(u.jenis_unit).toLowerCase() === j);
const unitOpts = list => [['', '— pilih —'], ...list.map(u => [u.unit_id, u.nama_unit])];
function periodOpts(f) {
  const n2 = i => String(i + 1).padStart(2, '0');
  const R = {
    Tahunan: [['TAHUNAN', 'Tahunan']], Semester: [['SM1', 'Semester 1'], ['SM2', 'Semester 2']],
    Triwulan: [1, 2, 3, 4].map(i => ['TW' + i, 'Triwulan ' + i]),
    Bulanan: [...Array(12)].map((_, i) => ['BLN' + n2(i), 'Bulan ' + n2(i)]),
    Insidental: [...Array(12)].map((_, i) => ['INS' + n2(i), 'Insidental ' + n2(i)])
  };
  return R[f] || [];
}

/* ---------- Halaman ---------- */
async function render(page) {
  S.page = page;
  document.querySelectorAll('.nav-link').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  $('#pageTitle').textContent = $('#pageBreadcrumb').textContent = pageNames[page];
  $('#pageSub').textContent = pageSubs[page] || 'Ringkasan monitoring kinerja Satpol PP Kota Samarinda.';
  const dyn = $('#view-dyn'), dash = $('#view-dashboard');
  dash.hidden = page !== 'dashboard'; dyn.hidden = page === 'dashboard';
  if (page === 'dashboard') return;
  const views = { katalog: vKatalog, sektoral: vSektoral, statistik: vStatistik };
  if (!views[page]) { dyn.innerHTML = '<div class="panel placeholder">Modul ini belum dibuat.</div>'; return; }
  if (!API_URL || !S.user) { dyn.innerHTML = '<div class="panel placeholder">Backend belum terhubung. Isi API_URL di script.js, lalu login.</div>'; return; }
  dyn.innerHTML = '<div class="panel placeholder">Memuat…</div>';
  try { await views[page](dyn); } catch (e) { dyn.innerHTML = `<div class="panel placeholder">${esc(e.message)}</div>`; }
}

/* --- Katalog --- */
async function vKatalog(el) {
  const rows = await api('katalog.list');
  const flt = $('#fKat', el)?.value || '';
  el.innerHTML = `<div class="toolbar"><select id="fKat"><option value="">Semua status</option>${['Aktif', 'Usulan', 'Ditolak', 'Nonaktif'].map(s => `<option>${s}</option>`).join('')}</select>
    <button class="btn primary" id="bAdd">${isV() ? '+ Tambah data' : '+ Usulkan data baru'}</button></div>
    <div class="panel tbl-wrap"><table><thead><tr><th>KODE</th><th>NAMA DATA</th><th>SUMBER</th><th>SATUAN</th><th>TIPE</th><th>FREKUENSI</th><th>AGREGASI</th><th>STATUS</th><th></th></tr></thead><tbody id="kBody"></tbody></table></div>`;
  const draw = () => {
    const f = $('#fKat', el).value, list = rows.filter(r => !f || r.status_katalog === f);
    $('#kBody', el).innerHTML = list.length ? list.map(r => `<tr><td>${esc(r.kode_data)}</td><td><strong>${esc(r.nama_data)}</strong><div class="muted">${esc(r.definisi_data)}</div>${r.catatan ? `<div class="muted">Catatan: ${esc(r.catatan)}</div>` : ''}</td>
      <td>${esc(r.nama_seksi || r.nama_bidang || '—')}</td><td>${esc(r.satuan)}</td><td>${esc(r.tipe_data)}</td><td>${esc(r.frekuensi)}</td><td>${esc(r.metode_agregasi)}</td><td>${badge(r.status_katalog)}</td>
      <td><div class="actions">${isV() && r.status_katalog === 'Usulan' ? `<button class="btn sm primary" data-ok="${r.master_data_id}">Setujui</button><button class="btn sm danger" data-no="${r.master_data_id}">Tolak</button>` : ''}${isV() && r.status_katalog !== 'Usulan' ? `<button class="btn sm" data-ed="${r.master_data_id}">Ubah</button>` : ''}</div></td></tr>`).join('') : '<tr><td colspan="9" class="empty-row">Belum ada data katalog.</td></tr>';
  };
  $('#fKat', el).value = flt; $('#fKat', el).onchange = draw; draw();
  $('#bAdd', el).onclick = () => katForm(null, () => vKatalog(el));
  el.onclick = e => {
    const t = e.target, id = t.dataset.ok || t.dataset.no || t.dataset.ed; if (!id) return;
    if (t.dataset.ok) api('katalog.putuskan', { master_data_id: id, keputusan: 'setuju' }).then(() => { toast('Usulan disetujui'); vKatalog(el); }).catch(x => toast(x.message, true));
    if (t.dataset.no) modal('Tolak usulan', fld('Alasan penolakan', 'catatan', 'area', '', { required: true }), d => api('katalog.putuskan', { master_data_id: id, keputusan: 'tolak', catatan: d.catatan }).then(() => vKatalog(el)), 'Tolak');
    if (t.dataset.ed) katForm(rows.find(r => r.master_data_id === id), () => vKatalog(el));
  };
}
function katForm(r, done) {
  r = r || {};
  const E = { tipe: ['Angka', 'Teks', 'Ya/Tidak'], frek: ['Bulanan', 'Triwulan', 'Semester', 'Tahunan', 'Insidental'], agr: ['Jumlah', 'Nilai terakhir', 'Manual'] };
  const o = a => a.map(x => [x, x]);
  const sumber = isV() ? fld('Bidang', 'bidang_id', 'select', r.bidang_id, { opts: unitOpts(unitsBy('bidang')) }) + fld('Seksi sumber data', 'seksi_id', 'select', r.seksi_id, { opts: unitOpts(unitsBy('seksi')) }) : '';
  const stat = isV() && r.master_data_id ? fld('Status katalog', 'status_katalog', 'select', r.status_katalog, { opts: o(['Aktif', 'Nonaktif']) }) : '';
  modal(r.master_data_id ? 'Ubah data katalog' : (isV() ? 'Tambah data katalog' : 'Usulkan data baru'),
    `<input type="hidden" name="master_data_id" value="${esc(r.master_data_id || '')}">` +
    fld('Nama data', 'nama_data', 'text', r.nama_data, { required: true }) + fld('Definisi data', 'definisi_data', 'area', r.definisi_data, { hint: 'Jelaskan arti data. Bedakan orang vs kasus.' }) +
    fld('Satuan', 'satuan', 'text', r.satuan, { required: true, hint: 'Orang, kasus, kegiatan, unit, dst.' }) +
    fld('Tipe data', 'tipe_data', 'select', r.tipe_data, { opts: o(E.tipe) }) + fld('Frekuensi', 'frekuensi', 'select', r.frekuensi || 'Tahunan', { opts: o(E.frek) }) +
    fld('Metode agregasi', 'metode_agregasi', 'select', r.metode_agregasi, { opts: o(E.agr), hint: 'Jumlah: periode dijumlahkan. Nilai terakhir: untuk angka kumulatif.' }) + sumber + stat,
    d => api(isV() ? 'katalog.simpan' : 'katalog.usul', d).then(() => { toast(isV() ? 'Katalog disimpan' : 'Usulan dikirim'); done(); }));
}

/* --- Data Sektoral --- */
async function vSektoral(el) {
  const keepSt = $('#fSt', el)?.value || '';
  const rows = await api('data.list', { tahun: year() });
  el.innerHTML = `<div class="toolbar"><select id="fSt"><option value="">Semua status</option>${['Draft', 'Dikirim', 'Diverifikasi', 'Dikembalikan'].map(s => `<option>${s}</option>`).join('')}</select>
    <button class="btn primary" id="bAdd">+ Input data</button></div>
    <div class="panel tbl-wrap"><table><thead><tr><th>KODE</th><th>NAMA DATA</th><th>UNIT</th><th>PERIODE</th><th class="num">NILAI</th><th>STATUS</th><th>DOKUMEN</th><th></th></tr></thead><tbody id="sBody"></tbody></table></div>`;
  const draw = () => {
    const f = $('#fSt', el).value, list = rows.filter(r => !f || r.status_verifikasi === f);
    $('#sBody', el).innerHTML = list.length ? list.map(r => {
      const s = r.status_verifikasi, own = isV() || true;
      return `<tr><td>${esc(r.kode_data)}</td><td><strong>${esc(r.nama_data)}</strong><div class="muted">${esc(r.keterangan)}</div></td><td>${esc(r.nama_unit)}</td><td>${esc(r.periode_id)}</td>
      <td class="num">${r.tipe_data === 'Angka' ? fmt(r.nilai_data) : esc(r.nilai_data)} <span class="muted">${esc(r.satuan)}</span></td><td>${badge(s)}</td>
      <td>${r.dokumen_url ? `<a href="${esc(r.dokumen_url)}" target="_blank" rel="noopener">${esc(r.dokumen_nama)}</a>` : '—'}</td>
      <td><div class="actions">${s !== 'Dikirim' ? `<button class="btn sm" data-ed="${r.data_sektoral_id}">${s === 'Diverifikasi' ? 'Buka & ubah' : 'Ubah'}</button>` : ''}
      ${s === 'Draft' || s === 'Dikembalikan' ? `<button class="btn sm primary" data-send="${r.data_sektoral_id}">Kirim</button>` : ''}
      ${isV() && s === 'Dikirim' ? `<button class="btn sm primary" data-ok="${r.data_sektoral_id}">Verifikasi</button><button class="btn sm danger" data-back="${r.data_sektoral_id}">Kembalikan</button>` : ''}</div></td></tr>`;
    }).join('') : '<tr><td colspan="8" class="empty-row">Belum ada data untuk tahun ini.</td></tr>';
  };
  $('#fSt', el).value = keepSt; $('#fSt', el).onchange = draw; draw();
  const reload = () => vSektoral(el);
  $('#bAdd', el).onclick = () => dataForm(null, reload);
  el.onclick = e => {
    const t = e.target, d = t.dataset; const id = d.ed || d.send || d.ok || d.back; if (!id) return;
    if (d.ed) dataForm(rows.find(r => r.data_sektoral_id === id), reload);
    if (d.send) api('data.kirim', { data_sektoral_id: id }).then(() => { toast('Data dikirim'); reload(); }).catch(x => toast(x.message, true));
    if (d.ok) api('data.verifikasi', { data_sektoral_id: id, keputusan: 'setuju' }).then(() => { toast('Data diverifikasi'); reload(); }).catch(x => toast(x.message, true));
    if (d.back) modal('Kembalikan data', fld('Catatan perbaikan', 'catatan', 'area', '', { required: true }), x => api('data.verifikasi', { data_sektoral_id: id, keputusan: 'kembalikan', catatan: x.catatan }).then(reload), 'Kembalikan');
  };
}
async function dataForm(r, done) {
  const kat = (await api('katalog.list')).filter(k => k.status_katalog === 'Aktif');
  if (!kat.length) { toast('Belum ada data aktif di katalog.', true); return; }
  const edit = !!r;
  const unitRow = isV() ? fld('Unit pelapor', 'unit_id', 'select', r?.unit_id, { opts: unitOpts(S.units), required: true }) : `<div class="form-row"><label>Unit pelapor</label><div>${esc(S.units.find(u => u.unit_id === S.user.unit_id)?.nama_unit || '—')}</div></div>`;
  const ov = modal(edit ? 'Ubah data sektoral' : 'Input data sektoral',
    `<input type="hidden" name="data_sektoral_id" value="${esc(r?.data_sektoral_id || '')}"><input type="hidden" name="tahun_anggaran" value="${esc(r?.tahun_anggaran || year())}">` +
    unitRow + fld('Jenis data (katalog)', 'master_data_id', 'select', r?.master_data_id, { opts: kat.map(k => [k.master_data_id, `${k.kode_data} — ${k.nama_data}`]), required: true }) +
    `<div id="dynF"></div>` + fld('Keterangan', 'keterangan', 'area', r?.keterangan) +
    `<div class="form-row"><label>Dokumen pendukung</label><input type="file" name="berkas" accept=".pdf,.xlsx,.xls,.docx,.doc,.png,.jpg,.jpeg"><small>Maks. 5 MB. ${r?.dokumen_nama ? 'Berkas saat ini: ' + esc(r.dokumen_nama) + ' (unggah baru untuk mengganti).' : ''}</small></div>`,
    async (d, form) => {
      const f = form.querySelector('input[name=berkas]').files[0]; delete d.berkas;
      if (f) { if (f.size > 5 * 1024 * 1024) throw new Error('Ukuran berkas maksimal 5 MB'); d.dokumen_id = (await api('dokumen.upload', { nama_file: f.name, base64: await b64(f) })).dokumen_id; }
      await api('data.simpan', d); toast('Data disimpan sebagai Draft'); done();
    });
  const sel = $('select[name=master_data_id]', ov);
  const dyn = () => {
    const k = kat.find(x => x.master_data_id === sel.value), cur = r && r.master_data_id === sel.value ? r : null;
    const nilai = k.tipe_data === 'Angka' ? fld(`Nilai (${k.satuan})`, 'nilai_data', 'number', cur?.nilai_data, { required: true })
      : k.tipe_data === 'Ya/Tidak' ? fld('Nilai', 'nilai_data', 'select', cur?.nilai_data, { opts: [['Ya', 'Ya'], ['Tidak', 'Tidak']] })
      : fld('Nilai', 'nilai_data', 'area', cur?.nilai_data, { required: true });
    $('#dynF', ov).innerHTML = `<div class="muted" style="margin-bottom:10px">${esc(k.definisi_data)}<br>Satuan: ${esc(k.satuan)} · Frekuensi: ${esc(k.frekuensi)} · Agregasi: ${esc(k.metode_agregasi)}</div>` +
      fld('Periode pelaporan', 'periode_id', 'select', cur?.periode_id, { opts: periodOpts(k.frekuensi) }) + nilai;
  };
  sel.onchange = dyn; dyn();
}

/* --- Statistik --- */
async function vStatistik(el) {
  const rows = await api('rekap', { tahun: year() });
  el.innerHTML = `<div class="toolbar"><span class="muted">Hanya data berstatus Diverifikasi · Tahun ${esc(year())}</span><button class="btn" id="bCsv">Unduh CSV</button></div>
    <div class="panel tbl-wrap"><table><thead><tr><th>KODE</th><th>NAMA DATA</th><th>UNIT</th><th class="num">TOTAL</th><th>SATUAN</th><th>AGREGASI</th><th class="num">LAPORAN</th></tr></thead><tbody>
    ${rows.length ? rows.map(r => `<tr><td>${esc(r.kode_data)}</td><td>${esc(r.nama_data)}</td><td>${esc(r.nama_unit)}</td><td class="num"><strong>${r.total === null ? '—' : fmt(r.total)}</strong></td><td>${esc(r.satuan)}</td><td>${esc(r.metode_agregasi)}</td><td class="num">${r.jumlah_laporan}</td></tr>`).join('') : '<tr><td colspan="7" class="empty-row">Belum ada data terverifikasi.</td></tr>'}</tbody></table></div>`;
  $('#bCsv', el).onclick = () => {
    const cell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const head = ['Kode', 'Nama data', 'Unit', 'Total', 'Satuan', 'Agregasi', 'Jumlah laporan'];
    const csv = [head, ...rows.map(r => [r.kode_data, r.nama_data, r.nama_unit, r.total, r.satuan, r.metode_agregasi, r.jumlah_laporan])].map(x => x.map(cell).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = `statistik-sektoral-${year()}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
}

/* ---------- Auth & navigasi ---------- */
function afterAuth(d) {
  S.user = d.user; S.units = d.units;
  $('#loginOverlay').hidden = true; $('#logoutBtn').hidden = false;
  $('#userName').textContent = d.user.nama; $('#userInfo').textContent = d.user.role.replace('_', ' ');
  $('#avatar').textContent = d.user.nama.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  $('#envBadge').textContent = 'TERHUBUNG'; $('#statusDot').style.background = '#5fc08e';
  render(S.page);
}
function doLogout(silent) {
  S.token = ''; S.user = null; sessionStorage.removeItem('sd_token');
  $('#logoutBtn').hidden = true; $('#loginOverlay').hidden = false;
  if (!silent) toast('Anda telah keluar');
}
$('#loginForm').onsubmit = async e => {
  e.preventDefault(); const b = $('#lgBtn'); b.disabled = true;
  try {
    const d = await api('login', { username: $('#lgUser').value, password: $('#lgPass').value });
    S.token = d.token; sessionStorage.setItem('sd_token', d.token); $('#lgPass').value = ''; afterAuth(d);
  } catch (x) { toast(x.message, true); }
  b.disabled = false;
};
$('#logoutBtn').onclick = () => doLogout();
$('#yearFilter').onchange = () => render(S.page);
document.querySelectorAll('.nav-link').forEach(b => b.addEventListener('click', () => {
  render(b.dataset.page);
  if (window.innerWidth <= 700) $('#sidebar').classList.remove('open');
}));
$('#menuToggle').addEventListener('click', () => $('#sidebar').classList.toggle('open'));

(async function boot() {
  $('#currentYear').textContent = new Date().getFullYear();
  if (!API_URL) return;
  if (S.token) { try { afterAuth(await api('me')); return; } catch (e) { /* login ulang */ } }
  $('#loginOverlay').hidden = false;
})();
