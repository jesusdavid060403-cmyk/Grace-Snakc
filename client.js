const client = (() => {
  const tabs = ['Inicio', 'Menú y Delivery', 'Mi tarjeta', 'Mis puntos', 'Mis niveles', 'Recompensas', 'Mi actividad', 'Mi perfil'];
  const cart = new Map();
  const clearCart = () => cart.clear();

  const FALLBACK_MENU = [
    { id: 'cookie-clasica', name: 'Galleta Clásica con Chispas', desc: 'Suave por dentro, bordes dorados', priceCents: 250 },
    { id: 'cookie-doble-choco', name: 'Doble Chocolate', desc: 'Cacao intenso y trozos de chocolate', priceCents: 300 },
    { id: 'combo-pareja', name: 'Combo 2 Galletas', desc: 'Ideal para compartir', priceCents: 450 },
    { id: 'caja-6', name: 'Caja x6 Snacks', desc: 'Surtido de la casa', priceCents: 1200 }
  ];

  const FALLBACK_WA_PHONE = '584120614939';

  const THEMES = [
    ['classic', 'Clásico'], ['honey', 'Miel'], ['cacao', 'Cacao'], ['mint', 'Menta'],
    ['berry', 'Frutos'], ['ocean', 'Océano'], ['sunset', 'Atardecer'], ['obsidian', 'Obsidiana']
  ];
  const PATTERNS = [['shine', 'Brillo'], ['dots', 'Puntos'], ['grid', 'Cuadrícula'], ['plain', 'Liso']];
  const QR_COLORS = ['#271c17', '#c4552d', '#1c4d3e', '#52183b', '#103152', '#000000'];

  const tourSteps = [
    { tab: 'Inicio', selector: 'main', title: '¡Hola! Somos GRACE Snacks ✨', body: 'Qué alegría tenerte por aquí. Queremos que cada antojo se sienta especial.' },
    { tab: 'Inicio', selector: '#cli-points', title: 'Tus puntos y tu avance', body: 'Suma puntos en caja y mira qué tan cerca estás del siguiente nivel.' },
    { tab: 'Menú y Delivery', selector: '#cli-menu', title: 'Menú y Delivery', body: 'Arma tu pedido con + / -, escribe tu nombre y apellido y envía el resumen por WhatsApp.' },
    { tab: 'Mi tarjeta', selector: '.pass', title: 'Tu tarjeta personalizable', body: 'Cambia tema, color del QR y acabado en vivo sin tocar tu QR oficial.' },
    { tab: 'Recompensas', selector: 'main', title: 'Recompensas', body: 'Canjea tus puntos por galletas, combos o cajas disponibles.' }
  ];

  function normalizePhone(phone) {
    return String(phone || '').replace(/\D/g, '');
  }

  function buildWhatsAppUrl(phone, text) {
    const cleanPhone = normalizePhone(phone) || FALLBACK_WA_PHONE;
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
  }

  function isFallbackWaUrl(url) {
    return !url || url.includes('584120000000');
  }

  async function view(tab, redraw) {
    const s = await api('home');
    const activeTab = tabs.includes(tab) ? tab : 'Inicio';

    const rewardsList = Array.isArray(s?.rewards) ? s.rewards : [];
    const promosList = Array.isArray(s?.promos) ? s.promos : [];
    const levelsList = Array.isArray(s?.levels) ? s.levels : [];
    const movesList = Array.isArray(s?.moves) ? s.moves : [];
    const apiMenu = Array.isArray(s?.menu) ? s.menu : [];
    const menuList = apiMenu.length ? apiMenu : FALLBACK_MENU;
    const deliveriesList = Array.isArray(s?.deliveries) ? s.deliveries : [];
    const rank = s?.rank || { topPct: 100, pos: 1, total: 1 };
    const level = s?.level || { name: 'Semilla', perk: 'Acumula puntos', min: 0 };
    const balance = Number(s?.balance ?? 0);
    const displayName = s?.name || s?.user?.name || 'Cliente';
    const displayPhone = s?.phone || s?.user?.phone || '';
    const storePhone =
      normalizePhone(s?.storePhone) ||
      normalizePhone(s?.deliveryPhone) ||
      normalizePhone(s?.delivery_phone) ||
      normalizePhone(s?.adminPhone) ||
      normalizePhone(s?.whatsapp) ||
      FALLBACK_WA_PHONE;

    const rewards = list => list.map(r => card(
      esc(r.name),
      `<p>${esc(r.info)}</p><p>${r.cost} pts · quedan ${r.stock}</p><button data-a="redeem" data-id="${r.id}" ${r.stock < 1 || balance < r.cost ? 'disabled' : ''}>Canjear</button>`
    )).join('') || '<p>Aún no hay recompensas.</p>';

    const total = sign => movesList.filter(m => m.points * sign > 0).reduce((a, m) => a + Math.abs(m.points), 0);

    const cardHtml = () => {
      const rankBadge = s?.showRank !== false
        ? `<div class="rank-pill">Ranking: Top ${rank.topPct}% en ${esc(level.name)} (#${rank.pos} de ${rank.total})</div>`
        : '<div class="rank-pill">Ranking oculto</div>';

      const themeBtns = THEMES.map(([k, lbl]) => `<button type="button" class="swatch theme-${k} ${s?.cardTheme === k ? 'active' : ''}" data-live-theme="${k}">${lbl}</button>`).join('');
      const patBtns = PATTERNS.map(([k, lbl]) => `<button type="button" class="chip ${s?.cardPattern === k ? 'active' : ''}" data-live-pat="${k}">${lbl}</button>`).join('');
      const qrBtns = QR_COLORS.map(hex => `<button type="button" class="qr-dot ${s?.qrColor === hex ? 'active' : ''}" style="background:${hex}" data-live-qr="${hex}" aria-label="Color QR ${hex}"></button>`).join('');

      return `<section id="liveCard" class="card pass theme-${esc(s?.cardTheme || 'classic')} pat-${esc(s?.cardPattern || 'shine')}" style="--qr-ink:${esc(s?.qrColor || '#271c17')}">
        <h3>GRACE Snacks</h3>
        <div class="qr-wrap">${qr(s?.qr || '')}</div>
        <h2>${esc(displayName)}</h2>
        <small>Cuenta #${esc(s?.id ?? '')}</small>
        <div id="liveRank">${rankBadge}</div>
      </section>` +
      card('Editar tarjeta en vivo', `
        <small><b>Tema</b></small>
        <div class="swatch-grid">${themeBtns}</div>
        <small><b>Color del QR</b></small>
        <div class="qr-colors">${qrBtns}</div>
        <small><b>Acabado / textura</b></small>
        <div class="chip-row">${patBtns}</div>
        <label class="check-row"><input type="checkbox" id="chkRank" ${s?.showRank !== false ? 'checked' : ''}> Mostrar mi ranking de nivel en la tarjeta</label>
      `);
    };

    const menuHtml = () => {
      const rows = menuList.map(item => {
        const qty = cart.get(item.id) || 0;
        const priceCents = Number(item.priceCents ?? item.price_cents ?? 0);
        return `<div class="menu-row"><div><b>${esc(item.name)}</b><br><small>${esc(item.desc || '')} · ${money(priceCents)}</small></div>
          <div class="qty"><button type="button" class="s" data-a="qtyMinus" data-id="${item.id}">-</button><span>${qty}</span><button type="button" class="s" data-a="qtyPlus" data-id="${item.id}">+</button></div></div>`;
      }).join('');
      const totalCents = menuList.reduce((sum, item) => {
        const priceCents = Number(item.priceCents ?? item.price_cents ?? 0);
        return sum + (cart.get(item.id) || 0) * priceCents;
      }, 0);
      const history = table(['Fecha', 'Detalle', 'Total', 'Estado'], deliveriesList.map(d => [
        d.date, esc((d.items || []).map(i => `${i.qty}x ${i.name}`).join(', ')), money(d.totalCents), d.status === 'sent' ? 'Enviado' : 'Pendiente'
      ]));
      const noteEmpty = apiMenu.length ? '' : '<p><small>Mostrando menú base de respaldo (sin productos en Supabase).</small></p>';
      return card('Menú GRACE Snacks', noteEmpty + rows, 'cli-menu') +
        card('Solicitar delivery', `<form id="deliveryForm">
          <label>Nombre y apellido<input name="fullName" value="${esc(displayName)}" required></label>
          <label>Dirección o referencia<input name="address" placeholder="Ej. Av. Principal, casa #12" required></label>
          <label>Nota para el emprendedor (opcional)<textarea name="note" rows="2" placeholder="Sin maní, hora preferida..."></textarea></label>
          <p>Subtotal estimado: <b>${money(totalCents)}</b></p>
          <button type="submit">Registrar pedido y abrir WhatsApp</button>
        </form>`) +
        card('Mis solicitudes de delivery', history);
    };

    const summaryForUi = {
      ...s,
      balance,
      level,
      rank,
      moves: movesList,
      rewards: rewardsList,
      promos: promosList,
      levels: levelsList,
      menu: menuList,
      deliveries: deliveriesList
    };

    const pages = {
      'Inicio': () => `<h2>Hola, ${esc(displayName)}</h2>` + card('Tus puntos', `<div class="big">${balance}</div>${progress(summaryForUi)}`, 'cli-points') + promosList.map(p => card('Promoción', esc(p.name))).join('') + rewards(rewardsList.slice(0, 2)),
      'Menú y Delivery': menuHtml,
      'Mi tarjeta': cardHtml,
      'Mis puntos': () => card('Saldo', `<div class="big">${balance}</div><p>Sumados: ${total(1)} · Restados: ${total(-1)}</p>`) + card('Movimientos', table(['Fecha', 'Motivo', 'Puntos'], movesList.map(m => [m.date, esc(m.reason), m.points]))),
      'Mis niveles': () => card('Tu avance', progress(summaryForUi)) + levelsList.map(l => card(esc(l.name), `<p>Desde ${money(l.min)} acumulados</p><p>${esc(l.perk)}</p>`)).join(''),
      'Recompensas': () => rewards(rewardsList),
      'Mi actividad': () => activity(summaryForUi),
      'Mi perfil': () => card(esc(displayName), `<p>Teléfono: ${esc(displayPhone)}</p>` + btn('name', 'Cambiar nombre y apellido'))
    };

    return {
      html: pages[activeTab](),
      actions: {
        qtyPlus: async id => { cart.set(id, (cart.get(id) || 0) + 1); await redraw(); },
        qtyMinus: async id => { const next = Math.max(0, (cart.get(id) || 0) - 1); if (next) cart.set(id, next); else cart.delete(id); await redraw(); },
        redeem: id => modal('¿Confirmar canje?', [], async () => { await api('redeem', { reward: id }); await redraw(); }),
        name: () => modal('Nombre y apellido', [['name', 'Nombre y apellido', displayName]], async f => { await api('profile', f); await redraw(); })
      },
      bind: () => {
        const cardEl = $('#liveCard');
        if (cardEl) {
          const save = async patch => { await api('cardPrefs', patch); };

          document.querySelectorAll('[data-live-theme]').forEach(el => {
            el.onclick = async () => {
              const t = el.dataset.liveTheme;
              THEMES.forEach(([k]) => cardEl.classList.remove('theme-' + k));
              cardEl.classList.add('theme-' + t);
              document.querySelectorAll('[data-live-theme]').forEach(x => x.classList.toggle('active', x === el));
              await save({ cardTheme: t });
            };
          });

          document.querySelectorAll('[data-live-pat]').forEach(el => {
            el.onclick = async () => {
              const p = el.dataset.livePat;
              PATTERNS.forEach(([k]) => cardEl.classList.remove('pat-' + k));
              cardEl.classList.add('pat-' + p);
              document.querySelectorAll('[data-live-pat]').forEach(x => x.classList.toggle('active', x === el));
              await save({ cardPattern: p });
            };
          });

          document.querySelectorAll('[data-live-qr]').forEach(el => {
            el.onclick = async () => {
              const hex = el.dataset.liveQr;
              cardEl.style.setProperty('--qr-ink', hex);
              document.querySelectorAll('[data-live-qr]').forEach(x => x.classList.toggle('active', x === el));
              await save({ qrColor: hex });
            };
          });

          const chkRank = $('#chkRank');
          if (chkRank) chkRank.onchange = async () => {
            const show = chkRank.checked;
            $('#liveRank').innerHTML = show
              ? `<div class="rank-pill">Ranking: Top ${rank.topPct}% en ${esc(level.name)} (#${rank.pos} de ${rank.total})</div>`
              : '<div class="rank-pill">Ranking oculto</div>';
            await save({ showRank: show });
          };
        }

        const f = $('#deliveryForm');
        if (!f) return;
        f.onsubmit = async e => {
          e.preventDefault();
          const sub = e.submitter;
          if (sub) sub.disabled = true;
          try {
            const items = menuList.map(m => ({
              id: m.id,
              name: m.name,
              priceCents: Number(m.priceCents ?? m.price_cents ?? 0),
              qty: cart.get(m.id) || 0
            })).filter(i => i.qty > 0);
            if (!items.length) throw new Error('Agrega al menos un producto con +');

            const fd = new FormData(f);
            const fullName = String(fd.get('fullName') || '').trim();
            const address = String(fd.get('address') || '').trim();
            const note = String(fd.get('note') || '').trim();

            const lines = items.map(i => `• ${i.qty}x ${i.name} (${money(i.qty * i.priceCents)})`).join('\n');
            const sum = items.reduce((a, i) => a + i.qty * i.priceCents, 0);
            const msgText = `Hola GRACE Snacks, soy ${fullName}.\nPedido:\n${lines}\nTotal: ${money(sum)}\nDirección: ${address}${note ? `\nNota: ${note}` : ''}`;

            let targetPhone = storePhone;
            let waUrl = '';
            try {
              const res = await api('delivery', { fullName, address, note, items });
              targetPhone = normalizePhone(res?.delivery_phone || res?.deliveryPhone) || storePhone;
              waUrl = res?.waUrl || '';
            } catch {
              waUrl = '';
            }

            if (isFallbackWaUrl(waUrl)) {
              waUrl = buildWhatsAppUrl(targetPhone, msgText);
            }

            cart.clear();
            toast('Pedido listo ✔');
            if (waUrl) window.open(waUrl, '_blank', 'noopener');
            await redraw();
          } catch (x) {
            toast(x.message);
            if (sub) sub.disabled = false;
          }
        };
      }
    };
  }

  return { tabs, view, clearCart, tourSteps };
})();

window.client = client;
