// js/telegram.js
const TELEGRAM_CONFIG = {
  botToken: "9032400943:AAGHp0j2GsJ-PS-XfNrV9MkoHQz2HQ80vw",
  chatId: "5708674999",
  cooldownMs: 5 * 60 * 1000 // Jeda minimal 5 menit jika status sama
};

// Menyimpan jejak status terakhir per kunci agar tidak spam saat kondisi belum berubah
const telegramAlertState = {
  lastSignature: "",
  lastSentAt: 0
};

function formatTimestampID(dateObj = new Date()) {
  return dateObj.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

/**
 * Mengirim pesan ke Telegram API.
 * Mengembalikan objek { ok: boolean, reason?: string, data?: object }
 */
async function kirimNotifikasiTelegram({
  zona = "Tidak Diketahui",
  nilaiMmPerS = 0,
  status = "Normal",
  catatan = "",
  waktu = formatTimestampID(),
  paksaKirim = false
}) {
  const nilaiFormatted = Number(nilaiMmPerS).toFixed(2);
  const statusBersih = String(status).trim();
  const signature = `${zona}|${statusBersih}`;
  const sekarang = Date.now();

  const statusSama = signature === telegramAlertState.lastSignature;
  const masihCooldown = sekarang - telegramAlertState.lastSentAt < TELEGRAM_CONFIG.cooldownMs;

  // Cegah pengiriman berulang saat zona dan status kondisi belum berubah
  if (!paksaKirim && statusSama && masihCooldown) {
    return { ok: false, reason: "duplicate_status_or_cooldown" };
  }

  const barisCatatan = catatan ? `\nKeterangan: ${catatan}` : "";
  const teksPesan = [
    "PERINGATAN GETARAN MESIN WOOD PELLET 37 kW",
    `Zona / Parameter: ${zona}`,
    `Nilai Getaran: ${nilaiFormatted} mm/s`,
    `Status Kondisi: ${statusBersih}`,
    `Waktu Kejadian: ${waktu}${barisCatatan}`
  ].join("\n");

  const endpoint = `https://api.telegram.org/bot${TELEGRAM_CONFIG.botToken}/sendMessage`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        chat_id: TELEGRAM_CONFIG.chatId,
        text: teksPesan
      })
    });

    const result = await response.json();

    if (!response.ok || !result.ok) {
      console.error("Gagal mengirim notifikasi Telegram:", result);
      return { ok: false, reason: "telegram_api_error", data: result };
    }

    telegramAlertState.lastSignature = signature;
    telegramAlertState.lastSentAt = sekarang;

    return { ok: true, data: result };
  } catch (error) {
    console.error("Kesalahan jaringan saat mengirim ke Telegram:", error);
    return { ok: false, reason: "network_error", data: error };
  }
}

// Mengekspos ke window agar mudah dipanggil dari js/app.js
window.kirimNotifikasiTelegram = kirimNotifikasiTelegram;
