(() => {
  'use strict';

  const THEME_KEY = 'kostsaver.theme';

  const CONFIG = Object.freeze({
    STORAGE_USER_KEY: 'secure_auth_demo_user_v1',
    STORAGE_SESSION_KEY: 'secure_auth_demo_session_v1',
    STORAGE_RATE_KEY: 'secure_auth_demo_rate_v1',
    REDIRECT_TARGET: 'main/index.html',
    SESSION_TTL_MS: 2 * 60 * 60 * 1000, // Masa berlaku sesi: 2 jam
    PROTOCOL_VERSION: 'v1',
    PBKDF2_ITERATIONS: 25000,
    SALT_BYTES: 16,
    IV_BYTES: 16,
    VERIFIER_WORDS: 8,
    ENC_KEY_WORDS: 8,
    MAC_KEY_WORDS: 8,
    MAX_ATTEMPTS: 5,
    LOCKOUT_MS: 30000,
  });

  // Terapkan tema KostSaver sedini mungkin tanpa inline script (aman untuk CSP)
  function savedTheme() {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch {
      return null;
    }
  }

  function applyTheme(theme, animate) {
    const root = document.documentElement;
    if (animate && !prefersReducedMotion()) {
      root.classList.add('theme-transition');
      window.clearTimeout(themeTimer);
      themeTimer = window.setTimeout(() => root.classList.remove('theme-transition'), 500);
    }
    root.setAttribute('data-theme', theme);
    if (ui.themeToggle) {
      ui.themeToggle.setAttribute('aria-checked', String(theme === 'dark'));
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d0f17' : '#f4f5fb');
  }

  const prefersReducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let themeTimer;
  let ui = {};

  (function applyInitialTheme() {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(savedTheme() || (media.matches ? 'dark' : 'light'), false);
  })();

  const state = {
    mode: 'login',
    isSubmitting: false,
    redirectTimer: null,
  };

  function cacheElements() {
    ui = {
      themeToggle: document.getElementById('themeToggle'),
      tabLogin: document.getElementById('tab-login'),
      tabRegister: document.getElementById('tab-register'),
      modeHint: document.getElementById('mode-hint'),
      statusBanner: document.getElementById('status-banner'),
      activeSessionBox: document.getElementById('active-session-box'),
      sessionExpiryText: document.getElementById('session-expiry-text'),
      openAppBtn: document.getElementById('open-app-btn'),
      logoutBtn: document.getElementById('logout-btn'),
      authForm: document.getElementById('auth-form'),
      usernameInput: document.getElementById('username'),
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
      resetBtn: document.getElementById('reset-btn'),
    };
  }

  function initTheme() {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    applyTheme(savedTheme() || (media.matches ? 'dark' : 'light'), false);

    ui.themeToggle.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // Abaikan jika penyimpanan diblokir
      }
    });

    const onSystemChange = (e) => {
      if (!savedTheme()) applyTheme(e.matches ? 'dark' : 'light', true);
    };
    if (media.addEventListener) media.addEventListener('change', onSystemChange);

    window.addEventListener('storage', (e) => {
      if (e.key === THEME_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
        applyTheme(e.newValue, true);
      }
    });
  }

  /* ------------------------------------------------------------------------
   * Utility Storage & Keamanan Dasar
   * --------------------------------------------------------------------- */
  function readJsonStorage(storage, key) {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeJsonStorage(storage, key, value) {
    try {
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function removeStorageKey(storage, key) {
    try {
      storage.removeItem(key);
    } catch {
      // Abaikan jika akses storage diblokir browser
    }
  }

  function normalizeUsername(value) {
    return String(value || '').trim().toLowerCase();
  }

  function isHex(str, expectedLen) {
    return typeof str === 'string' && new RegExp(`^[0-9a-f]{${expectedLen}}$`, 'i').test(str);
  }

  function constantTimeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
      return false;
    }
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  function evaluatePasswordStrength(password) {
    if (!password) {
      return { score: 0, label: 'Belum diisi', className: 'strength-fill--empty' };
    }
    let score = 0;
    if (password.length >= 8) score += 1;
    if (password.length >= 12) score += 1;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;

    if (score <= 1) {
      return { score, label: 'Lemah (tambahkan huruf besar/angka/simbol)', className: 'strength-fill--weak' };
    }
    if (score === 2) {
      return { score, label: 'Cukup', className: 'strength-fill--fair' };
    }
    if (score <= 4) {
      return { score, label: 'Kuat', className: 'strength-fill--strong' };
    }
    return { score, label: 'Sangat kuat', className: 'strength-fill--excellent' };
  }

  function hasActiveSession() {
    const record = readJsonStorage(localStorage, CONFIG.STORAGE_USER_KEY);
    const env = readJsonStorage(sessionStorage, CONFIG.STORAGE_SESSION_KEY);
    if (!record || !isHex(record.userHash, 64) || !env || typeof env !== 'object') {
      return false;
    }
    return (
      env.version === CONFIG.PROTOCOL_VERSION &&
      env.alg === 'AES-256-CBC+HMAC-SHA256' &&
      isHex(env.salt, 32) &&
      isHex(env.iv, 32) &&
      isHex(env.mac, 64) &&
      env.userHash === record.userHash &&
      typeof env.ciphertext === 'string' &&
      env.ciphertext.length >= 16 &&
      typeof env.expiresAt === 'number' &&
      Number.isFinite(env.expiresAt) &&
      Date.now() < env.expiresAt
    );
  }

  /* ------------------------------------------------------------------------
   * Rate Limit Simulasi
   * --------------------------------------------------------------------- */
  function getRateState() {
    const saved = readJsonStorage(sessionStorage, CONFIG.STORAGE_RATE_KEY);
    if (!saved || typeof saved !== 'object') {
      return { attempts: 0, lockedUntil: 0 };
    }
    return {
      attempts: Number.isInteger(saved.attempts) ? saved.attempts : 0,
      lockedUntil: Number.isFinite(saved.lockedUntil) ? saved.lockedUntil : 0,
    };
  }

  function recordFailedAttempt() {
    const current = getRateState();
    const nextAttempts = current.attempts + 1;
    if (nextAttempts >= CONFIG.MAX_ATTEMPTS) {
      writeJsonStorage(sessionStorage, CONFIG.STORAGE_RATE_KEY, {
        attempts: 0,
        lockedUntil: Date.now() + CONFIG.LOCKOUT_MS,
      });
      return { locked: true, remaining: 0 };
    }
    writeJsonStorage(sessionStorage, CONFIG.STORAGE_RATE_KEY, {
      attempts: nextAttempts,
      lockedUntil: 0,
    });
    return { locked: false, remaining: CONFIG.MAX_ATTEMPTS - nextAttempts };
  }

  function clearRateState() {
    removeStorageKey(sessionStorage, CONFIG.STORAGE_RATE_KEY);
  }

  /* ------------------------------------------------------------------------
   * Operasi Kriptografi (CryptoJS)
   * --------------------------------------------------------------------- */
  function isValidIterationCount(value) {
    return Number.isInteger(value) && value >= 1000 && value <= 2000000;
  }

  function createAuthRecord(username, password) {
    const normalizedUser = normalizeUsername(username);
    const salt = CryptoJS.lib.WordArray.random(CONFIG.SALT_BYTES);
    const userHash = CryptoJS.HmacSHA256(`user:${normalizedUser}`, salt).toString(CryptoJS.enc.Hex);

    const verifierHash = CryptoJS.PBKDF2(`${normalizedUser}\x00${password}`, salt, {
      keySize: CONFIG.VERIFIER_WORDS,
      iterations: CONFIG.PBKDF2_ITERATIONS,
      hasher: CryptoJS.algo.SHA256,
    }).toString(CryptoJS.enc.Hex);

    return {
      version: CONFIG.PROTOCOL_VERSION,
      kdf: 'PBKDF2-HMAC-SHA256',
      iterations: CONFIG.PBKDF2_ITERATIONS,
      salt: salt.toString(CryptoJS.enc.Hex),
      userHash,
      verifierHash,
      createdAt: new Date().toISOString(),
    };
  }

  function verifyAuthRecord(record, username, password) {
    if (
      !record ||
      typeof record.salt !== 'string' ||
      typeof record.userHash !== 'string' ||
      typeof record.verifierHash !== 'string' ||
      !isValidIterationCount(record.iterations)
    ) {
      return false;
    }

    const normalizedUser = normalizeUsername(username);
    const salt = CryptoJS.enc.Hex.parse(record.salt);
    const candidateUserHash = CryptoJS.HmacSHA256(`user:${normalizedUser}`, salt).toString(CryptoJS.enc.Hex);
    const candidateVerifier = CryptoJS.PBKDF2(`${normalizedUser}\x00${password}`, salt, {
      keySize: CONFIG.VERIFIER_WORDS,
      iterations: record.iterations,
      hasher: CryptoJS.algo.SHA256,
    }).toString(CryptoJS.enc.Hex);

    const userMatch = constantTimeEqual(candidateUserHash, record.userHash);
    const passMatch = constantTimeEqual(candidateVerifier, record.verifierHash);
    return userMatch && passMatch;
  }

  function deriveSubkeys(passphrase, saltWordArray, iterations) {
    const derived = CryptoJS.PBKDF2(passphrase, saltWordArray, {
      keySize: CONFIG.ENC_KEY_WORDS + CONFIG.MAC_KEY_WORDS,
      iterations,
      hasher: CryptoJS.algo.SHA256,
    });

    const encKey = CryptoJS.lib.WordArray.create(
      derived.words.slice(0, CONFIG.ENC_KEY_WORDS),
      CONFIG.ENC_KEY_WORDS * 4
    );
    const macKey = CryptoJS.lib.WordArray.create(
      derived.words.slice(CONFIG.ENC_KEY_WORDS, CONFIG.ENC_KEY_WORDS + CONFIG.MAC_KEY_WORDS),
      CONFIG.MAC_KEY_WORDS * 4
    );
    return { encKey, macKey };
  }

  function encryptCredentialPayload(payloadObj, passphrase, userHash, expiresAt) {
    const salt = CryptoJS.lib.WordArray.random(CONFIG.SALT_BYTES);
    const iv = CryptoJS.lib.WordArray.random(CONFIG.IV_BYTES);
    const { encKey, macKey } = deriveSubkeys(passphrase, salt, CONFIG.PBKDF2_ITERATIONS);

    const encrypted = CryptoJS.AES.encrypt(JSON.stringify(payloadObj), encKey, {
      iv,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7,
    });

    const saltHex = salt.toString(CryptoJS.enc.Hex);
    const ivHex = iv.toString(CryptoJS.enc.Hex);
    const ciphertext = encrypted.ciphertext.toString(CryptoJS.enc.Base64);
    const macMessage = `${CONFIG.PROTOCOL_VERSION}.${saltHex}.${ivHex}.${ciphertext}.${userHash}.${expiresAt}`;
    const mac = CryptoJS.HmacSHA256(macMessage, macKey).toString(CryptoJS.enc.Hex);

    return {
      version: CONFIG.PROTOCOL_VERSION,
      alg: 'AES-256-CBC+HMAC-SHA256',
      kdf: 'PBKDF2-HMAC-SHA256',
      iterations: CONFIG.PBKDF2_ITERATIONS,
      salt: saltHex,
      iv: ivHex,
      ciphertext,
      mac,
      userHash,
      timestamp: payloadObj.timestamp,
      expiresAt,
    };
  }

  function verifyEnvelopeIntegrity(envelope, passphrase) {
    if (
      !envelope ||
      typeof envelope !== 'object' ||
      typeof passphrase !== 'string' ||
      !isHex(envelope.salt, 32) ||
      !isHex(envelope.iv, 32) ||
      !isHex(envelope.mac, 64) ||
      !isHex(envelope.userHash, 64) ||
      typeof envelope.ciphertext !== 'string' ||
      typeof envelope.expiresAt !== 'number' ||
      !Number.isFinite(envelope.expiresAt) ||
      !isValidIterationCount(envelope.iterations)
    ) {
      return false;
    }

    const salt = CryptoJS.enc.Hex.parse(envelope.salt);
    const iv = CryptoJS.enc.Hex.parse(envelope.iv);
    const { encKey, macKey } = deriveSubkeys(passphrase, salt, envelope.iterations);

    const macMessage = `${envelope.version}.${envelope.salt}.${envelope.iv}.${envelope.ciphertext}.${envelope.userHash}.${envelope.expiresAt}`;
    const expectedMac = CryptoJS.HmacSHA256(macMessage, macKey).toString(CryptoJS.enc.Hex);
    if (!constantTimeEqual(expectedMac, envelope.mac)) {
      return false;
    }

    try {
      const cipherParams = CryptoJS.lib.CipherParams.create({
        ciphertext: CryptoJS.enc.Base64.parse(envelope.ciphertext),
      });
      const decrypted = CryptoJS.AES.decrypt(cipherParams, encKey, {
        iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
      });
      const parsed = JSON.parse(decrypted.toString(CryptoJS.enc.Utf8));
      return parsed.expiresAt === envelope.expiresAt && Date.now() < envelope.expiresAt;
    } catch {
      return false;
    }
  }

  /* ------------------------------------------------------------------------
   * Pembaruan Antarmuka
   * --------------------------------------------------------------------- */
  function showStatus(message, type = 'info') {
    ui.statusBanner.textContent = message;
    ui.statusBanner.className = `status-banner ${type}`;
  }

  function hideStatus() {
    ui.statusBanner.textContent = '';
    ui.statusBanner.className = 'status-banner hidden';
  }

  function setLoading(loading, customLabel = null) {
    state.isSubmitting = loading;
    ui.submitBtn.disabled = loading;
    ui.btnSpinner.classList.toggle('hidden', !loading);
    if (loading) {
      ui.btnLabel.textContent = customLabel || 'Memproses...';
    } else {
      ui.btnLabel.textContent = state.mode === 'register' ? 'Buat Akun KostSaver' : 'Masuk ke KostSaver';
    }
  }

  function setMode(nextMode) {
    if (state.isSubmitting) return;
    state.mode = nextMode;
    const isRegister = nextMode === 'register';

    ui.tabLogin.classList.toggle('active', !isRegister);
    ui.tabLogin.setAttribute('aria-selected', String(!isRegister));
    ui.tabRegister.classList.toggle('active', isRegister);
    ui.tabRegister.setAttribute('aria-selected', String(isRegister));

    ui.confirmGroup.classList.toggle('hidden', !isRegister);
    ui.strengthWrapper.classList.toggle('hidden', !isRegister);
    ui.confirmInput.required = isRegister;
    ui.passwordInput.setAttribute('autocomplete', isRegister ? 'new-password' : 'current-password');
    ui.btnLabel.textContent = isRegister ? 'Buat Akun KostSaver' : 'Masuk ke KostSaver';
    ui.modeHint.textContent = isRegister
      ? 'Buat akun lokal untuk mengunci catatan keuanganmu di perangkat ini.'
      : 'Masukkan username dan password untuk membuka catatan keuangan KostSaver.';

    hideStatus();
  }

  function updateStrengthMeter() {
    const result = evaluatePasswordStrength(ui.passwordInput.value);
    ui.strengthFill.className = `strength-fill ${result.className}`;
    ui.strengthLabel.textContent = result.label;
  }

  function renderSessionBox() {
    const envelope = readJsonStorage(sessionStorage, CONFIG.STORAGE_SESSION_KEY);
    const active = hasActiveSession();

    ui.activeSessionBox.classList.toggle('hidden', !active);
    if (active && envelope) {
      const expiry = new Date(envelope.expiresAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
      ui.sessionExpiryText.textContent = `Berlaku hingga pukul ${expiry}.`;
    }
  }

  function togglePasswordVisibility() {
    const isHidden = ui.passwordInput.type === 'password';
    ui.passwordInput.type = isHidden ? 'text' : 'password';
    ui.confirmInput.type = isHidden ? 'text' : 'password';
    ui.eyeOpenIcon.classList.toggle('hidden', isHidden);
    ui.eyeClosedIcon.classList.toggle('hidden', !isHidden);
    ui.togglePasswordBtn.setAttribute('aria-pressed', String(isHidden));
    ui.togglePasswordBtn.setAttribute('aria-label', isHidden ? 'Sembunyikan password' : 'Tampilkan password');
  }

  function applyRedirectReason() {
    const params = new URLSearchParams(window.location.search);
    const reason = params.get('reason');
    if (!reason) return;

    const messages = {
      unauthorized: ['Silakan masuk terlebih dahulu untuk membuka KostSaver.', 'info'],
      expired: ['Sesi login kamu sudah berakhir. Silakan masuk kembali.', 'error'],
      logout: ['Kamu berhasil keluar. Catatan KostSaver sudah dikunci.', 'success'],
    };

    if (messages[reason]) {
      showStatus(messages[reason][0], messages[reason][1]);
    }
    window.history.replaceState({}, '', window.location.pathname);
  }

  /* ------------------------------------------------------------------------
   * Handler Form & Aksi
   * --------------------------------------------------------------------- */
  function handleRegister(username, password, confirmPassword) {
    const normalizedUser = normalizeUsername(username);
    if (normalizedUser.length < 3) {
      showStatus('Username minimal 3 karakter.', 'error');
      return;
    }

    const strength = evaluatePasswordStrength(password);
    if (password.length < 8 || strength.score < 2) {
      showStatus('Password terlalu lemah. Gunakan minimal 8 karakter dengan variasi huruf, angka, atau simbol.', 'error');
      return;
    }

    if (password !== confirmPassword) {
      showStatus('Konfirmasi password tidak cocok.', 'error');
      return;
    }

    setLoading(true, 'Menyimpan akun...');
    window.setTimeout(() => {
      try {
        const record = createAuthRecord(normalizedUser, password);
        if (!writeJsonStorage(localStorage, CONFIG.STORAGE_USER_KEY, record)) {
          showStatus('Gagal menyimpan akun ke LocalStorage browser.', 'error');
          return;
        }
        clearRateState();
        removeStorageKey(sessionStorage, CONFIG.STORAGE_SESSION_KEY);
        ui.passwordInput.value = '';
        ui.confirmInput.value = '';
        updateStrengthMeter();
        setMode('login');
        renderSessionBox();
        showStatus('Akun berhasil dibuat. Silakan masuk ke KostSaver.', 'success');
      } finally {
        setLoading(false);
      }
    }, 40);
  }

  function handleLogin(username, password) {
    const rate = getRateState();
    if (rate.lockedUntil > Date.now()) {
      const waitSeconds = Math.ceil((rate.lockedUntil - Date.now()) / 1000);
      showStatus(`Terlalu banyak percobaan gagal. Tunggu ${waitSeconds} detik.`, 'error');
      return;
    }

    const record = readJsonStorage(localStorage, CONFIG.STORAGE_USER_KEY);
    if (!record) {
      setMode('register');
      showStatus('Belum ada akun tersimpan. Silakan buat akun terlebih dahulu.', 'info');
      return;
    }

    if (!normalizeUsername(username) || !password) {
      showStatus('Username dan password wajib diisi.', 'error');
      return;
    }

    setLoading(true, 'Memverifikasi...');
    window.setTimeout(() => {
      let willRedirect = false;
      try {
        if (!verifyAuthRecord(record, username, password)) {
          const result = recordFailedAttempt();
          if (result.locked) {
            showStatus('Batas 5 percobaan tercapai. Formulir dikunci 30 detik.', 'error');
          } else {
            showStatus(`Username atau password salah. Sisa percobaan: ${result.remaining}.`, 'error');
          }
          return;
        }

        clearRateState();
        const now = Date.now();
        const expiresAt = now + CONFIG.SESSION_TTL_MS;

        const payload = {
          username: normalizeUsername(username),
          password,
          nonce: CryptoJS.lib.WordArray.random(12).toString(CryptoJS.enc.Hex),
          timestamp: new Date(now).toISOString(),
          expiresAt,
        };

        const envelope = encryptCredentialPayload(payload, password, record.userHash, expiresAt);
        if (!verifyEnvelopeIntegrity(envelope, password)) {
          showStatus('Gagal memverifikasi sesi terenkripsi.', 'error');
          return;
        }

        writeJsonStorage(sessionStorage, CONFIG.STORAGE_SESSION_KEY, envelope);
        ui.passwordInput.value = '';
        ui.confirmInput.value = '';
        renderSessionBox();

        if (ui.autoRedirectCheckbox && ui.autoRedirectCheckbox.checked) {
          willRedirect = true;
          setLoading(true, 'Membuka KostSaver...');
          showStatus('Berhasil masuk! Mengalihkan ke KostSaver...', 'success');
          state.redirectTimer = window.setTimeout(() => {
            window.location.replace(CONFIG.REDIRECT_TARGET);
          }, 550);
        } else {
          showStatus('Berhasil masuk. Klik tombol "Buka KostSaver" di atas untuk lanjut.', 'success');
        }
      } finally {
        if (!willRedirect) {
          setLoading(false);
        }
      }
    }, 40);
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    if (state.isSubmitting) return;
    if (state.mode === 'register') {
      handleRegister(ui.usernameInput.value, ui.passwordInput.value, ui.confirmInput.value);
    } else {
      handleLogin(ui.usernameInput.value, ui.passwordInput.value);
    }
  }

  function handleLogout() {
    if (state.redirectTimer) {
      window.clearTimeout(state.redirectTimer);
      state.redirectTimer = null;
    }
    removeStorageKey(sessionStorage, CONFIG.STORAGE_SESSION_KEY);
    setLoading(false);
    renderSessionBox();
    showStatus('Sesi aktif telah dihapus.', 'info');
  }

  function handleResetDemo() {
    if (!window.confirm('Hapus akun login tersimpan? Catatan keuangan KostSaver tetap aman.')) {
      return;
    }
    if (state.redirectTimer) {
      window.clearTimeout(state.redirectTimer);
      state.redirectTimer = null;
    }
    removeStorageKey(localStorage, CONFIG.STORAGE_USER_KEY);
    removeStorageKey(sessionStorage, CONFIG.STORAGE_SESSION_KEY);
    clearRateState();
    ui.authForm.reset();
    if (ui.autoRedirectCheckbox) ui.autoRedirectCheckbox.checked = true;
    updateStrengthMeter();
    setLoading(false);
    setMode('register');
    renderSessionBox();
    showStatus('Akun login berhasil direset. Data KostSaver tetap aman.', 'info');
  }

  function init() {
    cacheElements();
    initTheme();

    if (typeof window.CryptoJS === 'undefined') {
      ui.submitBtn.disabled = true;
      showStatus('Library CryptoJS gagal dimuat dari CDN. Periksa koneksi internet atau konfigurasi CSP.', 'error');
      return;
    }

    ui.tabLogin.addEventListener('click', () => setMode('login'));
    ui.tabRegister.addEventListener('click', () => setMode('register'));
    ui.togglePasswordBtn.addEventListener('click', togglePasswordVisibility);
    ui.passwordInput.addEventListener('input', updateStrengthMeter);
    ui.authForm.addEventListener('submit', handleFormSubmit);
    ui.logoutBtn.addEventListener('click', handleLogout);
    ui.resetBtn.addEventListener('click', handleResetDemo);

    const hasAccount = Boolean(readJsonStorage(localStorage, CONFIG.STORAGE_USER_KEY));
    setMode(hasAccount ? 'login' : 'register');
    renderSessionBox();
    applyRedirectReason();
  }

  document.addEventListener('DOMContentLoaded', init);
})();