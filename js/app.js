const STORAGE_KEY = 'wood_pellet_37kw_dashboard_logs_v1';
const GSHEET_KEY = 'wood_pellet_gsheet_cfg_v1';
let isStreaming = true;
let logs = loadLogs();
let gsheetAutoTimer = null;

function loadLogs() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveLogs() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(logs.slice(0, 300)));
}

/* NAVIGASI SPA TANPA RELOAD & TANPA TAB BARU */
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.page;

    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(`page-${target}`)?.classList.add('active');
  });
});

/* TANGGAL & WAKTU REAL-TIME */
function updateClock() {
  const now = new Date();
  document.getElementById('dateDisplay').textContent = now.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
  document.getElementById('timeDisplay').textContent = now.toLocaleTimeString('id-ID', {
    hour12: false
  });
}
setInterval(updateClock, 1000);
updateClock();

/* GRAFIK TIME DOMAIN ANALYSIS (ZONA A HIJAU, ZONA B KUNING, ZONA C MERAH + ISO 10816-3) */
const isoThresholdPlugin = {
  id: 'isoThresholdLines',
  afterDatasetsDraw(chart) {
    const { ctx, chartArea: { left, right }, scales: { y } } = chart;
    if (!y) return;

    const thresholds = [
      { value: 1.8, label: 'ISO 10816-3 Batas Baik (1.8 mm/s)', color: '#16a34a' },
      { value: 4.5, label: 'ISO 10816-3 Batas Tidak Normal (4.5 mm/s)', color: '#dc2626' }
    ];

    ctx.save();
    thresholds.forEach(item => {
      const yPos = y.getPixelForValue(item.value);
      ctx.beginPath();
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = item.color;
      ctx.moveTo(left, yPos);
      ctx.lineTo(right, yPos);
      ctx.stroke();

      ctx.fillStyle = item.color;
      ctx.font = '600 11px sans-serif';
      ctx.fillText(item.label, left + 8, yPos - 5);
    });
    ctx.restore();
  }
};

const vibChart = new Chart(document.getElementById('vibChart').getContext('2d'), {
  type: 'line',
  data: {
    labels: [],
    datasets: [
      {
        label: 'Zona A (Hijau)',
        data: [],
        borderColor: '#16a34a',
        backgroundColor: 'rgba(22, 163, 74, 0.08)',
        borderWidth: 2.5,
        tension: 0.3,
        pointRadius: 2.5
      },
      {
        label: 'Zona B (Kuning)',
        data: [],
        borderColor: '#eab308',
        backgroundColor: 'rgba(234, 179, 8, 0.08)',
        borderWidth: 2.5,
        tension: 0.3,
        pointRadius: 2.5
      },
      {
        label: 'Zona C (Merah)',
        data: [],
        borderColor: '#dc2626',
        backgroundColor: 'rgba(220, 38, 38, 0.08)',
        borderWidth: 2.5,
        tension: 0.3,
        pointRadius: 2.5
      }
    ]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    scales: {
      x: {
        title: { display: true, text: 'Waktu Pembacaan', font: { size: 12, weight: 'bold' } },
        ticks: { maxTicksLimit: 10 }
      },
      y: {
        beginAtZero: true,
        suggestedMax: 5.5,
        title: { display: true, text: 'Nilai Getaran (mm/s)', font: { size: 12, weight: 'bold' } }
      }
    },
    plugins: {
      legend: {
        position: 'top',
        labels: { usePointStyle: true, font: { size: 13, weight: 'bold' } }
      }
    }
  },
  plugins: [isoThresholdPlugin]
});

function zoneLabel(val) {
  if (val > 4.5) return 'Tidak Normal (> 4.5 mm/s)';
  if (val >= 1.8) return 'Waspada (1.8 - 4.5 mm/s)';
  return 'Normal (< 1.8 mm/s)';
}

function getZonaDominan(sample) {
  const daftar = [
    { label: 'Zona A (Bearing Motor DE)', nilai: sample.a },
    { label: 'Zona B (Bearing Poros Utama)', nilai: sample.b },
    { label: 'Zona C (Housing Gearbox)', nilai: sample.c }
  ];
  return daftar.sort((x, y) => y.nilai - x.nilai)[0];
}

function getZonaDominanJangkaPanjang(slice) {
  if (!slice.length) return { label: 'Zona A', rata: 0 };
  const avgA = slice.reduce((s, r) => s + r.a, 0) / slice.length;
  const avgB = slice.reduce((s, r) => s + r.b, 0) / slice.length;
  const avgC = slice.reduce((s, r) => s + r.c, 0) / slice.length;

  const daftar = [
    { label: 'Zona A (Bearing Motor DE)', rata: avgA },
    { label: 'Zona B (Bearing Poros Utama)', rata: avgB },
    { label: 'Zona C (Housing Gearbox)', rata: avgC }
  ];
  return daftar.sort((x, y) => y.rata - x.rata)[0];
}

function updateBottomBlocks(sample) {
  const longSlice = logs.slice(0, 20);
  const avgRms = longSlice.reduce((sum, r) => sum + r.rms, 0) / longSlice.length;
  const zonaPanjang = getZonaDominanJangkaPanjang(longSlice);

  const longBadge = document.getElementById('longTermBadge');
  const longText = document.getElementById('longTermText');
  if (avgRms > 4.5) {
    longBadge.textContent = 'Tidak Normal';
    longBadge.className = 'pill pill-alert';
    longText.textContent = `Rata-rata getaran jangka panjang (${avgRms.toFixed(2)} mm/s) melewati batas ISO 10816-3, tertinggi pada ${zonaPanjang.label} (${zonaPanjang.rata.toFixed(2)} mm/s).`;
  } else if (avgRms >= 1.8) {
    longBadge.textContent = 'Waspada';
    longBadge.className = 'pill pill-warn';
    longText.textContent = `Tren rata-rata jangka panjang berada di ${avgRms.toFixed(2)} mm/s, tertinggi pada ${zonaPanjang.label} (${zonaPanjang.rata.toFixed(2)} mm/s). Pantau keausan komponen secara berkala.`;
  } else {
    longBadge.textContent = 'Stabil';
    longBadge.className = 'pill';
    longText.textContent = `Rata-rata pemantauan jangka panjang ${avgRms.toFixed(2)} mm/s (tertinggi ${zonaPanjang.label}: ${zonaPanjang.rata.toFixed(2)} mm/s). Kondisi mesin stabil.`;
  }

  const zonaPendek = getZonaDominan(sample);
  const maxNow = zonaPendek.nilai;
  const shortBadge = document.getElementById('shortTermBadge');
  const shortText = document.getElementById('shortTermText');
  if (maxNow > 4.5) {
    shortBadge.textContent = 'Tidak Normal';
    shortBadge.className = 'pill pill-alert';
    shortText.textContent = `Lonjakan sesaat terdeteksi hingga ${maxNow.toFixed(2)} mm/s pada ${zonaPendek.label} pada pembacaan saat ini.`;
  } else if (maxNow >= 1.8) {
    shortBadge.textContent = 'Waspada';
    shortBadge.className = 'pill pill-warn';
    shortText.textContent = `Pembacaan sesaat mencapai ${maxNow.toFixed(2)} mm/s pada ${zonaPendek.label}. Amati fluktuasi beban mesin.`;
  } else {
    shortBadge.textContent = 'Normal';
    shortBadge.className = 'pill';
    shortText.textContent = `Pembacaan sesaat Zona A, B, dan C normal (maksimum ${maxNow.toFixed(2)} mm/s pada ${zonaPendek.label}).`;
  }

  // Notifikasi di web: kosong saat normal; peringatan saat getaran tidak normal (> 4.5 mm/s)
  const notifCard = document.getElementById('notifCard');
  const notifBadge = document.getElementById('notifBadge');
  const notifContent = document.getElementById('notifContent');

  const alerts = [];
  if (sample.a > 4.5) alerts.push(`Zona A (${sample.a.toFixed(2)} mm/s)`);
  if (sample.b > 4.5) alerts.push(`Zona B (${sample.b.toFixed(2)} mm/s)`);
  if (sample.c > 4.5) alerts.push(`Zona C (${sample.c.toFixed(2)} mm/s)`);

  if (alerts.length === 0) {
    notifCard.classList.remove('has-alert');
    notifBadge.textContent = 'Normal';
    notifBadge.className = 'pill';
    notifContent.innerHTML = '';
  } else {
    notifCard.classList.add('has-alert');
    notifBadge.textContent = 'Peringatan';
    notifBadge.className = 'pill pill-alert';
    notifContent.innerHTML = `
      <div class="notif-alert-box">
        Peringatan: Terdeteksi getaran tidak normal pada <strong>${alerts.join(', ')}</strong>.
        Segera periksa atau perbaiki mesin sesuai SOP!
      </div>
    `;
  }
}

function pushSensorData() {
  const a = +(0.7 + Math.random() * 4.2).toFixed(2);
  const b = +(0.6 + Math.random() * 3.8).toFixed(2);
  const c = +(0.5 + Math.random() * 4.5).toFixed(2);
  const rms = +Math.sqrt((a * a + b * b + c * c) / 3).toFixed(2);

  const maxVal = Math.max(a, b, c);
  const condition = maxVal > 4.5 ? 'BAHAYA' : maxVal >= 1.8 ? 'PERINGATAN' : 'NORMAL';

  const now = new Date();
  const sample = {
    date: now.toISOString().slice(0, 10),
    time: now.toTimeString().slice(0, 8),
    a,
    b,
    c,
    rms,
    condition
  };

  logs.unshift(sample);
  saveLogs();

  // Kirim notifikasi langsung ke Telegram
  if (typeof cekNotifikasiTelegram === 'function') {
    cekNotifikasiTelegram(sample);
  }

  document.getElementById('valA').textContent = a.toFixed(2);
  document.getElementById('valB').textContent = b.toFixed(2);
  document.getElementById('valC').textContent = c.toFixed(2);
  document.getElementById('valRMS').textContent = rms.toFixed(2);

  document.getElementById('statusA').textContent = zoneLabel(a);
  document.getElementById('statusB').textContent = zoneLabel(b);
  document.getElementById('statusC').textContent = zoneLabel(c);

  vibChart.data.labels.push(sample.time);
  vibChart.data.datasets[0].data.push(a);
  vibChart.data.datasets[1].data.push(b);
  vibChart.data.datasets[2].data.push(c);

  if (vibChart.data.labels.length > 25) {
    vibChart.data.labels.shift();
    vibChart.data.datasets.forEach(ds => ds.data.shift());
  }
  vibChart.update();

  updateBottomBlocks(sample);
  renderHistoryTable();
  renderDatasetTable();
}

function renderHistoryTable() {
  const filter = document.getElementById('historyFilter').value;
  const tbody = document.getElementById('historyTableBody');
  const rows = filter === 'ALL' ? logs : logs.filter(r => r.condition === filter);

  tbody.innerHTML = rows.slice(0, 80).map(r => `
    <tr>
      <td>${r.date}</td>
      <td>${r.time}</td>
      <td>${r.a.toFixed(2)}</td>
      <td>${r.b.toFixed(2)}</td>
      <td>${r.c.toFixed(2)}</td>
      <td><strong>${r.rms.toFixed(2)}</strong></td>
      <td><strong>${r.condition}</strong></td>
    </tr>
  `).join('');
}

function renderDatasetTable() {
  const tbody = document.getElementById('datasetTableBody');
  tbody.innerHTML = logs.slice(0, 80).map((r, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td>${r.date}</td>
      <td>${r.time}</td>
      <td>${r.a.toFixed(2)}</td>
      <td>${r.b.toFixed(2)}</td>
      <td>${r.c.toFixed(2)}</td>
      <td><strong>${r.rms.toFixed(2)}</strong></td>
    </tr>
  `).join('');
}

/* INTEGRASI GOOGLE SHEETS */
function getGsheetCfg() {
  try {
    return JSON.parse(localStorage.getItem(GSHEET_KEY) || '{}');
  } catch {
    return {};
  }
}

async function kirimKeGoogleSheets(recordsToSend, isAuto = false) {
  const { url = '' } = getGsheetCfg();
  const statusEl = document.getElementById('gsheetStatus');

  if (!url.trim()) {
    if (!isAuto && statusEl) {
      statusEl.textContent = 'Status: Masukkan URL Web App Google Apps Script terlebih dahulu.';
    }
    return;
  }

  try {
    if (statusEl) statusEl.textContent = 'Status: Mengirim dataset ke Google Sheets...';
    await fetch(url.trim(), {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: recordsToSend })
    });
    if (statusEl) {
      statusEl.textContent = `Status: Tersinkron ke Google Sheets (${new Date().toLocaleTimeString('id-ID')}).`;
    }
  } catch {
    if (statusEl) statusEl.textContent = 'Status: Gagal mengirim ke Google Sheets. Periksa URL Web App.';
  }
}

function aturAutoSyncGoogleSheets() {
  if (gsheetAutoTimer) clearInterval(gsheetAutoTimer);
  const cfg = getGsheetCfg();
  if (cfg.autoSync && cfg.url) {
    gsheetAutoTimer = setInterval(() => {
      if (logs.length > 0 && isStreaming) {
        kirimKeGoogleSheets([logs[0]], true);
      }
    }, 5000);
  }
}

const gsheetUrlInput = document.getElementById('gsheetUrlInput');
const gsheetAutoSyncChk = document.getElementById('gsheetAutoSyncChk');
const gsheetStatus = document.getElementById('gsheetStatus');
const savedGs = getGsheetCfg();
gsheetUrlInput.value = savedGs.url || '';
gsheetAutoSyncChk.checked = Boolean(savedGs.autoSync);
if (savedGs.url) {
  gsheetStatus.textContent = 'Status: URL Google Sheets tersimpan dan siap digunakan.';
}

document.getElementById('saveGsheetBtn').addEventListener('click', () => {
  localStorage.setItem(GSHEET_KEY, JSON.stringify({
    url: gsheetUrlInput.value.trim(),
    autoSync: gsheetAutoSyncChk.checked
  }));
  gsheetStatus.textContent = gsheetUrlInput.value.trim()
    ? 'Status: Pengaturan Google Sheets disimpan.'
    : 'Status: URL dikosongkan.';
  aturAutoSyncGoogleSheets();
});

document.getElementById('syncGsheetBtn').addEventListener('click', () => {
  kirimKeGoogleSheets(logs.slice(0, 10), false);
});

/* EVENT LISTENER LAINNYA */
document.getElementById('historyFilter').addEventListener('change', renderHistoryTable);
document.getElementById('clearHistoryBtn').addEventListener('click', () => {
  logs = [];
  saveLogs();
  renderHistoryTable();
  renderDatasetTable();
});

document.getElementById('downloadCsvBtn').addEventListener('click', () => {
  const header = 'Tanggal,Waktu,Zona_A_mms,Zona_B_mms,Zona_C_mms,RMS_mms,Kondisi\n';
  const body = logs.map(r => `${r.date},${r.time},${r.a},${r.b},${r.c},${r.rms},${r.condition}`).join('\n');
  const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `dataset-wood-pellet-37kw-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
});

document.getElementById('sopPdfInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const pdfUrl = URL.createObjectURL(file);
  const frame = document.getElementById('sopPdfFrame');
  const empty = document.getElementById('pdfEmptyState');
  frame.src = pdfUrl;
  frame.classList.remove('hidden');
  empty.classList.add('hidden');
});

document.getElementById('toggleStreamBtn').addEventListener('click', () => {
  isStreaming = !isStreaming;
  document.getElementById('toggleStreamBtn').textContent = isStreaming ? 'Pause' : 'Resume';
  document.getElementById('liveDot').style.background = isStreaming ? '#16a34a' : '#94a3b8';
});

aturAutoSyncGoogleSheets();
pushSensorData();
setInterval(() => {
  if (isStreaming) pushSensorData();
}, 1000);
