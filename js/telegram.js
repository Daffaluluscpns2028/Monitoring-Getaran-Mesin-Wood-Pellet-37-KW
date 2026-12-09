const TG_CONFIG = {
  token: '9032400943:AAGHp0j2GsJ-PS-XfNrV9WkoH1Qz2HQ80vw',
  chatId: '5708674999',
  enabled: true,
  cooldownMs: 20000 // Jeda 20 detik antar pengiriman
};

let lastSentTime = 0;
let lastSentKey = '';

function formatPesanNotifikasi(sample, teksPeringatan) {
  return [
    'NOTIFIKASI GETARAN - WOOD PELLET 37 kW',
    '------------------------------------',
    `Waktu  : ${sample.date} | ${sample.time}`,
    `RMS    : ${Number(sample.rms).toFixed(2)} mm/s`,
    `Zona A : ${Number(sample.a).toFixed(2)} mm/s`,
    `Zona B : ${Number(sample.b).toFixed(2)} mm/s`,
    `Zona C : ${Number(sample.c).toFixed(2)} mm/s`,
    '------------------------------------',
    `Pesan  : ${teksPeringatan}`
  ].join('\n');
}

function kirimLangsungKeTelegram(teksPesan, paksa = false) {
  if (!TG_CONFIG.enabled) return false;

  const token = String(TG_CONFIG.token || '').trim();
  const chatId = String(TG_CONFIG.chatId || '').trim();
  const isi = String(teksPeringatan || teksPesan || '').trim();

  if (!token || !chatId || !isi) {
    console.warn('[Telegram] Token, Chat ID, atau isi pesan kosong.');
    return false;
  }

  const sekarang = Date.now();
  if (!paksa && sekarang - lastSentTime < TG_CONFIG.cooldownMs) {
    return false;
  }

  const baseUrl = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
  const params = new URLSearchParams({
    chat_id: chatId,
    text: isi
  });

  if (navigator.sendBeacon) {
    const blob = new Blob([params.toString()], {
      type: 'application/x-www-form-urlencoded;charset=UTF-8'
    });
    navigator.sendBeacon(baseUrl, blob);
  }

  const img = new Image();
  img.src = `${baseUrl}?${params.toString()}`;

  lastSentTime = sekarang;
  console.info('[Telegram] Notifikasi dikirim ke chat:', chatId);
  return true;
}

function sinkronNotifikasiLayarKeTelegram(sample, alerts) {
  const notifBox = document.getElementById('notifContent');
  if (!notifBox || !sample) return;

  const teksLayar = notifBox.innerText.trim();
  const adaAlert = Array.isArray(alerts) && alerts.length > 0;

  if (!teksLayar || !adaAlert) {
    lastSentKey = '';
    return;
  }

  const keySaatIni = `${teksLayar}|${alerts.join(',')}`;
  const sekarang = Date.now();
  if (keySaatIni === lastSentKey && sekarang - lastSentTime < TG_CONFIG.cooldownMs) {
    return;
  }

  lastSentKey = keySaatIni;
  const pesan = formatPesanNotifikasi(sample, teksLayar);
  kirimLangsungKeTelegram(pesan, false);
}
