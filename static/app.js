/* ====================== DORA CREDIT ♡ — Логика (Этап 5) ====================== */
/* Авторизация + IndexedDB + серверная база */

const DB_NAME = 'DoraCreditDB';
const DB_VERSION = 1;
const STORE_NAME = 'credits';
const TOKEN_KEY = 'dora_token';
const USER_KEY = 'dora_user';

let currentHistoryFilter = 'all';
let db = null;
let currentUser = null;

// ---------- IndexedDB ----------
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const database = event.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    request.onsuccess = (event) => {
      db = event.target.result;
      resolve(db);
    };
    request.onerror = (event) => reject(event.target.error);
  });
}

function getAllCredits() {
  return new Promise((resolve, reject) => {
    if (!db) return resolve([]);
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

function saveCreditLocal(credit) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(credit);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function deleteCreditLocal(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function clearAllLocalCredits() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.clear();
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// ---------- API ----------
function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function authHeaders() {
  const token = getToken();
  return token ? { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

async function api(method, path, body = null) {
  const opts = { method, headers: authHeaders() };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || 'Ошибка сервера');
  return data;
}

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

// Переключение вкладок Вход / Регистрация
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
  if (!username || !password) {
    showToast('Введи логин и пароль');
    return;
  }
  try {
    const data = await api('POST', '/api/login', { username, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify({ username: data.username, user_id: data.user_id }));
    currentUser = { username: data.username, user_id: data.user_id };
    showToast('Добро пожаловать! 💕');
    await loadCreditsFromServer();
    showApp();
  } catch (err) {
    showToast(err.message || 'Ошибка входа');
  }
});

document.getElementById('btn-register')?.addEventListener('click', async () => {
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  if (!username || !password) {
    showToast('Введи логин и пароль');
    return;
  }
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
  await clearAllLocalCredits();
  showToast('Вы вышли');
  showAuth();
});

// Загрузка кредитов с сервера в IndexedDB
async function loadCreditsFromServer() {
  try {
    const credits = await api('GET', '/api/credits');
    await clearAllLocalCredits();
    for (const c of credits) {
      await saveCreditLocal(c);
    }
  } catch (err) {
    console.warn('Не удалось загрузить с сервера:', err.message);
  }
}

// ---------- Навигация ----------
const screens = document.querySelectorAll('.screen');
const menuButtons = document.querySelectorAll('.menu-btn');
const backButtons = document.querySelectorAll('[data-back]');

function showScreen(id) {
  screens.forEach(s => s.classList.remove('active'));
  const target = document.getElementById(`screen-${id}`);
  if (target) {
    target.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (id === 'home') updateHomeScreen();
  if (id === 'debts') renderDebts();
  if (id === 'history') renderHistory();
}

menuButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    const screen = btn.dataset.screen;
    if (screen) showScreen(screen);
  });
});

backButtons.forEach(btn => {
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
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function calculateDebt(amount, rate, startDateStr) {
  const start = new Date(startDateStr);
  start.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.floor((today - start) / (1000 * 60 * 60 * 24)));
  const dailyRate = (rate / 100) / 365;
  const debt = amount * Math.pow(1 + dailyRate, days);
  return { days, debt: Math.round(debt * 100) / 100 };
}

function formatMoney(num) {
  return num.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₽';
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const part = dateStr.slice(0, 10);
  const [y, m, d] = part.split('-');
  return `${d}.${m}.${y}`;
}

// ---------- Главный экран ----------
async function updateHomeScreen() {
  const credits = (await getAllCredits()).filter(c => c.status === 'active');
  let total = 0;
  credits.forEach(c => { total += calculateDebt(c.amount, c.rate, c.startDate).debt; });
  document.getElementById('total-debt').textContent = formatMoney(total);
  document.getElementById('active-count').textContent =
    credits.length === 0 ? '0 активных кредитов' :
    credits.length === 1 ? '1 активный кредит' :
    `${credits.length} активных кредитов`;
}

// ---------- Создание кредита ----------
const dateInput = document.getElementById('credit-date');
if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

document.getElementById('btn-create-credit')?.addEventListener('click', async () => {
  const amountInput = document.getElementById('credit-amount');
  const rateInput = document.getElementById('credit-rate');
  const dateInputEl = document.getElementById('credit-date');

  const amount = parseFloat(amountInput.value);
  const rate = parseFloat(rateInput.value);
  const startDate = dateInputEl.value;

  if (!amount || amount <= 0) { showToast('Введи сумму кредита 🌸'); return; }
  if (isNaN(rate) || rate < 0) { showToast('Введи процентную ставку 🌸'); return; }
  if (!startDate) { showToast('Выбери дату 🌸'); return; }

  const now = new Date().toISOString();
  const credit = {
    id: generateId(),
    amount, rate, startDate,
    status: 'active',
    createdAt: now,
    updatedAt: now
  };

  await saveCreditLocal(credit);

  // Пытаемся сохранить на сервер
  try {
    await api('POST', '/api/credits', credit);
  } catch (err) {
    console.warn('Сервер недоступен, сохранено локально');
  }

  amountInput.value = '';
  rateInput.value = '';
  dateInputEl.value = new Date().toISOString().split('T')[0];

  showToast('✨ Кредит успешно создан!');
  await updateHomeScreen();
  setTimeout(() => showScreen('home'), 700);
});

// ---------- Мои долги ----------
async function renderDebts() {
  const container = document.getElementById('debts-list');
  const credits = (await getAllCredits()).filter(c => c.status === 'active');
  let total = 0;
  credits.forEach(c => { total += calculateDebt(c.amount, c.rate, c.startDate).debt; });
  document.getElementById('debts-total').textContent = formatMoney(total);

  if (credits.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>🌸 Пока нет активных кредитов</p><p class="empty-hint">Нажми «Взять денежки», чтобы добавить первый</p></div>`;
    return;
  }

  container.innerHTML = credits.map(c => {
    const { days, debt } = calculateDebt(c.amount, c.rate, c.startDate);
    const overpay = Math.round((debt - c.amount) * 100) / 100;
    return `
      <div class="credit-card">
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
  if (!confirm('Закрыть этот кредит?\nОн переместится в историю.')) return;
  const credits = await getAllCredits();
  const credit = credits.find(c => c.id === id);
  if (!credit) return;

  credit.status = 'closed';
  credit.closedAt = new Date().toISOString();
  credit.updatedAt = new Date().toISOString();
  const { debt } = calculateDebt(credit.amount, credit.rate, credit.startDate);
  credit.closedDebt = debt;

  await saveCreditLocal(credit);
  try {
    await api('PUT', `/api/credits/${id}`, {
      status: 'closed',
      closedAt: credit.closedAt,
      closedDebt: credit.closedDebt,
      updatedAt: credit.updatedAt
    });
  } catch {}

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
  let credits = await getAllCredits();

  if (currentHistoryFilter === 'active') credits = credits.filter(c => c.status === 'active');
  else if (currentHistoryFilter === 'closed') credits = credits.filter(c => c.status === 'closed');

  credits.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  if (credits.length === 0) {
    const messages = { all: '🎀 История пока пуста', active: 'Нет активных кредитов', closed: 'Нет закрытых кредитов' };
    container.innerHTML = `<div class="empty-state"><p>${messages[currentHistoryFilter]}</p></div>`;
    return;
  }

  container.innerHTML = credits.map(c => {
    const isClosed = c.status === 'closed';
    const { days, debt } = calculateDebt(c.amount, c.rate, c.startDate);
    const displayDebt = isClosed && c.closedDebt ? c.closedDebt : debt;
    const overpay = Math.round((displayDebt - c.amount) * 100) / 100;
    return `
      <div class="credit-card">
        <div class="credit-card-top">
          <div class="credit-card-amount">${formatMoney(displayDebt)}</div>
          <span class="credit-card-status ${isClosed ? 'closed' : ''}">${isClosed ? 'Закрыт' : 'Активен'}</span>
        </div>
        <div class="credit-card-details">
          <div>💰 Сумма: ${formatMoney(c.amount)}</div>
          <div>📈 Ставка: ${c.rate}% годовых</div>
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
  if (!confirm('Удалить этот кредит навсегда?\nЭто действие нельзя отменить.')) return;
  await deleteCreditLocal(id);
  try { await api('DELETE', `/api/credits/${id}`); } catch {}
  showToast('🗑 Кредит удалён');
  await renderHistory();
  await updateHomeScreen();
  await renderDebts();
}

// ---------- Настройки ----------
document.getElementById('btn-sync')?.addEventListener('click', async () => {
  try {
    await loadCreditsFromServer();
    await updateHomeScreen();
    showToast('🔄 Данные синхронизированы');
  } catch {
    showToast('Нет соединения с сервером');
  }
});

document.getElementById('btn-export')?.addEventListener('click', async () => {
  const data = await getAllCredits();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dora-credit-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('📤 Данные экспортированы');
});

document.getElementById('import-file')?.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const data = JSON.parse(event.target.result);
      if (!Array.isArray(data)) throw new Error();
      for (const credit of data) {
        await saveCreditLocal(credit);
        try { await api('POST', '/api/credits', credit); } catch {}
      }
      await updateHomeScreen();
      showToast('📥 Данные импортированы');
    } catch {
      showToast('Ошибка: неверный файл');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

document.getElementById('btn-clear-history')?.addEventListener('click', async () => {
  const credits = await getAllCredits();
  const closed = credits.filter(c => c.status === 'closed');
  if (closed.length === 0) { showToast('Нет закрытых кредитов'); return; }
  if (!confirm(`Удалить все закрытые кредиты (${closed.length} шт.)?`)) return;
  for (const c of closed) {
    await deleteCreditLocal(c.id);
    try { await api('DELETE', `/api/credits/${c.id}`); } catch {}
  }
  showToast('🗑 История очищена');
  await renderHistory();
});

// ---------- Service Worker ----------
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
    const savedUser = localStorage.getItem(USER_KEY);

    if (token && savedUser) {
      currentUser = JSON.parse(savedUser);
      // Проверяем токен
      try {
        await api('GET', '/api/me');
        await loadCreditsFromServer();
        showApp();
      } catch {
        // Токен невалиден — остаёмся на экране входа, но локальные данные есть
        localStorage.removeItem(TOKEN_KEY);
        showAuth();
      }
    } else {
      showAuth();
    }

    console.log('%cDORA CREDIT ♡', 'color: #EAA4B8; font-size: 20px; font-weight: bold;');
    console.log('%cЭтап 5: Авторизация + сервер ✨', 'color: #FFD1DC;');
  } catch (err) {
    console.error(err);
    showToast('Ошибка загрузки');
  }
}

init();
