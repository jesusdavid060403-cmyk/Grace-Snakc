(() => {
  const PENDING_QR_KEY = 'grace_pending_qr_client';
  const PENDING_QR_TS_KEY = 'grace_pending_qr_ts';
  const MAX_AGE_MS = 1000 * 60 * 30; // 30 minutos

  function extractIdFromLocation() {
    const qrApi = window.graceQr || window.qr;
    const hash = location.hash || '';
    const search = location.search || '';

    if (qrApi?.extractClientId) {
      const fromHash = hash.includes('client=') ? qrApi.extractClientId(hash) : '';
      if (fromHash) return fromHash;
      const fromQuery = new URLSearchParams(search).get('client');
      if (fromQuery) return qrApi.extractClientId(fromQuery);
    }

    const match = hash.match(/#?client=([^&\s]+)/i);
    if (match?.[1]) return decodeURIComponent(match[1]).trim();

    const qId = new URLSearchParams(search).get('client');
    return qId ? decodeURIComponent(qId).trim() : '';
  }

  function savePendingQrClient(clientId) {
    const clean = String(clientId || '').trim();
    if (!clean) return;
    const now = String(Date.now());
    try {
      sessionStorage.setItem(PENDING_QR_KEY, clean);
      sessionStorage.setItem(PENDING_QR_TS_KEY, now);
    } catch {}
    try {
      localStorage.setItem(PENDING_QR_KEY, clean);
      localStorage.setItem(PENDING_QR_TS_KEY, now);
    } catch {}
  }

  function readPendingQrClient() {
    let id = '';
    let ts = 0;
    try {
      id = (sessionStorage.getItem(PENDING_QR_KEY) || '').trim();
      ts = Number(sessionStorage.getItem(PENDING_QR_TS_KEY) || 0);
    } catch {}

    if (!id) {
      try {
        id = (localStorage.getItem(PENDING_QR_KEY) || '').trim();
        ts = Number(localStorage.getItem(PENDING_QR_TS_KEY) || 0);
      } catch {}
    }

    if (!id) return '';
    if (ts && Date.now() - ts > MAX_AGE_MS) {
      clearPendingQrClient();
      return '';
    }
    return id;
  }

  function clearPendingQrClient() {
    try {
      sessionStorage.removeItem(PENDING_QR_KEY);
      sessionStorage.removeItem(PENDING_QR_TS_KEY);
    } catch {}
    try {
      localStorage.removeItem(PENDING_QR_KEY);
      localStorage.removeItem(PENDING_QR_TS_KEY);
    } catch {}
  }

  function capturePendingQrClient() {
    const id = extractIdFromLocation();
    if (id) savePendingQrClient(id);
    return id;
  }

  function tryOpenAdminClient(clientId) {
    const adminApi = window.admin;
    if (!adminApi) return false;

    const candidates = [
      adminApi.openClient,
      adminApi.selectClient,
      adminApi.open,
      adminApi.inspectClient,
      adminApi.showClient
    ];

    for (const fn of candidates) {
      if (typeof fn === 'function') {
        fn.call(adminApi, clientId);
        return true;
      }
    }
    return false;
  }

  function consumePendingQrClient() {
    const clientId = readPendingQrClient() || capturePendingQrClient();
    if (!clientId) return false;

    const opened = tryOpenAdminClient(clientId);
    if (!opened) return false;

    clearPendingQrClient();
    if (location.hash.includes('client=') || location.search.includes('client=')) {
      const url = new URL(location.href);
      url.hash = '';
      url.searchParams.delete('client');
      history.replaceState(null, '', url.pathname + url.search);
    }
    return true;
  }

  capturePendingQrClient();
  window.addEventListener('hashchange', capturePendingQrClient);
  window.addEventListener('grace:admin-ready', consumePendingQrClient);

  let retries = 0;
  const timer = setInterval(() => {
    retries += 1;
    if (consumePendingQrClient() || retries >= 20) {
      clearInterval(timer);
    }
  }, 400);

  window.graceApp = {
    capturePendingQrClient,
    consumePendingQrClient,
    readPendingQrClient,
    clearPendingQrClient
  };

  document.addEventListener('DOMContentLoaded', () => {
    if (window.ui && typeof window.ui.start === 'function') {
      Promise.resolve(window.ui.start()).finally(() => {
        consumePendingQrClient();
      });
    }
  });
})();
