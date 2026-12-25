(async function () {
  'use strict';

  const LOGIN_URL = '../index.html';

  if (!window.sb) {
    window.location.replace(LOGIN_URL + '?reason=unauthorized');
    return;
  }

  const { data } = await window.sb.auth.getSession();
  if (!data || !data.session) {
    window.location.replace(LOGIN_URL + '?reason=unauthorized');
    return;
  }

  window.kostUser = data.session.user;

  document.addEventListener('DOMContentLoaded', () => {
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        if (window.confirm('Keluar dari KostSaver?')) {
          await window.sb.auth.signOut();
          window.location.replace(LOGIN_URL + '?reason=logout');
        }
      });
    }
  });
})();