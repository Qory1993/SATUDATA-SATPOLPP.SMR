let NAMA = {};
const BISA_DIUBAH = ['Sekretariat', 'Trantibum', 'PPUD', 'SDA', 'Linmas'];
const label = (kunci) => NAMA[kunci] || kunci;

async function muatNama() {
  const { data } = await db.from('sd_nama').select('kunci,nama');
  NAMA = Object.fromEntries((data || []).map((r) => [r.kunci, r.nama]));
}

// Judul halaman; admin mendapat tombol pensil untuk mengganti nama
function pasangJudul(tautan, admin) {
  const kunci = tautan.dataset.kunci;
  const judul = document.getElementById('judul');
  judul.textContent = label(kunci);
  if (!admin || !BISA_DIUBAH.includes(kunci)) return;
  const pensil = buat('button', '✎', { type: 'button', className: 'pensil', title: 'Ubah nama' });
  pensil.setAttribute('aria-label', 'Ubah nama ' + label(kunci));
  const jendela = buat('dialog'), form = buat('form');
  form.innerHTML = '<h3>Ubah nama</h3><label>Nama<input name="nama" maxlength="60" required></label><p class="pesan" role="alert"></p><button>Simpan</button> <button type="button">Batal</button>';
  jendela.append(form);
  pensil.onclick = () => { form.elements.nama.value = label(kunci); form.querySelector('.pesan').textContent = ''; jendela.showModal(); };
  form.lastElementChild.onclick = () => jendela.close();
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const nama = form.elements.nama.value.trim();
    if (!nama) return;
    const { error } = await db.from('sd_nama').upsert({ kunci, nama });
    if (error) return void (form.querySelector('.pesan').textContent = 'Gagal: ' + error.message);
    NAMA[kunci] = nama;
    jendela.close();
    tautan.lastChild.textContent = nama;
    pasangJudul(tautan, admin);
  };
  judul.append(' ', pensil, jendela);
}

// Indikator loading untuk semua permintaan ke server
let antrean = 0, jeda;
async function ambilDenganLoading(url, opsi) {
  if (++antrean === 1) jeda = setTimeout(() => { document.getElementById('muat').hidden = false; }, 200);
  try {
    return await fetch(url, opsi);
  } finally {
    if (--antrean === 0) { clearTimeout(jeda); document.getElementById('muat').hidden = true; }
  }
}
