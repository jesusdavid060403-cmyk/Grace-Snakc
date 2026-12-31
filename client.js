(() => {
  const TABS = [
    'Inicio',
    'Menú y Delivery',
    'Mi tarjeta',
    'Mis puntos',
    'Mis niveles',
    'Recompensas',
    'Mi actividad',
    'Mi perfil'
  ];

  const TAB_ALIASES = {
    home: 'Inicio',
    inicio: 'Inicio',
    menu: 'Menú y Delivery',
    delivery: 'Menú y Delivery',
    'menú y delivery': 'Menú y Delivery',
    card: 'Mi tarjeta',
    tarjeta: 'Mi tarjeta',
    qr: 'Mi tarjeta',
    'mi tarjeta': 'Mi tarjeta',
    points: 'Mis puntos',
    puntos: 'Mis puntos',
    'mis puntos': 'Mis puntos',
    levels: 'Mis niveles',
    niveles: 'Mis niveles',
    'mis niveles': 'Mis niveles',
    rewards: 'Recompensas',
    recompensas: 'Recompensas',
    activity: 'Mi actividad',
    actividad: 'Mi actividad',
    moves: 'Mi actividad',
    'mi actividad': 'Mi actividad',
    profile: 'Mi perfil',
    perfil: 'Mi perfil',
    'mi perfil': 'Mi perfil'
  };

  const CARD_THEMES = {
    crema: { label: 'Crema', swatch: '#fbf8f3', bg: '#fbf8f3', border: '#2b1b12', text: '#2b1b12', sub: '#6c584c', glow: 'rgba(201,138,46,0.35)', laser: '#b87333', qrBg: '#ffffff' },
    cacao: { label: 'Cacao', swatch: '#241812', bg: '#241812', border: '#e6d5c3', text: '#fbf6ef', sub: '#d8c3ae', glow: 'rgba(230,213,195,0.35)', laser: '#f3c68f', qrBg: '#ffffff' },
    canela: { label: 'Canela', swatch: '#d9a077', bg: '#f6ede4', border: '#7c4d2b', text: '#3b2314', sub: '#7c4d2b', glow: 'rgba(217,160,119,0.4)', laser: '#c96a2e', qrBg: '#ffffff' },
    oliva: { label: 'Neutro', swatch: '#6b6b66', bg: '#f4f4f1', border: '#333333', text: '#1b1b1b', sub: '#5c5c5c', glow: 'rgba(120,120,120,0.32)', laser: '#38bdf8', qrBg: '#ffffff' },
    menta: { label: 'Menta', swatch: '#5f8d7b', bg: '#edf6f2', border: '#274e3f', text: '#1c3a2f', sub: '#466e5e', glow: 'rgba(52,211,153,0.35)', laser: '#10b981', qrBg: '#ffffff' },
    marino: { label: 'Marino', swatch: '#3d5a80', bg: '#eef3f8', border: '#223854', text: '#18283d', sub: '#476285', glow: 'rgba(56,189,248,0.38)', laser: '#0ea5e9', qrBg: '#ffffff' },
    frambuesa: { label: 'Frambuesa', swatch: '#a44a62', bg: '#faeff2', border: '#6e283b', text: '#4a1826', sub: '#7d374a', glow: 'rgba(244,114,182,0.35)', laser: '#e11d48', qrBg: '#ffffff' },
    ambar: { label: 'Ámbar', swatch: '#c98a2e', bg: '#fcf5e6', border: '#7d5214', text: '#4d320b', sub: '#875c1d', glow: 'rgba(251,191,36,0.4)', laser: '#f59e0b', qrBg: '#ffffff' }
  };

  const CARD_FRAMES = {
    solid: { label: 'Marco sólido', radius: 18 },
    soft: { label: 'Borde suave', radius: 24 },
    double: { label: 'Doble línea', radius: 14 }
  };

  const QR_PENDING_KEY = 'grace_pending_qr_client';
  const NOTIFIED_DELIVERIES_KEY = 'grace_notified_deliveries_v1';
  const DISMISSED_ALERTS_KEY = 'grace_dismissed_delivery_alerts_v1';

  let activeTab = 'Inicio';
  let homeData = null;
  let cart = {};
  let lastContainer = null;
  let showFullHistory = false;
  let pollTimer = null;

  let deliverySubmitting = false;
  let lastDeliveryKey = '';
  let lastDeliveryTime = 0;

  function normalizeHomeData(raw) {
    const d = raw && typeof raw === 'object' ? raw : {};
    return {
      ...d,
      balance: Number(d.balance || 0),
      levels: Array.isArray(d.levels) ? d.levels : [],
      badges: Array.isArray(d.badges) ? d.badges : [],
      menu: Array.isArray(d.menu) ? d.menu : [],
      rewards: Array.isArray(d.rewards) ? d.rewards : [],
      deliveries: Array.isArray(d.deliveries) ? d.deliveries : [],
      purchases: Array.isArray(d.purchases) ? d.purchases : [],
      redemptions: Array.isArray(d.redemptions) ? d.redemptions : [],
      moves: Array.isArray(d.moves) ? d.moves : [],
      inbox: Array.isArray(d.inbox) ? d.inbox : []
    };
  }

  function ensureTechCardStyles() {
    if (document.getElementById('grace-qr-tech-styles')) return;
    const style = document.createElement('style');
    style.id = 'grace-qr-tech-styles';
    style.textContent = `
      .grace-alert-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 16px;
        border-radius: 16px;
        margin-bottom: 12px;
        background: linear-gradient(135deg, #2b1b12, #7a3e16);
        color: #fff8ee;
        box-shadow: 0 12px 26px rgba(43, 27, 18, 0.25);
        border: 1px solid rgba(255, 224, 178, 0.35);
        animation: graceAlertPulse 1.8s ease-in-out 2;
      }
      .grace-alert-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        align-items: center;
      }
      .grace-accept-btn {
        padding: 8px 14px;
        border-radius: 10px;
        border: none;
        background: #fff8ee;
        color: #2b1b12;
        font-weight: 800;
        font-size: 13px;
        cursor: pointer;
      }
      @keyframes graceAlertPulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.012); }
      }
      .grace-tabs-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 2px 12px;
        margin-bottom: 10px;
      }
      .grace-tabs {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
        flex: 1 1 auto;
        min-width: 0;
      }
      .grace-tabs::-webkit-scrollbar { display: none; }
      .grace-tabs button {
        flex: 0 0 auto;
        border-radius: 999px;
        padding: 8px 14px;
        font-size: 13px;
        font-weight: 600;
        touch-action: manipulation;
      }
      .grace-logout-btn {
        flex: 0 0 auto;
        border-radius: 999px;
        padding: 8px 14px;
        font-size: 13px;
        font-weight: 700;
        border: 1.5px solid #2b1b12;
        background: #fff;
        color: #2b1b12;
        cursor: pointer;
      }
      .grace-qr-grid {
        display: grid;
        gap: 22px;
        grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
        align-items: center;
      }
      .grace-qr-controls { display: grid; gap: 16px; min-width: 0; }
      .grace-qr-pills { display: flex; gap: 8px; flex-wrap: wrap; }
      .grace-swatch-btn {
        display: inline-flex; align-items: center; gap: 8px;
        padding: 8px 13px; border-radius: 999px;
        border: 1.5px solid #dfd4c7; background: #fff; color: #2b1b12;
        font-size: 13px; font-weight: 600; cursor: pointer;
      }
      .grace-swatch-btn.is-active { border-color: #2b1b12; background: #2b1b12; color: #fbf8f3; }
      .grace-frame-btn {
        padding: 9px 14px; border-radius: 12px;
        border: 1.5px solid #d8cbbd; background: #fbf8f3; color: #3b2314;
        font-size: 13px; font-weight: 600; cursor: pointer;
      }
      .grace-frame-btn.is-active { background: linear-gradient(135deg, #3b2314, #6c4328); color: #fff; }
      .grace-qr-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 2px; }
      .grace-btn-primary {
        padding: 11px 18px; border-radius: 14px; border: none;
        background: linear-gradient(135deg, #2b1b12, #6f4226); color: #fff;
        font-weight: 700; font-size: 14px; cursor: pointer;
      }
      .grace-btn-secondary {
        padding: 11px 18px; border-radius: 14px;
        border: 1.5px solid #2b1b12; background: #fff; color: #2b1b12;
        font-weight: 700; font-size: 14px; cursor: pointer;
      }
      .grace-qr-stage {
        perspective: 950px; display: flex; justify-content: center; align-items: center;
        padding: 6px 0; width: 100%; touch-action: none;
      }
      .grace-qr-holo {
        position: relative; overflow: hidden; transform-style: preserve-3d;
        transition: transform 220ms cubic-bezier(.2,.8,.2,1);
        width: 100%; max-width: 320px; box-sizing: border-box;
      }
      .grace-qr-holo::before {
        content: "";
        position: absolute;
        inset: -40%;
        background: radial-gradient(circle at var(--gx, 50%) var(--gy, 20%), var(--g-glow, rgba(255,255,255,0.35)), transparent 52%);
        pointer-events: none;
        opacity: 0.85;
      }
      .grace-qr-holo::after {
        content: "";
        position: absolute;
        top: 0;
        left: -130%;
        width: 75%;
        height: 100%;
        background: linear-gradient(115deg, transparent 20%, rgba(255,255,255,0.32) 50%, transparent 80%);
        animation: graceSheen 4.8s ease-in-out infinite;
        pointer-events: none;
      }
      .grace-qr-framebox {
        position: relative; overflow: hidden; border-radius: 12px;
        padding: 10px; border: 1px solid #eadfd3; max-width: 100%; box-sizing: border-box;
      }
      .grace-qr-img {
        display: block; width: clamp(168px, 56vw, 214px); height: auto; aspect-ratio: 1 / 1; border-radius: 8px;
      }
      .grace-qr-laser {
        position: absolute; left: 6%; right: 6%; height: 2px; border-radius: 999px;
        background: linear-gradient(90deg, transparent, var(--g-laser, #0ea5e9), transparent);
        box-shadow: 0 0 10px var(--g-laser, #0ea5e9);
        animation: graceLaser 2.9s ease-in-out infinite;
        pointer-events: none; opacity: 0.85;
      }
      @keyframes graceSheen {
        0%, 72% { left: -130%; }
        100% { left: 160%; }
      }
      @keyframes graceLaser {
        0% { top: 10%; opacity: 0.25; }
        50% { top: 88%; opacity: 0.95; }
        100% { top: 10%; opacity: 0.25; }
      }
      @media (max-width: 720px) {
        .grace-qr-grid { grid-template-columns: minmax(0, 1fr); gap: 18px; }
      }
    `;
    document.head.appendChild(style);
  }

  function notify(msg) {
    if (typeof window.toast === 'function') window.toast(msg);
    else console.log('[GRACE]', msg);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtMoney(cents) {
    return `$${(Number(cents || 0) / 100).toFixed(2)}`;
  }

  function shortClientId(id) {
    const clean = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '').trim();
    if (!clean) return 'SIN-ID';
    return clean.length > 8 ? clean.slice(0, 8).toUpperCase() : clean.toUpperCase();
  }

  function getQrApi() {
    return window.graceQr || window.qr || null;
  }

  function captureHashClientIfPresent() {
    const qrApi = getQrApi();
    const raw = location.hash || '';
    if (!raw.includes('client=')) return;
    const id = qrApi ? qrApi.extractClientId(raw) : raw.replace(/^#?client=/i, '').trim();
    if (id) {
      try {
        sessionStorage.setItem(QR_PENDING_KEY, id);
        localStorage.setItem(QR_PENDING_KEY, id);
      } catch {}
    }
  }

  function cleanupClientChrome(keepHost = null) {
    document.querySelectorAll('.grace-tabs-bar').forEach(bar => {
      if (!keepHost || bar.parentElement !== keepHost) bar.remove();
    });
    document.querySelectorAll('#client-panel-root').forEach(panel => {
      if (!keepHost || panel.parentElement !== keepHost) panel.remove();
    });
  }

  function isLoginVisible(host) {
    if (!host) return false;
    const pwd = host.querySelector('input[type="password"]');
    if (!pwd) return false;
    const rect = pwd.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function hasShellNav(host) {
    const app = document.querySelector('#app');
    if (!app || !app.querySelector(':scope > nav')) return false;
    return host === app || app.contains(host);
  }

  function readStorageSet(key) {
    try {
      const arr = JSON.parse(localStorage.getItem(key) || '[]');
      return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch {
      return new Set();
    }
  }

  function writeStorageSet(key, set) {
    try {
      localStorage.setItem(key, JSON.stringify([...set].slice(-150)));
    } catch {}
  }

  function deliveryKey(d) {
    return String(d?.id || `${d?.date || ''}-${d?.time || ''}-${d?.totalCents || 0}`);
  }

  function markNotified(id) {
    const set = readStorageSet(NOTIFIED_DELIVERIES_KEY);
    set.add(String(id));
    writeStorageSet(NOTIFIED_DELIVERIES_KEY, set);
  }

  function dismissAlerts(ids) {
    const set = readStorageSet(DISMISSED_ALERTS_KEY);
    ids.forEach(id => set.add(String(id)));
    writeStorageSet(DISMISSED_ALERTS_KEY, set);
  }

  function playAlertTone() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.setValueAtTime(980, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch {}
  }

  async function triggerBrowserNotification(title, body) {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch {}
    }
    if (Notification.permission !== 'granted') return;

    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg?.showNotification) {
        await reg.showNotification(title, {
          body,
          vibrate: [180, 80, 180],
          tag: 'grace-delivery-on-way',
          renotify: true
        });
        return;
      }
    } catch {}

    try {
      new Notification(title, { body, tag: 'grace-delivery-on-way' });
    } catch {}
  }

  function getOnTheWayDeliveries(data) {
    const deliveries = Array.isArray(data?.deliveries) ? data.deliveries : [];
    return deliveries.filter(d => {
      const st = String(d?.status || '').toLowerCase();
      return st === 'sent' || st === 'on_the_way' || st === 'en_camino';
    });
  }

  function getPendingOnWayAlerts(data) {
    const dismissed = readStorageSet(DISMISSED_ALERTS_KEY);
    return getOnTheWayDeliveries(data).filter(d => !dismissed.has(deliveryKey(d)));
  }

  function checkDeliveryNotifications(data) {
    const pendingAlerts = getPendingOnWayAlerts(data);
    if (!pendingAlerts.length) return;
    const seen = readStorageSet(NOTIFIED_DELIVERIES_KEY);
    const fresh = pendingAlerts.filter(d => !seen.has(deliveryKey(d)));
    if (!fresh.length) return;

    fresh.forEach(d => markNotified(deliveryKey(d)));
    const msg = '¡Tu delivery ya está en camino!';
    notify(msg);
    playAlertTone();
    triggerBrowserNotification('GRACE Snacks', `${msg} Revisa tu bandeja de entrada.`);
  }

  async function handleLogout() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    homeData = null;
    cart = {};
    cleanupClientChrome(null);
    if (typeof window.api === 'function') {
      try { await window.api('logout'); } catch {}
    }
    location.hash = '';
    location.reload();
  }

  function resolveTab(tabOrKey) {
    if (!tabOrKey) return activeTab;
    if (TABS.includes(tabOrKey)) return tabOrKey;
    const normalized = String(tabOrKey).trim().toLowerCase();
    return TAB_ALIASES[normalized] || activeTab;
  }

  function getLevelInfo(points, levels = []) {
    const pts = Number(points || 0);
    const sorted = [...levels].sort((a, b) => Number(a.min || 0) - Number(b.min || 0));
    let current = sorted[0] || { name: 'Semilla', min: 0, perk: 'Acumula puntos en cada compra' };
    let next = null;
    for (let i = 0; i < sorted.length; i++) {
      if (pts >= Number(sorted[i].min || 0)) {
        current = sorted[i];
        next = sorted[i + 1] || null;
      }
    }
    return { current, next };
  }

  function getCardPrefs(data) {
    const prefs = data?.cardPrefs || {};
    const theme = CARD_THEMES[prefs.theme] ? prefs.theme : 'crema';
    const frame = CARD_FRAMES[prefs.frame] ? prefs.frame : 'solid';
    return { theme, frame };
  }

  function getHostContainer(container) {
    return container || lastContainer || document.querySelector('#view') || document.querySelector('main') || document.body;
  }

  function getPanelRoot(container) {
    const host = getHostContainer(container);
    if (!host) return null;
    lastContainer = host;
    cleanupClientChrome(host);

    const shellManaged = hasShellNav(host);
    const existingBar = host.querySelector(':scope > .grace-tabs-bar');
    if (shellManaged) {
      if (existingBar) existingBar.remove();
    } else if (!existingBar) {
      const tabsBar = renderTabs(host);
      host.insertBefore(tabsBar, host.firstChild);
    }

    let panel = host.querySelector(':scope > #client-panel-root');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'client-panel-root';
      host.appendChild(panel);
    }
    return panel;
  }

  function renderTabs(container) {
    ensureTechCardStyles();
    const bar = document.createElement('div');
    bar.className = 'grace-tabs-bar';

    const nav = document.createElement('div');
    nav.className = 'grace-tabs';
    TABS.forEach(tab => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = tab;
      btn.className = tab === activeTab ? '' : 's';
      btn.onclick = () => {
        activeTab = tab;
        renderClientView(container);
      };
      nav.appendChild(btn);
    });

    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.className = 'grace-logout-btn';
    logoutBtn.textContent = 'Salir';
    logoutBtn.onclick = handleLogout;

    bar.appendChild(nav);
    bar.appendChild(logoutBtn);
    return bar;
  }

  function syncTabsActiveState(host) {
    const nav = host.querySelector(':scope > .grace-tabs-bar .grace-tabs');
    if (!nav) return;
    nav.querySelectorAll('button').forEach(btn => {
      btn.className = btn.textContent === activeTab ? '' : 's';
    });
  }

  function formatDateTime(d) {
    const date = String(d?.date || '').trim();
    const time = String(d?.time || d?.hour || '').trim();
    if (date && time) return `${date} · ${time}`;
    return date || time || 'Hoy';
  }

  function formatDeliveryItems(d) {
    const items = Array.isArray(d?.items) ? d.items : [];
    if (!items.length) return d?.reason || d?.name || 'Pedido';
    return items.map(i => {
      const qty = Number(i.qty || 1);
      const name = i.name || 'Producto';
      const unitPrice = i.priceCents != null ? ` (${fmtMoney(i.priceCents)} c/u)` : '';
      return `${qty}x ${name}${unitPrice}`;
    }).join(', ');
  }

  function buildDetailedHistory(data) {
    const deliveries = Array.isArray(data?.deliveries) ? data.deliveries : [];
    return deliveries.map(d => ({
      when: formatDateTime(d),
      detail: formatDeliveryItems(d),
      price: fmtMoney(d.totalCents),
      status: String(d.status || '').toLowerCase() === 'sent' ? 'En camino' : 'Pendiente'
    }));
  }

  function renderInboxCard(data) {
    const allItems = buildDetailedHistory(data);
    const visible = showFullHistory ? allItems : allItems.slice(0, 5);

    const rows = visible.length
      ? visible.map(it => `
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:10px 0;border-bottom:1px solid #eee">
            <div style="min-width:0">
              <div style="color:#7a6a5e;font-size:12px">${esc(it.when)}</div>
              <div style="color:#2b1b12;font-size:14px;margin-top:2px">${esc(it.detail)}</div>
            </div>
            <div style="text-align:right;white-space:nowrap;font-size:13px">
              <div style="color:#2b1b12;font-weight:700">${esc(it.price)}</div>
              <div style="color:#7a6a5e;font-size:12px;margin-top:2px">${esc(it.status)}</div>
            </div>
          </div>
        `).join('')
      : '<p style="color:#7a6a5e">Sin pedidos registrados todavía.</p>';

    const toggleBtn = allItems.length > 5
      ? `<button type="button" class="grace-frame-btn" id="toggle-full-history" style="margin-top:10px">${showFullHistory ? 'Ver solo últimos 5' : `Ver historial completo (${allItems.length})`}</button>`
      : '';

    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <h3 style="margin:0">Bandeja de entrada</h3>
          <small style="color:#7a6a5e">${showFullHistory ? `Historial completo (${allItems.length})` : 'Últimos 5'}</small>
        </div>
        ${rows}
        ${toggleBtn}
      </div>
    `;
  }

  function renderOnWayBanner(data) {
    const pendingAlerts = getPendingOnWayAlerts(data);
    if (!pendingAlerts.length) return '';
    const pushBtn = ('Notification' in window && Notification.permission !== 'granted')
      ? `<button type="button" class="grace-frame-btn" id="enable-push-btn">Activar aviso fuera de la app</button>`
      : '';
    return `
      <div class="grace-alert-banner" id="delivery-on-way-banner">
        <div>
          <div style="font-weight:800;font-size:15px">🛵 ¡Tu delivery ya está en camino!</div>
          <small style="opacity:0.92">${pendingAlerts.length} pedido(s) marcado(s) como enviado(s).</small>
        </div>
        <div class="grace-alert-actions">
          ${pushBtn}
          <button type="button" class="grace-accept-btn" id="accept-delivery-alert">Aceptar</button>
        </div>
      </div>
    `;
  }

  function renderInicio(data) {
    const { current, next } = getLevelInfo(data.balance, data.levels);
    const missing = next ? Math.max(0, Number(next.min) - Number(data.balance || 0)) : 0;

    return `
      ${renderOnWayBanner(data)}
      <div class="card">
        <h2 style="margin:0">Hola, ${esc(data.name || 'Cliente')}</h2>
        <p style="margin:6px 0">${Number(data.balance || 0)} pts · Nivel ${esc(current.name)}</p>
        <p style="margin:0"><small>${next ? `Te faltan ${missing} pts para subir a ${esc(next.name)}.` : '¡Has alcanzado el nivel máximo!'}</small></p>
      </div>
      ${renderInboxCard(data)}
      <div class="card">
        <h3>Accesos rápidos</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button type="button" class="grace-btn-primary" data-go-tab="Mi tarjeta">Ver mi QR</button>
          <button type="button" class="grace-btn-secondary" data-go-tab="Menú y Delivery">Pedir Delivery</button>
          <button type="button" class="grace-btn-secondary" data-go-tab="Recompensas">Ver premios</button>
        </div>
      </div>
    `;
  }

  function renderMenuAndDelivery(data) {
    const menu = Array.isArray(data.menu) ? data.menu : [];
    const totalCents = menu.reduce((sum, item) => sum + (cart[item.id] || 0) * Number(item.priceCents || 0), 0);

    const rows = menu.map(item => {
      const qty = cart[item.id] || 0;
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #eee">
          <div>
            <span>${esc(item.name)}</span><br>
            <small>${esc(item.desc || '')} · ${fmtMoney(item.priceCents)}</small>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <button type="button" class="grace-frame-btn" data-qty-minus="${esc(item.id)}">-</button>
            <span>${qty}</span>
            <button type="button" class="grace-frame-btn" data-qty-plus="${esc(item.id)}">+</button>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="card">
        <h3>Menú ${esc(data.businessName || 'GRACE Snacks')}</h3>
        ${rows || '<p>Sin productos disponibles.</p>'}
        <div style="margin-top:12px;font-weight:600">Total estimado: ${fmtMoney(totalCents)}</div>
      </div>
      <div class="card">
        <h3>Solicitar delivery</h3>
        <form id="delivery-form" style="display:grid;gap:10px">
          <label>Nombre y apellido<input name="fullName" value="${esc(data.name || '')}" required></label>
          <label>Dirección o referencia<input name="address" placeholder="Ej. Urbanización, calle, casa" required></label>
          <label>Nota adicional (opcional)<input name="note" placeholder="Ej. Sin chispas, llamar al llegar"></label>
          <button type="submit" class="grace-btn-primary">Enviar pedido por WhatsApp</button>
        </form>
      </div>
    `;
  }

  function renderMiTarjeta(data) {
    ensureTechCardStyles();
    const qrApi = getQrApi();
    if (!qrApi) return `<div class="card"><h3>Mi tarjeta QR</h3><p>No se pudo cargar el módulo QR.</p></div>`;

    const prefs = getCardPrefs(data);
    const palette = CARD_THEMES[prefs.theme];
    const frameCfg = CARD_FRAMES[prefs.frame];
    const shortId = shortClientId(data.id);
    const safeName = esc(data.name || 'Cliente');
    const safeBiz = esc(data.businessName || 'GRACE Snacks');
    const imgUrl = esc(qrApi.buildClientQrImageUrl(data.id, 240));

    const swatches = Object.entries(CARD_THEMES).map(([key, t]) => `
      <button type="button" class="grace-swatch-btn ${key === prefs.theme ? 'is-active' : ''}" data-qr-theme="${esc(key)}">
        <span style="width:13px;height:13px;border-radius:50%;background:${t.swatch};border:1.5px solid rgba(255,255,255,0.85);box-shadow:0 0 0 1px rgba(0,0,0,0.22)"></span>
        ${esc(t.label)}
      </button>
    `).join('');

    const frameButtons = Object.entries(CARD_FRAMES).map(([key, f]) => `
      <button type="button" class="grace-frame-btn ${key === prefs.frame ? 'is-active' : ''}" data-qr-frame="${esc(key)}">
        ${esc(f.label)}
      </button>
    `).join('');

    const borderStyle = prefs.frame === 'double' ? `3px double ${palette.border}` : `2px solid ${palette.border}`;

    return `
      <div class="card">
        <div class="grace-qr-grid">
          <div class="grace-qr-controls">
            <div>
              <h3 style="margin:0 0 4px">Personalizar tarjeta QR</h3>
              <p style="margin:0;color:#7a6a5e;font-size:13px">Elige el color y marco que saldrán en tu PNG descargable.</p>
            </div>
            <div>
              <div style="font-size:13px;color:#6c584c;margin-bottom:8px;font-weight:600">Colores</div>
              <div class="grace-qr-pills">${swatches}</div>
            </div>
            <div>
              <div style="font-size:13px;color:#6c584c;margin-bottom:8px;font-weight:600">Marco</div>
              <div class="grace-qr-pills">${frameButtons}</div>
            </div>
            <div class="grace-qr-actions">
              <button type="button" class="grace-btn-primary" id="qr-save-custom">Guardar estilo</button>
              <button type="button" class="grace-btn-secondary" id="qr-download-custom">Descargar QR (PNG)</button>
            </div>
          </div>
          <div class="grace-qr-stage">
            <div class="grace-qr-holo" data-qr-tilt style="--g-glow:${palette.glow};--g-laser:${palette.laser};display:flex;flex-direction:column;align-items:center;gap:10px;padding:24px;border-radius:${frameCfg.radius}px;background:${palette.bg};border:${borderStyle};text-align:center;color:${palette.text};box-shadow:0 16px 34px ${palette.glow}">
              <div style="position:relative;z-index:1;font-weight:700;font-size:18px">${safeBiz}</div>
              <div style="position:relative;z-index:1;font-size:14px;font-weight:600">${safeName}</div>
              <small style="position:relative;z-index:1;color:${palette.sub};letter-spacing:0.8px">ID: ${esc(shortId)}</small>
              <div class="grace-qr-framebox" style="position:relative;z-index:1;background:${palette.qrBg}">
                <img class="grace-qr-img" src="${imgUrl}" alt="QR de ${safeName}">
                <div class="grace-qr-laser"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderMisPuntos(data) {
    const { current, next } = getLevelInfo(data.balance, data.levels);
    return `
      <div class="card">
        <h3>Tus puntos</h3>
        <div style="font-size:32px;font-weight:700;margin:6px 0">${Number(data.balance || 0)} pts</div>
        <p>Nivel actual: <span>${esc(current.name)}</span></p>
        <p><small>${esc(current.perk || '')}</small></p>
        ${next ? `<p><small>Próximo nivel: ${esc(next.name)} (${next.min} pts)</small></p>` : '<p><small>Nivel máximo</small></p>'}
      </div>
    `;
  }

  function renderMisNiveles(data) {
    const levels = Array.isArray(data.levels) ? data.levels : [];
    const pts = Number(data.balance || 0);
    return `
      <div class="card">
        <h3>Niveles y beneficios</h3>
        ${levels.map(l => `
          <div style="padding:10px 0;border-bottom:1px solid #eee">
            <span>${esc(l.name)}</span> · <small>${Number(l.min || 0)} pts ${pts >= Number(l.min || 0) ? '✔' : ''}</small>
            <div><small>${esc(l.perk || '')}</small></div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderRecompensas(data) {
    const rewards = (Array.isArray(data.rewards) ? data.rewards : []).filter(r => Boolean(r.active));
    if (!rewards.length) return `<div class="card"><h3>Premios y canjes</h3><p>Sin premios disponibles por ahora.</p></div>`;
    return rewards.map(r => {
      const canAfford = Number(data.balance || 0) >= Number(r.cost || 0);
      const hasStock = Number(r.stock || 0) > 0;
      const enabled = canAfford && hasStock;
      return `
        <div class="card">
          <h3>${esc(r.name)}</h3>
          <p>${esc(r.info || '')}</p>
          <p><small>${Number(r.cost || 0)} pts · quedan ${Number(r.stock || 0)}</small></p>
          <button type="button" class="grace-btn-primary" data-redeem-id="${esc(r.id)}" ${enabled ? '' : 'disabled'}>
            ${!hasStock ? 'Sin stock' : (!canAfford ? 'Puntos insuficientes' : 'Canjear')}
          </button>
        </div>
      `;
    }).join('');
  }

  function renderMiActividad(data) {
    const purchases = Array.isArray(data.purchases) ? data.purchases : [];
    const redemptions = Array.isArray(data.redemptions) ? data.redemptions : [];
    const moves = Array.isArray(data.moves) ? data.moves : [];
    return `
      <div class="card">
        <h3>Compras</h3>
        ${purchases.length
          ? purchases.map(p => `<div style="padding:6px 0;border-bottom:1px solid #eee">${esc(p.date)} · ${fmtMoney(p.cents)} · +${Number(p.points || 0)} pts</div>`).join('')
          : '<p>Sin registros.</p>'}
      </div>
      <div class="card">
        <h3>Canjes</h3>
        ${redemptions.length
          ? redemptions.map(r => `<div style="padding:6px 0;border-bottom:1px solid #eee">${esc(r.date)} · ${esc(r.name)} · -${Number(r.cost || 0)} pts</div>`).join('')
          : '<p>Sin registros.</p>'}
      </div>
      <div class="card">
        <h3>Movimientos</h3>
        ${moves.length
          ? moves.map(m => `<div style="padding:6px 0;border-bottom:1px solid #eee">${esc(m.date)} · ${esc(m.reason)} · ${Number(m.points || 0) >= 0 ? '+' : ''}${Number(m.points || 0)} pts</div>`).join('')
          : '<p>Sin registros.</p>'}
      </div>
    `;
  }

  function renderMiPerfil(data) {
    return `
      <div class="card">
        <h3>Mi perfil</h3>
        <form id="profile-form" style="display:grid;gap:10px">
          <label>Nombre y apellido<input name="name" value="${esc(data.name || '')}" required minlength="2"></label>
          <label>Teléfono<input value="${esc(data.phone || '')}" disabled></label>
          <button type="submit" class="grace-btn-primary">Guardar cambios</button>
        </form>
      </div>
    `;
  }

  function bindCardTilt(container) {
    const card = container.querySelector('[data-qr-tilt]');
    if (!card) return;
    const reset = () => {
      card.style.transform = 'rotateX(0deg) rotateY(0deg)';
      card.style.setProperty('--gx', '50%');
      card.style.setProperty('--gy', '20%');
    };
    const applyPointer = e => {
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const rx = (0.5 - py) * 16;
      const ry = (px - 0.5) * 18;
      card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      card.style.setProperty('--gx', `${(px * 100).toFixed(0)}%`);
      card.style.setProperty('--gy', `${(py * 100).toFixed(0)}%`);
    };
    card.onpointerdown = e => {
      if (e.pointerType === 'touch' && card.setPointerCapture) {
        try { card.setPointerCapture(e.pointerId); } catch {}
      }
      applyPointer(e);
    };
    card.onpointermove = applyPointer;
    card.onpointerup = reset;
    card.onpointerleave = reset;
    card.onpointercancel = reset;
  }

  function bindEvents(container, data) {
    bindCardTilt(container);

    const acceptBtn = container.querySelector('#accept-delivery-alert');
    if (acceptBtn) {
      acceptBtn.onclick = () => {
        const ids = getPendingOnWayAlerts(data).map(deliveryKey);
        dismissAlerts(ids);
        renderClientView(container);
      };
    }

    const pushBtn = container.querySelector('#enable-push-btn');
    if (pushBtn) {
      pushBtn.onclick = async () => {
        if (!('Notification' in window)) return;
        const perm = await Notification.requestPermission();
        notify(perm === 'granted' ? 'Avisos activados.' : 'Permiso no concedido.');
        renderClientView(container);
      };
    }

    const toggleHistoryBtn = container.querySelector('#toggle-full-history');
    if (toggleHistoryBtn) {
      toggleHistoryBtn.onclick = () => {
        showFullHistory = !showFullHistory;
        renderClientView(container);
      };
    }

    container.querySelectorAll('[data-go-tab]').forEach(btn => {
      btn.onclick = () => {
        const targetTab = btn.dataset.goTab;
        const shellNavBtn = Array.from(document.querySelectorAll('#app > nav button'))
          .find(b => b.textContent?.trim().startsWith(targetTab));
        if (shellNavBtn) { shellNavBtn.click(); return; }
        activeTab = targetTab;
        renderClientView(container);
      };
    });

    const prefs = getCardPrefs(data);
    container.querySelectorAll('[data-qr-theme]').forEach(btn => {
      btn.onclick = () => {
        const theme = btn.dataset.qrTheme;
        if (!CARD_THEMES[theme]) return;
        homeData = normalizeHomeData({ ...(homeData || {}), cardPrefs: { ...prefs, theme } });
        renderClientView(container);
      };
    });

    container.querySelectorAll('[data-qr-frame]').forEach(btn => {
      btn.onclick = () => {
        const frame = btn.dataset.qrFrame;
        if (!CARD_FRAMES[frame]) return;
        homeData = normalizeHomeData({ ...(homeData || {}), cardPrefs: { ...prefs, frame } });
        renderClientView(container);
      };
    });

    const saveBtn = container.querySelector('#qr-save-custom');
    if (saveBtn) {
      saveBtn.onclick = async () => {
        try {
          const res = await api('cardPrefs', getCardPrefs(homeData));
          if (res?.cardPrefs) homeData.cardPrefs = res.cardPrefs;
          notify('Estilo de tarjeta guardado.');
        } catch {
          notify('Estilo aplicado localmente.');
        }
      };
    }

    const downloadBtn = container.querySelector('#qr-download-custom');
    if (downloadBtn) {
      downloadBtn.onclick = async () => {
        const qrApi = getQrApi();
        if (!qrApi || !homeData?.id) return;
        await qrApi.downloadClientQrPng({
          clientId: homeData.id,
          clientName: homeData.name || 'Cliente',
          businessName: homeData.businessName || 'GRACE Snacks',
          onToast: notify
        });
      };
    }

    container.querySelectorAll('[data-qty-plus]').forEach(btn => {
      btn.onclick = () => { cart[btn.dataset.qtyPlus] = (cart[btn.dataset.qtyPlus] || 0) + 1; renderClientView(container); };
    });
    container.querySelectorAll('[data-qty-minus]').forEach(btn => {
      btn.onclick = () => { cart[btn.dataset.qtyMinus] = Math.max(0, (cart[btn.dataset.qtyMinus] || 0) - 1); renderClientView(container); };
    });

    const deliveryForm = container.querySelector('#delivery-form');
    if (deliveryForm) {
      deliveryForm.onsubmit = async e => {
        e.preventDefault();
        if (deliverySubmitting) return;
        const menu = Array.isArray(data.menu) ? data.menu : [];
        const items = menu.filter(m => (cart[m.id] || 0) > 0).map(m => ({ id: m.id, name: m.name, qty: cart[m.id], priceCents: m.priceCents }));
        if (!items.length) { notify('Agrega al menos un producto del menú.'); return; }

        const fd = new FormData(deliveryForm);
        const fullName = String(fd.get('fullName') || '').trim();
        const address = String(fd.get('address') || '').trim();
        const note = String(fd.get('note') || '').trim();
        const fingerprint = JSON.stringify({ clientId: data.id, fullName, address, note, items });
        const now = Date.now();
        if (fingerprint === lastDeliveryKey && now - lastDeliveryTime < 5000) return;

        const submitBtn = deliveryForm.querySelector('button[type="submit"]');
        deliverySubmitting = true;
        if (submitBtn) submitBtn.disabled = true;
        try {
          const requestId = window.crypto?.randomUUID ? window.crypto.randomUUID() : `dlv_${now}`;
          const res = await api('delivery', { fullName, address, note, items, requestId });
          lastDeliveryKey = fingerprint;
          lastDeliveryTime = Date.now();
          cart = {};
          notify('Pedido registrado.');
          if (res?.waUrl) window.open(res.waUrl, '_blank', 'noopener,noreferrer');
          await loadAndRenderClient(container);
        } catch (err) {
          notify(err.message || 'No se pudo enviar el pedido.');
        } finally {
          deliverySubmitting = false;
          if (submitBtn) submitBtn.disabled = false;
        }
      };
    }

    container.querySelectorAll('[data-redeem-id]').forEach(btn => {
      btn.onclick = async () => {
        try {
          await api('redeem', { rewardId: btn.dataset.redeemId });
          notify('¡Canje realizado con éxito!');
          await loadAndRenderClient(container);
        } catch (err) {
          notify(err.message || 'No se pudo completar el canje.');
        }
      };
    });

    const profileForm = container.querySelector('#profile-form');
    if (profileForm) {
      profileForm.onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(profileForm);
        try {
          await api('profile', { name: String(fd.get('name') || '').trim() });
          notify('Perfil actualizado.');
          await loadAndRenderClient(container);
        } catch (err) {
          notify(err.message || 'No se pudo actualizar el perfil.');
        }
      };
    }
  }

  function renderClientView(container) {
    const host = getHostContainer(container);
    if (!host) return;
    if (isLoginVisible(host)) { cleanupClientChrome(null); return; }
    const panel = getPanelRoot(host);
    if (!panel) return;
    syncTabsActiveState(host);

    if (!homeData) { panel.innerHTML = '<div class="card"><p>Cargando panel...</p></div>'; return; }
    const safeData = normalizeHomeData(homeData);

    const map = {
      'Inicio': renderInicio,
      'Menú y Delivery': renderMenuAndDelivery,
      'Mi tarjeta': renderMiTarjeta,
      'Mis puntos': renderMisPuntos,
      'Mis niveles': renderMisNiveles,
      'Recompensas': renderRecompensas,
      'Mi actividad': renderMiActividad,
      'Mi perfil': renderMiPerfil
    };
    panel.innerHTML = (map[activeTab] || renderInicio)(safeData);
    bindEvents(host, safeData);
  }

  function ensurePolling(host) {
    if (pollTimer) return;
    pollTimer = setInterval(async () => {
      if (document.hidden || isLoginVisible(host)) return;
      try {
        const raw = await api('home');
        homeData = normalizeHomeData(raw);
        checkDeliveryNotifications(homeData);
        if (activeTab === 'Inicio' || activeTab === 'Mi actividad') renderClientView(host);
      } catch {}
    }, 25000);
  }

  async function loadAndRenderClient(container) {
    const host = getHostContainer(container);
    if (!host || isLoginVisible(host)) { cleanupClientChrome(null); return null; }
    const panel = getPanelRoot(host);
    if (panel && !homeData) panel.innerHTML = '<div class="card"><p>Cargando panel...</p></div>';
    try {
      captureHashClientIfPresent();
      const raw = await api('home');
      homeData = normalizeHomeData(raw);
      checkDeliveryNotifications(homeData);
      renderClientView(host);
      ensurePolling(host);
      return homeData;
    } catch (err) {
      homeData = null;
      cleanupClientChrome(null);
      notify(err.message || 'Error cargando el panel del cliente.');
      return null;
    }
  }

  async function renderTabInto(tabName, root, payload) {
    activeTab = resolveTab(tabName);
    const host = getHostContainer(root && root.nodeType === 1 ? root : lastContainer);
    if (isLoginVisible(host)) { cleanupClientChrome(null); return; }
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      homeData = normalizeHomeData({ ...(homeData || {}), ...payload });
    }
    if (!homeData) { await loadAndRenderClient(host); return; }
    renderClientView(host);
  }

  function view(tabOrRoot, maybeData) {
    if (tabOrRoot && tabOrRoot.nodeType === 1) return renderTabInto(activeTab, tabOrRoot, maybeData);
    return renderTabInto(tabOrRoot, lastContainer, maybeData);
  }

  window.client = {
    tabs: TABS,
    view,
    render: loadAndRenderClient,
    clearCart: () => { cart = {}; },
    logout: handleLogout
  };
  window.renderClient = loadAndRenderClient;
})();
