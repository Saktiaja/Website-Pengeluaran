(() => {
  'use strict';

  const SUPABASE_URL = 'https://xrsbppdlxryztxstzbse.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_VOUEkT1nxE30PRqN07ujZA_nUj30MBm';

  if (typeof window.supabase === 'undefined') {
    throw new Error('Library Supabase JS gagal dimuat dari CDN.');
  }

  window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
})();