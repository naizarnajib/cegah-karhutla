/* =========================================================
   Konfigurasi Karhutla Guard
   ========================================================= */
window.KARHUTLA_CONFIG = {
  // Daftar gratis di https://firms.modaps.eosdis.nasa.gov/api/map_key/
  // Kosong = peta memakai titik simulasi (diberi label simulasi).
  FIRMS_MAP_KEY: "dad3f507425236d34215c2329f9a0136",

  // Dari Supabase: Project Settings > API
  // Kosong = laporan hanya tersimpan di browser (localStorage).
  SUPABASE_URL: "https://joufsnfamklbjeptfbro.supabase.co",
  // Kunci "publishable" (aman di front-end). JANGAN pakai kunci "secret" / service_role di sini.
  SUPABASE_ANON_KEY: "sb_publishable_epWUXlcUbgbNLwFHZrgdXQ_n24fzttU"
};