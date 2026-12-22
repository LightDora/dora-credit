/* ====================== DORA CREDIT ♡ — Логика (Этап 2) ====================== */

const STORAGE_KEY = 'dora_credits';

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

  // Обновляем данные при переходе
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

// ---------- Работа с данными (localStorage) ----------
function getCredits() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveCredits(credits) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(credits));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ---------- Расчёт сложных процентов ----------
function calculateDebt(amount, rate, startDateStr) {
  const start = new Date(startDateStr);
  start.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Количество полных прошедших суток
  const diffTime = today - start;
  const days = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));

  // Формула: Сумма × (1 + (Ставка/100)/365) ^ дни
  const dailyRate = (rate / 100) / 365;
  const debt = amount * Math.pow(1 + dailyRate, days);

  return {
    days,
    debt: Math.round(debt * 100) / 100  // 2 знака после запятой
  };
}

function formatMoney(num) {
  return num.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₽';
}

function formatDate(dateStr) {
  const [y, m, d] = dateStr.split('-');
  return `${d}.${m}.${y}`;
}

// ---------- Главный экран ----------
function updateHomeScreen() {
  const credits = getCredits().filter(c => c.status === 'active');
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

document.getElementById('btn-create-credit')?.addEventListener('click', () => {
  const amountInput = document.getElementById('credit-amount');
  const rateInput = document.getElementById('credit-rate');
  const dateInput = document.getElementById('credit-date');

  const amount = parseFloat(amountInput.value);
  const rate = parseFloat(rateInput.value);
  const startDate = dateInput.value;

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

  const credits = getCredits();
  credits.push({
    id: generateId(),
    amount: amount,
    rate: rate,
    startDate: startDate,
    status: 'active',
    createdAt: new Date().toISOString()
  });
  saveCredits(credits);

  // Очищаем форму
  amountInput.value = '';
  rateInput.value = '';
  dateInput.value = new Date().toISOString().split('T')[0];

  showToast('✨ Кредит успешно создан!');
  updateHomeScreen();
  setTimeout(() => showScreen('home'), 800);
});

// ---------- Мои долги ----------
function renderDebts() {
  const container = document.getElementById('debts-list');
  const credits = getCredits().filter(c => c.status === 'active');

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
    return `
      <div class="credit-card" data-id="${c.id}">
        <div class="credit-card-top">
          <div class="credit-card-amount">${formatMoney(debt)}</div>
          <span class="credit-card-status">Активен</span>
        </div>
        <div class="credit-card-details">
          <div>💰 Было: ${formatMoney(c.amount)}</div>
          <div>📈 Ставка: ${c.rate}% годовых</div>
          <div>📅 С ${formatDate(c.startDate)} (${days} дн.)</div>
        </div>
        <div class="credit-card-actions">
          <button class="btn-close" onclick="closeCredit('${c.id}')">Закрыть кредит</button>
        </div>
      </div>`;
  }).join('');
}

// ---------- Закрытие кредита ----------
function closeCredit(id) {
  if (!confirm('Закрыть этот кредит? Он переместится в историю.')) return;

  const credits = getCredits();
  const credit = credits.find(c => c.id === id);
  if (credit) {
    credit.status = 'closed';
    credit.closedAt = new Date().toISOString();
    saveCredits(credits);
    showToast('💔 Кредит закрыт');
    renderDebts();
    updateHomeScreen();
  }
}

// ---------- История ----------
function renderHistory() {
  const container = document.getElementById('history-list');
  const credits = getCredits();

  if (credits.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>🎀 История пока пуста</p>
      </div>`;
    return;
  }

  // Сортируем: сначала активные, потом закрытые
  const sorted = [...credits].sort((a, b) => {
    if (a.status === b.status) return new Date(b.createdAt) - new Date(a.createdAt);
    return a.status === 'active' ? -1 : 1;
  });

  container.innerHTML = sorted.map(c => {
    const { days, debt } = calculateDebt(c.amount, c.rate, c.startDate);
    const isClosed = c.status === 'closed';

    return `
      <div class="credit-card">
        <div class="credit-card-top">
          <div class="credit-card-amount">${formatMoney(isClosed ? c.amount : debt)}</div>
          <span class="credit-card-status ${isClosed ? 'closed' : ''}">
            ${isClosed ? 'Закрыт' : 'Активен'}
          </span>
        </div>
        <div class="credit-card-details">
          <div>💰 Сумма: ${formatMoney(c.amount)}</div>
          <div>📈 Ставка: ${c.rate}%</div>
          <div>📅 С ${formatDate(c.startDate)} (${days} дн.)</div>
          ${isClosed ? `<div>✅ Закрыт: ${formatDate(c.closedAt.slice(0, 10))}</div>` : ''}
        </div>
        ${isClosed ? `
          <div class="credit-card-actions">
            <button class="btn-delete" onclick="deleteCredit('${c.id}')">Удалить</button>
          </div>` : ''}
      </div>`;
  }).join('');
}

function deleteCredit(id) {
  if (!confirm('Удалить этот кредит из истории навсегда?')) return;

  let credits = getCredits();
  credits = credits.filter(c => c.id !== id);
  saveCredits(credits);
  showToast('🗑 Кредит удалён');
  renderHistory();
}

// ---------- Настройки (заглушки пока) ----------
document.getElementById('btn-sync')?.addEventListener('click', () => {
  showToast('🔄 Синхронизация появится на Этапе 6');
});

document.getElementById('btn-export')?.addEventListener('click', () => {
  const data = getCredits();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dora-credit-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('📤 Данные экспортированы');
});

document.getElementById('import-file')?.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const data = JSON.parse(event.target.result);
      if (!Array.isArray(data)) throw new Error('Неверный формат');
      saveCredits(data);
      updateHomeScreen();
      showToast('📥 Данные успешно импортированы');
    } catch {
      showToast('Ошибка: неверный файл');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

document.getElementById('btn-clear-history')?.addEventListener('click', () => {
  if (!confirm('Удалить все закрытые кредиты из истории?')) return;

  let credits = getCredits().filter(c => c.status === 'active');
  saveCredits(credits);
  showToast('🗑 История очищена');
  renderHistory();
});

// ---------- Service Worker ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then(reg => console.log('SW зарегистрирован'))
      .catch(err => console.log('SW ошибка:', err));
  });
}

// ---------- Запуск ----------
updateHomeScreen();
console.log('%cDORA CREDIT ♡', 'color: #EAA4B8; font-size: 20px; font-weight: bold;');
console.log('%cЭтап 2: Кредиты и проценты работают ✨', 'color: #FFD1DC;');
