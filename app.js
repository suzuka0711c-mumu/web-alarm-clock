'use strict';

// ===== State =====
let alarms = JSON.parse(localStorage.getItem('alarms') || '[]');
let firingAlarmId = null;
let audioCtx = null;
let soundInterval = null;

// ===== DOM refs =====
const clockEl       = document.getElementById('clock');
const dateEl        = document.getElementById('date-display');
const timeInput     = document.getElementById('alarm-time');
const labelInput    = document.getElementById('alarm-label');
const addBtn        = document.getElementById('add-btn');
const alarmList     = document.getElementById('alarm-list');
const emptyState    = document.getElementById('empty-state');
const modal         = document.getElementById('alarm-modal');
const modalLabel    = document.getElementById('modal-label');
const modalTime     = document.getElementById('modal-time');
const snoozeBtn     = document.getElementById('snooze-btn');
const stopBtn       = document.getElementById('stop-btn');
const notifBtn      = document.getElementById('notif-btn');

// ===== Clock =====
function updateClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  clockEl.textContent = `${hh}:${mm}:${ss}`;

  const days = ['日', '月', '火', '水', '木', '金', '土'];
  const y = now.getFullYear();
  const mo = now.getMonth() + 1;
  const d  = now.getDate();
  const dw = days[now.getDay()];
  dateEl.textContent = `${y}年${mo}月${d}日（${dw}）`;

  checkAlarms(now, hh, mm, ss);
}

// ===== Alarm check =====
function checkAlarms(now, hh, mm, ss) {
  if (firingAlarmId !== null) return;
  if (ss !== '00') return; // 毎分00秒に判定

  alarms.forEach(alarm => {
    if (!alarm.enabled) return;
    if (alarm.time === `${hh}:${mm}`) {
      triggerAlarm(alarm);
    }
  });
}

// ===== Trigger alarm =====
function triggerAlarm(alarm) {
  firingAlarmId = alarm.id;
  modalLabel.textContent = alarm.label || 'アラーム';
  modalTime.textContent  = alarm.time;
  modal.classList.remove('hidden');

  // visual: pulse the matching card
  const card = document.querySelector(`[data-id="${alarm.id}"]`);
  if (card) card.classList.add('firing');

  startSound();
  sendNotification(alarm);
}

// ===== Sound (Web Audio API) =====
function startSound() {
  if (audioCtx) { audioCtx.close(); }
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  const playBeep = () => {
    const osc    = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    osc.type      = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    osc.frequency.setValueAtTime(660, audioCtx.currentTime + 0.1);
    gainNode.gain.setValueAtTime(0.4, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);

    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.4);
  };

  playBeep();
  soundInterval = setInterval(playBeep, 800);
}

function stopSound() {
  clearInterval(soundInterval);
  soundInterval = null;
  if (audioCtx) {
    audioCtx.close();
    audioCtx = null;
  }
}

// ===== Notification =====
function sendNotification(alarm) {
  if (Notification.permission === 'granted') {
    new Notification('⏰ アラーム！', {
      body: `${alarm.time} — ${alarm.label || 'アラーム'}`,
      icon: 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14/assets/72x72/23f0.png',
    });
  }
}

// ===== Stop alarm =====
function stopAlarm() {
  stopSound();
  const card = document.querySelector(`[data-id="${firingAlarmId}"]`);
  if (card) card.classList.remove('firing');
  firingAlarmId = null;
  modal.classList.add('hidden');
}

// ===== Snooze =====
function snoozeAlarm() {
  const snoozeMinutes = 5;
  const now = new Date();
  now.setMinutes(now.getMinutes() + snoozeMinutes);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');

  addAlarm(`${hh}:${mm}`, `💤 スヌーズ`);
  stopAlarm();
}

// ===== Persist =====
function save() {
  localStorage.setItem('alarms', JSON.stringify(alarms));
}

// ===== Render =====
function render() {
  // Clear dynamic cards (keep empty-state)
  Array.from(alarmList.querySelectorAll('.alarm-card')).forEach(el => el.remove());

  emptyState.style.display = alarms.length === 0 ? '' : 'none';

  // Sort by time
  const sorted = [...alarms].sort((a, b) => a.time.localeCompare(b.time));

  sorted.forEach(alarm => {
    const card = document.createElement('div');
    card.className = `alarm-card${alarm.enabled ? '' : ' disabled'}`;
    card.dataset.id = alarm.id;

    card.innerHTML = `
      <div class="card-left">
        <div class="card-time">${alarm.time}</div>
        <div class="card-label">${alarm.label || '—'}</div>
      </div>
      <div class="card-right">
        <label class="toggle-label" title="${alarm.enabled ? '無効にする' : '有効にする'}">
          <input type="checkbox" ${alarm.enabled ? 'checked' : ''} data-id="${alarm.id}" class="toggle-input" />
          <span class="toggle-slider"></span>
        </label>
        <button class="btn-delete" data-id="${alarm.id}" title="削除">✕</button>
      </div>
    `;

    alarmList.appendChild(card);
  });

  // Toggle handlers
  alarmList.querySelectorAll('.toggle-input').forEach(input => {
    input.addEventListener('change', e => {
      const id = e.target.dataset.id;
      const alarm = alarms.find(a => a.id === id);
      if (alarm) { alarm.enabled = e.target.checked; save(); render(); }
    });
  });

  // Delete handlers
  alarmList.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', e => {
      const id = e.currentTarget.dataset.id;
      alarms = alarms.filter(a => a.id !== id);
      save();
      render();
    });
  });
}

// ===== Add alarm =====
function addAlarm(time, label) {
  if (!time) return;
  const alarm = {
    id: `alarm-${Date.now()}`,
    time,
    label: label.trim(),
    enabled: true,
  };
  alarms.push(alarm);
  save();
  render();
}

// ===== Event listeners =====
addBtn.addEventListener('click', () => {
  addAlarm(timeInput.value, labelInput.value);
  labelInput.value = '';
});

timeInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') addBtn.click();
});

labelInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') addBtn.click();
});

stopBtn.addEventListener('click', stopAlarm);
snoozeBtn.addEventListener('click', snoozeAlarm);

notifBtn.addEventListener('click', async () => {
  if (!('Notification' in window)) {
    alert('このブラウザは通知をサポートしていません。');
    return;
  }
  const permission = await Notification.requestPermission();
  if (permission === 'granted') {
    notifBtn.textContent = '✓ 通知許可済み';
    notifBtn.classList.add('granted');
  }
});

// Initialize notification button state
if (Notification.permission === 'granted') {
  notifBtn.textContent = '✓ 通知許可済み';
  notifBtn.classList.add('granted');
}

// ===== Bootstrap =====
render();
updateClock();
setInterval(updateClock, 1000);
