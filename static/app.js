/* ====================== DORA CREDIT ♡ — Финальная версия (Этапы 5–8) ====================== */

const DB_NAME = 'DoraCreditDB';
const DB_VERSION = 2;
const STORE_NAME = 'credits';
const TOKEN_KEY = 'dora_token';
const USER_KEY = 'dora_user';

let currentHistoryFilter = 'all';
let db = null;
let currentUser = null;
let isOnline = navigator.onLine;

// ---------- IndexedDB ----------
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const database = event.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    request.onsuccess = (e) => { db = e.target.result; resolve(db); };
    request.onerror = (e) => reject(e.target.error);
  });
}

function getAllCreditsLocal(includeDeleted = false) {
  return new Promise((resolve, reject) => {
    if (!db) return resolve([]);
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      let list = req.result || [];
      if (!includeDeleted) list = list.filter(c => !c.deleted);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

function saveCreditLocal(credit) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(credit);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function clearAllLocal() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// ---------- API ----------
function getToken() { return localStorage.getItem(TOKEN_KEY); }

function authHeaders() {
  const t = getToken();
  return t
    ? { 'Authorization': `Bearer ${t}`, 'Content-Type': 'application/json' }
    : { 'Content-Type': 'application/json' };
}

async function api(method, path, body = null) {
  const opts = { method, headers: authHeaders() };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || 'Ошибка сервера');
  return data;
}

// ---------- Синхронизация ----------
async function syncWithServer(silent = false) {
  if (!getToken() || !navigator.onLine) {
    if (!silent) showToast('Нет соединения с сервером');
    return false;
  }
  try {
    const localCredits = await getAllCreditsLocal(true); // включая удалённые (tombstones)
    const result = await api('POST', '/api/sync', { credits: localCredits });

    // Заменяем локальные данные актуальным состоянием с сервера
    await clearAllLocal();
    for (const c of result.credits) {
      c.deleted = false;
      await saveCreditLocal(c);
    }
    await updateHomeScreen();
    if (!silent) showToast('🔄 Синхронизация завершена');
    return true;
  } catch (err) {
    console.warn('Sync error:', err);
    if (!silent) showToast('Ошибка: ' + (err.message || 'синхронизация'));
    return false;
  }
}

// Авто-синхронизация при появлении сети
window.addEventListener('online', () => {
  isOnline = true;
  syncWithServer(true);
});
window.addEventListener('offline', () => { isOnline = false; });

// ---------- Авторизация ----------
function showAuth() {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-auth').classList.add('active');
}

function showApp() {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-home').classList.add('active');
  const badge = document.getElementById('user-badge');
  if (badge && currentUser) badge.textContent = `👤 ${currentUser.username}`;
  updateHomeScreen();
}

document.querySelectorAll('.auth-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const mode = tab.dataset.auth;
    document.getElementById('auth-login').classList.toggle('hidden', mode !== 'login');
    document.getElementById('auth-register').classList.toggle('hidden', mode !== 'register');
  });
});

document.getElementById('btn-login')?.addEventListener('click', async () => {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  if (!username || !password) { showToast('Введи логин и пароль'); return; }
  try {
    const data = await api('POST', '/api/login', { username, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify({ username: data.username, user_id: data.user_id }));
    currentUser = { username: data.username, user_id: data.user_id };
    showToast('Добро пожаловать! 💕');
    await syncWithServer(true);
    showApp();
  } catch (err) {
    showToast(err.message || 'Ошибка входа');
  }
});

document.getElementById('btn-register')?.addEventListener('click', async () => {
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  if (!username || !password) { showToast('Введи логин и пароль'); return; }
  try {
    const data = await api('POST', '/api/register', { username, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify({ username: data.username, user_id: data.user_id }));
    currentUser = { username: data.username, user_id: data.user_id };
    showToast('Аккаунт создан! ✨');
    showApp();
  } catch (err) {
    showToast(err.message || 'Ошибка регистрации');
  }
});

document.getElementById('btn-logout')?.addEventListener('click', async () => {
  if (!confirm('Выйти из аккаунта?')) return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  currentUser = null;
  await clearAllLocal();
  showToast('Вы вышли');
  showAuth();
});

// ---------- Навигация ----------
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(`screen-${id}`);
  if (target) {
    target.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (id === 'home') updateHomeScreen();
  if (id === 'debts') renderDebts();
  if (id === 'history') renderHistory();
}

document.querySelectorAll('.menu-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.screen) showScreen(btn.dataset.screen);
  });
});

document.querySelectorAll('[data-back]').forEach(btn => {
  btn.addEventListener('click', () => showScreen('home'));
});

// ---------- Тост ----------
function showToast(message, duration = 2500) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), duration);
}

// ---------- Утилиты ----------
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function nowISO() {
  return new Date().toISOString();
}

function calculateDebt(amount, rate, startDateStr) {
  const start = new Date(startDateStr);
  start.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.floor((today - start) / 86400000));
  const debt = amount * Math.pow(1 + (rate / 100) / 365, days);
  return { days, debt: Math.round(debt * 100) / 100 };
}

function formatMoney(num) {
  return (num || 0).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₽';
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

// ---------- Главный экран ----------
async function updateHomeScreen() {
  const credits = (await getAllCreditsLocal()).filter(c => c.status === 'active');
  let total = 0;
  credits.forEach(c => { total += calculateDebt(c.amount, c.rate, c.startDate).debt; });
  document.getElementById('total-debt').textContent = formatMoney(total);
  document.getElementById('active-count').textContent =
    credits.length === 0 ? '0 активных кредитов' :
    credits.length === 1 ? '1 активный кредит' :
    `${credits.length} активных кредитов`;
}

// ---------- Создание ----------
const dateInput = document.getElementById('credit-date');
if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

document.getElementById('btn-create-credit')?.addEventListener('click', async () => {
  const amount = parseFloat(document.getElementById('credit-amount').value);
  const rate = parseFloat(document.getElementById('credit-rate').value);
  const startDate = document.getElementById('credit-date').value;

  if (!amount || amount <= 0) { showToast('Введи сумму кредита 🌸'); return; }
  if (isNaN(rate) || rate < 0) { showToast('Введи процентную ставку 🌸'); return; }
  if (!startDate) { showToast('Выбери дату 🌸'); return; }

  const ts = nowISO();
  const credit = {
    id: generateId(),
    amount, rate, startDate,
    status: 'active',
    createdAt: ts,
    updatedAt: ts,
    deleted: false
  };

  await saveCreditLocal(credit);
  if (navigator.onLine && getToken()) {
    try { await api('POST', '/api/credits', credit); } catch {}
  }

  document.getElementById('credit-amount').value = '';
  document.getElementById('credit-rate').value = '';
  document.getElementById('credit-date').value = new Date().toISOString().split('T')[0];

  showToast('✨ Кредит создан!');
  await updateHomeScreen();
  setTimeout(() => showScreen('home'), 600);
});

// ---------- Долги ----------
async function renderDebts() {
  const container = document.getElementById('debts-list');
  const credits = (await getAllCreditsLocal()).filter(c => c.status === 'active');
  let total = 0;
  credits.forEach(c => { total += calculateDebt(c.amount, c.rate, c.startDate).debt; });
  document.getElementById('debts-total').textContent = formatMoney(total);

  if (!credits.length) {
    container.innerHTML = `<div class="empty-state"><p>🌸 Пока нет активных кредитов</p><p class="empty-hint">Нажми «Взять денежки»</p></div>`;
    return;
  }

  container.innerHTML = credits.map(c => {
    const { days, debt } = calculateDebt(c.amount, c.rate, c.startDate);
    const overpay = Math.round((debt - c.amount) * 100) / 100;
    return `<div class="credit-card">
      <div class="credit-card-top">
        <div class="credit-card-amount">${formatMoney(debt)}</div>
        <span class="credit-card-status">Активен</span>
      </div>
      <div class="credit-card-details">
        <div>💰 Было: ${formatMoney(c.amount)}</div>
        <div>📈 Ставка: ${c.rate}% годовых</div>
        <div>📅 С ${formatDate(c.startDate)} · ${days} дн.</div>
        <div>📊 Переплата: ${formatMoney(overpay)}</div>
      </div>
      <div class="credit-card-actions">
        <button class="btn-close" onclick="closeCredit('${c.id}')">Закрыть кредит</button>
      </div>
    </div>`;
  }).join('');
}

// ---------- Закрытие ----------
async function closeCredit(id) {
  if (!confirm('Закрыть этот кредит?')) return;
  const credits = await getAllCreditsLocal(true);
  const credit = credits.find(c => c.id === id);
  if (!credit) return;

  const { debt } = calculateDebt(credit.amount, credit.rate, credit.startDate);
  credit.status = 'closed';
  credit.closedAt = nowISO();
  credit.closedDebt = debt;
  credit.updatedAt = nowISO();

  await saveCreditLocal(credit);
  if (navigator.onLine && getToken()) {
    try { await api('POST', '/api/credits', credit); } catch {}
  }
  showToast('💔 Кредит закрыт');
  await renderDebts();
  await updateHomeScreen();
}

// ---------- История ----------
document.querySelectorAll('.filter-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentHistoryFilter = tab.dataset.filter;
    renderHistory();
  });
});

async function renderHistory() {
  const container = document.getElementById('history-list');
  let credits = await getAllCreditsLocal();
  if (currentHistoryFilter === 'active') credits = credits.filter(c => c.status === 'active');
  if (currentHistoryFilter === 'closed') credits = credits.filter(c => c.status === 'closed');
  credits.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  if (!credits.length) {
    const msg = { all: '🎀 История пуста', active: 'Нет активных', closed: 'Нет закрытых' };
    container.innerHTML = `<div class="empty-state"><p>${msg[currentHistoryFilter]}</p></div>`;
    return;
  }

  container.innerHTML = credits.map(c => {
    const isClosed = c.status === 'closed';
    const { days, debt } = calculateDebt(c.amount, c.rate, c.startDate);
    const display = isClosed && c.closedDebt != null ? c.closedDebt : debt;
    const overpay = Math.round((display - c.amount) * 100) / 100;
    return `<div class="credit-card">
      <div class="credit-card-top">
        <div class="credit-card-amount">${formatMoney(display)}</div>
        <span class="credit-card-status ${isClosed ? 'closed' : ''}">${isClosed ? 'Закрыт' : 'Активен'}</span>
      </div>
      <div class="credit-card-details">
        <div>💰 Сумма: ${formatMoney(c.amount)}</div>
        <div>📈 Ставка: ${c.rate}%</div>
        <div>📅 С ${formatDate(c.startDate)} · ${days} дн.</div>
        <div>📊 Переплата: ${formatMoney(overpay)}</div>
        ${isClosed ? `<div>✅ Закрыт: ${formatDate(c.closedAt)}</div>` : ''}
      </div>
      <div class="credit-card-actions">
        ${!isClosed ? `<button class="btn-close" onclick="closeCredit('${c.id}')">Закрыть</button>` : ''}
        <button class="btn-delete" onclick="deleteCredit('${c.id}')">Удалить</button>
      </div>
    </div>`;
  }).join('');
}

async function deleteCredit(id) {
  if (!confirm('Удалить навсегда?')) return;
  const credits = await getAllCreditsLocal(true);
  const credit = credits.find(c => c.id === id);
  if (credit) {
    credit.deleted = true;
    credit.updatedAt = nowISO();
    await saveCreditLocal(credit);
  }
  if (navigator.onLine && getToken()) {
    try { await api('DELETE', `/api/credits/${id}`); } catch {}
  }
  showToast('🗑 Удалено');
  await renderHistory();
  await updateHomeScreen();
  await renderDebts();
}

// ---------- Настройки ----------
document.getElementById('btn-sync')?.addEventListener('click', () => syncWithServer(false));

document.getElementById('btn-export')?.addEventListener('click', async () => {
  const data = await getAllCreditsLocal();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dora-credit-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  showToast('📤 Экспортировано');
});

document.getElementById('import-file')?.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!Array.isArray(data)) throw new Error();
      for (const c of data) {
        c.updatedAt = c.updatedAt || nowISO();
        c.deleted = false;
        await saveCreditLocal(c);
      }
      await syncWithServer(true);
      await updateHomeScreen();
      showToast('📥 Импортировано');
    } catch { showToast('Ошибка файла'); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

document.getElementById('btn-clear-history')?.addEventListener('click', async () => {
  const closed = (await getAllCreditsLocal()).filter(c => c.status === 'closed');
  if (!closed.length) { showToast('Нет закрытых'); return; }
  if (!confirm(`Удалить ${closed.length} закрытых кредитов?`)) return;
  for (const c of closed) {
    c.deleted = true;
    c.updatedAt = nowISO();
    await saveCreditLocal(c);
    if (navigator.onLine && getToken()) {
      try { await api('DELETE', `/api/credits/${c.id}`); } catch {}
    }
  }
  showToast('🗑 Очищено');
  await renderHistory();
});

// ---------- PWA / Service Worker ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// ---------- Запуск ----------
async function init() {
  try {
    await openDB();
    const token = getToken();
    const saved = localStorage.getItem(USER_KEY);

    if (token && saved) {
      currentUser = JSON.parse(saved);
      try {
        await api('GET', '/api/me');
        await syncWithServer(true);
        showApp();
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        showAuth();
      }
    } else {
      showAuth();
    }

    console.log('%cDORA CREDIT ♡', 'color:#EAA4B8;font-size:20px;font-weight:bold');
    console.log('%cФинальная версия • Этапы 5–8', 'color:#FFD1DC');
  } catch (e) {
    console.error(e);
    showToast('Ошибка загрузки');
  }
}

init();
