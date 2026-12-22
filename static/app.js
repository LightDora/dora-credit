/* ====================== DORA CREDIT ♡ — Логика (Этап 1) ====================== */

// ---------- Навигация между экранами ----------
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

// ---------- Установка сегодняшней даты по умолчанию ----------
const dateInput = document.getElementById('credit-date');
if (dateInput) {
  const today = new Date().toISOString().split('T')[0];
  dateInput.value = today;
}

// ---------- Заглушки функций (будут реализованы на следующих этапах) ----------

// Создание кредита
document.getElementById('btn-create-credit')?.addEventListener('click', () => {
  const amount = document.getElementById('credit-amount').value;
  const rate = document.getElementById('credit-rate').value;
  const date = document.getElementById('credit-date').value;

  if (!amount || amount <= 0) {
    showToast('Введи сумму кредита 🌸');
    return;
  }
  if (!rate || rate < 0) {
    showToast('Введи процентную ставку 🌸');
    return;
  }
  if (!date) {
    showToast('Выбери дату 🌸');
    return;
  }

  // На Этапе 1 — только уведомление
  showToast('✨ Кредит будет сохранён на Этапе 2');
  console.log('Создание кредита:', { amount, rate, date });
});

// Синхронизация
document.getElementById('btn-sync')?.addEventListener('click', () => {
  showToast('🔄 Синхронизация появится на Этапе 6');
});

// Экспорт
document.getElementById('btn-export')?.addEventListener('click', () => {
  showToast('📤 Экспорт появится на следующих этапах');
});

// Импорт
document.getElementById('import-file')?.addEventListener('change', () => {
  showToast('📥 Импорт появится на следующих этапах');
});

// Очистка истории
document.getElementById('btn-clear-history')?.addEventListener('click', () => {
  if (confirm('Удалить всю историю закрытых кредитов?')) {
    showToast('🗑 История будет очищаться на Этапе 3');
  }
});

// ---------- Service Worker (базовая регистрация) ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then(reg => console.log('Service Worker зарегистрирован:', reg.scope))
      .catch(err => console.log('SW ошибка:', err));
  });
}

// ---------- Красивый вывод в консоль ----------
console.log('%cDORA CREDIT ♡', 'color: #EAA4B8; font-size: 20px; font-weight: bold;');
console.log('%cPOWER • YOUR MONEY, YOUR RULES', 'color: #FFD1DC; font-size: 12px;');
console.log('Этап 1: Интерфейс готов ✨');
