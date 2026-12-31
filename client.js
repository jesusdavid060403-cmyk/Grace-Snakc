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

  let activeTab = 'Inicio';
  let homeData = null;
  let cart = {};
  let lastContainer = null;
  let gyroEnabled = false;
  let gyroHandler = null;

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
      moves: Array.isArray(d.moves) ? d.moves : []
    };
  }

  function ensureTechCardStyles() {
    if (document.getElementById('grace-qr-tech-styles')) return;
    const style = document.createElement('style');
    style.id = 'grace-qr-tech-styles';
    style.textContent = `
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
        transition: transform 160ms ease, box-shadow 180ms ease, background 180ms ease;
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
        touch-action: manipulation;
        transition: background 160ms ease, transform 160ms ease;
      }
      .grace-logout-btn:hover {
        background: #f5eee6;
        transform: translateY(-1px);
      }
      .grace-qr-grid {
        display: grid;
        gap: 22px;
        grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
        align-items: center;
      }
      .grace-qr-controls {
        display: grid;
        gap: 16px;
        min-width: 0;
      }
      .grace-qr-pills {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .grace-swatch-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 8px 13px;
        border-radius: 999px;
        border: 1.5px solid #dfd4c7;
        background: #fff;
        color: #2b1b12;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 160ms ease, box-shadow 180ms ease, border-color 180ms ease, background 180ms ease;
      }
      .grace-swatch-btn:hover {
        transform: translateY(-1px);
        box-shadow: 0 6px 14px rgba(43, 27, 18, 0.08);
      }
      .grace-swatch-btn.is-active {
        border-color: #2b1b12;
        background: #2b1b12;
        color: #fbf8f3;
        box-shadow: 0 8px 18px rgba(43, 27, 18, 0.18);
      }
      .grace-frame-btn {
        padding: 9px 14px;
        border-radius: 12px;
        border: 1.5px solid #d8cbbd;
        background: #fbf8f3;
        color: #3b2314;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 160ms ease, box-shadow 180ms ease, background 180ms ease, color 180ms ease;
      }
      .grace-frame-btn.is-active {
        background: linear-gradient(135deg, #3b2314, #6c4328);
        border-color: #3b2314;
        color: #fff;
        box-shadow: 0 8px 18px rgba(59, 35, 20, 0.22);
      }
      .grace-qr-actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 2px;
      }
      .grace-btn-primary {
        padding: 11px 18px;
        border-radius: 14px;
        border: none;
        background: linear-gradient(135deg, #2b1b12, #6f4226);
        color: #fff;
        font-weight: 700;
        font-size: 14px;
        cursor: pointer;
        touch-action: manipulation;
        box-shadow: 0 10px 20px rgba(43, 27, 18, 0.22);
        transition: transform 160ms ease, box-shadow 180ms ease;
      }
      .grace-btn-primary:disabled {
        opacity: 0.55;
        cursor: not-allowed;
        transform: none;
      }
      .grace-btn-primary:hover:not(:disabled) {
        transform: translateY(-1px);
        box-shadow: 0 12px 24px rgba(43, 27, 18, 0.28);
      }
      .grace-btn-secondary {
        padding: 11px 18px;
        border-radius: 14px;
        border: 1.5px solid #2b1b12;
        background: #fff;
        color: #2b1b12;
        font-weight: 700;
        font-size: 14px;
        cursor: pointer;
        touch-action: manipulation;
        transition: transform 160ms ease, background 180ms ease;
      }
      .grace-btn-secondary:hover {
        transform: translateY(-1px);
        background: #f5eee6;
      }
      .grace-qr-stage {
        perspective: 950px;
        display: flex;
        justify-content: center;
        align-items: center;
        padding: 6px 0;
        width: 100%;
        touch-action: none;
      }
      .grace-qr-holo {
        position: relative;
        overflow: hidden;
        transform-style: preserve-3d;
        transition: transform 220ms cubic-bezier(.2,.8,.2,1), box-shadow 350ms ease, background 300ms ease, border-color 300ms ease;
        will-change: transform;
        width: 100%;
        max-width: 320px;
        box-sizing: border-box;
      }
      .grace-qr-holo::before {
        content: "";
        position: absolute;
        inset: -40%;
        background: radial-gradient(circle at var(--gx, 50%) var(--gy, 20%), var(--g-glow, rgba(255,255,255,0.35)), transparent 52%);
        pointer-events: none;
        transition: opacity 250ms ease;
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
        position: relative;
        overflow: hidden;
        border-radius: 12px;
        padding: 10px;
        border: 1px solid #eadfd3;
        max-width: 100%;
        box-sizing: border-box;
      }
      .grace-qr-img {
        display: block;
        width: clamp(168px, 56vw, 214px);
        height: auto;
        aspect-ratio: 1 / 1;
        border-radius: 8px;
      }
      .grace-qr-laser {
        position: absolute;
        left: 6%;
        right: 6%;
        height: 2px;
        border-radius: 999px;
        background: linear-gradient(90deg, transparent, var(--g-laser, #0ea5e9), transparent);
        box-shadow: 0 0 10px var(--g-laser, #0ea5e9);
        animation: graceLaser 2.9s ease-in-out infinite;
        pointer-events: none;
        opacity: 0.85;
      }
      .grace-qr-pulse {
        animation: graceCardPop 360ms cubic-bezier(.2,.9,.3,1);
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
      @keyframes graceCardPop {
        0% { transform: scale(0.965); }
        60% { transform: scale(1.018); }
        100% { transform: scale(1); }
      }
      @media (max-width: 720px) {
        .grace-qr-grid {
          grid-template-columns: minmax(0, 1fr);
          gap: 18px;
        }
        .grace-qr-actions .grace-btn-primary,
        .grace-qr-actions .grace-btn-secondary,
        .grace-qr-actions .grace-frame-btn {
          flex: 1 1 130px;
          text-align: center;
        }
        .grace-qr-holo {
          padding: 18px !important;
          max-width: 292px;
        }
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
      if (!keepHost || bar.parentElement !== keepHost) {
        bar.remove();
      }
    });
    document.querySelectorAll('#client-panel-root').forEach(panel => {
      if (!keepHost || panel.parentElement !== keepHost) {
        panel.remove();
      }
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
    if (!app) return false;
    if (!app.querySelector(':scope > nav')) return false;
    return host === app || app.contains(host);
  }

  async function handleLogout() {
    if (gyroHandler) {
      window.removeEventListener('deviceorientation', gyroHandler);
      gyroHandler = null;
      gyroEnabled = false;
    }

    homeData = null;
    cart = {};
    cleanupClientChrome(null);

    const headerLogout = Array.from(document.querySelectorAll('header button, nav button'))
      .find(btn => btn.textContent?.trim().toLowerCase() === 'salir');

    if (typeof window.logout === 'function') {
      try { await window.logout(); return; } catch {}
    }
    if (typeof window.api === 'function') {
      try { await window.api('logout'); } catch {}
    }
    if (headerLogout && !headerLogout.dataset.fromGraceClient) {
      headerLogout.click();
      return;
    }

    try {
      sessionStorage.clear();
      localStorage.removeItem('grace_session');
      localStorage.removeItem('grace_token');
    } catch {}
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
    logoutBtn.dataset.fromGraceClient = '1';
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

  function renderDeliveryHistoryCard(data) {
    const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
    const rows = deliveries.length
      ? deliveries.map(d => {
          const statusLabel = d.status === 'sent' ? 'Enviado' : 'Pendiente';
          const itemsText = Array.isArray(d.items) && d.items.length
            ? d.items.map(i => `${i.qty || 1}x ${i.name || 'Producto'}`).join(', ')
            : 'Pedido';
          return `
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:10px 0;border-bottom:1px solid #eee;font-weight:400">
              <div style="min-width:0">
                <div style="color:#7a6a5e;font-size:12px">${esc(d.date || 'Hoy')}</div>
                <div style="color:#2b1b12;font-size:14px;margin-top:2px">${esc(itemsText)}</div>
              </div>
              <div style="text-align:right;white-space:nowrap;font-size:13px">
                <div style="color:#2b1b12">${fmtMoney(d.totalCents)}</div>
                <div style="color:#7a6a5e;margin-top:2px">${esc(statusLabel)}</div>
              </div>
            </div>
          `;
        }).join('')
      : '<p style="font-weight:400;color:#7a6a5e">Aún no tienes pedidos de delivery registrados.</p>';

    return `
      <div class="card">
        <h3 style="margin-bottom:6px">Historial de deliveries</h3>
        ${rows}
      </div>
    `;
  }

  function renderInicio(data) {
    const { current, next } = getLevelInfo(data.balance, data.levels);
    const missing = next ? Math.max(0, Number(next.min) - Number(data.balance || 0)) : 0;

    return `
      <div class="card">
        <h2 style="margin:0">Hola, ${esc(data.name || 'Cliente')}</h2>
        <p style="margin:6px 0;font-weight:400">${Number(data.balance || 0)} pts · Nivel ${esc(current.name)}</p>
        <p style="margin:0;font-weight:400"><small>${next ? `Te faltan ${missing} pts para subir a ${esc(next.name)}.` : '¡Has alcanzado el nivel máximo!'}</small></p>
      </div>
      ${renderDeliveryHistoryCard(data)}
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
          <label>Nombre y apellido
            <input name="fullName" value="${esc(data.name || '')}" required>
          </label>
          <label>Dirección o referencia
            <input name="address" placeholder="Ej. Urbanización, calle, casa" required>
          </label>
          <label>Nota adicional (opcional)
            <input name="note" placeholder="Ej. Sin chispas, llamar al llegar">
          </label>
          <button type="submit" class="grace-btn-primary">Enviar pedido por WhatsApp</button>
        </form>
      </div>
    `;
  }

  function buildCustomQrCanvas(qrApi, data, prefs) {
    const palette = CARD_THEMES[prefs.theme] || CARD_THEMES.crema;
    const frameCfg = CARD_FRAMES[prefs.frame] || CARD_FRAMES.solid;
    const shortId = shortClientId(data.id);
    const qrSize = 260;
    const pad = 28;
    const headerH = 98;
    const footerH = 22;
    const width = qrSize + pad * 2;
    const height = headerH + qrSize + footerH + pad;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const drawRoundRect = (x, y, w, h, r) => {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    };

    ctx.save();
    drawRoundRect(0, 0, width, height, frameCfg.radius);
    ctx.clip();
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    ctx.strokeStyle = palette.border;
    ctx.lineWidth = prefs.frame === 'soft' ? 2 : 3;
    drawRoundRect(10, 10, width - 20, height - 20, Math.max(8, frameCfg.radius - 6));
    ctx.stroke();

    if (prefs.frame === 'double') {
      ctx.strokeStyle = palette.sub;
      ctx.lineWidth = 1.5;
      drawRoundRect(17, 17, width - 34, height - 34, Math.max(6, frameCfg.radius - 10));
      ctx.stroke();
    }

    ctx.fillStyle = palette.text;
    ctx.textAlign = 'center';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(data.businessName || 'GRACE Snacks'), width / 2, 42);

    ctx.fillStyle = palette.text;
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(data.name || 'Cliente').slice(0, 34), width / 2, 66);

    ctx.fillStyle = palette.sub;
    ctx.font = '500 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(`ID: ${shortId}`, width / 2, 86);

    const qrUrl = qrApi.buildClientQrImageUrl(data.id, qrSize);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.fillStyle = palette.qrBg;
        drawRoundRect(pad - 8, headerH - 8, qrSize + 16, qrSize + 16, 12);
        ctx.fill();
        ctx.drawImage(img, pad, headerH, qrSize, qrSize);
        resolve(canvas);
      };
      img.onerror = reject;
      img.src = qrUrl;
    });
  }

  async function downloadCustomQr(data, prefs) {
    const qrApi = getQrApi();
    if (!qrApi || !data?.id) {
      notify('No hay QR disponible para descargar.');
      return;
    }

    const shortId = shortClientId(data.id).toLowerCase();
    const safeSlug = String(data.name || data.id)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'cliente';

    try {
      const canvas = await buildCustomQrCanvas(qrApi, data, prefs);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `grace-qr-${safeSlug}-${shortId}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        notify('QR descargado en PNG.');
        return;
      }
    } catch {}

    await qrApi.downloadClientQrPng({
      clientId: data.id,
      clientName: data.name || 'Cliente',
      businessName: data.businessName || 'GRACE Snacks',
      onToast: notify
    });
  }

  function renderMiTarjeta(data) {
    ensureTechCardStyles();
    const qrApi = getQrApi();
    if (!qrApi) {
      return `<div class="card"><h3>Mi tarjeta QR</h3><p>No se pudo cargar el módulo QR.</p></div>`;
    }

    const prefs = getCardPrefs(data);
    const palette = CARD_THEMES[prefs.theme];
    const frameCfg = CARD_FRAMES[prefs.frame];
    const shortId = shortClientId(data.id);
    const safeName = esc(data.name || 'Cliente');
    const safeBiz = esc(data.businessName || 'GRACE Snacks');
    const imgUrl = esc(qrApi.buildClientQrImageUrl(data.id, 240));

    const swatches = Object.entries(CARD_THEMES).map(([key, t]) => `
      <button
        type="button"
        class="grace-swatch-btn ${key === prefs.theme ? 'is-active' : ''}"
        data-qr-theme="${esc(key)}"
      >
        <span style="width:13px;height:13px;border-radius:50%;background:${t.swatch};border:1.5px solid rgba(255,255,255,0.85);box-shadow:0 0 0 1px rgba(0,0,0,0.22);flex-shrink:0"></span>
        ${esc(t.label)}
      </button>
    `).join('');

    const frameButtons = Object.entries(CARD_FRAMES).map(([key, f]) => `
      <button
        type="button"
        class="grace-frame-btn ${key === prefs.frame ? 'is-active' : ''}"
        data-qr-frame="${esc(key)}"
      >
        ${esc(f.label)}
      </button>
    `).join('');

    const borderStyle = prefs.frame === 'double'
      ? `3px double ${palette.border}`
      : `2px solid ${palette.border}`;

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
              <button type="button" class="grace-frame-btn" id="qr-gyro-btn">${gyroEnabled ? 'Giro activo' : 'Activar giro'}</button>
            </div>
          </div>

          <div class="grace-qr-stage">
            <div
              class="grace-qr-holo grace-qr-pulse"
              data-qr-tilt
              style="--g-glow:${palette.glow};--g-laser:${palette.laser};display:flex;flex-direction:column;align-items:center;gap:10px;padding:24px;border-radius:${frameCfg.radius}px;background:${palette.bg};border:${borderStyle};text-align:center;color:${palette.text};box-shadow:0 16px 34px ${palette.glow}"
            >
              <div style="position:relative;z-index:1;font-weight:700;font-size:18px;letter-spacing:0.3px">${safeBiz}</div>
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
    if (!rewards.length) {
      return `<div class="card"><h3>Premios y canjes</h3><p>Sin premios disponibles por ahora.</p></div>`;
    }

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
          <label>Nombre y apellido
            <input name="name" value="${esc(data.name || '')}" required minlength="2">
          </label>
          <label>Teléfono
            <input value="${esc(data.phone || '')}" disabled>
          </label>
          <button type="submit" class="grace-btn-primary">Guardar cambios</button>
        </form>
      </div>
    `;
  }

  function openConfirmRedeem(rewardId, container) {
    const dlg = document.querySelector('#dlg');
    const doRedeem = async () => {
      try {
        await api('redeem', { rewardId });
        notify('¡Canje realizado con éxito!');
        await loadAndRenderClient(container);
      } catch (err) {
        notify(err.message || 'No se pudo completar el canje.');
      }
    };

    if (!dlg) {
      if (confirm('¿Confirmar canje?')) doRedeem();
      return;
    }

    dlg.innerHTML = `
      <form method="dialog" style="display:grid;gap:12px">
        <h3>¿Confirmar canje?</h3>
        <div style="display:flex;gap:8px">
          <button type="submit" class="grace-btn-primary" id="confirm-redeem-yes">Confirmar</button>
          <button type="button" class="grace-btn-secondary" id="confirm-redeem-no">Cancelar</button>
        </div>
      </form>
    `;
    dlg.querySelector('#confirm-redeem-no').onclick = () => dlg.close();
    dlg.querySelector('#confirm-redeem-yes').onclick = async e => {
      e.preventDefault();
      dlg.close();
      await doRedeem();
    };
    dlg.showModal();
  }

  function enableGyroTilt(card) {
    if (!card || gyroEnabled) return;

    const attach = () => {
      if (gyroHandler) window.removeEventListener('deviceorientation', gyroHandler);
      gyroHandler = event => {
        if (event.beta == null || event.gamma == null) return;
        const rx = Math.max(-14, Math.min(14, (event.beta - 45) * 0.35));
        const ry = Math.max(-16, Math.min(16, event.gamma * 0.45));
        card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        card.style.setProperty('--gx', `${Math.max(0, Math.min(100, 50 + ry * 2.5)).toFixed(0)}%`);
        card.style.setProperty('--gy', `${Math.max(0, Math.min(100, 50 - rx * 2.5)).toFixed(0)}%`);
      };
      window.addEventListener('deviceorientation', gyroHandler, { passive: true });
      gyroEnabled = true;
      notify('Movimiento por giroscopio activado.');
    };

    const DOME = window.DeviceOrientationEvent;
    if (DOME && typeof DOME.requestPermission === 'function') {
      DOME.requestPermission()
        .then(state => {
          if (state === 'granted') attach();
          else notify('Permiso de giroscopio denegado; usa el arrastre táctil.');
        })
        .catch(() => notify('No se pudo activar el giroscopio; usa el arrastre táctil.'));
      return;
    }

    if ('DeviceOrientationEvent' in window) {
      attach();
    } else {
      notify('Este equipo no expone giroscopio; arrastra sobre la tarjeta.');
    }
  }

  function bindCardTilt(container) {
    const stage = container.querySelector('.grace-qr-stage');
    const card = container.querySelector('[data-qr-tilt]');
    if (!stage || !card) return;

    stage.style.touchAction = 'none';

    const reset = () => {
      if (gyroEnabled) return;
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

    const gyroBtn = container.querySelector('#qr-gyro-btn');
    if (gyroBtn) {
      gyroBtn.onclick = () => {
        enableGyroTilt(card);
        if (gyroEnabled) gyroBtn.textContent = 'Giro activo';
      };
    }
  }

  function bindEvents(container, data) {
    bindCardTilt(container);

    container.querySelectorAll('[data-go-tab]').forEach(btn => {
      btn.onclick = () => {
        const targetTab = btn.dataset.goTab;
        const shellNavBtn = Array.from(document.querySelectorAll('#app > nav button'))
          .find(b => b.textContent?.trim().startsWith(targetTab));
        if (shellNavBtn) {
          shellNavBtn.click();
          return;
        }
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
        const nextPrefs = getCardPrefs(homeData);
        try {
          const res = await api('cardPrefs', nextPrefs);
          if (res?.cardPrefs) homeData.cardPrefs = res.cardPrefs;
          notify('Estilo de tarjeta guardado.');
          renderClientView(container);
        } catch {
          notify('Estilo aplicado localmente.');
        }
      };
    }

    const downloadBtn = container.querySelector('#qr-download-custom');
    if (downloadBtn) {
      downloadBtn.onclick = () => downloadCustomQr(homeData, getCardPrefs(homeData));
    }

    container.querySelectorAll('[data-qty-plus]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.qtyPlus;
        cart[id] = (cart[id] || 0) + 1;
        renderClientView(container);
      };
    });

    container.querySelectorAll('[data-qty-minus]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.qtyMinus;
        cart[id] = Math.max(0, (cart[id] || 0) - 1);
        renderClientView(container);
      };
    });

    const deliveryForm = container.querySelector('#delivery-form');
    if (deliveryForm) {
      deliveryForm.onsubmit = async e => {
        e.preventDefault();
        if (deliverySubmitting) return;

        const menu = Array.isArray(data.menu) ? data.menu : [];
        const items = menu
          .filter(m => (cart[m.id] || 0) > 0)
          .map(m => ({ id: m.id, name: m.name, qty: cart[m.id], priceCents: m.priceCents }));
        if (!items.length) {
          notify('Agrega al menos un producto del menú.');
          return;
        }

        const fd = new FormData(deliveryForm);
        const fullName = String(fd.get('fullName') || '').trim();
        const address = String(fd.get('address') || '').trim();
        const note = String(fd.get('note') || '').trim();

        const fingerprint = JSON.stringify({ clientId: data.id, fullName, address, note, items });
        const now = Date.now();
        if (fingerprint === lastDeliveryKey && now - lastDeliveryTime < 5000) {
          return;
        }

        const submitBtn = deliveryForm.querySelector('button[type="submit"]');
        deliverySubmitting = true;
        if (submitBtn) submitBtn.disabled = true;

        try {
          const requestId = window.crypto?.randomUUID
            ? window.crypto.randomUUID()
            : `dlv_${now}_${Math.random().toString(36).slice(2, 8)}`;

          const res = await api('delivery', {
            fullName,
            address,
            note,
            items,
            requestId
          });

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
      btn.onclick = () => openConfirmRedeem(btn.dataset.redeemId, container);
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
    if (isLoginVisible(host)) {
      cleanupClientChrome(null);
      return;
    }

    const panel = getPanelRoot(host);
    if (!panel) return;

    syncTabsActiveState(host);

    if (!homeData) {
      panel.innerHTML = '<div class="card"><p>Cargando panel...</p></div>';
      return;
    }

    const safeData = normalizeHomeData(homeData);
    let html = '';
    switch (activeTab) {
      case 'Inicio':
        html = renderInicio(safeData);
        break;
      case 'Menú y Delivery':
        html = renderMenuAndDelivery(safeData);
        break;
      case 'Mi tarjeta':
        html = renderMiTarjeta(safeData);
        break;
      case 'Mis puntos':
        html = renderMisPuntos(safeData);
        break;
      case 'Mis niveles':
        html = renderMisNiveles(safeData);
        break;
      case 'Recompensas':
        html = renderRecompensas(safeData);
        break;
      case 'Mi actividad':
        html = renderMiActividad(safeData);
        break;
      case 'Mi perfil':
        html = renderMiPerfil(safeData);
        break;
      default:
        html = renderInicio(safeData);
    }

    panel.innerHTML = html;
    bindEvents(host, safeData);
  }

  async function loadAndRenderClient(container) {
    const host = getHostContainer(container);
    if (!host) return null;
    if (isLoginVisible(host)) {
      cleanupClientChrome(null);
      return null;
    }

    const panel = getPanelRoot(host);
    if (panel && !homeData) {
      panel.innerHTML = '<div class="card"><p>Cargando panel...</p></div>';
    }
    try {
      captureHashClientIfPresent();
      const raw = await api('home');
      homeData = normalizeHomeData(raw);
      renderClientView(host);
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
    if (isLoginVisible(host)) {
      cleanupClientChrome(null);
      return;
    }

    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      homeData = normalizeHomeData({ ...(homeData || {}), ...payload });
    }

    if (!homeData) {
      await loadAndRenderClient(host);
      return;
    }
    renderClientView(host);
  }

  function view(tabOrRoot, maybeData) {
    if (tabOrRoot && tabOrRoot.nodeType === 1) {
      return renderTabInto(activeTab, tabOrRoot, maybeData);
    }
    return renderTabInto(tabOrRoot, lastContainer, maybeData);
  }

  const clientApi = {
    tabs: TABS,
    view,
    render: loadAndRenderClient,
    clearCart: () => { cart = {}; },
    home: (root, data) => renderTabInto('Inicio', root, data),
    menu: (root, data) => renderTabInto('Menú y Delivery', root, data),
    card: (root, data) => renderTabInto('Mi tarjeta', root, data),
    points: (root, data) => renderTabInto('Mis puntos', root, data),
    levels: (root, data) => renderTabInto('Mis niveles', root, data),
    rewards: (root, data) => renderTabInto('Recompensas', root, data),
    activity: (root, data) => renderTabInto('Mi actividad', root, data),
    profile: (root, data) => renderTabInto('Mi perfil', root, data),
    redeem: (rewardId, root) => openConfirmRedeem(rewardId, root || lastContainer),
    logout: handleLogout
  };

  window.client = clientApi;
  window.renderClient = loadAndRenderClient;
})();

  window.client = clientApi;
  window.renderClient = loadAndRenderClient;
})();
