/* ====================== DORA CREDIT ♡ — Логика (Этап 4) ====================== */
/* IndexedDB + полноценная автономная работа */

const DB_NAME = 'DoraCreditDB';
const DB_VERSION = 1;
const STORE_NAME = 'credits';
let currentHistoryFilter = 'all';
let db = null;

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

    request.onerror = (event) => {
      console.error('IndexedDB error:', event.target.error);
      reject(event.target.error);
    };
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

function saveCredit(credit) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(credit);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function deleteCreditById(id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function clearClosedCredits() {
  return getAllCredits().then(credits => {
    const active = credits.filter(c => c.status === 'active');
    return Promise.all(
      credits
        .filter(c => c.status === 'closed')
        .map(c => deleteCreditById(c.id))
    ).then(() => active);
  });
}

// Миграция из localStorage (если были старые данные)
async function migrateFromLocalStorage() {
  try {
    const old = localStorage.getItem('dora_credits');
    if (!old) return;

    const data = JSON.parse(old);
    if (!Array.isArray(data) || data.length === 0) return;

    const existing = await getAllCredits();
    if (existing.length > 0) {
      localStorage.removeItem('dora_credits');
      return;
    }

    for (const credit of data) {
      await saveCredit(credit);
    }
    localStorage.removeItem('dora_credits');
    console.log('Миграция из localStorage выполнена:', data.length);
  } catch (e) {
    console.warn('Ошибка миграции:', e);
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

  const diffTime = today - start;
  const days = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));

  const dailyRate = (rate / 100) / 365;
  const debt = amount * Math.pow(1 + dailyRate, days);

  return {
    days,
    debt: Math.round(debt * 100) / 100
  };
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

  credits.forEach(c => {
    const { debt } = calculateDebt(c.amount, c.rate, c.startDate);
    total += debt;
  });

  document.getElementById('total-debt').textContent = formatMoney(total);
  document.getElementById('active-count').textContent =
    credits.length === 0 ? '0 активных кредитов' :
    credits.length === 1 ? '1 активный кредит' :
    `${credits.length} активных кредитов`;
}

// ---------- Создание кредита ----------
const dateInput = document.getElementById('credit-date');
if (dateInput) {
  dateInput.value = new Date().toISOString().split('T')[0];
}

document.getElementById('btn-create-credit')?.addEventListener('click', async () => {
  const amountInput = document.getElementById('credit-amount');
  const rateInput = document.getElementById('credit-rate');
  const dateInputEl = document.getElementById('credit-date');

  const amount = parseFloat(amountInput.value);
  const rate = parseFloat(rateInput.value);
  const startDate = dateInputEl.value;

  if (!amount || amount <= 0) {
    showToast('Введи сумму кредита 🌸');
    return;
  }
  if (isNaN(rate) || rate < 0) {
    showToast('Введи процентную ставку 🌸');
    return;
  }
  if (!startDate) {
    showToast('Выбери дату 🌸');
    return;
  }

  const credit = {
    id: generateId(),
    amount: amount,
    rate: rate,
    startDate: startDate,
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  await saveCredit(credit);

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
  credits.forEach(c => {
    total += calculateDebt(c.amount, c.rate, c.startDate).debt;
  });
  document.getElementById('debts-total').textContent = formatMoney(total);

  if (credits.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>🌸 Пока нет активных кредитов</p>
        <p class="empty-hint">Нажми «Взять денежки», чтобы добавить первый</p>
      </div>`;
    return;
  }

  container.innerHTML = credits.map(c => {
    const { days, debt } = calculateDebt(c.amount, c.rate, c.startDate);
    const overpay = Math.round((debt - c.amount) * 100) / 100;

    return `
      <div class="credit-card" data-id="${c.id}">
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

// ---------- Закрытие кредита ----------
async function closeCredit(id) {
  if (!confirm('Закрыть этот кредит?\nОн переместится в историю.')) return;

  const credits = await getAllCredits();
  const credit = credits.find(c => c.id === id);
  if (credit) {
    credit.status = 'closed';
    credit.closedAt = new Date().toISOString();
    credit.updatedAt = new Date().toISOString();
    const { debt } = calculateDebt(credit.amount, credit.rate, credit.startDate);
    credit.closedDebt = debt;
    await saveCredit(credit);
    showToast('💔 Кредит закрыт');
    await renderDebts();
    await updateHomeScreen();
  }
}

// ---------- История + фильтры ----------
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

  if (currentHistoryFilter === 'active') {
    credits = credits.filter(c => c.status === 'active');
  } else if (currentHistoryFilter === 'closed') {
    credits = credits.filter(c => c.status === 'closed');
  }

  credits.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  if (credits.length === 0) {
    const messages = {
      all: '🎀 История пока пуста',
      active: 'Нет активных кредитов',
      closed: 'Нет закрытых кредитов'
    };
    container.innerHTML = `
      <div class="empty-state">
        <p>${messages[currentHistoryFilter]}</p>
      </div>`;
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
          <span class="credit-card-status ${isClosed ? 'closed' : ''}">
            ${isClosed ? 'Закрыт' : 'Активен'}
          </span>
        </div>
        <div class="credit-card-details">
          <div>💰 Сумма: ${formatMoney(c.amount)}</div>
          <div>📈 Ставка: ${c.rate}% годовых</div>
          <div>📅 С ${formatDate(c.startDate)} · ${days} дн.</div>
          <div>📊 Переплата: ${formatMoney(overpay)}</div>
          ${isClosed ? `<div>✅ Закрыт: ${formatDate(c.closedAt)}</div>` : ''}
        </div>
        <div class="credit-card-actions">
          ${!isClosed ? `
            <button class="btn-close" onclick="closeCredit('${c.id}')">Закрыть</button>
          ` : ''}
          <button class="btn-delete" onclick="deleteCredit('${c.id}')">Удалить</button>
        </div>
      </div>`;
  }).join('');
}

async function deleteCredit(id) {
  if (!confirm('Удалить этот кредит навсегда?\nЭто действие нельзя отменить.')) return;

  await deleteCreditById(id);
  showToast('🗑 Кредит удалён');
  await renderHistory();
  await updateHomeScreen();
  await renderDebts();
}

// ---------- Настройки ----------
document.getElementById('btn-sync')?.addEventListener('click', () => {
  showToast('🔄 Синхронизация появится на Этапе 6');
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
      if (!Array.isArray(data)) throw new Error('Неверный формат');

      for (const credit of data) {
        await saveCredit(credit);
      }
      await updateHomeScreen();
      showToast('📥 Данные успешно импортированы');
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
  if (closed.length === 0) {
    showToast('Нет закрытых кредитов для удаления');
    return;
  }
  if (!confirm(`Удалить все закрытые кредиты (${closed.length} шт.)?\nЭто действие нельзя отменить.`)) return;

  await clearClosedCredits();
  showToast('🗑 История закрытых очищена');
  await renderHistory();
});

// ---------- Service Worker ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then(() => console.log('SW зарегистрирован'))
      .catch(err => console.log('SW ошибка:', err));
  });
}

// ---------- Запуск ----------
async function init() {
  try {
    await openDB();
    await migrateFromLocalStorage();
    await updateHomeScreen();
    console.log('%cDORA CREDIT ♡', 'color: #EAA4B8; font-size: 20px; font-weight: bold;');
    console.log('%cЭтап 4: IndexedDB + офлайн ✨', 'color: #FFD1DC;');
  } catch (err) {
    console.error('Ошибка инициализации:', err);
    showToast('Ошибка загрузки данных');
  }
}

init();
