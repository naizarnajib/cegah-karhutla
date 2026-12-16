/* =========================================================
   Karhutla Guard - app.js
   Peta Leaflet, hotspot NASA FIRMS, pelaporan warga (Supabase)
   ========================================================= */

const CFG = window.KARHUTLA_CONFIG || {};
const SUPABASE_URL = (CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = (CFG.SUPABASE_ANON_KEY || '').trim();
const PAKAI_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_KEY);

// Batas kasar pulau Kalimantan: barat, selatan, timur, utara
const KALIMANTAN = { w: 108.5, s: -4.3, e: 119.3, n: 4.5 };

/* ---------- Utilitas keamanan ---------- */

// Mencegah XSS: semua teks dari pengguna harus lewat fungsi ini
function esc(teks) {
  return String(teks ?? '').replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function tampilkanPesan(elemen, jenis, teks) {
  // textContent = aman, tidak menafsirkan HTML
  elemen.innerHTML = '';
  const div = document.createElement('div');
  div.className = 'alert alert-' + jenis;
  div.textContent = teks;
  elemen.appendChild(div);
}

/* ---------- Peta ---------- */

// Membuat peta Kalimantan
const map = L.map('map').setView([-1.5, 114], 6);

// Tampilan peta
L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
  {
    attribution: 'Tiles &copy; Esri, HERE, Garmin, USGS, © OpenStreetMap contributors'
  }
).addTo(map);

const layerHotspot = L.layerGroup().addTo(map);
const layerLaporan = L.layerGroup().addTo(map);

/* ---------- Hotspot ---------- */

// Titik simulasi (dipakai bila FIRMS_MAP_KEY belum diisi / gagal dimuat)
const hotspotSimulasi = [
  [-1.2, 113.9],
  [-2.1, 114.2],
  [0.5, 116.1],
  [-1.8, 110.5]
];

function gambarHotspot(titik, popup) {
  L.circleMarker(titik, {
    radius: 8,
    color: 'red',
    fillColor: '#ff4500',
    fillOpacity: 0.8
  }).addTo(layerHotspot).bindPopup(popup);
}

function pakaiDataSimulasi(alasan) {
  hotspotSimulasi.forEach(function (titik) {
    gambarHotspot(titik, 'Contoh titik hotspot (simulasi)');
  });
  document.getElementById('keteranganHotspot').innerHTML =
    'Contoh titik hotspot (simulasi)<br>' +
    '<small class="text-muted">' + esc(alasan) +
    ' Titik pada peta ini bukan data kebakaran aktual.</small>';
  document.getElementById('jumlahHotspot').textContent = '-';
  document.getElementById('labelHotspot').textContent = 'Data hotspot belum aktif (mode simulasi)';
}

// Mengubah CSV FIRMS menjadi array objek
function parseCSV(teks) {
  const baris = teks.trim().split('\n');
  const kolom = baris.shift().split(',');
  return baris.map(function (b) {
    const nilai = b.split(',');
    const obj = {};
    kolom.forEach(function (k, i) { obj[k.trim()] = (nilai[i] || '').trim(); });
    return obj;
  });
}

async function muatHotspot() {
  const kunci = (CFG.FIRMS_MAP_KEY || '').trim();
  if (!kunci) {
    pakaiDataSimulasi('Kunci NASA FIRMS belum dipasang.');
    return;
  }

  const hariData = 2; // 1-5 hari terakhir
  const area = KALIMANTAN.w + ',' + KALIMANTAN.s + ',' + KALIMANTAN.e + ',' + KALIMANTAN.n;
  const url = 'https://firms.modaps.eosdis.nasa.gov/api/area/csv/' +
    kunci + '/VIIRS_SNPP_NRT/' + area + '/' + hariData;

  try {
    const res = await fetch(url);
    const teks = await res.text();
    if (!res.ok || !teks.startsWith('latitude')) {
      throw new Error('Respons FIRMS tidak valid');
    }

    const data = parseCSV(teks);
    data.forEach(function (d) {
      const lat = parseFloat(d.latitude);
      const lon = parseFloat(d.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

      gambarHotspot([lat, lon],
        '<b>Hotspot satelit (NASA FIRMS)</b><br>' +
        'Tanggal: ' + esc(d.acq_date) + ' ' + esc(d.acq_time) + ' UTC<br>' +
        'Keyakinan: ' + esc(d.confidence) + '<br>' +
        'FRP: ' + esc(d.frp) + ' MW');
    });

    document.getElementById('keteranganHotspot').innerHTML =
      'Titik hotspot satelit VIIRS (NASA FIRMS), ' + hariData + ' hari terakhir<br>' +
      '<small class="text-muted">Hotspot adalah indikasi titik panas, belum tentu kebakaran. ' +
      'Perlu verifikasi lapangan.</small>';
    document.getElementById('jumlahHotspot').textContent = data.length;
    document.getElementById('labelHotspot').textContent =
      'Hotspot terdeteksi satelit (' + hariData + ' hari terakhir)';
  } catch (err) {
    layerHotspot.clearLayers();
    pakaiDataSimulasi('Data FIRMS gagal dimuat.');
  }
}

/* ---------- Laporan warga ---------- */

function popupLaporan(item) {
  return '<b>Laporan Warga</b><br>' +
    esc(item.lokasi) + '<br>' +
    esc(item.kabupaten) + '<br>' +
    esc(item.keterangan) +
    (item.status ? '<br><small>Status: ' + esc(item.status) + '</small>' : '');
}

function tambahMarkerLaporan(item) {
  return L.marker([item.latitude, item.longitude])
    .addTo(layerLaporan)
    .bindPopup(popupLaporan(item));
}

// Header untuk semua permintaan ke Supabase.
// Kunci lama (anon, berformat JWT "eyJ...") boleh dikirim sebagai Bearer.
// Kunci baru (sb_publishable_...) BUKAN JWT, jadi cukup lewat header apikey.
function headerSupabase(tambahan) {
  const h = { apikey: SUPABASE_KEY };
  if (SUPABASE_KEY.startsWith('eyJ')) {
    h.Authorization = 'Bearer ' + SUPABASE_KEY;
  }
  return Object.assign(h, tambahan || {});
}

// Mengambil laporan: dari Supabase (hanya yang sudah diverifikasi) atau localStorage
async function ambilLaporan() {
  if (PAKAI_SUPABASE) {
    try {
      const res = await fetch(
        SUPABASE_URL + '/rest/v1/laporan' +
        '?select=id,kabupaten,lokasi,latitude,longitude,keterangan,status',
        { headers: headerSupabase() }
      );
      if (!res.ok) throw new Error('Gagal mengambil laporan');
      return await res.json();
    } catch (err) {
      return [];
    }
  }
  return JSON.parse(localStorage.getItem('laporanKarhutla') || '[]');
}

// Menyimpan satu laporan. Lempar error bila gagal.
async function simpanLaporan(laporan) {
  if (PAKAI_SUPABASE) {
    const res = await fetch(SUPABASE_URL + '/rest/v1/laporan', {
      method: 'POST',
      headers: headerSupabase({
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      }),
      body: JSON.stringify(laporan)
    });
    if (!res.ok) throw new Error('Server menolak laporan');
    return;
  }

  const data = JSON.parse(localStorage.getItem('laporanKarhutla') || '[]');
  data.push(laporan);
  localStorage.setItem('laporanKarhutla', JSON.stringify(data));
}

// Menampilkan laporan pada peta
async function tampilkanLaporan() {
  const data = await ambilLaporan();
  layerLaporan.clearLayers();
  data.forEach(function (item) {
    if (Number.isFinite(item.latitude) && Number.isFinite(item.longitude)) {
      tambahMarkerLaporan(item);
    }
  });
  document.getElementById('jumlahLaporan').textContent = data.length;
  document.getElementById('labelLaporan').textContent = PAKAI_SUPABASE
    ? 'Laporan terverifikasi'
    : 'Laporan tersimpan di browser ini';
}

// Mengambil lokasi pengguna
function ambilLokasi() {
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      function (posisi) {
        document.getElementById('latitude').value = posisi.coords.latitude;
        document.getElementById('longitude').value = posisi.coords.longitude;
      },
      function () {
        alert('Lokasi tidak dapat diambil. Isi koordinat secara manual.');
      }
    );
  } else {
    alert('Browser tidak mendukung fitur lokasi.');
  }
}

// Mengirim laporan
document.getElementById('formLaporan').addEventListener('submit', async function (e) {
  e.preventDefault();

  const form = this;
  const pesan = document.getElementById('pesanLaporan');
  const tombol = form.querySelector('button[type="submit"]');

  const laporan = {
    nama: document.getElementById('nama').value.trim(),
    kontak: document.getElementById('kontak').value.trim() || null,
    kabupaten: document.getElementById('kabupaten').value.trim(),
    lokasi: document.getElementById('lokasi').value.trim(),
    latitude: parseFloat(document.getElementById('latitude').value),
    longitude: parseFloat(document.getElementById('longitude').value),
    keterangan: document.getElementById('keterangan').value.trim()
  };

  if (
    !Number.isFinite(laporan.latitude) ||
    !Number.isFinite(laporan.longitude) ||
    laporan.latitude < -90 || laporan.latitude > 90 ||
    laporan.longitude < -180 || laporan.longitude > 180
  ) {
    alert('Koordinat tidak valid.');
    return;
  }

  if (laporan.keterangan.length > 1000 || laporan.nama.length > 100) {
    alert('Teks terlalu panjang.');
    return;
  }

  const diKalimantan =
    laporan.longitude >= KALIMANTAN.w && laporan.longitude <= KALIMANTAN.e &&
    laporan.latitude >= KALIMANTAN.s && laporan.latitude <= KALIMANTAN.n;

  if (!diKalimantan && !confirm('Koordinat berada di luar Kalimantan. Tetap kirim laporan?')) {
    return;
  }

  tombol.disabled = true;
  try {
    await simpanLaporan(laporan);

    if (PAKAI_SUPABASE) {
      // Laporan baru menunggu verifikasi petugas, jadi belum tampil di peta publik
      tampilkanPesan(pesan, 'success',
        'Laporan terkirim dan menunggu verifikasi petugas. Terima kasih atas kepedulian Anda.');
    } else {
      tambahMarkerLaporan(laporan).openPopup();
      map.setView([laporan.latitude, laporan.longitude], 10);
      await tampilkanLaporan();
      tampilkanPesan(pesan, 'success', 'Laporan berhasil disimpan di browser ini.');
    }
    form.reset();
  } catch (err) {
    tampilkanPesan(pesan, 'danger', 'Laporan gagal dikirim. Periksa koneksi lalu coba lagi.');
  } finally {
    tombol.disabled = false;
  }
});

// Tombol "Gunakan Lokasi Saya" (tanpa onclick inline)
document.getElementById('tombolLokasi').addEventListener('click', ambilLokasi);

/* ---------- Mulai ---------- */
muatHotspot();
tampilkanLaporan();