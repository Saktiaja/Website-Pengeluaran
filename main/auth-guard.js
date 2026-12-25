(function () {
  "use strict";

  var USER_KEY = "secure_auth_demo_user_v1";
  var SESSION_KEY = "secure_auth_demo_session_v1";
  var LOGIN_URL = "../index.html";

  function readJson(storage, key) {
    try {
      var raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {
      // Abaikan jika akses storage diblokir
    }
  }

  function redirectToLogin(reason) {
    document.documentElement.style.visibility = "hidden";
    clearSession();
    var target = reason ? LOGIN_URL + "?reason=" + encodeURIComponent(reason) : LOGIN_URL;
    window.location.replace(target);
  }

  function isHex(str, expectedLen) {
    return typeof str === "string" && new RegExp("^[0-9a-f]{" + expectedLen + "}$", "i").test(str);
  }

  function checkSession() {
    var record = readJson(localStorage, USER_KEY);
    var env = readJson(sessionStorage, SESSION_KEY);

    if (!record || !isHex(record.userHash, 64)) {
      return { ok: false, reason: "unauthorized" };
    }
    if (
      !env ||
      typeof env !== "object" ||
      env.version !== "v1" ||
      env.alg !== "AES-256-CBC+HMAC-SHA256" ||
      !isHex(env.salt, 32) ||
      !isHex(env.iv, 32) ||
      !isHex(env.mac, 64) ||
      !isHex(env.userHash, 64) ||
      typeof env.ciphertext !== "string" ||
      env.ciphertext.length < 16
    ) {
      return { ok: false, reason: "unauthorized" };
    }
    if (env.userHash !== record.userHash) {
      return { ok: false, reason: "unauthorized" };
    }
    if (typeof env.expiresAt !== "number" || !isFinite(env.expiresAt) || Date.now() >= env.expiresAt) {
      return { ok: false, reason: "expired" };
    }
    return { ok: true };
  }

  function enforceGuard() {
    var status = checkSession();
    if (!status.ok) {
      redirectToLogin(status.reason);
      return false;
    }
    document.documentElement.style.visibility = "";
    return true;
  }

  if (!enforceGuard()) {
    return;
  }

  window.addEventListener("pageshow", function (event) {
    if (event.persisted) {
      enforceGuard();
    }
  });

  window.addEventListener("storage", function (event) {
    if (event.key === USER_KEY) {
      enforceGuard();
    }
  });

  window.setInterval(enforceGuard, 30000);

  document.addEventListener("DOMContentLoaded", function () {
    var logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        if (window.confirm("Keluar dari KostSaver dan kunci sesi saat ini?")) {
          redirectToLogin("logout");
        }
      });
    }
  });
})();