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

function pilih(tautan) {
  el('menu').querySelectorAll('a').forEach((a) => a.removeAttribute('aria-current'));
  tautan.setAttribute('aria-current', 'page');
  el('judul').textContent = tautan.textContent;
  halaman(tautan.textContent, profil);
  tabelKhusus(tautan.textContent, profil);
}

function tampilApp(p) {
  profil = p;
  const daftar = p.role === 'admin' ? [...MENU, 'Pengaturan'] : MENU;
  el('menu').replaceChildren(...daftar.map((nama) => {
    const a = document.createElement('a');
    a.href = '#' + nama.toLowerCase();
    a.textContent = nama;
    a.onclick = () => pilih(a);
    return a;
  }));
  el('siapa').textContent = [p.nama, p.role === 'admin' ? 'Admin' : 'Operator', p.bidang]
    .filter(Boolean).join(', ');
  el('layar-masuk').hidden = true;
  el('layar-app').hidden = false;
  pilih(el('menu').querySelector(`a[href="${location.hash}"]`) || el('menu').firstChild);
}

async function muat() {
  try {
    const p = await profilSaya();
    if (!p) return tampilMasuk();
    if (!p.aktif) {
      await keluar();
      return tampilMasuk('Akun Anda belum aktif. Hubungi admin.');
    }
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
