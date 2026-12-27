// Kunci publishable memang untuk halaman publik. Data dilindungi RLS di database.
// Jangan pernah menaruh kunci secret / service_role di sini.
const db = window.supabase.createClient(
  'https://ozxtveilrvhvekjsgalz.supabase.co',
  'sb_publishable_Sg8F7CGuSqr_LWARJL3g2w_4GFVahbG',
  { global: { fetch: (url, opsi) => ambilDenganLoading(url, opsi) } }
);
