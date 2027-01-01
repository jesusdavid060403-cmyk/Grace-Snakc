const SUPABASE_URL = 'https://biksrualnwjhntzeyfvk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Gl3BcvT1vcHVGWcceHmYqQ_3KucTxOU';
const SESSION_KEY = 'grace_session_user';
const CARD_PREFS_PREFIX = 'grace_card_prefs_';
const RATE_STORAGE_KEY = 'grace_points_rate';
const RATE_UNIT_STORAGE_KEY = 'grace_points_unit_dollars';
const LEVELS_STORAGE_KEY = 'grace_levels_config';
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

function loadSavedRateConfig() {
  let points = null;
  let unitDollars = null;
  try {
    const p = Number(localStorage.getItem(RATE_STORAGE_KEY));
    const u = Number(localStorage.getItem(RATE_UNIT_STORAGE_KEY));
    if (Number.isFinite(p) && p > 0) points = p;
    if (Number.isFinite(u) && u > 0) unitDollars = u;
  } catch {}
  return { points, unitDollars };
}

function saveRateConfigLocally(points, unitDollars) {
  try {
    if (Number.isFinite(points) && points > 0) localStorage.setItem(RATE_STORAGE_KEY, String(points));
    if (Number.isFinite(unitDollars) && unitDollars > 0) localStorage.setItem(RATE_UNIT_STORAGE_KEY, String(unitDollars));
  } catch {}
}

function normalizeLevelsList(raw) {
  if (!Array.isArray(raw) || !raw.length) return DEFAULT_LEVELS;
  return raw.map((l, idx) => ({
    id: l.id ?? idx + 1,
    name: String(l.name || `Nivel ${idx + 1}`).trim(),
    min: Math.max(0, Math.trunc(Number(l.min ?? 0))),
    perk: String(l.perk || '').trim()
  }));
}

function loadSavedLevels() {
  try {
    const raw = JSON.parse(localStorage.getItem(LEVELS_STORAGE_KEY) || 'null');
    return normalizeLevelsList(raw);
  } catch {
    return DEFAULT_LEVELS;
  }
}

function saveLevelsLocally(levels) {
  try {
    localStorage.setItem(LEVELS_STORAGE_KEY, JSON.stringify(normalizeLevelsList(levels)));
  } catch {}
}

function calcPointsForCents(cents, pointsPerUnit = 10, unitDollars = 1) {
  const safePts = Number(pointsPerUnit) > 0 ? Number(pointsPerUnit) : 10;
  const safeUnit = Number(unitDollars) > 0 ? Number(unitDollars) : 1;
  return Math.max(0, Math.round(((Number(cents || 0) / 100) / safeUnit) * safePts));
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
  const businessName = row.business_name ?? row.nombre_de_la_empresa ?? 'GRACE Snacks';
  const rawPhone = row.delivery_phone ?? row['teléfono de entrega'] ?? row.telefono_de_entrega ?? FALLBACK_WA_PHONE;
  const alertsMuted = row.alerts_muted ?? row.alertas_silenciadas ?? false;
  const savedRate = loadSavedRateConfig();
  const rawRate = row.points_per_dollar ?? row.puntos_por_dolar;
  const parsedRate = Number(rawRate);
  const pointsPerDollar = Number.isFinite(parsedRate) && parsedRate > 0
    ? parsedRate
    : (savedRate.points ?? 10);

  const rawUnit = row.points_unit_dollars ?? row.unidad_dolar_puntos;
  const parsedUnit = Number(rawUnit);
  const pointsUnitDollars = Number.isFinite(parsedUnit) && parsedUnit > 0
    ? parsedUnit
    : (savedRate.unitDollars ?? 1);

  const hasRemoteLevels = Array.isArray(row.levels_json) && row.levels_json.length > 0;
  const levels = hasRemoteLevels ? normalizeLevelsList(row.levels_json) : loadSavedLevels();

  if (hasRemoteLevels) {
    saveLevelsLocally(levels);
  }

  return {
    id: row.id ?? 1,
    business_name: String(businessName || 'GRACE Snacks'),
    delivery_phone: normalizePhone(rawPhone) || FALLBACK_WA_PHONE,
    alerts_muted: Boolean(alertsMuted),
    points_per_dollar: pointsPerDollar,
    points_unit_dollars: pointsUnitDollars,
    levels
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

function computeOrderTotalCents(order = {}) {
  if (order.total_cents !== undefined && order.total_cents !== null && Number(order.total_cents) > 0) {
    return Number(order.total_cents);
  }
  const items = Array.isArray(order.items) ? order.items : [];
  return items.reduce(
    (acc, i) => acc + Number(i.qty || 0) * Number(i.priceCents ?? i.price_cents ?? 0),
    0
  );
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
  if (!force && settingsCache.data && now < settingsCache.expiresAt) return settingsCache.data;
  if (!force && settingsInflight) return settingsInflight;

  settingsInflight = (async () => {
    let rows = await safeSelect(
      'store_settings?id=eq.1&select=id,business_name,delivery_phone,alerts_muted,points_per_dollar,points_unit_dollars,levels_json',
      []
    );
    if (!rows.length) {
      rows = await safeSelect(
        'store_settings?id=eq.1&select=id,business_name,delivery_phone,alerts_muted,points_per_dollar,points_unit_dollars',
        []
      );
    }
    if (!rows.length) {
      rows = await safeSelect(
        'store_settings?id=eq.1&select=id,business_name,delivery_phone,alerts_muted,points_per_dollar',
        []
      );
    }
    if (!rows.length) {
      rows = await safeSelect(
        'store_settings?id=eq.1&select=id,business_name,delivery_phone,alerts_muted',
        []
      );
    }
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
  let updated;
  try {
    updated = await sbFrom('store_settings?id=eq.1', { method: 'PATCH', body: patch });
  } catch {
    const esPatch = {};
    if (patch.business_name !== undefined) esPatch.nombre_de_la_empresa = patch.business_name;
    if (patch.delivery_phone !== undefined) esPatch['teléfono de entrega'] = patch.delivery_phone;
    if (patch.alerts_muted !== undefined) esPatch.alertas_silenciadas = patch.alerts_muted;
    if (patch.points_per_dollar !== undefined) esPatch.puntos_por_dolar = patch.points_per_dollar;
    if (patch.points_unit_dollars !== undefined) esPatch.unidad_dolar_puntos = patch.points_unit_dollars;
    if (Object.keys(esPatch).length) {
      updated = await sbFrom('store_settings?id=eq.1', { method: 'PATCH', body: esPatch });
    }
  }
  if (!Array.isArray(updated) || updated.length === 0) {
    throw new Error('No se guardó en store_settings (revisa RLS/UPDATE en Supabase).');
  }
}

async function loadUserActivity(userId) {
  if (!userId) return { moves: [], purchases: [], redemptions: [] };
  const encId = encodeURIComponent(userId);
  const [moveRows, purchaseRows, redemptionRows] = await Promise.all([
    safeSelect(`point_moves?user_id=eq.${encId}&select=id,created_at,reason,points&order=created_at.desc&limit=50`, []),
    safeSelect(`purchases?user_id=eq.${encId}&select=id,created_at,amount_cents,points_earned,voided&order=created_at.desc&limit=50`, []),
    safeSelect(`redemptions?user_id=eq.${encId}&select=id,created_at,reward_name,points_cost&order=created_at.desc&limit=50`, [])
  ]);

  const moves = moveRows.map(m => ({
    id: m.id,
    date: (m.created_at || '').slice(0, 10) || 'Hoy',
    reason: m.reason || 'Movimiento',
    points: Number(m.points || 0)
  }));

  const purchases = purchaseRows.map(p => ({
    id: p.id,
    date: (p.created_at || '').slice(0, 10) || 'Hoy',
    cents: Number(p.amount_cents || 0),
    points: Number(p.points_earned || 0),
    voided: Boolean(p.voided)
  }));

  const redemptions = redemptionRows.map(r => ({
    id: r.id,
    date: (r.created_at || '').slice(0, 10) || 'Hoy',
    name: r.reward_name || 'Premio',
    cost: Number(r.points_cost || 0)
  }));

  const fallbackMoves = moves.length
    ? moves
    : [
        ...purchases.map(p => ({ id: `p-${p.id}`, date: p.date, reason: `Compra $${(p.cents / 100).toFixed(2)}`, points: p.points })),
        ...redemptions.map(r => ({ id: `r-${r.id}`, date: r.date, reason: `Canje: ${r.name}`, points: -Math.abs(r.cost) }))
      ];

  return { moves: fallbackMoves, purchases, redemptions };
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

    case 'getStoreSettings':
      return await fetchStoreSettingsOnce(Boolean(payload?.force));

    case 'config': {
      const patch = {};
      if (typeof payload.delivery_phone === 'string') patch.delivery_phone = normalizePhone(payload.delivery_phone) || null;
      if (typeof payload.deliveryPhone === 'string') patch.delivery_phone = normalizePhone(payload.deliveryPhone) || null;
      if (typeof payload.business_name === 'string' && payload.business_name.trim()) patch.business_name = payload.business_name.trim();
      if (typeof payload.alerts_muted === 'boolean') patch.alerts_muted = payload.alerts_muted;
      if (payload.rate !== undefined && Number.isFinite(Number(payload.rate)) && Number(payload.rate) > 0) {
        patch.points_per_dollar = Number(payload.rate);
        const unit = Number(payload.unitDollars ?? payload.dollars ?? loadSavedRateConfig().unitDollars ?? 1);
        patch.points_unit_dollars = unit > 0 ? unit : 1;
        saveRateConfigLocally(patch.points_per_dollar, patch.points_unit_dollars);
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
        rateUnitDollars: Number(fresh.points_unit_dollars ?? 1),
        levels: fresh.levels || loadSavedLevels(),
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
      const ordersCount = pendingOrders.length;
      const resetsCount = pendingResets.length;

      return {
        muted: Boolean(settings.alerts_muted),
        campaignDue: false,
        pendingOrders: ordersCount,
        pendingResets: resetsCount,
        orders: pendingOrders,
        resets: pendingResets,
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
      const [users, orders, moves, settings] = await Promise.all([
        safeSelect('users?select=id,full_name,phone,role,points,spend_cents&limit=100', []),
        safeSelect('orders?select=id,user_id,created_at,customer_name,customer_phone,target_phone,items,total_cents,address,status&order=created_at.desc&limit=50', []),
        safeSelect('point_moves?select=created_at,reason,points&order=created_at.desc&limit=30', []),
        fetchStoreSettingsOnce(false)
      ]);

      const rate = Number(settings.points_per_dollar ?? 10);
      const unitDollars = Number(settings.points_unit_dollars ?? 1);
      const usersById = new Map(users.map(u => [String(u.id), u]));
      const totalRevenueCents = users.reduce((s, u) => s + Number(u.spend_cents || 0), 0);
      const totalPoints = users.reduce((s, u) => s + Number(u.points || 0), 0);
      const valuePerPointCents = (unitDollars * 100) / Math.max(1, rate);
      const liabilityCents = Math.round(totalPoints * valuePerPointCents);

      const deliveries = orders.map((o, i) => ({
        id: o.id ?? i + 1,
        date: (o.created_at || '').slice(0, 10) || 'Hoy',
        customerName: o.customer_name || 'Cliente',
        phone: o.customer_phone || o.target_phone || '',
        items: Array.isArray(o.items) ? o.items : [],
        totalCents: computeOrderTotalCents(o),
        address: o.address || '',
        status: o.status === 'sent' || o.status === 'sent_to_whatsapp' ? 'sent' : 'pending'
      }));

      const pendingOrdersCount = deliveries.filter(d => d.status !== 'sent').length;

      const salesReport = orders
        .filter(o => o.status === 'sent' || o.status === 'sent_to_whatsapp')
        .map(o => {
          const cents = computeOrderTotalCents(o);
          const pts = calcPointsForCents(cents, rate, unitDollars);
          return {
            id: o.id,
            date: (o.created_at || '').slice(0, 10) || 'Hoy',
            client: o.customer_name || usersById.get(String(o.user_id))?.full_name || 'Cliente',
            cents,
            points: pts,
            status: 'Enviado'
          };
        });

      return {
        stats: {
          Clientes: users.length,
          Pedidos: pendingOrdersCount,
          'Puntos activos': totalPoints,
          Ingresos: `$${(totalRevenueCents / 100).toFixed(2)}`
        },
        finance: {
          revenueCents: totalRevenueCents,
          liabilityCents,
          clientBreakdown: users.map(u => ({
            name: u.full_name || u.phone || 'Cliente',
            spendCents: Number(u.spend_cents || 0),
            points: Number(u.points || 0)
          }))
        },
        activity: moves.map(m => ({
          date: (m.created_at || '').slice(0, 10) || 'Hoy',
          name: m.user_name || 'Cliente',
          reason: m.reason || 'Movimiento',
          points: Number(m.points || 0)
        })),
        salesReport,
        deliveries
      };
    }

    case 'clients': {
      const q = String(payload.q || '').trim().toLowerCase().replace(/^#?client=/, '');
      const users = await safeSelect('users?select=id,full_name,phone,role,points,spend_cents&limit=100', []);
      const filtered = q
        ? users.filter(u =>
            String(u.id || '').toLowerCase().includes(q) ||
            String(u.full_name || '').toLowerCase().includes(q) ||
            String(u.phone || '').toLowerCase().includes(q)
          )
        : users;
      return filtered.map(u => ({ id: u.id, name: u.full_name || 'Cliente', phone: u.phone || '' }));
    }

    case 'client': {
      const rows = await safeSelect(`users?id=eq.${encodeURIComponent(payload.id)}&select=id,full_name,phone,points,spend_cents`, []);
      const u = rows[0] || {};
      const act = await loadUserActivity(payload.id);
      return {
        id: u.id,
        name: u.full_name || 'Cliente',
        phone: u.phone || '',
        balance: Number(u.points || 0),
        spend: Number(u.spend_cents || 0),
        level: { name: 'Semilla', min: 0, perk: 'Acumula puntos' },
        rank: { topPct: 100, pos: 1, total: 1 },
        purchases: act.purchases,
        redemptions: act.redemptions,
        moves: act.moves
      };
    }

    case 'purchase': {
      const amount = Number(payload.amount);
      const cents = Math.round(amount * 100);
      if (!payload.id || !Number.isFinite(cents) || cents <= 0) throw new Error('Ingresa un importe válido mayor a $0.00.');

      const settings = await fetchStoreSettingsOnce(false);
      const rate = Number(settings.points_per_dollar ?? 10);
      const unitDollars = Number(settings.points_unit_dollars ?? 1);
      const expectedPoints = calcPointsForCents(cents, rate, unitDollars);

      const res = await sbRpc('register_purchase', {
        p_user_id: payload.id,
        p_amount_cents: cents,
        p_idempotency_key: payload.key || null
      });
      const row = Array.isArray(res) ? res[0] : res;

      const rpcPoints = row?.points_earned !== undefined ? Number(row.points_earned) : expectedPoints;
      const diffPoints = expectedPoints - rpcPoints;

      if (diffPoints !== 0) {
        try {
          const recentPurchases = await safeSelect(
            `purchases?user_id=eq.${encodeURIComponent(payload.id)}&order=created_at.desc&limit=1&select=id,points_earned,voided`,
            []
          );
          const lastP = recentPurchases[0];
          if (lastP && !lastP.voided) {
            await sbFrom(`purchases?id=eq.${encodeURIComponent(lastP.id)}`, {
              method: 'PATCH',
              body: { points_earned: expectedPoints }
            });
          }
        } catch {}

        try {
          const uRows = await safeSelect(
            `users?id=eq.${encodeURIComponent(payload.id)}&select=id,points`,
            []
          );
          const u = uRows[0];
          if (u) {
            const adjustedPoints = Math.max(0, Number(u.points || 0) + diffPoints);
            await sbFrom(`users?id=eq.${encodeURIComponent(payload.id)}`, {
              method: 'PATCH',
              body: { points: adjustedPoints }
            });
            if (currentUser?.id === payload.id) {
              saveSession({ ...currentUser, points: adjustedPoints });
            }
          }
        } catch {}

        try {
          await sbFrom('point_moves', {
            method: 'POST',
            body: {
              user_id: payload.id,
              reason: `Ajuste costeo (${rate} pts/$${unitDollars})`,
              points: diffPoints
            }
          });
        } catch {}
      } else if (currentUser?.id === payload.id && row?.new_points !== undefined) {
        saveSession({ ...currentUser, points: Number(row.new_points) });
      }

      return { ok: true, ...row, points_earned: expectedPoints };
    }

    case 'bonus':
    case 'grant_bonus': {
      const userId = payload.id ?? payload.user_id ?? payload.userId;
      const points = Math.trunc(Number(payload.points ?? payload.amount ?? 0));
      const reason = String(payload.reason || payload.note || 'Bonificación manual').trim() || 'Bonificación manual';

      if (!userId) throw new Error('Falta el ID del cliente.');
      if (!Number.isFinite(points) || points === 0) {
        throw new Error('Ingresa una cantidad de puntos distinta de 0.');
      }

      let newPoints;
      let rpcOk = false;

      try {
        const rpcRes = await sbRpc('grant_bonus', {
          p_user_id: userId,
          p_points: points,
          p_reason: reason
        });
        const row = Array.isArray(rpcRes) ? rpcRes[0] : rpcRes;
        if (row && (row.ok === true || row.new_points !== undefined)) {
          rpcOk = true;
          newPoints = Number(row.new_points);
        }
      } catch {
        rpcOk = false;
      }

      if (!rpcOk) {
        const uRows = await safeSelect(
          `users?id=eq.${encodeURIComponent(userId)}&select=id,points`,
          []
        );
        const u = uRows[0];
        if (!u) throw new Error('Cliente no encontrado.');

        newPoints = Math.max(0, Number(u.points || 0) + points);
        const updatedUser = await sbFrom(`users?id=eq.${encodeURIComponent(userId)}`, {
          method: 'PATCH',
          body: { points: newPoints }
        });
        if (!Array.isArray(updatedUser) || updatedUser.length === 0) {
          throw new Error('No se pudo bonificar puntos (revisa RLS o crea grant_bonus en Supabase).');
        }

        const insertedMove = await sbFrom('point_moves', {
          method: 'POST',
          body: { user_id: userId, reason, points }
        });
        if (!Array.isArray(insertedMove) || insertedMove.length === 0) {
          throw new Error('No se pudo guardar el movimiento en point_moves (revisa RLS).');
        }
      }

      if (currentUser?.id === userId && Number.isFinite(newPoints)) {
        saveSession({ ...currentUser, points: newPoints });
      }

      return { ok: true, new_points: newPoints };
    }

    case 'void': {
      const purchaseId = payload.id;
      if (!purchaseId) throw new Error('Falta el ID de la compra.');

      try {
        const rpcRes = await sbRpc('void_purchase', { p_purchase_id: purchaseId });
        const row = Array.isArray(rpcRes) ? rpcRes[0] : rpcRes;
        if (row && (row.ok === true || row.voided === true || row.new_points !== undefined)) {
          if (currentUser?.id && row.user_id === currentUser.id && row.new_points !== undefined) {
            saveSession({ ...currentUser, points: Number(row.new_points) });
          }
          return { ok: true, ...row };
        }
      } catch {
        // Respaldo REST si no existe el RPC o no aplica
      }

      const rows = await safeSelect(
        `purchases?id=eq.${encodeURIComponent(purchaseId)}&select=id,user_id,amount_cents,points_earned,voided`,
        []
      );
      const p = rows[0];
      if (!p) throw new Error('Compra no encontrada.');
      if (p.voided) return { ok: true, alreadyVoided: true };

      await sbFrom(`purchases?id=eq.${encodeURIComponent(purchaseId)}`, {
        method: 'PATCH',
        body: { voided: true }
      });

      const ptsToRevert = Number(p.points_earned || 0);
      const centsToRevert = Number(p.amount_cents || 0);

      if (p.user_id) {
        const uRows = await safeSelect(
          `users?id=eq.${encodeURIComponent(p.user_id)}&select=id,points,spend_cents`,
          []
        );
        const u = uRows[0];
        if (u) {
          const nextPoints = Math.max(0, Number(u.points || 0) - ptsToRevert);
          const nextSpend = Math.max(0, Number(u.spend_cents || 0) - centsToRevert);
          await sbFrom(`users?id=eq.${encodeURIComponent(p.user_id)}`, {
            method: 'PATCH',
            body: { points: nextPoints, spend_cents: nextSpend }
          });
          if (currentUser?.id === p.user_id) {
            saveSession({ ...currentUser, points: nextPoints });
          }
        }

        try {
          await sbFrom('point_moves', {
            method: 'POST',
            body: {
              user_id: p.user_id,
              reason: `Anulación de compra ($${(centsToRevert / 100).toFixed(2)})`,
              points: -Math.abs(ptsToRevert)
            }
          });
        } catch {}
      }

      return { ok: true };
    }

    case 'rate': {
      const nextRate = Number(payload.rate ?? payload.points);
      const nextUnit = Number(payload.unitDollars ?? payload.dollars ?? 1);
      if (!Number.isFinite(nextRate) || nextRate <= 0) {
        throw new Error('Ingresa una cantidad de puntos válida mayor a 0.');
      }
      if (!Number.isFinite(nextUnit) || nextUnit <= 0) {
        throw new Error('Ingresa un monto en $ válido mayor a 0.');
      }
      saveRateConfigLocally(nextRate, nextUnit);
      await patchStoreSettingsSafe({
        points_per_dollar: nextRate,
        points_unit_dollars: nextUnit
      });
      invalidateSettingsCache();
      return { ok: true, rate: nextRate, unitDollars: nextUnit };
    }

    case 'level':
    case 'save_level':
    case 'update_level': {
      const settings = await fetchStoreSettingsOnce(true);
      const currentLevels = normalizeLevelsList(settings.levels || loadSavedLevels());
      const targetId = payload.id;
      const name = String(payload.name ?? '').trim();
      const minRaw = payload.min ?? payload.min_cents ?? payload.minCents ?? 0;
      const min = Math.max(0, Math.trunc(Number(minRaw) || 0));
      const perk = String(payload.perk ?? payload.benefit ?? '').trim();

      if (!name) throw new Error('Escribe el nombre del nivel.');

      let nextLevels;
      const idx = currentLevels.findIndex(l => String(l.id) === String(targetId));

      if (idx >= 0) {
        nextLevels = currentLevels.map((l, i) =>
          i === idx ? { ...l, name, min, perk } : l
        );
      } else {
        const nextId = currentLevels.reduce((m, l) => Math.max(m, Number(l.id) || 0), 0) + 1;
        nextLevels = [...currentLevels, { id: targetId ?? nextId, name, min, perk }];
      }

      const updated = await sbFrom('store_settings?id=eq.1', {
        method: 'PATCH',
        body: { levels_json: nextLevels }
      });
      if (!Array.isArray(updated) || updated.length === 0) {
        throw new Error('No se guardaron los niveles en Supabase (revisa RLS/UPDATE en store_settings).');
      }

      saveLevelsLocally(nextLevels);
      invalidateSettingsCache();

      const saved = nextLevels.find(l => String(l.id) === String(targetId)) || nextLevels[nextLevels.length - 1];
      return { ok: true, level: saved, levels: nextLevels };
    }

    case 'reward': {
      const name = String(payload.name || '').trim();
      if (!name) throw new Error('Escribe el nombre del premio o canje.');
      const body = {
        name,
        info: String(payload.info || '').trim(),
        cost: Math.max(0, Math.trunc(Number(payload.cost ?? 0))),
        stock: Math.max(0, Math.trunc(Number(payload.stock ?? 0))),
        active: payload.active === undefined ? true : (typeof payload.active === 'boolean' ? payload.active : Boolean(Number(payload.active)))
      };
      if (payload.id) await sbFrom(`rewards?id=eq.${encodeURIComponent(payload.id)}`, { method: 'PATCH', body });
      else await sbFrom('rewards', { method: 'POST', body });
      return { ok: true };
    }

    case 'toggleReward': {
      const rows = await safeSelect(`rewards?id=eq.${encodeURIComponent(payload.id)}&select=id,active`, []);
      const current = rows[0];
      if (!current) throw new Error('Premio no encontrado.');
      await sbFrom(`rewards?id=eq.${encodeURIComponent(payload.id)}`, { method: 'PATCH', body: { active: !Boolean(current.active) } });
      return { ok: true };
    }

    case 'redeem':
    case 'redeemFor': {
      const userId = action === 'redeemFor' ? (payload.id ?? payload.userId) : currentUser?.id;
      const rewardId = payload.rewardId ?? payload.reward ?? payload.id;
      if (!userId) throw new Error('Inicia sesión para canjear.');
      if (!rewardId) throw new Error('Selecciona un premio válido.');

      const res = await sbRpc('redeem_reward', { p_user_id: userId, p_reward_id: rewardId });
      const row = Array.isArray(res) ? res[0] : res;
      if (currentUser?.id === userId && row?.new_points !== undefined) {
        saveSession({ ...currentUser, points: Number(row.new_points) });
      }
      return { ok: true, ...row };
    }

    case 'campaignBatch': {
      const resets = await safeSelect('password_reset_requests?status=eq.pending&select=id,phone,status&limit=50', []);
      const todayDom = new Date().getDate();
      const days = [14, 28];
      return {
        campaign: { enabled: false, cadence: 'biweekly', days, template: DEFAULT_TEMPLATE, defaultTemplate: DEFAULT_TEMPLATE },
        todayDom,
        isScheduledDay: days.includes(todayDom),
        outbox: resets.map((r, i) => ({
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
    case 'retryCampaignMsg':
      return { ok: true };

    case 'enqueueCampaignToday':
      return { added: 0, todayDom: new Date().getDate(), isScheduledDay: false };

    case 'runCampaignWorker':
      return { sent: 0, retried: 0, failed: 0 };

    case 'deliveryStatus': {
      const nextStatus = payload.status || 'sent';
      const orderId = payload.id;
      if (!orderId) throw new Error('Falta el ID del pedido.');

      const existingRows = await safeSelect(
        `orders?id=eq.${encodeURIComponent(orderId)}&select=id,user_id,customer_name,items,total_cents,status,created_at`,
        []
      );
      const prevOrder = existingRows[0] || null;
      const alreadySent = prevOrder && (prevOrder.status === 'sent' || prevOrder.status === 'sent_to_whatsapp');

      const updatedRows = await sbFrom(`orders?id=eq.${encodeURIComponent(orderId)}`, {
        method: 'PATCH',
        body: { status: nextStatus }
      });
      const order = Array.isArray(updatedRows) ? (updatedRows[0] || prevOrder) : prevOrder;

      let pointsAwarded = 0;
      let purchaseRecorded = false;

      if (nextStatus === 'sent' && order && !alreadySent) {
        const totalCents = computeOrderTotalCents(order);
        const settings = await fetchStoreSettingsOnce(false);
        const rate = Number(settings.points_per_dollar ?? 10);
        const unitDollars = Number(settings.points_unit_dollars ?? 1);
        pointsAwarded = calcPointsForCents(totalCents, rate, unitDollars);

        if (order.user_id && totalCents > 0) {
          let rpcOk = false;
          try {
            const rpcRes = await sbRpc('register_purchase', {
              p_user_id: order.user_id,
              p_amount_cents: totalCents,
              p_idempotency_key: `delivery-${order.id}`
            });
            const row = Array.isArray(rpcRes) ? rpcRes[0] : rpcRes;
            if (row && (row.new_points !== undefined || row.points_earned !== undefined)) {
              rpcOk = true;
              purchaseRecorded = true;
              if (currentUser?.id === order.user_id && row.new_points !== undefined) {
                saveSession({ ...currentUser, points: Number(row.new_points) });
              }
            }
          } catch {
            rpcOk = false;
          }

          if (!rpcOk) {
            try {
              await sbFrom('purchases', {
                method: 'POST',
                body: {
                  user_id: order.user_id,
                  amount_cents: totalCents,
                  points_earned: pointsAwarded,
                  voided: false
                }
              });
              purchaseRecorded = true;
            } catch {}

            try {
              const uRows = await safeSelect(
                `users?id=eq.${encodeURIComponent(order.user_id)}&select=id,points,spend_cents`,
                []
              );
              const u = uRows[0];
              if (u) {
                const nextPoints = Number(u.points || 0) + pointsAwarded;
                const nextSpend = Number(u.spend_cents || 0) + totalCents;
                await sbFrom(`users?id=eq.${encodeURIComponent(order.user_id)}`, {
                  method: 'PATCH',
                  body: { points: nextPoints, spend_cents: nextSpend }
                });
                if (currentUser?.id === order.user_id) {
                  saveSession({ ...currentUser, points: nextPoints });
                }
              }
            } catch {}
          }

          try {
            await sbFrom('point_moves', {
              method: 'POST',
              body: {
                user_id: order.user_id,
                reason: `Delivery #${order.id} enviado ($${(totalCents / 100).toFixed(2)})`,
                points: pointsAwarded
              }
            });
          } catch {}
        }
      }

      return { ok: true, order, pointsAwarded, purchaseRecorded };
    }

    case 'home': {
      const [settings, alerts, prodRows, ordRows, rewardRows, act, userRows] = await Promise.all([
        fetchStoreSettingsOnce(false),
        api('alertsSummary'),
        safeSelect('products?select=id,name,price_cents&limit=50', []),
        currentUser?.id
          ? safeSelect(`orders?user_id=eq.${encodeURIComponent(currentUser.id)}&select=id,created_at,items,total_cents,status&order=created_at.desc&limit=20`, [])
          : Promise.resolve([]),
        safeSelect('rewards?select=id,name,info,cost,stock,active&order=created_at.desc', []),
        loadUserActivity(currentUser?.id),
        currentUser?.id
          ? safeSelect(`users?id=eq.${encodeURIComponent(currentUser.id)}&select=id,points,spend_cents`, [])
          : Promise.resolve([])
      ]);

      const dbUser = userRows[0] || {};
      const points = Number(dbUser.points ?? currentUser?.points ?? 0);
      const spend = Number(dbUser.spend_cents ?? currentUser?.spend_cents ?? 0);

      if (currentUser?.id && dbUser.points !== undefined) {
        saveSession({ ...currentUser, points, spend_cents: spend });
      }

      const menu = prodRows.length
        ? prodRows.map(p => ({
            id: p.id,
            name: p.name || 'Producto',
            desc: '',
            priceCents: Number(p.price_cents || 0)
          }))
        : DEFAULT_MENU;

      const orders = ordRows.map(o => ({
        id: o.id,
        date: (o.created_at || '').slice(0, 10) || 'Hoy',
        items: Array.isArray(o.items) ? o.items : [],
        totalCents: computeOrderTotalCents(o),
        status: o.status || 'pending'
      }));

      return {
        user: currentUser ? { ...currentUser, points, spend_cents: spend } : null,
        businessName: settings.business_name || 'GRACE Snacks',
        deliveryPhone: settings.delivery_phone || FALLBACK_WA_PHONE,
        rate: Number(settings.points_per_dollar ?? 10),
        rateUnitDollars: Number(settings.points_unit_dollars ?? 1),
        levels: settings.levels || loadSavedLevels(),
        menu,
        orders,
        rewards: mapRewardRows(rewardRows),
        purchases: act.purchases,
        redemptions: act.redemptions,
        moves: act.moves,
        alerts
      };
    }

    default:
      throw new Error(`Acción no soportada en api.js: ${action}`);
  }
}
