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

  let activeTab = 'Inicio';
  let homeData = null;
  let cart = {};
  let lastContainer = null;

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

  function getQrApi() {
    return window.graceQr || window.qr || null;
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

  function renderTabs(container) {
    const nav = document.createElement('div');
    nav.className = 'tabs';
    nav.style.cssText = 'display:flex;gap:8px;overflow-x:auto;padding:8px 0 12px;margin-bottom:10px';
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
    return nav;
  }

  function renderInicio(data) {
    const { current, next } = getLevelInfo(data.balance, data.levels);
    const missing = next ? Math.max(0, Number(next.min) - Number(data.balance || 0)) : 0;
    const notif = data.sentOrdersCount > 0
      ? `<div class="card" style="background:#eef7ee;border:1px solid #b9dfb9"><strong>Delivery enviado ✔</strong><p>Tienes ${data.sentOrdersCount} pedido(s) marcado(s) como enviado.</p></div>`
      : '';

    return `
      <div class="card">
        <h2>Hola, ${esc(data.name || 'Cliente')}</h2>
        <p style="margin:6px 0"><strong>${Number(data.balance || 0)} pts</strong> · Nivel ${esc(current.name)}</p>
        <p><small>${next ? `Te faltan ${missing} pts para subir a ${esc(next.name)}.` : '¡Has alcanzado el nivel máximo!'}</small></p>
      </div>
      ${notif}
      <div class="card">
        <h3>Accesos rápidos</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button type="button" data-go-tab="Mi tarjeta">Ver mi QR</button>
          <button type="button" class="s" data-go-tab="Menú y Delivery">Pedir Delivery</button>
          <button type="button" class="s" data-go-tab="Recompensas">Ver premios</button>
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
            <strong>${esc(item.name)}</strong><br>
            <small>${esc(item.desc || '')} · ${fmtMoney(item.priceCents)}</small>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <button type="button" class="s" data-qty-minus="${esc(item.id)}">-</button>
            <strong>${qty}</strong>
            <button type="button" class="s" data-qty-plus="${esc(item.id)}">+</button>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="card">
        <h3>Menú ${esc(data.businessName || 'GRACE Snacks')}</h3>
        ${rows || '<p>Sin productos disponibles.</p>'}
        <div style="margin-top:12px;font-weight:700">Total estimado: ${fmtMoney(totalCents)}</div>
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
          <button type="submit">Enviar pedido por WhatsApp</button>
        </form>
      </div>
    `;
  }

  function renderMiTarjeta(data) {
    const qrApi = getQrApi();
    if (!qrApi) {
      return `
        <div class="card">
          <h3>Mi tarjeta QR</h3>
          <p>No se pudo cargar el módulo QR. Recarga la página con Ctrl + Shift + R.</p>
        </div>
      `;
    }

    return `
      <div class="card">
        <h3>Mi tarjeta QR</h3>
        ${qrApi.renderClientQrCardHtml({
          clientId: data.id,
          clientName: data.name || 'Cliente',
          businessName: data.businessName || 'GRACE Snacks'
        })}
      </div>
    `;
  }

  function renderMisPuntos(data) {
    const { current, next } = getLevelInfo(data.balance, data.levels);
    return `
      <div class="card">
        <h3>Tus puntos</h3>
        <div style="font-size:32px;font-weight:800;margin:6px 0">${Number(data.balance || 0)} pts</div>
        <p>Nivel actual: <strong>${esc(current.name)}</strong></p>
        <p><small>${esc(current.perk || '')}</small></p>
        ${next ? `<p><small>Próximo nivel: <strong>${esc(next.name)}</strong> (${next.min} pts)</small></p>` : '<p><small>Nivel máximo</small></p>'}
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
            <strong>${esc(l.name)}</strong> · ${Number(l.min || 0)} pts ${pts >= Number(l.min || 0) ? '✔' : ''}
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
          <button type="button" data-redeem-id="${esc(r.id)}" ${enabled ? '' : 'disabled'}>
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
          ? purchases.map(p => `<div style="padding:6px 0;border-bottom:1px solid #eee">${esc(p.date)} · ${fmtMoney(p.cents)} · <strong>+${Number(p.points || 0)} pts</strong></div>`).join('')
          : '<p>Sin registros.</p>'}
      </div>
      <div class="card">
        <h3>Canjes</h3>
        ${redemptions.length
          ? redemptions.map(r => `<div style="padding:6px 0;border-bottom:1px solid #eee">${esc(r.date)} · ${esc(r.name)} · <strong>-${Number(r.cost || 0)} pts</strong></div>`).join('')
          : '<p>Sin registros.</p>'}
      </div>
      <div class="card">
        <h3>Movimientos</h3>
        ${moves.length
          ? moves.map(m => `<div style="padding:6px 0;border-bottom:1px solid #eee">${esc(m.date)} · ${esc(m.reason)} · <strong>${Number(m.points || 0) >= 0 ? '+' : ''}${Number(m.points || 0)} pts</strong></div>`).join('')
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
          <button type="submit">Guardar cambios</button>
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
          <button type="submit" id="confirm-redeem-yes">Confirmar</button>
          <button type="button" class="s" id="confirm-redeem-no">Cancelar</button>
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

  function bindEvents(container, data) {
    container.querySelectorAll('[data-go-tab]').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.goTab;
        renderClientView(container);
      };
    });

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
        const menu = Array.isArray(data.menu) ? data.menu : [];
        const items = menu
          .filter(m => (cart[m.id] || 0) > 0)
          .map(m => ({ id: m.id, name: m.name, qty: cart[m.id], priceCents: m.priceCents }));
        if (!items.length) {
          notify('Agrega al menos un producto del menú.');
          return;
        }

        const fd = new FormData(deliveryForm);
        try {
          const res = await api('delivery', {
            fullName: String(fd.get('fullName') || '').trim(),
            address: String(fd.get('address') || '').trim(),
            note: String(fd.get('note') || '').trim(),
            items
          });
          cart = {};
          notify('Pedido registrado.');
          if (res?.waUrl) window.open(res.waUrl, '_blank', 'noopener,noreferrer');
          await loadAndRenderClient(container);
        } catch (err) {
          notify(err.message || 'No se pudo enviar el pedido.');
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

    const qrApi = getQrApi();
    if (qrApi) {
      qrApi.bindQrDownloadButtons(container, {
        businessName: data.businessName || 'GRACE Snacks',
        onToast: notify
      });
    }
  }

  function renderClientView(container) {
    const target = container || lastContainer || document.querySelector('#view') || document.querySelector('main') || document.body;
    if (!target || !homeData) return;
    lastContainer = target;
    target.innerHTML = '';
    target.appendChild(renderTabs(target));

    const body = document.createElement('div');
    switch (activeTab) {
      case 'Inicio':
        body.innerHTML = renderInicio(homeData);
        break;
      case 'Menú y Delivery':
        body.innerHTML = renderMenuAndDelivery(homeData);
        break;
      case 'Mi tarjeta':
        body.innerHTML = renderMiTarjeta(homeData);
        break;
      case 'Mis puntos':
        body.innerHTML = renderMisPuntos(homeData);
        break;
      case 'Mis niveles':
        body.innerHTML = renderMisNiveles(homeData);
        break;
      case 'Recompensas':
        body.innerHTML = renderRecompensas(homeData);
        break;
      case 'Mi actividad':
        body.innerHTML = renderMiActividad(homeData);
        break;
      case 'Mi perfil':
        body.innerHTML = renderMiPerfil(homeData);
        break;
      default:
        body.innerHTML = renderInicio(homeData);
    }

    target.appendChild(body);
    bindEvents(target, homeData);
  }

  async function loadAndRenderClient(container) {
    const target = container || lastContainer || document.querySelector('#view') || document.querySelector('main') || document.body;
    try {
      homeData = await api('home');
      renderClientView(target);
      return homeData;
    } catch (err) {
      notify(err.message || 'Error cargando el panel del cliente.');
      return null;
    }
  }

  async function renderTabInto(tabName, root, payload) {
    activeTab = resolveTab(tabName);
    const target =
      (root && root.nodeType === 1 ? root : null) ||
      lastContainer ||
      document.querySelector('#view') ||
      document.querySelector('main') ||
      document.body;

    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      homeData = { ...(homeData || {}), ...payload };
    }

    if (!homeData) {
      await loadAndRenderClient(target);
      return;
    }
    renderClientView(target);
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
    home: (root, data) => renderTabInto('Inicio', root, data),
    menu: (root, data) => renderTabInto('Menú y Delivery', root, data),
    card: (root, data) => renderTabInto('Mi tarjeta', root, data),
    points: (root, data) => renderTabInto('Mis puntos', root, data),
    levels: (root, data) => renderTabInto('Mis niveles', root, data),
    rewards: (root, data) => renderTabInto('Recompensas', root, data),
    activity: (root, data) => renderTabInto('Mi actividad', root, data),
    profile: (root, data) => renderTabInto('Mi perfil', root, data),
    redeem: (rewardId, root) => openConfirmRedeem(rewardId, root || lastContainer)
  };

  window.client = clientApi;
  window.renderClient = loadAndRenderClient;
})();
  window.client = clientApi;
  window.renderClient = loadAndRenderClient;
})();
