// Инициализация Telegram WebApp
const tg = window.Telegram.WebApp;
tg.expand();
tg.setHeaderColor('#0a0a0f');
tg.setBackgroundColor('#0a0a0f');

// Данные пользователя
let userData = {
    balance: 0,
    goal: 100000,
    history: [],
    achievements: 0
};

// Текущее действие
let currentAction = null;
let selectedCategory = null;

// График
let chart;

// === Инициализация ===
document.addEventListener('DOMContentLoaded', () => {
    // Загружаем данные из Telegram (если есть)
    if (tg.initDataUnsafe?.user) {
        const userId = tg.initDataUnsafe.user.id;
        loadUserData(userId);
    }
    
    initChart();
    initEventListeners();
    initQuickAmounts();
    initCategories();
    initNavigation();
});

// === Загрузка данных ===
function loadUserData(userId) {
    // Отправляем данные в бота для сохранения
    tg.sendData(JSON.stringify({
        action: 'get_balance',
        user_id: userId
    }));
}

// === График ===
function initChart() {
    const ctx = document.getElementById('balanceChart').getContext('2d');
    chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Баланс',
                data: [],
                borderColor: '#8b5cf6',
                backgroundColor: 'rgba(139, 92, 246, 0.1)',
                fill: true,
                tension: 0.4,
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: {
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { 
                        color: 'rgba(255,255,255,0.4)',
                        callback: function(value) {
                            return value + ' ₽';
                        }
                    }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: 'rgba(255,255,255,0.4)' }
                }
            }
        }
    });
}

// === Обновление UI ===
function updateUI() {
    // Баланс
    document.getElementById('balance').textContent = formatMoney(userData.balance);
    
    // Прогресс
    const percent = Math.min((userData.balance / userData.goal) * 100, 100);
    document.getElementById('progress-fill').style.width = percent + '%';
    document.getElementById('progress-percent').textContent = percent.toFixed(1) + '%';
    document.getElementById('progress-goal').textContent = 'Цель: ' + formatMoney(userData.goal);
    
    // Статистика
    const income = userData.history.filter(h => h.type === 'income').reduce((sum, h) => sum + h.amount, 0);
    const expense = userData.history.filter(h => h.type === 'expense').reduce((sum, h) => sum + h.amount, 0);
    document.getElementById('stat-income').textContent = '+' + formatMoney(income);
    document.getElementById('stat-expense').textContent = '-' + formatMoney(expense);
    document.getElementById('stat-achievements').textContent = userData.achievements;
    
    // График
    updateChart();
    
    // История
    updateHistory();
    
    // Категории
    updateCategories();
}

// === График ===
function updateChart() {
    if (!chart) return;
    
    const recentHistory = userData.history.slice(-10);
    chart.data.labels = recentHistory.map(h => h.date);
    chart.data.datasets[0].data = recentHistory.map(h => h.balance_after);
    chart.update('none');
}

// === История ===
function updateHistory() {
    const historyList = document.getElementById('history-list');
    const recent = userData.history.slice(-5).reverse();
    
    if (recent.length === 0) {
        historyList.innerHTML = '<p style="text-align:center;color:var(--text-secondary);padding:20px;">Пока операций нет</p>';
        return;
    }
    
    historyList.innerHTML = recent.map(h => `
        <div class="history-item">
            <span class="history-icon">${h.type === 'income' ? '📈' : '📉'}</span>
            <div class="history-info">
                <div class="history-type">${h.type === 'income' ? 'Пополнение' : 'Расход'}</div>
                <div class="history-date">${h.date}</div>
            </div>
            <span class="history-amount ${h.type}">${h.type === 'income' ? '+' : '-'}${formatMoney(h.amount)}</span>
        </div>
    `).join('');
}

// === Категории ===
function updateCategories() {
    const categoriesList = document.getElementById('categories-list');
    const expenses = userData.history.filter(h => h.type === 'expense');
    
    if (expenses.length === 0) {
        categoriesList.innerHTML = '<p style="text-align:center;color:var(--text-secondary);padding:20px;">Нет расходов</p>';
        return;
    }
    
    const catTotals = {};
    expenses.forEach(e => {
        const cat = e.category || '📦 Другое';
        catTotals[cat] = (catTotals[cat] || 0) + e.amount;
    });
    
    const sorted = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    const maxAmount = sorted[0][1];
    
    categoriesList.innerHTML = sorted.map(([cat, amount]) => {
        const percent = (amount / maxAmount) * 100;
        return `
            <div class="category-item">
                <span class="category-emoji">${cat.split(' ')[0]}</span>
                <span class="category-name">${cat.split(' ').slice(1).join(' ')}</span>
                <div class="category-bar">
                    <div class="category-bar-fill" style="width:${percent}%"></div>
                </div>
                <span class="category-amount">-${formatMoney(amount)}</span>
            </div>
        `;
    }).join('');
}

// === Форматирование денег ===
function formatMoney(amount) {
    return new Intl.NumberFormat('ru-RU', {
        maximumFractionDigits: 0
    }).format(amount) + ' ₽';
}

// === Обработчики событий ===
function initEventListeners() {
    // Открыть модалку для пополнения
    document.getElementById('btn-income').addEventListener('click', () => {
        openModal('income');
    });
    
    // Открыть модалку для расхода
    document.getElementById('btn-expense').addEventListener('click', () => {
        openModal('expense');
    });
    
    // Закрыть модалку
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('modal')) closeModal();
    });
    
    // Подтвердить
    document.getElementById('modal-submit').addEventListener('click', submitAction);
    
    // Enter в поле ввода
    document.getElementById('amount-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') submitAction();
    });
}

function openModal(type) {
    currentAction = type;
    selectedCategory = null;
    document.getElementById('modal-title').textContent = type === 'income' ? '💰 Пополнение' : '💸 Расход';
    document.getElementById('amount-input').value = '';
    document.getElementById('modal').classList.add('active');
    
    // Сбрасываем выбор категорий
    document.querySelectorAll('.category-btn').forEach(btn => btn.classList.remove('selected'));
    
    // Показываем категории только для расходов
    document.getElementById('category-select').style.display = type === 'expense' ? 'grid' : 'none';
    
    setTimeout(() => document.getElementById('amount-input').focus(), 300);
}

function closeModal() {
    document.getElementById('modal').classList.remove('active');
    currentAction = null;
}

function initCategories() {
    document.querySelectorAll('.category-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            selectedCategory = btn.dataset.category;
        });
    });
}

function initQuickAmounts() {
    document.querySelectorAll('.amount-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const amount = parseFloat(btn.dataset.amount);
            const type = btn.dataset.type;
            processTransaction(type, amount, null);
        });
    });
}

function submitAction() {
    const amount = parseFloat(document.getElementById('amount-input').value);
    if (!amount || amount <= 0) {
        tg.showAlert('Введи корректную сумму');
        return;
    }
    
    if (currentAction === 'expense' && !selectedCategory) {
        tg.showAlert('Выбери категорию');
        return;
    }
    
    processTransaction(currentAction, amount, selectedCategory);
    closeModal();
}

function processTransaction(type, amount, category) {
    // Обновляем локально
    if (type === 'income') {
        userData.balance += amount;
        userData.history.push({
            type: 'income',
            amount: amount,
            date: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
            balance_after: userData.balance
        });
    } else {
        if (amount > userData.balance) {
            tg.showAlert('Недостаточно средств!');
            return;
        }
        userData.balance -= amount;
        userData.history.push({
            type: 'expense',
            amount: amount,
            category: category,
            date: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
            balance_after: userData.balance
        });
    }
    
    // Отправляем в бота
    tg.sendData(JSON.stringify({
        action: 'transaction',
        type: type,
        amount: amount,
        category: category,
        user_id: tg.initDataUnsafe?.user?.id
    }));
    
    updateUI();
    
    // Анимация
    tg.HapticFeedback.impactOccurred('medium');
}

function initNavigation() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const tab = btn.dataset.tab;
            // Скрываем/показываем секции
            document.querySelectorAll('.chart-card, .categories-card, .history-card').forEach(el => {
                el.style.display = 'block';
            });
            
            if (tab === 'home') {
                scrollToTop();
            } else if (tab === 'stats') {
                document.querySelector('.chart-card').scrollIntoView({ behavior: 'smooth' });
            } else if (tab === 'achievements') {
                document.querySelector('.categories-card').scrollIntoView({ behavior: 'smooth' });
            } else if (tab === 'settings') {
                document.querySelector('.history-card').scrollIntoView({ behavior: 'smooth' });
            }
        });
    });
}

function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// === Обработка данных от бота ===
// Если бот шлёт данные через WebApp.sendData обратно
// Можно добавить WebSocket или polling для обновления