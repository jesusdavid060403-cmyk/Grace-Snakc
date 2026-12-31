const SUPABASE_URL = 'https://biksrualnwjhntzeyfvk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Gl3BcvT1vcHVGWcceHmYqQ_3KucTxOU';
const SESSION_KEY = 'grace_session_user';
const CARD_PREFS_PREFIX = 'grace_card_prefs_';
const FALLBACK_WA_PHONE = '584120614939';

const DEFAULT_MENU = [
  { id: 'cookie-clasica', name: 'Galleta Clásica con Chispas', desc: 'Suave por dentro, bordes dorados', priceCents: 250 },
  { id: 'cookie-doble-choco', name: 'Doble Chocolate', desc: 'Cacao intenso y trozos de chocolate', priceCents: 300 },
  { id: 'combo-pareja', name: 'Combo 2 Galletas', desc: 'Ideal para compartir', priceCents: 450 },
  { id: 'caja-6', name: 'Caja x6 Snacks', desc: 'Surtido de la casa', priceCents: 1200 }
];

const DEFAULT_LEVELS = [
  { id: 1, name: 'Semilla', min: 0, perk: 'Acumula puntos en cada compra' },
  { id: 2, name: 'Antojo', min: 2000, perk: 'Acceso a promociones especiales' },
  { id: 3, name: 'VIP', min: 5000, perk: 'Prioridad en entregas y canjes' }
];

const DEFAULT_TEMPLATE = 'Hola {nombre}, en {negocio} tienes {puntos} pts (nivel {nivel}). ¡Te esperamos!';

let currentUser = null;
try {
  currentUser = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
} catch {
  currentUser = null;
}

let settingsCache = { data: null, expiresAt: 0 };
let settingsInflight = null;

function invalidateSettingsCache() {
  settingsCache = { data: null, expiresAt: 0 };
  settingsInflight = null;
}

function saveSession(u) {
  currentUser = u;
  if (u) sessionStorage.setItem(SESSION_KEY, JSON.stringify(u));
  else sessionStorage.removeItem(SESSION_KEY);
}

function loadCardPrefs(userId) {
  if (!userId) return {};
  try {
    return JSON.parse(localStorage.getItem(`${CARD_PREFS_PREFIX}${userId}`) || '{}');
  } catch {
    return {};
  }
}

function saveCardPrefs(userId, prefs) {
  if (!userId) return {};
  const next = { ...loadCardPrefs(userId), ...prefs };
  try {
    localStorage.setItem(`${CARD_PREFS_PREFIX}${userId}`, JSON.stringify(next));
  } catch {
    // Ignorar errores de cuota o modo privado
  }
  return next;
}

function normalizePhone(p) {
  return String(p || '').replace(/\D/g, '');
}

function buildWaUrl(phone, text) {
  const clean = normalizePhone(phone) || FALLBACK_WA_PHONE;
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

function normalizeSettingsRow(row = {}) {
  const businessName =
    row.business_name ??
    row.nombre_de_la_empresa ??
    'GRACE Snacks';

  const rawPhone =
    row.delivery_phone ??
    row['teléfono de entrega'] ??
    row.telefono_de_entrega ??
    FALLBACK_WA_PHONE;

  const alertsMuted =
    row.alerts_muted ??
    row.alertas_silenciadas ??
    false;

  const pointsPerDollar =
    row.points_per_dollar ??
    row.puntos_por_dolar ??
    10;

  return {
    id: row.id ?? 1,
    business_name: String(businessName || 'GRACE Snacks'),
    delivery_phone: normalizePhone(rawPhone) || FALLBACK_WA_PHONE,
    alerts_muted: Boolean(alertsMuted),
    points_per_dollar: Number(pointsPerDollar ?? 10)
  };
}

function mapRewardRows(rows = []) {
  return (Array.isArray(rows) ? rows : []).map(r => ({
    id: r.id,
    name: r.name || 'Premio',
    info: r.info || '',
    cost: Number(r.cost ?? 0),
    stock: Number(r.stock ?? 0),
    active: r.active === true || r.active === 1 ? 1 : 0
  }));
}

async function sbRpc(fn, params = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`
    },
    body: JSON.stringify(params)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || data.error_description || 'Error en el servidor');
  return data;
}

async function sbFrom(path, opts = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: opts.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      Prefer: opts.prefer || 'return=representation'
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const data = await res.json().catch(() => ([]));
  if (!res.ok) throw new Error(data.message || 'Error consultando Supabase');
  return data;
}

async function safeSelect(path, fallback = []) {
  try {
    const rows = await sbFrom(path);
    return Array.isArray(rows) ? rows : fallback;
  } catch {
    return fallback;
  }
}

async function fetchStoreSettingsOnce(force = false) {
  const now = Date.now();
  if (!force && settingsCache.data && now < settingsCache.expiresAt) {
    return settingsCache.data;
  }
  if (!force && settingsInflight) {
    return settingsInflight;
  }

  settingsInflight = (async () => {
    const rows = await safeSelect(
      'store_settings?id=eq.1&select=id,business_name,delivery_phone,alerts_muted',
      []
    );
    const normalized = normalizeSettingsRow(rows[0] || {});
    settingsCache = { data: normalized, expiresAt: Date.now() + 15000 };
    return normalized;
  })().finally(() => {
    settingsInflight = null;
  });

  return settingsInflight;
}

async function patchStoreSettingsSafe(patch) {
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined);
  if (!entries.length) return;

  try {
    await sbFrom('store_settings?id=eq.1', { method: 'PATCH', body: patch });
    return;
  } catch {
    const esPatch = {};
    if (patch.business_name !== undefined) esPatch.nombre_de_la_empresa = patch.business_name;
    if (patch.delivery_phone !== undefined) esPatch['teléfono de entrega'] = patch.delivery_phone;
    if (patch.alerts_muted !== undefined) esPatch.alertas_silenciadas = patch.alerts_muted;
    if (patch.points_per_dollar !== undefined) esPatch.puntos_por_dolar = patch.points_per_dollar;

    if (Object.keys(esPatch).length) {
      await sbFrom('store_settings?id=eq.1', { method: 'PATCH', body: esPatch });
    }
  }
}

async function api(action, payload = {}) {
  switch (action) {
    case 'register': {
      const cleanPhone = normalizePhone(payload.phone);
      const rows = await sbRpc('register_user', {
        p_name: String(payload.name || '').trim(),
        p_phone: cleanPhone || payload.phone,
        p_password: payload.password
      });
      const row = Array.isArray(rows) ? rows[0] : rows;
      if (!row?.id) throw new Error('No se pudo completar el registro.');
      const userObj = {
        id: row.id,
        name: row.full_name,
        phone: row.phone,
        role: row.role,
        points: row.points ?? 0,
        mustChangePassword: Boolean(row.must_change_password)
      };
      saveSession(userObj);
      return userObj;
    }

    case 'login': {
      const rows = await sbRpc('login_user', {
        p_phone: normalizePhone(payload.phone) || payload.phone,
        p_password: payload.password
      });
      const row = Array.isArray(rows) ? rows[0] : rows;
      const userObj = {
        id: row.id,
        name: row.full_name,
        phone: row.phone,
        role: row.role,
        points: row.points ?? 0,
        mustChangePassword: Boolean(row.must_change_password)
      };
      saveSession(userObj);
      return userObj;
    }

    case 'me': {
      if (!currentUser?.id) throw new Error('Sin sesión');
      return currentUser;
    }

    case 'logout': {
      saveSession(null);
      return { ok: true };
    }

    case 'getStoreSettings': {
      return await fetchStoreSettingsOnce(Boolean(payload?.force));
    }

    case 'config': {
      const patch = {};
      if (typeof payload.delivery_phone === 'string') {
        patch.delivery_phone = normalizePhone(payload.delivery_phone) || null;
      }
      if (typeof payload.deliveryPhone === 'string') {
        patch.delivery_phone = normalizePhone(payload.deliveryPhone) || null;
      }
      if (typeof payload.business_name === 'string' && payload.business_name.trim()) {
        patch.business_name = payload.business_name.trim();
      }
      if (typeof payload.alerts_muted === 'boolean') {
        patch.alerts_muted = payload.alerts_muted;
      }

      if (Object.keys(patch).length > 0) {
        if (currentUser?.id && patch.delivery_phone !== undefined && Object.keys(patch).length === 1) {
          try {
            await sbRpc('set_delivery_phone', { p_admin_id: currentUser.id, p_phone: patch.delivery_phone ?? '' });
          } catch {
            await patchStoreSettingsSafe(patch);
          }
        } else {
          await patchStoreSettingsSafe(patch);
        }
        invalidateSettingsCache();
      }

      const [fresh, rewardRows] = await Promise.all([
        fetchStoreSettingsOnce(true),
        safeSelect('rewards?select=id,name,info,cost,stock,active&order=created_at.desc', [])
      ]);
      const phone = normalizePhone(fresh.delivery_phone) || FALLBACK_WA_PHONE;

      return {
        businessName: fresh.business_name || 'GRACE Snacks',
        deliveryPhone: phone,
        alertsMuted: Boolean(fresh.alerts_muted),
        rate: Number(fresh.points_per_dollar ?? 10),
        levels: DEFAULT_LEVELS,
        rewards: mapRewardRows(rewardRows),
        promos: []
      };
    }

    case 'alertsSummary': {
      const [settings, pendingOrders, pendingResets] = await Promise.all([
        fetchStoreSettingsOnce(false),
        safeSelect('orders?status=eq.pending&select=id&limit=50', []),
        safeSelect('password_reset_requests?status=eq.pending&select=id,phone&limit=50', [])
      ]);

      const safeOrders = Array.isArray(pendingOrders) ? pendingOrders : [];
      const safeResets = Array.isArray(pendingResets) ? pendingResets : [];
      const ordersCount = safeOrders.length;
      const resetsCount = safeResets.length;

      return {
        muted: Boolean(settings.alerts_muted),
        campaignDue: false,
        pendingOrders: ordersCount,
        pendingResets: resetsCount,
        orders: safeOrders,
        resets: safeResets,
        badges: {
          Dashboard: { count: 0 },
          Clientes: { count: 0 },
          Deliveries: { count: ordersCount },
          Campañas: { count: resetsCount },
          Reportes: { count: 0 },
          Niveles: { count: 0 },
          Recompensas: { count: 0 },
          Promociones: { count: 0 },
          Datos: { count: 0 }
        }
      };
    }

    case 'dashboard': {
      const [users, orders, moves] = await Promise.all([
        safeSelect('users?select=id,full_name,phone,role,points,spend_cents&limit=100', []),
        safeSelect('orders?select=id,created_at,customer_name,customer_phone,target_phone,items,address,status&order=created_at.desc&limit=50', []),
        safeSelect('point_moves?select=created_at,reason,points&order=created_at.desc&limit=30', [])
      ]);

      const safeUsers = Array.isArray(users) ? users : [];
      const safeOrders = Array.isArray(orders) ? orders : [];
      const safeMoves = Array.isArray(moves) ? moves : [];

      const totalRevenueCents = safeUsers.reduce((s, u) => s + Number(u.spend_cents || 0), 0);
      const totalPoints = safeUsers.reduce((s, u) => s + Number(u.points || 0), 0);
      const liabilityCents = totalPoints * 10;

      const deliveries = safeOrders.map((o, i) => ({
        id: o.id ?? i + 1,
        date: (o.created_at || '').slice(0, 10) || 'Hoy',
        customerName: o.customer_name || 'Cliente',
        phone: o.customer_phone || o.target_phone || '',
        items: Array.isArray(o.items) ? o.items : [],
        address: o.address || '',
        status: o.status === 'sent' || o.status === 'sent_to_whatsapp' ? 'sent' : 'pending'
      }));

      const pendingOrdersCount = deliveries.filter(d => d.status !== 'sent').length;

      return {
        stats: {
          Clientes: safeUsers.length,
          Pedidos: pendingOrdersCount,
          'Puntos activos': totalPoints,
          Ingresos: `$${(totalRevenueCents / 100).toFixed(2)}`
        },
        finance: {
          revenueCents: totalRevenueCents,
          liabilityCents,
          clientBreakdown: safeUsers.map(u => ({
            name: u.full_name || u.phone || 'Cliente',
            spendCents: Number(u.spend_cents || 0),
            points: Number(u.points || 0)
          }))
        },
        activity: safeMoves.map(m => ({
          date: (m.created_at || '').slice(0, 10) || 'Hoy',
          name: m.user_name || 'Cliente',
          reason: m.reason || 'Movimiento',
          points: Number(m.points || 0)
        })),
        salesReport: [],
        deliveries
      };
    }

    case 'clients': {
      const q = String(payload.q || '').trim().toLowerCase().replace(/^#?client=/, '');
      const users = await safeSelect('users?select=id,full_name,phone,role,points,spend_cents&limit=100', []);
      const safeUsers = Array.isArray(users) ? users : [];
      const filtered = q
        ? safeUsers.filter(u =>
            String(u.id || '').toLowerCase().includes(q) ||
            String(u.full_name || '').toLowerCase().includes(q) ||
            String(u.phone || '').toLowerCase().includes(q)
          )
        : safeUsers;
      return filtered.map(u => ({ id: u.id, name: u.full_name || 'Cliente', phone: u.phone || '' }));
    }

    case 'client': {
      const rows = await safeSelect(`users?id=eq.${encodeURIComponent(payload.id)}&select=id,full_name,phone,points,spend_cents`, []);
      const u = rows[0] || {};
      const moves = await safeSelect(
        `point_moves?user_id=eq.${encodeURIComponent(payload.id)}&select=id,created_at,reason,points&order=created_at.desc&limit=30`,
        []
      );
      return {
        id: u.id,
        name: u.full_name || 'Cliente',
        phone: u.phone || '',
        balance: Number(u.points || 0),
        spend: Number(u.spend_cents || 0),
        level: { name: 'Semilla', min: 0, perk: 'Acumula puntos' },
        rank: { topPct: 100, pos: 1, total: 1 },
        purchases: [],
        redemptions: [],
        moves: moves.map(m => ({
          id: m.id,
          date: (m.created_at || '').slice(0, 10) || 'Hoy',
          reason: m.reason || 'Movimiento',
          points: Number(m.points || 0)
        }))
      };
    }

    case 'purchase': {
      const amount = Number(payload.amount);
      const cents = Math.round(amount * 100);
      if (!payload.id || !Number.isFinite(cents) || cents <= 0) {
        throw new Error('Ingresa un importe válido mayor a $0.00.');
      }

      const res = await sbRpc('register_purchase', {
        p_user_id: payload.id,
        p_amount_cents: cents,
        p_idempotency_key: payload.key || null
      });
      const row = Array.isArray(res) ? res[0] : res;

      if (currentUser?.id === payload.id && row?.new_points !== undefined) {
        saveSession({ ...currentUser, points: Number(row.new_points) });
      }

      return { ok: true, ...row };
    }

    case 'reward': {
      const name = String(payload.name || '').trim();
      if (!name) throw new Error('Escribe el nombre del premio o canje.');

      const cost = Math.max(0, Math.trunc(Number(payload.cost ?? 0)));
      const stock = Math.max(0, Math.trunc(Number(payload.stock ?? 0)));
      const active = payload.active === undefined
        ? true
        : (typeof payload.active === 'boolean' ? payload.active : Boolean(Number(payload.active)));

      const body = {
        name,
        info: String(payload.info || '').trim(),
        cost,
        stock,
        active
      };

      if (payload.id) {
        await sbFrom(`rewards?id=eq.${encodeURIComponent(payload.id)}`, {
          method: 'PATCH',
          body
        });
      } else {
        await sbFrom('rewards', {
          method: 'POST',
          body
        });
      }
      return { ok: true };
    }

    case 'toggleReward': {
      const rows = await safeSelect(
        `rewards?id=eq.${encodeURIComponent(payload.id)}&select=id,active`,
        []
      );
      const current = rows[0];
      if (!current) throw new Error('Premio no encontrado.');

      await sbFrom(`rewards?id=eq.${encodeURIComponent(payload.id)}`, {
        method: 'PATCH',
        body: { active: !Boolean(current.active) }
      });
      return { ok: true };
    }

    case 'redeem': {
      if (!currentUser?.id) throw new Error('Inicia sesión para canjear.');
      const rewardId = payload.rewardId ?? payload.reward ?? payload.id;
      if (!rewardId) throw new Error('Selecciona un premio válido.');

      const res = await sbRpc('redeem_reward', {
        p_user_id: currentUser.id,
        p_reward_id: rewardId
      });
      const row = Array.isArray(res) ? res[0] : res;

      if (row?.new_points !== undefined) {
        saveSession({ ...currentUser, points: Number(row.new_points) });
      }

      return { ok: true, ...row };
    }

    case 'redeemFor': {
      const userId = payload.id ?? payload.userId;
      const rewardId = payload.reward ?? payload.rewardId;
      if (!userId || !rewardId) throw new Error('Faltan datos para el canje.');

      const res = await sbRpc('redeem_reward', {
        p_user_id: userId,
        p_reward_id: rewardId
      });
      const row = Array.isArray(res) ? res[0] : res;

      if (currentUser?.id === userId && row?.new_points !== undefined) {
        saveSession({ ...currentUser, points: Number(row.new_points) });
      }

      return { ok: true, ...row };
    }

    case 'campaignBatch': {
      const resets = await safeSelect('password_reset_requests?status=eq.pending&select=id,phone,status&limit=50', []);
      const safeResets = Array.isArray(resets) ? resets : [];
      const todayDom = new Date().getDate();
      const days = [14, 28];

      return {
        campaign: {
          enabled: false,
          cadence: 'biweekly',
          days,
          template: DEFAULT_TEMPLATE,
          defaultTemplate: DEFAULT_TEMPLATE
        },
        todayDom,
        isScheduledDay: days.includes(todayDom),
        outbox: safeResets.map((r, i) => ({
          id: r.id ?? i + 1,
          name: 'Solicitud clave',
          toPhone: r.phone || '',
          status: r.status || 'pending',
          attempts: 0,
          maxAttempts: 3,
          lastError: ''
        })),
        eligible: []
      };
    }

    case 'saveCampaign':
    case 'resetCampaignTemplate':
      return { ok: true };

    case 'enqueueCampaignToday':
      return { added: 0, todayDom: new Date().getDate(), isScheduledDay: false };

    case 'runCampaignWorker':
      return { sent: 0, retried: 0, failed: 0 };

    case 'retryCampaignMsg':
      return { ok: true };

    case 'deliveryStatus': {
      const nextStatus = payload.status || 'sent';
      const updatedRows = await sbFrom(`orders?id=eq.${encodeURIComponent(payload.id)}`, {
        method: 'PATCH',
        body: { status: nextStatus }
      });

      const order = Array.isArray(updatedRows) ? updatedRows[0] : null;
      if (nextStatus === 'sent' && order?.user_id) {
        try {
          await sbFrom('point_moves', {
            method: 'POST',
            body: {
              user_id: order.user_id,
              reason: `Tu pedido #${order.id} fue enviado por delivery ✔`,
              points: 0
            }
          });
        } catch {
          // Si point_moves exige points != 0 o RLS bloquea INSERT directo, no frenamos el envío
        }
      }
      return { ok: true, order };
    }

    case 'home': {
      const [settings, alerts, prodRows, ordRows, rewardRows] = await Promise.all([
        fetchStoreSettingsOnce(false),
        api('alertsSummary'),
        safeSelect('products?select=id,name,price_cents&limit=50', []),
        currentUser?.id
          ? safeSelect(
              `orders?user_id=eq.${encodeURIComponent(currentUser.id)}&select=id,created_at,items,total_cents,status&order=created_at.desc&limit=20`,
              []
            )
          : Promise.resolve([]),
        safeSelect('rewards?select=id,name,info,cost,stock,active&order=created_at.desc', [])
      ]);

      const phone = normalizePhone(settings.delivery_phone) || FALLBACK_WA_PHONE;
      const safeProdRows = Array.isArray(prodRows) ? prodRows : [];
      const menu = safeProdRows.length
        ? safeProdRows.map((p, idx) => ({
            id: p.id ?? `prod-${idx}`,
            name: p.name || p.title || 'Producto',
            desc: p.description || p.desc || '',
            priceCents: Number(p.price_cents ?? p.priceCents ?? 0)
          }))
        : DEFAULT_MENU;

      const safeOrdRows = Array.isArray(ordRows) ? ordRows : [];
      const deliveries = safeOrdRows.map(o => ({
        id: o.id,
        date: (o.created_at || '').slice(0, 10) || 'Hoy',
        items: Array.isArray(o.items) ? o.items : [],
        totalCents: Number(o.total_cents ?? 0),
        status: o.status === 'sent' || o.status === 'sent_to_whatsapp' ? 'sent' : 'pending'
      }));

      const sentOrdersCount = deliveries.filter(d => d.status === 'sent').length;
      const cardPrefs = loadCardPrefs(currentUser?.id);

      return {
        user: currentUser,
        id: currentUser?.id ?? '',
        name: currentUser?.name || '',
        phone: currentUser?.phone || '',
        balance: Number(currentUser?.points ?? 0),
        businessName: settings.business_name || 'GRACE Snacks',
        deliveryPhone: phone,
        storePhone: phone,
        alertsMuted: Boolean(settings.alerts_muted),
        alerts,
        badges: alerts.badges,
        menu,
        deliveries,
        sentOrdersCount,
        hasSentNotification: sentOrdersCount > 0,
        cardPrefs,
        rewards: mapRewardRows(rewardRows),
        promos: [],
        levels: DEFAULT_LEVELS,
        moves: [],
        purchases: []
      };
    }

    case 'cardPrefs': {
      if (!currentUser?.id) throw new Error('Inicia sesión para configurar tu tarjeta');
      const prefs = saveCardPrefs(currentUser.id, payload || {});
      return { ok: true, cardPrefs: prefs, prefs };
    }

    case 'profile': {
      if (!currentUser?.id) throw new Error('Inicia sesión para actualizar tu perfil');
      const nextName = String(payload.name ?? payload.fullName ?? '').trim();
      if (nextName.length < 2) {
        throw new Error('Ingresa tu nombre y apellido (mínimo 2 caracteres).');
      }

      try {
        await sbFrom(`users?id=eq.${encodeURIComponent(currentUser.id)}`, {
          method: 'PATCH',
          body: { full_name: nextName }
        });
      } catch {
        // Si RLS bloquea UPDATE directo en users, mantenemos la sesión local
      }

      const updated = { ...currentUser, name: nextName };
      saveSession(updated);
      return { ok: true, user: updated, name: nextName };
    }

    case 'activity':
    case 'moves': {
      if (!currentUser?.id) return { moves: [], purchases: [], redemptions: [] };
      const rows = await safeSelect(
        `point_moves?user_id=eq.${encodeURIComponent(currentUser.id)}&select=id,created_at,reason,points&order=created_at.desc&limit=30`,
        []
      );
      const safeRows = Array.isArray(rows) ? rows : [];
      const moves = safeRows.map(m => ({
        id: m.id,
        date: (m.created_at || '').slice(0, 10) || 'Hoy',
        reason: m.reason || 'Movimiento',
        points: Number(m.points || 0)
      }));
      return { moves, purchases: [], redemptions: [] };
    }

    case 'toggleAlerts': {
      const current = await fetchStoreSettingsOnce(true);
      const nextMuted = !Boolean(current.alerts_muted);
      await patchStoreSettingsSafe({ alerts_muted: nextMuted });
      invalidateSettingsCache();
      return { alertsMuted: nextMuted };
    }

    case 'setDeliveryPhone': {
      if (!currentUser?.id) throw new Error('Inicia sesión como administrador');
      const phone = await sbRpc('set_delivery_phone', {
        p_admin_id: currentUser.id,
        p_phone: normalizePhone(payload.phone ?? '')
      });
      invalidateSettingsCache();
      return { delivery_phone: phone };
    }

    case 'requestPasswordReset': {
      const reqId = await sbRpc('request_password_reset', { p_phone: payload.phone });
      return { id: reqId };
    }

    case 'resetPasswordWithCode': {
      try {
        const ok = await sbRpc('reset_password_with_code', {
          p_phone: payload.phone,
          p_recovery_code: payload.recoveryCode,
          p_new_password: payload.newPassword
        });
        return { ok: Boolean(ok) };
      } catch {
        await sbRpc('request_password_reset', { p_phone: payload.phone });
        throw new Error('Solicitud registrada. Falta activar el RPC reset_password_with_code en Supabase.');
      }
    }

    case 'listPasswordResetRequests': {
      return await safeSelect(
        'password_reset_requests?status=eq.pending&select=id,user_id,phone,status&limit=50',
        []
      );
    }

    case 'approvePasswordReset': {
      if (!currentUser?.id) throw new Error('Inicia sesión como administrador');
      const tempPass = await sbRpc('approve_password_reset', {
        p_admin_id: currentUser.id,
        p_request_id: payload.requestId,
        p_temp_password: payload.tempPassword
      });
      return { tempPassword: tempPass };
    }

    case 'changePassword': {
      if (!currentUser?.id) throw new Error('Inicia sesión para cambiar la contraseña');
      await sbRpc('change_my_password', {
        p_user_id: currentUser.id,
        p_current_password: payload.currentPassword,
        p_new_password: payload.newPassword
      });
      const updated = { ...currentUser, mustChangePassword: false };
      saveSession(updated);
      return { ok: true, user: updated };
    }

    case 'delivery':
    case 'createOrder': {
      if (!currentUser?.id) throw new Error('Inicia sesión para enviar el pedido');
      const settings = await fetchStoreSettingsOnce(false);
      const targetPhone = normalizePhone(settings.delivery_phone) || FALLBACK_WA_PHONE;
      const items = Array.isArray(payload.items) ? payload.items : [];
      const totalCents = Number(
        payload.total_cents ??
        items.reduce((acc, i) => acc + Number(i.qty || 0) * Number(i.priceCents ?? i.price_cents ?? 0), 0)
      );

      let orderRow = null;
      try {
        const rows = await sbFrom('orders', {
          method: 'POST',
          body: {
            user_id: currentUser.id,
            customer_name: payload.fullName || currentUser.name || 'Cliente',
            customer_phone: currentUser.phone || '',
            address: payload.address || '',
            items,
            total_cents: totalCents,
            target_phone: targetPhone,
            delivery_mode: 'whatsapp_assisted',
            status: 'pending'
          }
        });
        orderRow = rows[0] || null;
      } catch {
        orderRow = null;
      }

      const lines = items.map(i => `• ${i.qty}x ${i.name}`).join('\n');
      const text = [
        `Hola ${settings.business_name || 'GRACE Snacks'}, soy ${payload.fullName || currentUser.name || 'Cliente'}.`,
        lines ? `Pedido:\n${lines}` : '',
        `Total: $${(totalCents / 100).toFixed(2)}`,
        payload.address ? `Dirección: ${payload.address}` : '',
        payload.note ? `Nota: ${payload.note}` : ''
      ].filter(Boolean).join('\n');

      return {
        order: orderRow,
        delivery_phone: targetPhone,
        waUrl: buildWaUrl(targetPhone, text)
      };
    }

    case 'rate':
    case 'level':
    case 'promo':
    case 'togglePromo':
    case 'void':
    case 'bonus':
    case 'resetPassword':
    case 'reset':
      return { ok: true };

    case 'devRoleSwitch':
      throw new Error('Modo prueba desactivado: inicia sesión con tu cuenta real.');

    default:
      throw new Error(`Acción no soportada en api.js: ${action}`);
  }
}
