const el = (id) => document.getElementById(id);
const MENU = ['Dashboard', 'Sekretariat', 'Trantibum', 'PPUD', 'SDA', 'Linmas', 'Data Integrasi', 'Pelaporan'];

function tampilMasuk(pesan = '') {
  el('layar-app').hidden = true;
  el('menu').replaceChildren();
  el('isi').replaceChildren();
  urutanMuat++;
  urutanTabel++;
  el('tabel-khusus').replaceChildren();
  el('siapa').textContent = '';
  el('layar-masuk').hidden = false;
  el('pesan').textContent = pesan;
}

let profil = null;

const IKON = {
  Dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z',
  Sekretariat: 'M4 21V5l8-2v18M12 8l8 2v11M3 21h18M7 8h2M7 12h2M7 16h2',
  Trantibum: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  PPUD: 'M12 4v16M5 7h14M5 7l-3 7h6zM19 7l-3 7h6zM8 20h8',
  SDA: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 7M18 15c3 1 4 3 4 6',
  Linmas: 'M3 11l9-8 9 8M5 10v11h14V10M9 21v-6h6v6',
  'Data Integrasi': 'M4 8h13l-3-4M20 16H7l3 4',
  Pelaporan: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7',
  Pengaturan: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4'
};

function ikon(nama) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  Object.entries({ d: IKON[nama], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
    .forEach(([k, v]) => p.setAttribute(k, v));
  svg.append(p);
  return svg;
}

function pilih(tautan) {
  el('menu').querySelectorAll('a').forEach((a) => a.removeAttribute('aria-current'));
  tautan.setAttribute('aria-current', 'page');
  pasangJudul(tautan, profil.role === 'admin');
  halaman(tautan.dataset.kunci, profil);
  tabelKhusus(tautan.dataset.kunci, profil);
}

function tampilApp(p) {
  profil = p;
  const daftar = p.role === 'admin' ? [...MENU, 'Pengaturan'] : MENU;
  el('menu').replaceChildren(...daftar.map((nama) => {
    const a = document.createElement('a');
    a.href = '#' + nama.toLowerCase();
    a.dataset.kunci = nama;
    a.append(ikon(nama), label(nama));
    a.onclick = () => pilih(a);
    return a;
  }));
  const tautan = (nama) => [...el('menu').querySelectorAll('a')].find((a) => a.dataset.kunci === nama);
  [['Dashboard', 'Beranda'], ['Sekretariat', 'Data bidang'], ['Data Integrasi', 'Laporan dan data'], ['Pengaturan', 'Administrasi']]
    .forEach(([nama, label]) => tautan(nama)?.before(Object.assign(document.createElement('span'), { textContent: label })));
  el('siapa').textContent = [p.nama, p.role === 'admin' ? 'Admin' : p.bidang_id ? 'Operator' : 'Pimpinan', p.bidang]
    .filter(Boolean).join(', ');
  el('layar-masuk').hidden = true;
  el('layar-app').hidden = false;
  pilih(el('menu').querySelector(`a[href="${location.hash}"]`) || el('menu').querySelector('a'));
}

async function muat() {
  try {
    const p = await profilSaya();
    if (!p) return tampilMasuk();
    if (!p.aktif) {
      await keluar();
      return tampilMasuk('Akun Anda belum aktif. Hubungi admin.');
    }
    await muatNama();
    tampilApp(p);
  } catch (e) {
    tampilMasuk(e.message);
  }
}

el('form-masuk').onsubmit = async (ev) => {
  ev.preventDefault();
  el('tombol-masuk').disabled = true;
  el('pesan').textContent = '';
  try {
    await masuk(el('email').value.trim(), el('sandi').value);
    el('sandi').value = '';
    await muat();
  } catch (e) {
    el('pesan').textContent = e.message;
  }
  el('tombol-masuk').disabled = false;
};
el('tombol-keluar').onclick = async () => { await keluar(); tampilMasuk(); };
el('form-cari').onsubmit = (ev) => { ev.preventDefault(); urutanTabel++; el('tabel-khusus').replaceChildren(); cari(el('cari').value); };
el('tombol-menu').onclick = () => el('layar-app').classList.toggle('tutup');
muat();
