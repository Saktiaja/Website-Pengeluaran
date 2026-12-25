(() => {
  'use strict';

  const THEME_KEY = 'kostsaver.theme';
  const REDIRECT_TARGET = 'main/index.html';

  const prefersReducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let themeTimer;
  let ui = {};

  function savedTheme() {
    try { return localStorage.getItem(THEME_KEY); } catch { return null; }
  }

  function applyTheme(theme, animate) {
    const root = document.documentElement;
    if (animate && !prefersReducedMotion()) {
      root.classList.add('theme-transition');
      window.clearTimeout(themeTimer);
      themeTimer = window.setTimeout(() => root.classList.remove('theme-transition'), 500);
    }
    root.setAttribute('data-theme', theme);
    if (ui.themeToggle) ui.themeToggle.setAttribute('aria-checked', String(theme === 'dark'));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d0f17' : '#f4f5fb');
  }

  (() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(savedTheme() || (media.matches ? 'dark' : 'light'), false);
  })();

  const state = { mode: 'login', isSubmitting: false };

  function cacheElements() {
    ui = {
      themeToggle: document.getElementById('themeToggle'),
      tabLogin: document.getElementById('tab-login'),
      tabRegister: document.getElementById('tab-register'),
      modeHint: document.getElementById('mode-hint'),
      statusBanner: document.getElementById('status-banner'),
      activeSessionBox: document.getElementById('active-session-box'),
      sessionExpiryText: document.getElementById('session-expiry-text'),
      logoutBtn: document.getElementById('logout-btn'),
      authForm: document.getElementById('auth-form'),
      emailInput: document.getElementById('username'),
      passwordInput: document.getElementById('password'),
      togglePasswordBtn: document.getElementById('toggle-password'),
      eyeOpenIcon: document.getElementById('eye-open-icon'),
      eyeClosedIcon: document.getElementById('eye-closed-icon'),
      strengthWrapper: document.getElementById('strength-wrapper'),
      strengthFill: document.getElementById('strength-fill'),
      strengthLabel: document.getElementById('strength-label'),
      confirmGroup: document.getElementById('confirm-group'),
      confirmInput: document.getElementById('confirm-password'),
      autoRedirectCheckbox: document.getElementById('auto-redirect'),
      submitBtn: document.getElementById('submit-btn'),
      btnSpinner: document.getElementById('btn-spinner'),
      btnLabel: document.getElementById('btn-label'),
    };
  }

  function initTheme() {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(savedTheme() || (media.matches ? 'dark' : 'light'), false);
    ui.themeToggle.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
      try { localStorage.setItem(THEME_KEY, next); } catch {}
    });
  }

  function showStatus(msg, type = 'info') {
    ui.statusBanner.textContent = msg;
    ui.statusBanner.className = `status-banner ${type}`;
  }

  function hideStatus() {
    ui.statusBanner.textContent = '';
    ui.statusBanner.className = 'status-banner hidden';
  }

  function setLoading(loading, label) {
    state.isSubmitting = loading;
    ui.submitBtn.disabled = loading;
    ui.btnSpinner.classList.toggle('hidden', !loading);
    ui.btnLabel.textContent = loading
      ? label || 'Memproses...'
      : state.mode === 'register'
      ? 'Buat Akun KostSaver'
      : 'Masuk ke KostSaver';
  }

  function setMode(nextMode) {
    if (state.isSubmitting) return;
    state.mode = nextMode;
    const isReg = nextMode === 'register';
    ui.tabLogin.classList.toggle('active', !isReg);
    ui.tabLogin.setAttribute('aria-selected', String(!isReg));
    ui.tabRegister.classList.toggle('active', isReg);
    ui.tabRegister.setAttribute('aria-selected', String(isReg));
    ui.confirmGroup.classList.toggle('hidden', !isReg);
    ui.strengthWrapper.classList.toggle('hidden', !isReg);
    ui.confirmInput.required = isReg;
    ui.passwordInput.setAttribute('autocomplete', isReg ? 'new-password' : 'current-password');
    ui.btnLabel.textContent = isReg ? 'Buat Akun KostSaver' : 'Masuk ke KostSaver';
    ui.modeHint.textContent = isReg
      ? 'Buat akun cloud agar catatan keuanganmu tersinkron di HP dan laptop.'
      : 'Masuk dengan akun KostSaver untuk menyinkronkan catatan keuanganmu.';
    hideStatus();
  }

  function evaluateStrength(pw) {
    if (!pw) return { score: 0, label: 'Belum diisi', cls: 'strength-fill--empty' };
    let score = 0;
    if (pw.length >= 8) score++;
    if (pw.length >= 12) score++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (score <= 1) return { score, label: 'Lemah', cls: 'strength-fill--weak' };
    if (score === 2) return { score, label: 'Cukup', cls: 'strength-fill--fair' };
    if (score <= 4) return { score, label: 'Kuat', cls: 'strength-fill--strong' };
    return { score, label: 'Sangat kuat', cls: 'strength-fill--excellent' };
  }

  async function renderSessionBox() {
    const { data } = await window.sb.auth.getSession();
    const session = data && data.session;
    ui.activeSessionBox.classList.toggle('hidden', !session);
    if (session && session.user) {
      ui.sessionExpiryText.textContent = `Masuk sebagai ${session.user.email}`;
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (state.isSubmitting) return;

    const email = ui.emailInput.value.trim();
    const password = ui.passwordInput.value;

    if (!email || !password) {
      showStatus('Email dan password wajib diisi.', 'error');
      return;
    }

    if (state.mode === 'register') {
      if (password.length < 8) {
        showStatus('Password minimal 8 karakter.', 'error');
        return;
      }
      if (password !== ui.confirmInput.value) {
        showStatus('Konfirmasi password tidak cocok.', 'error');
        return;
      }

      setLoading(true, 'Mendaftarkan akun...');
      const { data, error } = await window.sb.auth.signUp({ email, password });
      setLoading(false);

      if (error) {
        showStatus(error.message, 'error');
        return;
      }

      if (data.session) {
        window.location.replace(REDIRECT_TARGET);
      } else {
        setMode('login');
        showStatus('Akun berhasil dibuat. Cek email untuk verifikasi lalu login.', 'success');
      }
      return;
    }

    setLoading(true, 'Memverifikasi...');
    const { error } = await window.sb.auth.signInWithPassword({ email, password });

    if (error) {
      setLoading(false);
      showStatus('Email atau password salah.', 'error');
      return;
    }

    ui.passwordInput.value = '';
    await renderSessionBox();

    if (ui.autoRedirectCheckbox && ui.autoRedirectCheckbox.checked) {
      setLoading(true, 'Membuka KostSaver...');
      showStatus('Berhasil masuk! Mengalihkan ke KostSaver...', 'success');
      window.setTimeout(() => window.location.replace(REDIRECT_TARGET), 450);
    } else {
      setLoading(false);
      showStatus('Berhasil masuk. Klik tombol "Buka KostSaver" di atas.', 'success');
    }
  }

  function applyRedirectReason() {
    const reason = new URLSearchParams(window.location.search).get('reason');
    if (!reason) return;
    const map = {
      unauthorized: ['Silakan masuk terlebih dahulu untuk membuka KostSaver.', 'info'],
      logout: ['Kamu berhasil keluar dari akun KostSaver.', 'success'],
    };
    if (map[reason]) showStatus(map[reason][0], map[reason][1]);
    window.history.replaceState({}, '', window.location.pathname);
  }

  function init() {
    cacheElements();
    initTheme();

    if (!window.sb) {
      ui.submitBtn.disabled = true;
      showStatus('Konfigurasi Supabase belum dimuat.', 'error');
      return;
    }

    ui.tabLogin.addEventListener('click', () => setMode('login'));
    ui.tabRegister.addEventListener('click', () => setMode('register'));
    ui.togglePasswordBtn.addEventListener('click', () => {
      const hidden = ui.passwordInput.type === 'password';
      ui.passwordInput.type = hidden ? 'text' : 'password';
      ui.confirmInput.type = hidden ? 'text' : 'password';
      ui.eyeOpenIcon.classList.toggle('hidden', hidden);
      ui.eyeClosedIcon.classList.toggle('hidden', !hidden);
    });
    ui.passwordInput.addEventListener('input', () => {
      const r = evaluateStrength(ui.passwordInput.value);
      ui.strengthFill.className = `strength-fill ${r.cls}`;
      ui.strengthLabel.textContent = r.label;
    });
    ui.authForm.addEventListener('submit', handleSubmit);
    ui.logoutBtn.addEventListener('click', async () => {
      await window.sb.auth.signOut();
      await renderSessionBox();
      showStatus('Sesi berhasil dihapus.', 'info');
    });

    setMode('login');
    renderSessionBox();
    applyRedirectReason();
  }

  document.addEventListener('DOMContentLoaded', init);
})();