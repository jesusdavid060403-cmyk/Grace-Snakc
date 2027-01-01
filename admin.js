const admin = (() => {
  const tabs = ['Dashboard', 'Clientes', 'Deliveries', 'Campañas', 'Reportes', 'Niveles', 'Recompensas', 'Promociones', 'Datos'];
  let selected = null, query = '';
  const clear = () => { selected = null; };
  const openClient = id => { selected = id || null; };

  const tourSteps = [
    { tab: 'Dashboard', selector: '.grid', title: 'Dashboard y finanzas', body: 'Compara ingresos, puntos canjeados y pasivo pendiente en puntos para no gastar de más.' },
    { tab: 'Clientes', selector: '#search', title: 'Clientes', body: 'Busca sin acentos, por teléfono o QR y gestiona compras, bonos o anulaciones.' },
    { tab: 'Deliveries', selector: 'main', title: 'Deliveries', body: 'Revisa pedidos entrantes y márcalos como enviados.' },
    { tab: 'Reportes', selector: 'main', title: 'Reporte PDF de ventas', body: 'Exporta o imprime en PDF el detalle de ventas realizadas y puntos generados.' }
  ];

  function createShortIdMap(ids = []) {
    const map = new Map();
    let n = 1;
    for (const id of ids) {
      const key = String(id ?? '');
      if (!key || map.has(key)) continue;
      map.set(key, n++);
    }
    return id => map.get(String(id ?? '')) ?? id;
  }

  function donutSvg(revenueCents, liabilityCents) {
    const r = 46, c = 2 * Math.PI * r;
    const total = Math.max(1, revenueCents + liabilityCents);
    const revLen = (revenueCents / total) * c;
    const liaLen = (liabilityCents / total) * c;
    return `<div class="donut-box">
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="${r}" fill="none" stroke="#eadfce" stroke-width="18"/>
        <circle cx="60" cy="60" r="${r}" fill="none" stroke="#c4552d" stroke-width="18" stroke-dasharray="${revLen} ${c}" transform="rotate(-90 60 60)"/>
        <circle cx="60" cy="60" r="${r}" fill="none" stroke="#eaa93b" stroke-width="18" stroke-dasharray="${liaLen} ${c}" stroke-dashoffset="${-revLen}" transform="rotate(-90 60 60)"/>
      </svg>
      <div>
        <div class="legend-item"><span class="legend-dot" style="background:#c4552d"></span>Ingresos válidos: <b>${money(revenueCents)}</b></div>
        <div class="legend-item"><span class="legend-dot" style="background:#eaa93b"></span>Pasivo estimado en puntos: <b>${money(liabilityCents)}</b></div>
        <small>Alerta: si gastas toda la caja sin reservar este margen, cubrir canjes futuros cuesta más.</small>
      </div>
    </div>`;
  }

  function buildClientQrUrl(clientId) {
    const base = `${location.origin}${location.pathname}`;
    return `${base}#client=${encodeURIComponent(String(clientId || ''))}`;
  }

  function qrCard(clientId, clientName) {
    const qrTarget = buildClientQrUrl(clientId);
    const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(qrTarget)}`;
    return card(
      'Código QR del cliente',
      `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
        <img src="${esc(qrImg)}" alt="QR de ${esc(clientName || 'Cliente')}" width="180" height="180" style="border-radius:8px;border:1px solid #eadfce;background:#fff;padding:6px">
        <div style="flex:1;min-width:220px">
          <p><small>Al escanear este QR se abre directamente la ficha de este cliente en la app.</small></p>
          <p><code style="word-break:break-all">${esc(qrTarget)}</code></p>
          <p>${btn('copyQr', 'Copiar enlace QR', qrTarget, 's')}</p>
        </div>
      </div>`
    );
  }

  async function view(tab, redraw) {
    const activeTab = tabs.includes(tab) ? tab : 'Dashboard';
    const c = await api('config');
    const alerts = await api('alertsSummary');
    const rawBadges = alerts?.badges || {};
    const badges = {
      ...rawBadges,
      Dashboard: { count: 0 },
      Clientes: { count: 0 }
    };

    const send = (name, body) => async f => {
      await api(name, { ...body, ...f });
      await redraw();
    };
    const fields = (labels, item) => Object.entries(labels).map(([k, l]) => [k, l, item[k]]);
    const edit = (kind, title, labels, item) => modal(title, fields(labels, item), send(kind, { id: item.id }));

    const actions = {
      open: async id => { selected = id; await redraw(); },
      back: async () => { selected = null; await redraw(); },
      printPdf: () => { window.print(); },
      copyQr: async url => {
        try {
          await navigator.clipboard?.writeText(url || '');
          toast('Enlace QR copiado ✔');
        } catch {
          toast('Copia el enlace manualmente desde la ficha');
        }
      },
      level: id => edit('level', 'Nivel', { name: 'Nombre', min: 'Desde (centavos)', perk: 'Beneficio' }, (c.levels || []).find(x => x.id == id) || { name: '', min: 0, perk: '' }),
      rate: () => modal(
        'Costeo de puntos',
        [
          ['points', 'Puntos a otorgar', c.rate ?? 10],
          ['dollars', 'Por cada cuántos $ (ej. 1, 5, 10)', c.rateUnitDollars ?? 1]
        ],
        async f => {
          await api('rate', {
            rate: Number(f.points),
            unitDollars: Number(f.dollars)
          });
          toast('Costeo de puntos actualizado ✔');
          await redraw();
        }
      ),
      reward: id => edit('reward', 'Recompensa', { name: 'Nombre', info: 'Descripción', cost: 'Puntos', stock: 'Disponibles', active: 'Activa (1 sí, 0 no)' }, (c.rewards || []).find(x => x.id == id) || { active: 1 }),
      toggleReward: async id => { await api('toggleReward', { id }); toast('Estado de recompensa actualizado ✔'); await redraw(); },
      promo: id => edit('promo', 'Promoción', { name: 'Nombre', kind: 'multiplier o bonus', value: 'Valor', start: 'Desde (AAAA-MM-DD)', finish: 'Hasta (AAAA-MM-DD)', active: 'Activa (1 sí, 0 no)' }, (c.promos || []).find(x => x.id == id) || { kind: 'multiplier', value: 2, active: 1 }),
      togglePromo: async id => { await api('togglePromo', { id }); toast('Estado de promoción actualizado ✔'); await redraw(); },
      resetTemplate: async () => { await api('resetCampaignTemplate'); toast('Mensaje predeterminado restaurado ✔'); await redraw(); },
      enqueueToday: async () => {
        const res = await api('enqueueCampaignToday');
        toast(`Encolados: ${res.added} (día ${res.todayDom}${res.isScheduledDay ? ' · programado' : ''})`);
        await redraw();
      },
      runWorker: async () => {
        const res = await api('runCampaignWorker');
        toast(`Worker: ${res.sent} enviados · ${res.retried} reintento · ${res.failed} fallidos`);
        await redraw();
      },
      retryMsg: async id => {
        await api('retryCampaignMsg', { id });
        toast('Mensaje devuelto a cola ✔');
        await redraw();
      },
      buy: () => {
        const key = crypto.randomUUID();
        modal('Registrar compra', [['amount', 'Importe en $', '']], async f => {
          await api('purchase', { id: selected, key, amount: Number(f.amount) });
          await redraw();
        });
      },
      void: id => modal('¿Anular esta compra?', [], send('void', { id })),
      bonus: () => modal('Bonificación', [['points', 'Puntos', ''], ['reason', 'Motivo', '']], send('bonus', { id: selected })),
      give: id => modal('¿Canjear para este cliente?', [], send('redeemFor', { id: selected, reward: id })),
      pass: () => modal('Nueva contraseña temporal', [['password', 'Mínimo 8 caracteres', '']], send('resetPassword', { id: selected })),
      sent: async id => {
        const res = await api('deliveryStatus', { id, status: 'sent' });
        const ptsText = typeof res?.pointsAwarded === 'number' ? ` (+${res.pointsAwarded} pts)` : '';
        toast(`Marcado como enviado y notificado al cliente${ptsText} ✔`);
        await redraw();
      },
      demo: () => modal('Se borrará TODO y volverán los datos demo', [], async () => { await api('reset', { demo: true }); location.reload(); }),
      empty: () => modal('Se borrarán TODOS los clientes y registros', [], async () => { await api('reset', { demo: false }); location.reload(); })
    };

    const pendingDel = Number(badges.Deliveries?.count || 0);
    const banner = !alerts?.muted && (pendingDel > 0 || alerts?.campaignDue)
      ? `<div class="alert-banner no-print"><div><b>Avisos del negocio:</b> ${[
          pendingDel > 0 ? `${pendingDel} delivery(s) pendiente(s)` : '',
          alerts?.campaignDue ? 'Hoy toca recordatorio de quincena/fin de mes' : ''
        ].filter(Boolean).join(' · ')}</div>${btn('tab', pendingDel > 0 ? 'Ver Deliveries' : 'Ver Campañas', pendingDel > 0 ? 'Deliveries' : 'Campañas', 's')}</div>`
      : '';

    let html;
    if (activeTab === 'Dashboard') {
      const d = await api('dashboard');
      const f = d.finance || { revenueCents: 0, liabilityCents: 0, clientBreakdown: [] };
      const sortedBreakdown = [...(f.clientBreakdown || [])].sort((a, b) => {
        const spendDiff = Number(b.spendCents || 0) - Number(a.spendCents || 0);
        if (spendDiff !== 0) return spendDiff;
        const ptsDiff = Number(b.points || 0) - Number(a.points || 0);
        if (ptsDiff !== 0) return ptsDiff;
        return String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' });
      });
      const clientTable = table(
        ['Cliente', 'Compras ($)', 'Puntos actuales'],
        sortedBreakdown.map(x => [esc(x.name), money(x.spendCents), x.points])
      );
      html = banner +
        `<div class="grid">${Object.entries(d.stats || {}).map(([k, v]) => card(k, `<div class="big">${v}</div>`)).join('')}</div>` +
        `<div class="stats-split">${card('Caja vs. puntos pendientes', donutSvg(f.revenueCents || 0, f.liabilityCents || 0))}${card('Puntos por cliente vs. compras', clientTable)}</div>` +
        card('Actividad reciente', table(['Fecha', 'Cliente', 'Motivo', 'Puntos'], (d.activity || []).map(m => [m.date, esc(m.name), esc(m.reason), m.points])));
    } else if (activeTab === 'Reportes') {
      const d = await api('dashboard');
      const sales = d.salesReport || [];
      const shortSaleId = createShortIdMap([...sales].reverse().map(x => x.id));
      const rows = sales.map(x => [
        `#${shortSaleId(x.id)}`,
        x.date,
        esc(x.client),
        money(x.cents),
        x.points,
        x.status
      ]);
      html = card('Reporte de ventas realizadas (PDF)', `<p class="no-print">Usa el botón para guardar o imprimir este reporte en PDF.</p>` +
        `<div class="no-print">${btn('printPdf', 'Imprimir / Guardar PDF')}</div>` +
        table(['Venta', 'Fecha', 'Cliente', 'Importe', 'Puntos', 'Estado'], rows));
    } else if (activeTab === 'Clientes' && selected) {
      const s = await api('client', { id: selected });
      const validPurchases = (s.purchases || []).filter(p => !p.voided);
      const shortPurchaseId = createShortIdMap([...validPurchases].reverse().map(p => p.id));
      const voidButtons = validPurchases
        .map(p => btn('void', `#${shortPurchaseId(p.id)} · ${money(p.cents)}`, p.id, 's'))
        .join('') || 'Nada que anular';

      html = btn('back', '← Volver', '', 's') +
        card(esc(s.name), `<p>${esc(s.phone)}</p><div class="big">${s.balance} pts</div>${progress(s)}<p>${btn('buy', 'Registrar compra')}${btn('bonus', 'Bonificar', '', 's')}${btn('pass', 'Restablecer contraseña', '', 's')}</p>`) +
        qrCard(s.id || selected, s.name) +
        card('Canjear', (c.rewards || []).filter(r => r.active && r.stock > 0).map(r => btn('give', `${esc(r.name)} (${r.cost})`, r.id, 's')).join('')) +
        card('Anular compra', voidButtons) +
        activity(s);
    } else if (activeTab === 'Clientes') {
      const list = await api('clients', { q: query });
      html = `<form id="search" class="card"><input name="q" value="${esc(query)}" placeholder="Nombre (sin acentos), teléfono o QR"><button>Buscar</button></form>` +
        card('Clientes', table(['Nombre', 'Teléfono', ''], (list || []).map(u => [esc(u.name), u.phone, btn('open', 'Abrir', u.id)])));
    } else if (activeTab === 'Deliveries') {
      const d = await api('dashboard');
      const rows = (d.deliveries || []).map(x => [
        x.date, esc(x.customerName), esc(x.phone), esc((x.items || []).map(i => `${i.qty}x ${i.name}`).join(', ')), esc(x.address),
        x.status === 'sent' ? 'Enviado' : btn('sent', 'Marcar enviado', x.id, 's')
      ]);
      html = card('Solicitudes de delivery', table(['Fecha', 'Cliente', 'Teléfono', 'Pedido', 'Referencia', 'Estado'], rows));
    } else if (activeTab === 'Campañas') {
      const b = await api('campaignBatch');
      const cfgForm = card('Recordatorio quincena / fin de mes', `<form id="campForm">
        <label>Estado<select name="enabled"><option value="1" ${b.campaign.enabled ? 'selected' : ''}>Activa</option><option value="0" ${!b.campaign.enabled ? 'selected' : ''}>Pausada</option></select></label>
        <label>Frecuencia<select name="cadence"><option value="biweekly" ${b.campaign.cadence === 'biweekly' ? 'selected' : ''}>Quincenal (días 14 y cierre)</option><option value="monthly" ${b.campaign.cadence === 'monthly' ? 'selected' : ''}>Mensual</option><option value="weekly" ${b.campaign.cadence === 'weekly' ? 'selected' : ''}>Semanal</option></select></label>
        <label>Días del mes (separados por coma)<input name="days" value="${esc((b.campaign.days || [14, 28]).join(','))}" required></label>
        <label>Mensaje predeterminado editable ({nombre}, {nivel}, {puntos}, {negocio})<textarea name="template" rows="3" required>${esc(b.campaign.template)}</textarea></label>
        <div class="msg-preview"><b>Vista previa base:</b>\n${esc(b.campaign.defaultTemplate || b.campaign.template)}</div>
        <button type="submit">Guardar campaña</button>${btn('resetTemplate', 'Restaurar mensaje base', '', 's')}
      </form>`);

      const statusText = b.isScheduledDay
        ? `Hoy (día ${b.todayDom}) toca envío programado.`
        : `Hoy es día ${b.todayDom} (programado en días: ${(b.campaign.days || []).join(', ')}). Puedes probar la cola en cualquier momento:`;

      const outbox = b.outbox || [];
      const shortOutboxId = createShortIdMap([...outbox].reverse().map(m => m.id));
      const outboxRows = outbox.map(m => {
        const canRetry = m.status === 'failed_retryable' || m.status === 'failed_final';
        const errTxt = m.lastError ? `<br><small>${esc(m.lastError)}</small>` : '';
        return [
          `#${shortOutboxId(m.id)}`,
          esc(m.name || 'Cliente'),
          esc(m.toPhone || ''),
          `${esc(m.status)} (${m.attempts || 0}/${m.maxAttempts || 3})${errTxt}`,
          canRetry ? btn('retryMsg', 'Reintentar', m.id, 's') : '—'
        ];
      });

      const queueCard = card('Cola programada (campaignOutbox)',
        `<p>${statusText}</p>` +
        `<p>${btn('enqueueToday', 'Encolar lote de hoy')}${btn('runWorker', 'Ejecutar worker', '', 's')}</p>` +
        table(['ID', 'Cliente', 'Teléfono', 'Estado', 'Acción'], outboxRows)
      );

      const batchRows = (b.eligible || []).map(x => [
        esc(x.name),
        `${esc(x.level)} · ${x.balance} pts`,
        `${esc(x.queueStatus)} · <a class="btn s" href="${x.waUrl}" target="_blank" rel="noopener">WhatsApp</a>`
      ]);

      html = cfgForm + queueCard + card('Clientes elegibles hoy', table(['Cliente', 'Nivel / Saldo', 'Cola / Enlace'], batchRows));
    } else if (activeTab === 'Niveles') {
      const unit = Number(c.rateUnitDollars || 1);
      const rateLabel = unit === 1 ? `${c.rate} puntos por $1` : `${c.rate} puntos cada $${unit}`;
      html = btn('rate', `${rateLabel} · cambiar`) +
        (c.levels || []).map(l => card(esc(l.name), `<p>Desde ${money(l.min)} · ${esc(l.perk)}</p>` + btn('level', 'Editar', l.id, 's'))).join('');
    } else if (activeTab === 'Recompensas') {
      html = btn('reward', '+ Nueva') +
        card('Catálogo', table(['Nombre', 'Puntos', 'Stock', 'Estado', 'Acciones'], (c.rewards || []).map(r => [
          esc(r.name), r.cost, r.stock, r.active ? 'Activa' : 'Pausada',
          btn('reward', 'Editar', r.id, 's') + btn('toggleReward', r.active ? 'Quitar' : 'Poner', r.id, 's')
        ])));
    } else if (activeTab === 'Promociones') {
      html = btn('promo', '+ Nueva') +
        card('Promociones', table(['Nombre', 'Tipo', 'Vigencia', 'Estado', 'Acciones'], (c.promos || []).map(p => [
          esc(p.name), `${p.kind} ${p.value}`, `${p.start} a ${p.finish}`, p.active ? 'Activa' : 'Pausada',
          btn('promo', 'Editar', p.id, 's') + btn('togglePromo', p.active ? 'Quitar' : 'Poner', p.id, 's')
        ])));
    } else {
      html = card('Teléfono de delivery (WhatsApp)', `<form id="deliveryPhoneForm">
        <label>Número internacional (sin + ni espacios)<input name="delivery_phone" value="${esc(c.deliveryPhone || c.delivery_phone || '')}" placeholder="Ej. 584120614939"></label>
        <button type="submit">Guardar teléfono</button>
      </form>`) +
        card('Datos', btn('demo', 'Restaurar demo') + btn('empty', 'Comenzar vacío', '', 's'));
    }

    return {
      html, actions, badges, alertsMuted: alerts?.muted,
      bind: () => {
        const f = $('#search');
        if (f) f.onsubmit = async e => { e.preventDefault(); query = f.elements.q.value.trim(); await redraw(); };
        const cf = $('#campForm');
        if (cf) cf.onsubmit = async e => {
          e.preventDefault();
          const fd = new FormData(cf);
          await api('saveCampaign', { enabled: fd.get('enabled'), cadence: fd.get('cadence'), days: fd.get('days'), template: fd.get('template') });
          toast('Campaña guardada ✔');
          await redraw();
        };
        const df = $('#deliveryPhoneForm');
        if (df) df.onsubmit = async e => {
          e.preventDefault();
          const phone = String(new FormData(df).get('delivery_phone') || '').replace(/\D/g, '');
          await api('config', { delivery_phone: phone });
          toast('Teléfono de delivery guardado ✔');
          await redraw();
        };
      }
    };
  }
  return { tabs, view, clear, openClient, tourSteps };
})();

window.admin = admin;
