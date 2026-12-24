const api = (() => {
  const KEY = 'grace-html-v9';
  const DEV_QUICK_SWITCH = true;
  const DEV_PIN = '1234';
  let D;
  const day = (n = 0) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA');
  const need = (c, m) => { if (!c) throw new Error(m); };
  const int = (v, min = 0) => { need(String(v).trim() !== '' && Number.isInteger(+v) && +v >= min, 'Número inválido'); return +v; };
  const text = v => { v = String(v ?? '').trim(); need(v.length >= 2, 'Completa el texto'); return v; };
  const fullName = v => {
    const clean = text(v).replace(/\s+/g, ' ');
    need(clean.split(' ').length >= 2, 'Escribe nombre y apellido');
    return clean;
  };
  const tel = v => { v = String(v ?? '').replace(/\D/g, ''); need(/^\d{10,15}$/.test(v), 'Teléfono inválido'); return v; };
  const hash = async (pw, salt) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pw)))].map(x => x.toString(16).padStart(2, '0')).join('');

  const lastDayOfMonth = () => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  };

  const DEFAULT_TEMPLATE = '¡Ya casi llega la quincena, {nombre}! Recuerda darte un gusto en {negocio}: tienes {puntos} pts en nivel {nivel}.';

  async function user(name, phone, pw, role = 'client') {
    need(typeof pw === 'string' && pw.length >= 8, 'La contraseña requiere 8 caracteres o más');
    const qr = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const u = {
      id: ++D.seq, name, phone, role, qr, pass: await hash(pw, qr),
      cardTheme: 'classic', cardPattern: 'shine', qrColor: '#271c17', showRank: true
    };
    D.users.push(u);
    return u;
  }

  const balance = id => D.moves.reduce((s, m) => s + (m.uid === id ? m.points : 0), 0);
  const move = (uid, points, reason) => D.moves.unshift({ uid, points, reason, date: day() });
  const client = id => { const u = D.users.find(x => x.id === +id && x.role === 'client'); need(u, 'Cliente no existe'); return u; };
  const live = p => p.active && p.start <= day() && p.finish >= day();
  const levels = () => [...D.levels].sort((a, b) => a.min - b.min);

  function rankInfo(id) {
    const clients = D.users.filter(u => u.role === 'client');
    const sorted = clients.map(u => ({ id: u.id, spend: D.purchases.filter(p => p.uid === u.id && !p.voided).reduce((s, p) => s + p.cents, 0) }))
      .sort((a, b) => b.spend - a.spend);
    const pos = Math.max(0, sorted.findIndex(x => x.id === id)) + 1;
    const total = Math.max(1, sorted.length);
    const topPct = Math.max(1, Math.ceil((pos / total) * 100));
    return { pos, total, topPct };
  }

  function summary(id) {
    const { pass, ...u } = client(id);
    const mine = list => list.filter(x => x.uid === u.id);
    const spend = mine(D.purchases).reduce((s, p) => s + (p.voided ? 0 : p.cents), 0);
    return {
      ...u,
      cardTheme: u.cardTheme || 'classic', cardPattern: u.cardPattern || 'shine', qrColor: u.qrColor || '#271c17', showRank: u.showRank !== false,
      balance: balance(u.id), spend, rank: rankInfo(u.id),
      level: levels().filter(l => l.min <= spend).pop() || levels()[0],
      next: levels().find(l => l.min > spend),
      moves: mine(D.moves), purchases: mine(D.purchases), redemptions: mine(D.redemptions), deliveries: mine(D.deliveries || [])
    };
  }

  function buy(uid, cents) {
    const promos = D.promos.filter(live);
    const mult = Math.max(1, ...promos.filter(p => p.kind === 'multiplier').map(p => p.value));
    const points = Math.floor(cents * D.rate * mult / 100) + promos.filter(p => p.kind === 'bonus').reduce((s, p) => s + p.value, 0);
    D.purchases.unshift({ id: ++D.seq, uid, cents, points, date: day(), voided: false });
    move(uid, points, 'Compra');
  }

  function redeem(uid, rid) {
    const r = D.rewards.find(x => x.id === +rid);
    need(r && r.active && r.stock > 0, 'Recompensa no disponible');
    need(balance(uid) >= r.cost, 'Puntos insuficientes');
    r.stock--;
    D.redemptions.unshift({ uid, name: r.name, cost: r.cost, date: day() });
    move(uid, -r.cost, 'Canje: ' + r.name);
  }

  function renderCampaignText(template, u, s) {
    return String(template || DEFAULT_TEMPLATE)
      .replaceAll('{nombre}', u.name)
      .replaceAll('{nivel}', s.level.name)
      .replaceAll('{puntos}', String(s.balance))
      .replaceAll('{negocio}', 'GRACE Snacks');
  }

  /* =========================================================
     FLUJO A: PEDIDO DE DELIVERY DENTRO DEL SISTEMA
     ========================================================= */
  const deliveryFlow = {
    create(u, b) {
      const customerName = fullName(b.fullName || u.name);
      u.name = customerName;
      const items = Array.isArray(b.items) ? b.items.filter(i => i.qty > 0) : [];
      need(items.length > 0, 'Selecciona al menos un producto del menú');
      const address = text(b.address);
      const note = String(b.note || '').trim();
      const totalCents = items.reduce((s, i) => s + i.qty * i.priceCents, 0);
      const id = ++D.deliverySeq;
      const idempotencyKey = `delivery:${id}:created`;

      let req = (D.deliveries || []).find(x => x.idempotencyKey === idempotencyKey);
      if (!req) {
        req = { id, idempotencyKey, uid: u.id, customerName, phone: u.phone, items, address, note, totalCents, status: 'pending', date: day() };
        D.deliveries.unshift(req);
      }

      const lines = [
        `Hola GRACE Snacks, soy *${customerName}* (${u.phone}).`,
        'Quiero solicitar un delivery:',
        ...items.map(i => `- ${i.qty}x ${i.name}`),
        `Referencia: ${address}`,
        note ? `Nota: ${note}` : ''
      ].filter(Boolean);

      return { request: req, waUrl: `https://wa.me/${D.ownerPhone}?text=${encodeURIComponent(lines.join('\n'))}` };
    },
    list() {
      return (D.deliveries || []).map(d => ({ ...d, phone: d.phone || D.users.find(x => x.id === d.uid)?.phone || '' }));
    },
    pendingCount() {
      return (D.deliveries || []).filter(d => d.status === 'pending').length;
    },
    setStatus(id, status) {
      const d = (D.deliveries || []).find(x => x.id === +id);
      need(d, 'Pedido no encontrado');
      d.status = status === 'sent' ? 'sent' : 'pending';
    }
  };

  /* =========================================================
     FLUJO B: COLA PROGRAMADA (QUINCENA / FIN DE MES)
     ========================================================= */
  const campaignQueue = {
    enqueueToday() {
      const today = day();
      const todayDom = new Date().getDate();
      const isScheduledDay = D.campaign.enabled && (D.campaign.days || []).includes(todayDom);
      let added = 0;

      for (const u of D.users.filter(x => x.role === 'client')) {
        const key = `campaign:${u.id}:${today}`;
        if ((D.campaignOutbox || []).some(m => m.idempotencyKey === key)) continue;
        const s = summary(u.id);
        const phoneClean = String(u.phone || '').replace(/\D/g, '');
        D.campaignOutbox.unshift({
          id: ++D.seq, idempotencyKey: key, uid: u.id, name: u.name, toPhone: phoneClean,
          scheduledDate: today, scheduledDom: todayDom, isScheduledDay,
          message: renderCampaignText(D.campaign.template, u, s),
          status: 'queued', attempts: 0, maxAttempts: 3, lastError: null, updatedAt: today
        });
        added++;
      }
      return { added, isScheduledDay, todayDom };
    },
    runWorker() {
      let sent = 0, retried = 0, failed = 0;
      for (const m of (D.campaignOutbox || [])) {
        if (!['queued', 'failed_retryable'].includes(m.status)) continue;
        m.status = 'processing';
        m.attempts = (m.attempts || 0) + 1;
        m.updatedAt = day();
        const validPhone = /^\d{10,15}$/.test(String(m.toPhone || '').replace(/\D/g, ''));
        if (validPhone) {
          m.status = 'sent';
          m.lastError = null;
          sent++;
        } else {
          m.status = m.attempts < (m.maxAttempts || 3) ? 'failed_retryable' : 'failed_final';
          m.lastError = 'Teléfono sin formato válido para envío automático';
          if (m.status === 'failed_retryable') retried++;
          else failed++;
        }
      }
      return { sent, retried, failed };
    },
    retry(id) {
      const m = (D.campaignOutbox || []).find(x => x.id === +id);
      need(m, 'Mensaje no encontrado');
      m.status = 'queued';
      m.lastError = null;
      m.updatedAt = day();
    },
    isDueToday() {
      const todayDom = new Date().getDate();
      const scheduled = D.campaign.enabled && (D.campaign.days || []).includes(todayDom);
      const pendingInQueue = (D.campaignOutbox || []).some(m => m.scheduledDate === day() && ['queued', 'failed_retryable'].includes(m.status));
      return { todayDom, scheduled, pendingInQueue };
    }
  };

  async function seed(demo, admin) {
    D = {
      seq: 0, deliverySeq: 0, rate: 10, ownerPhone: '584120000000', alertsMuted: false,
      campaign: { enabled: true, cadence: 'biweekly', days: [14, lastDayOfMonth()], defaultTemplate: DEFAULT_TEMPLATE, template: DEFAULT_TEMPLATE },
      campaignOutbox: [], users: [], purchases: [], redemptions: [], moves: [], rewards: [], promos: [], deliveries: [],
      menu: [
        { id: 'm1', name: 'Galleta Clásica GRACE', priceCents: 350, desc: 'Horneada artesanal con chispas' },
        { id: 'm2', name: 'Vasito Mix Cosecha', priceCents: 500, desc: 'Snacks crujientes + dip dulce' },
        { id: 'm3', name: 'Combo GRACE Delivery', priceCents: 850, desc: '2 snacks + bebida fría' }
      ],
      levels: [
        { id: 1, name: 'Semilla', min: 0, perk: 'Acumula puntos' },
        { id: 2, name: 'Brote', min: 2500, perk: 'Promos exclusivas' },
        { id: 3, name: 'Cosecha', min: 7500, perk: 'Sorpresa mensual' },
        { id: 4, name: 'Legado', min: 15000, perk: 'Acceso anticipado' }
      ]
    };
    if (admin) D.users.push({ ...admin, id: ++D.seq });
    else await user('Administrador GRACE', '00000000000', 'Admin-Grace-2026', 'admin');
    if (!demo) return;
    D.rewards = [['Galleta', 'Una galleta a elección', 100, 20], ['Combo dulce', 'Vasito y bebida', 250, 10], ['Caja GRACE', 'Selección sorpresa', 500, 5]]
      .map(([name, info, cost, stock]) => ({ id: ++D.seq, name, info, cost, stock, active: 1 }));
    D.promos = [{ id: ++D.seq, name: 'Puntos dobles (DEMO)', kind: 'multiplier', value: 2, start: day(-1), finish: day(14), active: 1 }];
    const ids = [];
    for (const [i, n] of ['Ana Gómez', 'Luis Pérez', 'María Díaz'].entries()) ids.push((await user(n, '0412000000' + (i + 1), 'Cliente-Demo-1')).id);
    [[0, 1200], [0, 1800], [1, 800], [2, 500]].forEach(([i, c]) => buy(ids[i], c));
  }

  const routes = {
    client: {
      home: (b, u) => ({ ...summary(u.id), rewards: D.rewards.filter(r => r.active), levels: levels(), promos: D.promos.filter(live), menu: D.menu, ownerPhone: D.ownerPhone }),
      redeem: (b, u) => redeem(u.id, b.reward),
      profile: (b, u) => { u.name = fullName(b.name); },
      cardPrefs: (b, u) => {
        const themes = ['classic', 'honey', 'cacao', 'mint', 'berry', 'ocean', 'sunset', 'obsidian'];
        const patterns = ['plain', 'dots', 'grid', 'shine'];
        const qrColors = ['#271c17', '#c4552d', '#1c4d3e', '#52183b', '#103152', '#000000'];
        if (themes.includes(b.cardTheme)) u.cardTheme = b.cardTheme;
        if (patterns.includes(b.cardPattern)) u.cardPattern = b.cardPattern;
        if (qrColors.includes(b.qrColor)) u.qrColor = b.qrColor;
        if (b.showRank !== undefined) u.showRank = Boolean(b.showRank);
      },
      delivery: (b, u) => deliveryFlow.create(u, b)
    },
    admin: {
      config: () => ({ rate: D.rate, levels: levels(), rewards: D.rewards, promos: D.promos, menu: D.menu, ownerPhone: D.ownerPhone, campaign: D.campaign, alertsMuted: Boolean(D.alertsMuted) }),
      toggleAlerts: () => { D.alertsMuted = !D.alertsMuted; return { alertsMuted: D.alertsMuted }; },
      alertsSummary: () => {
        const pendingDeliveries = deliveryFlow.pendingCount();
        const outRewards = D.rewards.filter(r => r.active && r.stock < 1).length;
        const activePromos = D.promos.filter(live).length;
        const due = campaignQueue.isDueToday();
        const campaignAlert = due.scheduled || due.pendingInQueue;
        return {
          muted: Boolean(D.alertsMuted),
          badges: {
            Deliveries: pendingDeliveries ? { count: pendingDeliveries, alert: true } : null,
            Campañas: campaignAlert ? { count: '!', alert: true } : null,
            Recompensas: outRewards ? { count: outRewards, alert: false } : null,
            Promociones: activePromos === 0 ? { count: 0, alert: false } : null
          },
          campaignDue: campaignAlert, todayDom: due.todayDom
        };
      },
      dashboard: () => {
        const redeemed = D.redemptions.reduce((s, r) => s + r.cost, 0);
        const earned = D.moves.filter(m => m.points > 0).reduce((s, m) => s + m.points, 0);
        const validPurchases = D.purchases.filter(p => !p.voided);
        const revenueCents = validPurchases.reduce((s, p) => s + p.cents, 0);
        const activePoints = D.users.filter(u => u.role === 'client').reduce((s, u) => s + Math.max(0, balance(u.id)), 0);
        const liabilityCents = Math.round((activePoints / Math.max(1, D.rate)) * 100);
        const clientBreakdown = D.users.filter(u => u.role === 'client').map(u => ({
          name: u.name,
          spendCents: validPurchases.filter(p => p.uid === u.id).reduce((s, p) => s + p.cents, 0),
          points: balance(u.id)
        })).sort((a, b) => b.spendCents - a.spendCents);

        return {
          stats: {
            Clientes: D.users.filter(u => u.role === 'client').length,
            Compras: validPurchases.length,
            'Ingresos válidos': money(revenueCents),
            'Puntos canjeados': redeemed,
            Deliveries: deliveryFlow.pendingCount()
          },
          finance: { revenueCents, activePoints, liabilityCents, earned, redeemed, clientBreakdown },
          salesReport: D.purchases.map(p => ({
            id: p.id, date: p.date, client: D.users.find(x => x.id === p.uid)?.name || 'Cliente',
            cents: p.cents, points: p.points, status: p.voided ? 'Anulada' : 'Válida'
          })),
          activity: D.moves.slice(0, 10).map(m => ({ ...m, name: D.users.find(x => x.id === m.uid)?.name || 'Cliente' })),
          deliveries: deliveryFlow.list()
        };
      },
      campaignBatch: () => {
        const due = campaignQueue.isDueToday();
        const eligible = D.users.filter(u => u.role === 'client').map(u => {
          const s = summary(u.id);
          const message = renderCampaignText(D.campaign.template, u, s);
          const phoneClean = String(u.phone || '').replace(/\D/g, '');
          const queuedToday = (D.campaignOutbox || []).find(m => m.uid === u.id && m.scheduledDate === day());
          return {
            uid: u.id, name: u.name, phone: u.phone, level: s.level.name, balance: s.balance,
            message, waUrl: `https://wa.me/${phoneClean}?text=${encodeURIComponent(message)}`,
            queueStatus: queuedToday?.status || 'sin_encolar'
          };
        });
        return {
          campaign: D.campaign, todayDom: due.todayDom, isScheduledDay: due.scheduled,
          eligible, outbox: (D.campaignOutbox || []).slice(0, 30)
        };
      },
      saveCampaign: b => {
        const days = String(b.days || '14,28').split(',').map(x => parseInt(x.trim(), 10)).filter(n => n >= 1 && n <= 31);
        need(days.length > 0, 'Indica al menos un día válido (1-31)');
        D.campaign = { ...D.campaign, enabled: +b.enabled ? true : false, cadence: ['biweekly', 'monthly', 'weekly'].includes(b.cadence) ? b.cadence : 'biweekly', days: [...new Set(days)].sort((a, x) => a - x), template: text(b.template) };
      },
      resetCampaignTemplate: () => { D.campaign.template = D.campaign.defaultTemplate || DEFAULT_TEMPLATE; },
      enqueueCampaignToday: () => campaignQueue.enqueueToday(),
      runCampaignWorker: () => campaignQueue.runWorker(),
      retryCampaignMsg: b => campaignQueue.retry(b.id),
      clients: b => { const q = norm(b.q); return D.users.filter(x => x.role === 'client' && (!q || x.qr === b.q || norm(x.name).includes(q) || norm(x.phone).includes(q))); },
      client: b => summary(b.id),
      purchase: b => { const cents = Math.round(Number(b.amount) * 100); need(cents > 0, 'Importe inválido'); buy(client(b.id).id, cents); },
      void: b => { const p = D.purchases.find(x => x.id === +b.id); need(p && !p.voided, 'Compra no disponible'); need(balance(p.uid) >= p.points, 'Esos puntos ya se canjearon'); p.voided = true; move(p.uid, -p.points, 'Anulación de compra #' + p.id); },
      bonus: b => move(client(b.id).id, int(b.points, 1), 'Bono: ' + text(b.reason)),
      redeemFor: b => redeem(client(b.id).id, b.reward),
      resetPassword: async b => { const u = client(b.id); need(String(b.password).length >= 8, 'Mínimo 8 caracteres'); u.pass = await hash(b.password, u.qr); },
      rate: b => { D.rate = int(b.rate, 1); },
      level: b => { const target = D.levels.find(l => l.id === +b.id); need(target, 'Nivel no encontrado'); Object.assign(target, { name: text(b.name), min: int(b.min), perk: text(b.perk) }); const sorted = levels(); need(sorted[0].min === 0 && sorted.map(l => l.id).join() === '1,2,3,4' && new Set(sorted.map(l => l.min)).size === 4, 'El nivel 1 empieza en 0 y los umbrales de los 4 niveles van en aumento'); },
      reward: b => { const v = { name: text(b.name), info: text(b.info), cost: int(b.cost, 1), stock: int(b.stock), active: +b.active ? 1 : 0 }; b.id ? Object.assign(D.rewards.find(r => r.id === +b.id), v) : D.rewards.push({ id: ++D.seq, ...v }); },
      toggleReward: b => { const r = D.rewards.find(x => x.id === +b.id); need(r, 'Recompensa no encontrada'); r.active = r.active ? 0 : 1; },
      promo: b => { need(['multiplier', 'bonus'].includes(b.kind), 'Tipo: multiplier o bonus'); need(/^\d{4}-\d\d-\d\d$/.test(b.start) && /^\d{4}-\d\d-\d\d$/.test(b.finish) && b.finish >= b.start, 'Fechas inválidas'); const v = { name: text(b.name), kind: b.kind, value: int(b.value, 1), start: b.start, finish: b.finish, active: +b.active ? 1 : 0 }; b.id ? Object.assign(D.promos.find(p => p.id === +b.id), v) : D.promos.push({ id: ++D.seq, ...v }); },
      togglePromo: b => { const p = D.promos.find(x => x.id === +b.id); need(p, 'Promoción no encontrada'); p.active = p.active ? 0 : 1; },
      deliveryStatus: b => deliveryFlow.setStatus(b.id, b.status),
      reset: async (b, u) => { await seed(b.demo === true, u); sessionStorage.removeItem('uid'); }
    }
  };

  return async (name, b = {}) => {
    D = JSON.parse(localStorage.getItem(KEY));
    if (!D) await seed(true);
    if (name === 'devRoleSwitch') {
      if (!DEV_QUICK_SWITCH) throw new Error('Deshabilitado');
      need(String(b.pin || '') === DEV_PIN, 'PIN de prueba incorrecto');
      const target = b.role === 'admin' ? D.users.find(u => u.role === 'admin') : D.users.find(u => u.role === 'client');
      need(target, 'Cuenta de prueba no disponible');
      sessionStorage.setItem('uid', target.id);
      localStorage.setItem(KEY, JSON.stringify(D));
      return { role: target.role };
    }
    const u = D.users.find(x => x.id === +sessionStorage.getItem('uid'));
    let out;
    if (name === 'register' || name === 'login') {
      const phone = tel(b.phone);
      let found = D.users.find(x => x.phone === phone);
      if (name === 'register') { need(!found, 'Ese teléfono ya está registrado'); found = await user(fullName(b.name), phone, b.password); }
      else need(found && found.pass === await hash(b.password, found.qr), 'Teléfono o contraseña incorrectos');
      sessionStorage.setItem('uid', found.id);
      out = { role: found.role };
    } else if (name === 'logout') { sessionStorage.removeItem('uid'); }
    else { need(u, 'Inicia sesión'); if (name === 'me') out = { id: u.id, role: u.role }; else { need(Object.hasOwn(routes[u.role], name), 'Sin permiso'); out = await routes[u.role][name](b, u); } }
    localStorage.setItem(KEY, JSON.stringify(D));
    return out ?? {};
  };
})();