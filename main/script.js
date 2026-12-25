(() => {
  'use strict';

  const STORAGE_KEY = 'kostsaver.transactions.v1';
  const THEME_KEY = 'kostsaver.theme';
  const MAX_AMOUNT_DIGITS = 12;

  const CATEGORIES = {
    expense: [
      { id: 'makanan', label: 'Makanan & Minuman', icon: '🍜' },
      { id: 'laundry', label: 'Laundry', icon: '🧺' },
      { id: 'kos', label: 'Bayar Kos', icon: '🏠' },
      { id: 'transport', label: 'Transportasi', icon: '🛵' },
      { id: 'pulsa', label: 'Pulsa & Internet', icon: '📱' },
      { id: 'kuliah', label: 'Kuliah & Tugas', icon: '📚' },
      { id: 'hiburan', label: 'Hiburan & Jajan', icon: '🎮' },
      { id: 'kesehatan', label: 'Kesehatan', icon: '💊' },
      { id: 'lain-keluar', label: 'Lainnya', icon: '🧾' },
    ],
    income: [
      { id: 'kiriman', label: 'Kiriman Ortu', icon: '💌' },
      { id: 'beasiswa', label: 'Beasiswa', icon: '🎓' },
      { id: 'kerja', label: 'Kerja Sampingan', icon: '💼' },
      { id: 'lain-masuk', label: 'Lainnya', icon: '💰' },
    ],
  };

  const CAT_BY_ID = {};
  Object.values(CATEGORIES).flat().forEach((c) => (CAT_BY_ID[c.id] = c));

  const ICONS = {
    edit: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    delete:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  };

  const rupiahFmt = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  });
  const longDateFmt = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const monthFmt = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });

  const rupiah = (n) => rupiahFmt.format(n);
  const signed = (type, n) => (type === 'income' ? '+' : '−') + rupiah(n);

  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const dateToISO = (dt) => toISO(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const parseISO = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const isValidISO = (s) =>
    typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dateToISO(parseISO(s)) === s;
  const todayISO = () => dateToISO(new Date());
  const formatLong = (iso) => longDateFmt.format(parseISO(iso));

  const $ = (id) => document.getElementById(id);

  function h(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(props)) {
      if (val === false || val == null) continue;
      if (key === 'class') node.className = val;
      else node.setAttribute(key, val === true ? '' : val);
    }
    for (const child of children.flat()) {
      if (child != null) node.append(child);
    }
    return node;
  }

  const els = {
    hero: $('hero'),
    totalBalance: $('totalBalance'),
    heroHint: $('heroHint'),
    heroMonth: $('heroMonth'),
    monthIncome: $('monthIncome'),
    monthExpense: $('monthExpense'),

    monthLabel: $('monthLabel'),
    prevMonth: $('prevMonth'),
    nextMonth: $('nextMonth'),
    todayBtn: $('todayBtn'),
    grid: $('calendarGrid'),

    dayTitle: $('dayTitle'),
    dayBadge: $('dayBadge'),
    dayIncome: $('dayIncome'),
    dayExpense: $('dayExpense'),
    dayNet: $('dayNet'),
    addNoteBtn: $('addNoteBtn'),
    txList: $('txList'),
    emptyState: $('emptyState'),

    formCard: $('formCard'),
    formTitle: $('formTitle'),
    form: $('txForm'),
    amount: $('amount'),
    category: $('category'),
    description: $('description'),
    date: $('date'),
    formError: $('formError'),
    submitBtn: $('submitBtn'),
    cancelEdit: $('cancelEdit'),

    insightTotal: $('insightTotal'),
    insightAvg: $('insightAvg'),
    insightList: $('insightList'),
    insightEmpty: $('insightEmpty'),

    themeToggle: $('themeToggle'),
    toast: $('toast'),
  };

  const prefersReducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function loadTransactions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data
        .filter(
          (t) =>
            t &&
            typeof t.id === 'string' &&
            (t.type === 'income' || t.type === 'expense') &&
            Number.isFinite(t.amount) &&
            t.amount > 0 &&
            isValidISO(t.date)
        )
        .map((t) => ({
          id: t.id,
          type: t.type,
          amount: Math.round(t.amount),
          category: CAT_BY_ID[t.category]
            ? t.category
            : t.type === 'income'
            ? 'lain-masuk'
            : 'lain-keluar',
          description: typeof t.description === 'string' ? t.description.slice(0, 80) : '',
          date: t.date,
          createdAt: Number(t.createdAt) || 0,
        }));
    } catch {
      return [];
    }
  }

  function saveTransactions() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.transactions));
    } catch {
      toast('Gagal menyimpan — penyimpanan browser penuh atau diblokir.');
    }
  }

  const newId = () =>
    window.crypto && typeof window.crypto.randomUUID === 'function'
      ? window.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  const startDate = new Date();
  const state = {
    transactions: loadTransactions(),
    viewYear: startDate.getFullYear(),
    viewMonth: startDate.getMonth(),
    selectedDate: dateToISO(startDate),
    editingId: null,
  };

  /* ------------------------------------------------------------------------
   * Sinkronisasi Supabase
   * --------------------------------------------------------------------- */
  async function syncFromSupabase() {
    if (!window.sb || !window.kostUser) return;
    const { data, error } = await window.sb
      .from('transactions')
      .select('id, type, amount, category, description, date, created_at')
      .order('created_at', { ascending: false });

    if (error || !Array.isArray(data)) return;

    state.transactions = data.map((t) => ({
      id: t.id,
      type: t.type,
      amount: Number(t.amount),
      category: CAT_BY_ID[t.category]
        ? t.category
        : t.type === 'income'
        ? 'lain-masuk'
        : 'lain-keluar',
      description: t.description || '',
      date: t.date,
      createdAt: Number(t.created_at) || 0,
    }));

    saveTransactions();
    renderAll();
  }

  async function upsertTransactionCloud(tx) {
    if (!window.sb || !window.kostUser) return;
    const { error } = await window.sb.from('transactions').upsert({
      id: tx.id,
      user_id: window.kostUser.id,
      type: tx.type,
      amount: tx.amount,
      category: tx.category,
      description: tx.description,
      date: tx.date,
      created_at: tx.createdAt,
    });
    if (error) toast('Gagal sinkron ke cloud: ' + error.message);
  }

  async function deleteTransactionCloud(id) {
    if (!window.sb || !window.kostUser) return;
    const { error } = await window.sb.from('transactions').delete().eq('id', id);
    if (error) toast('Gagal menghapus dari cloud: ' + error.message);
  }

  function sumByType(list) {
    let income = 0;
    let expense = 0;
    for (const t of list) {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    }
    return { income, expense };
  }

  const monthPrefix = () => `${state.viewYear}-${pad(state.viewMonth + 1)}`;
  const monthTransactions = () =>
    state.transactions.filter((t) => t.date.startsWith(monthPrefix()));

  function renderSummary() {
    const all = sumByType(state.transactions);
    const balance = all.income - all.expense;
    els.totalBalance.textContent = (balance < 0 ? '−' : '') + rupiah(Math.abs(balance));
    els.hero.classList.toggle('is-negative', balance < 0);

    if (balance < 0) els.heroHint.textContent = 'Saldo minus nih — rem jajan dulu ya 😅';
    else if (state.transactions.length === 0)
      els.heroHint.textContent = 'Belum ada catatan. Yuk mulai dari kiriman bulan ini!';
    else els.heroHint.textContent = 'Total dari seluruh catatan';

    const month = sumByType(monthTransactions());
    els.monthIncome.textContent = rupiah(month.income);
    els.monthExpense.textContent = rupiah(month.expense);
    els.heroMonth.textContent = `Pemasukan & pengeluaran ${monthFmt.format(
      new Date(state.viewYear, state.viewMonth, 1)
    )}`;
  }

  function renderCalendar() {
    const { viewYear: y, viewMonth: m } = state;
    els.monthLabel.textContent = monthFmt.format(new Date(y, m, 1));

    const offset = (new Date(y, m, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const today = todayISO();

    const info = {};
    for (const t of monthTransactions()) {
      const entry = (info[t.date] = info[t.date] || { income: 0, expense: 0, count: 0 });
      entry[t.type] += t.amount;
      entry.count += 1;
    }

    const frag = document.createDocumentFragment();

    for (let i = 0; i < offset; i++) {
      frag.append(h('span', { class: 'cal-empty', 'aria-hidden': 'true' }));
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toISO(y, m, d);
      const data = info[iso];
      const classes = ['cal-day'];
      if (iso === today) classes.push('is-today');
      if (iso === state.selectedDate) classes.push('is-selected');
      if ((offset + d - 1) % 7 === 6) classes.push('is-sunday');

      const dots = h('span', { class: 'dots', 'aria-hidden': 'true' });
      if (data && data.income > 0) dots.append(h('span', { class: 'dot income' }));
      if (data && data.expense > 0) dots.append(h('span', { class: 'dot expense' }));

      const label =
        formatLong(iso) + (data ? `, ${data.count} catatan` : ', belum ada catatan');

      frag.append(
        h(
          'button',
          {
            type: 'button',
            class: classes.join(' '),
            'data-date': iso,
            'aria-label': label,
            'aria-pressed': iso === state.selectedDate ? 'true' : 'false',
            'aria-current': iso === today ? 'date' : false,
          },
          h('span', { class: 'num' }, String(d)),
          dots
        )
      );
    }

    els.grid.replaceChildren(frag);
  }

  function renderDay() {
    const iso = state.selectedDate;
    els.dayTitle.textContent = formatLong(iso);
    els.dayBadge.hidden = iso !== todayISO();

    const items = state.transactions
      .filter((t) => t.date === iso)
      .sort((a, b) => b.createdAt - a.createdAt);

    const { income, expense } = sumByType(items);
    const net = income - expense;
    els.dayIncome.textContent = rupiah(income);
    els.dayExpense.textContent = rupiah(expense);
    els.dayNet.textContent = (net < 0 ? '−' : net > 0 ? '+' : '') + rupiah(Math.abs(net));

    els.emptyState.hidden = items.length > 0;
    els.txList.replaceChildren(...items.map(buildTxItem));
  }

  function iconButton(action, label, id) {
    const btn = h('button', {
      type: 'button',
      class: action === 'delete' ? 'icon-btn danger' : 'icon-btn',
      'data-action': action,
      'data-id': id,
      'aria-label': label,
      title: label,
    });
    btn.innerHTML = ICONS[action];
    return btn;
  }

  function buildTxItem(t) {
    const cat = CAT_BY_ID[t.category];
    return h(
      'li',
      { class: `tx tx-${t.type}` },
      h('span', { class: 'tx-icon', 'aria-hidden': 'true' }, cat.icon),
      h(
        'div',
        { class: 'tx-body' },
        h('p', { class: 'tx-title' }, t.description || cat.label),
        h('p', { class: 'tx-meta' }, cat.label)
      ),
      h('p', { class: 'tx-amount' }, signed(t.type, t.amount)),
      h(
        'div',
        { class: 'tx-actions' },
        iconButton('edit', 'Edit catatan', t.id),
        iconButton('delete', 'Hapus catatan', t.id)
      )
    );
  }

  function renderInsights() {
    const expenses = monthTransactions().filter((t) => t.type === 'expense');
    const total = expenses.reduce((s, t) => s + t.amount, 0);

    const now = new Date();
    const isCurrentMonth = now.getFullYear() === state.viewYear && now.getMonth() === state.viewMonth;
    const days = isCurrentMonth
      ? now.getDate()
      : new Date(state.viewYear, state.viewMonth + 1, 0).getDate();

    els.insightTotal.textContent = rupiah(total);
    els.insightAvg.textContent = rupiah(Math.round(total / days));

    els.insightEmpty.hidden = total > 0;

    const byCat = {};
    for (const t of expenses) byCat[t.category] = (byCat[t.category] || 0) + t.amount;

    const rows = Object.entries(byCat)
      .sort((a, b) => b[1] - a[1])
      .map(([id, amount]) => {
        const cat = CAT_BY_ID[id];
        const pct = total ? Math.round((amount / total) * 100) : 0;
        const fill = h('div', { class: 'bar-fill' });
        fill.style.setProperty('--w', `${Math.max(pct, 2)}%`);
        return h(
          'li',
          {},
          h(
            'div',
            { class: 'bar-row-head' },
            h('span', { class: 'name' }, `${cat.icon} ${cat.label}`),
            h('span', { class: 'val' }, `${rupiah(amount)} · ${pct}%`)
          ),
          h('div', { class: 'bar-track', 'aria-hidden': 'true' }, fill)
        );
      });

    els.insightList.replaceChildren(...rows);
  }

  function renderAll() {
    renderSummary();
    renderCalendar();
    renderDay();
    renderInsights();
  }

  function selectDate(iso) {
    state.selectedDate = iso;
    const dt = parseISO(iso);
    state.viewYear = dt.getFullYear();
    state.viewMonth = dt.getMonth();
    if (state.editingId) resetForm();
    else els.date.value = iso;
    renderAll();
  }

  function shiftMonth(delta) {
    const target = new Date(state.viewYear, state.viewMonth + delta, 1);
    const now = new Date();
    const isCurrent =
      target.getFullYear() === now.getFullYear() && target.getMonth() === now.getMonth();
    selectDate(isCurrent ? todayISO() : dateToISO(target));
  }

  const currentType = () => els.form.elements.type.value;

  function setType(type) {
    const radio = els.form.querySelector(`input[name="type"][value="${type}"]`);
    if (radio) radio.checked = true;
  }

  function fillCategories(type, selectedId) {
    els.category.replaceChildren(
      ...CATEGORIES[type].map((c) => h('option', { value: c.id }, `${c.icon}  ${c.label}`))
    );
    if (selectedId && CATEGORIES[type].some((c) => c.id === selectedId)) {
      els.category.value = selectedId;
    }
  }

  function updateFormMode() {
    const editing = Boolean(state.editingId);
    els.formTitle.textContent = editing ? 'Edit catatan' : 'Catatan baru';
    els.submitBtn.textContent = editing ? 'Simpan perubahan' : 'Simpan catatan';
    els.cancelEdit.hidden = !editing;
    els.formCard.classList.toggle('is-editing', editing);
  }

  function showError(msg) {
    els.formError.textContent = msg;
    els.formError.hidden = false;
  }
  function clearError() {
    els.formError.textContent = '';
    els.formError.hidden = true;
  }

  function resetForm() {
    state.editingId = null;
    els.amount.value = '';
    els.description.value = '';
    fillCategories(currentType());
    els.date.value = state.selectedDate;
    clearError();
    updateFormMode();
  }

  const parseAmount = (value) => Number(String(value).replace(/\D/g, '')) || 0;
  const formatAmountInput = (n) => (n > 0 ? n.toLocaleString('id-ID') : '');

  function focusForm() {
    els.formCard.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'center',
    });
    els.amount.focus({ preventScroll: true });
  }

  function handleSubmit(event) {
    event.preventDefault();
    clearError();

    const type = currentType();
    const amount = parseAmount(els.amount.value);
    const category = els.category.value;
    const description = els.description.value.trim().slice(0, 80);
    const date = els.date.value;

    if (amount <= 0) {
      showError('Isi nominal dulu ya — harus lebih dari 0.');
      els.amount.focus();
      return;
    }
    if (!CATEGORIES[type].some((c) => c.id === category)) {
      showError('Pilih kategori yang sesuai.');
      els.category.focus();
      return;
    }
    if (!isValidISO(date)) {
      showError('Tanggal belum valid. Pilih tanggal dari kalender atau kolom tanggal.');
      els.date.focus();
      return;
    }

    const wasEditing = Boolean(state.editingId);
    let savedTx;

    if (wasEditing) {
      savedTx = state.transactions.find((x) => x.id === state.editingId);
      if (savedTx) Object.assign(savedTx, { type, amount, category, description, date });
    } else {
      savedTx = {
        id: newId(),
        type,
        amount,
        category,
        description,
        date,
        createdAt: Date.now(),
      };
      state.transactions.push(savedTx);
    }

    saveTransactions();
    if (savedTx) upsertTransactionCloud(savedTx);
    state.editingId = null;
    resetFormFields();
    selectDate(date);
    toast(wasEditing ? 'Perubahan disimpan ✓' : 'Catatan ditambahkan ✓');
  }

  function resetFormFields() {
    els.amount.value = '';
    els.description.value = '';
    fillCategories(currentType());
    clearError();
    updateFormMode();
  }

  function startEdit(id) {
    const t = state.transactions.find((x) => x.id === id);
    if (!t) return;
    state.editingId = id;
    setType(t.type);
    fillCategories(t.type, t.category);
    els.amount.value = formatAmountInput(t.amount);
    els.description.value = t.description;
    els.date.value = t.date;
    clearError();
    updateFormMode();
    focusForm();
  }

  function removeTransaction(id) {
    const t = state.transactions.find((x) => x.id === id);
    if (!t) return;
    const name = t.description || CAT_BY_ID[t.category].label;
    if (!window.confirm(`Hapus catatan "${name}" (${rupiah(t.amount)})?`)) return;

    state.transactions = state.transactions.filter((x) => x.id !== id);
    saveTransactions();
    deleteTransactionCloud(id);
    if (state.editingId === id) resetForm();
    renderAll();
    toast('Catatan dihapus');
  }

  let toastTimer;
  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2400);
  }

  let themeTimer;
  function applyTheme(theme, animate) {
    const root = document.documentElement;
    if (animate && !prefersReducedMotion()) {
      root.classList.add('theme-transition');
      clearTimeout(themeTimer);
      themeTimer = setTimeout(() => root.classList.remove('theme-transition'), 500);
    }
    root.setAttribute('data-theme', theme);
    els.themeToggle.setAttribute('aria-checked', String(theme === 'dark'));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d0f17' : '#f4f5fb');
  }

  function savedTheme() {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch {
      return null;
    }
  }

  function initTheme() {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(savedTheme() || (media.matches ? 'dark' : 'light'), false);

    els.themeToggle.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        /* abaikan */
      }
    });

    const onSystemChange = (e) => {
      if (!savedTheme()) applyTheme(e.matches ? 'dark' : 'light', true);
    };
    if (media.addEventListener) media.addEventListener('change', onSystemChange);
  }

  function bindEvents() {
    els.prevMonth.addEventListener('click', () => shiftMonth(-1));
    els.nextMonth.addEventListener('click', () => shiftMonth(1));
    els.todayBtn.addEventListener('click', () => selectDate(todayISO()));

    els.grid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-date]');
      if (!btn) return;
      const iso = btn.dataset.date;
      selectDate(iso);
      const again = els.grid.querySelector(`[data-date="${iso}"]`);
      if (again) again.focus();
    });

    els.txList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'edit') startEdit(btn.dataset.id);
      else if (btn.dataset.action === 'delete') removeTransaction(btn.dataset.id);
    });

    els.addNoteBtn.addEventListener('click', () => {
      if (state.editingId) resetForm();
      else els.date.value = state.selectedDate;
      focusForm();
    });

    els.form.addEventListener('submit', handleSubmit);
    els.cancelEdit.addEventListener('click', () => resetForm());

    els.form.querySelectorAll('input[name="type"]').forEach((radio) => {
      radio.addEventListener('change', () => fillCategories(currentType()));
    });

    els.amount.addEventListener('input', () => {
      const digits = els.amount.value.replace(/\D/g, '').slice(0, MAX_AMOUNT_DIGITS);
      els.amount.value = digits ? Number(digits).toLocaleString('id-ID') : '';
    });

    els.date.addEventListener('change', () => {
      if (state.editingId || !isValidISO(els.date.value)) return;
      state.selectedDate = els.date.value;
      const dt = parseISO(els.date.value);
      state.viewYear = dt.getFullYear();
      state.viewMonth = dt.getMonth();
      renderAll();
    });

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY) {
        state.transactions = loadTransactions();
        renderAll();
      }
    });
  }

  function init() {
    initTheme();
    fillCategories('expense');
    els.date.value = state.selectedDate;
    updateFormMode();
    bindEvents();
    renderAll();
    syncFromSupabase();
  }

  init();
})();