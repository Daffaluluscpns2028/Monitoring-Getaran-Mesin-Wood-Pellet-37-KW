const TELEGRAM_CONFIG = {
  botToken: '9032400943:AAGHp0j2GsJ-PS-XfNrV9MkoHlQz2HQ80vw',
  chatId: '5708674999',
  cooldownMs: 5 * 60 * 1000 // Jeda minimal 5 menit jika zona & status sama
};

const telegramAlertState = {
  lastSignature: '',
  lastSentAt: 0
};

function formatWaktuTelegram(dateObj = new Date()) {
  return dateObj.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

async function kirimPesanTelegramLangsung(teksPesan) {
  const endpoint = `https://api.telegram.org/bot${TELEGRAM_CONFIG.botToken}/sendMessage`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        chat_id: TELEGRAM_CONFIG.chatId,
        text: teksPesan
      })
    });

    const result = await response.json();

    if (!response.ok || !result.ok) {
      console.error('[Telegram API Error]', result);
      return { ok: false, reason: 'telegram_api_error', data: result };
    }

    console.log('[Telegram Terkirim] message_id:', result.result?.message_id);
    return { ok: true, data: result };
  } catch (error) {
    console.error('[Telegram Network Error]', error);
    return { ok: false, reason: 'network_error', data: error };
  }
}

/**
 * Dipanggil otomatis dari js/app.js setiap kali data sensor diperbarui
 * Menerima objek sample: { date, time, a, b, c, rms, condition }
 */
async function cekNotifikasiTelegram(sample, paksaKirim = false) {
  if (!sample) return { ok: false, reason: 'no_sample' };

  const daftarTitik = [
    { zona: 'Zona A (Bearing Motor DE)', nilai: Number(sample.a) || 0 },
    { zona: 'Zona B (Bearing Poros Utama)', nilai: Number(sample.b) || 0 },
    { zona: 'Zona C (Housing Gearbox)', nilai: Number(sample.c) || 0 },
    { zona: 'RMS (Overall)', nilai: Number(sample.rms) || 0 }
  ];

  // Cari titik yang keluar dari batas normal (>= 1.8 mm/s), urutkan dari nilai tertinggi
  const titikBermasalah = daftarTitik
    .filter(item => item.nilai >= 1.8)
    .sort((x, y) => y.nilai - x.nilai);

  // Jika semua zona normal (< 1.8 mm/s), reset status agar alarm berikutnya langsung terkirim
  if (titikBermasalah.length === 0) {
    telegramAlertState.lastSignature = 'NORMAL';
    return { ok: false, reason: 'all_normal' };
  }

  const target = titikBermasalah[0];
  const isBahaya = target.nilai > 4.5;
  const statusKondisi = isBahaya
    ? 'Tidak Normal (> 4.5 mm/s) — Segera Periksa / Perbaiki Mesin!'
    : 'Waspada (1.8 – 4.5 mm/s) — Perlu Pemantauan & Pemeriksaan';

  const tindakan = isBahaya
    ? 'Segera periksa atau hentikan beban mesin dan lakukan perbaikan sesuai SOP.'
    : 'Periksa pelumasan, baut pengikat, dan kesejajaran komponen.';

  const daftarZonaKeluarBatas = titikBermasalah
    .map(item => `- ${item.zona}: ${item.nilai.toFixed(2)} mm/s`)
    .join('\n');

  const signature = `${target.zona}|${isBahaya ? 'BAHAYA' : 'WASPADA'}`;
  const sekarang = Date.now();
  const statusSama = signature === telegramAlertState.lastSignature;
  const masihCooldown = sekarang - telegramAlertState.lastSentAt < TELEGRAM_CONFIG.cooldownMs;

  if (!paksaKirim && statusSama && masihCooldown) {
    return { ok: false, reason: 'duplicate_status_or_cooldown' };
  }

  const waktuKejadian = `${sample.date || ''} ${sample.time || ''}`.trim() || formatWaktuTelegram();

  const teksPesan = [
    'PERINGATAN GETARAN MESIN WOOD PELLET 37 kW',
    `Zona Utama: ${target.zona}`,
    `Nilai Getaran Tertinggi: ${target.nilai.toFixed(2)} mm/s`,
    `Status Kondisi: ${statusKondisi}`,
    `Waktu Kejadian: ${waktuKejadian}`,
    '',
    'Rincian Zona Di Luar Batas Standar:',
    daftarZonaKeluarBatas,
    '',
    `Tindakan: ${tindakan}`
  ].join('\n');

  const hasil = await kirimPesanTelegramLangsung(teksPesan);
  if (hasil.ok) {
    telegramAlertState.lastSignature = signature;
    telegramAlertState.lastSentAt = sekarang;
  }

  return hasil;
}

window.cekNotifikasiTelegram = cekNotifikasiTelegram;
window.kirimPesanTelegramLangsung = kirimPesanTelegramLangsung;
