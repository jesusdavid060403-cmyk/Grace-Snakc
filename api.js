const SUPABASE_URL = 'https://biksrualnwjhntzeyfvk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Gl3BcvT1vcHVGWcceHmYqQ_3KucTxOU';
const SESSION_KEY = 'grace_session_user';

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

function saveSession(u) {
  currentUser = u;
  if (u) sessionStorage.setItem(SESSION_KEY, JSON.stringify(u));
  else sessionStorage.removeItem(SESSION_KEY);
}

function normalizePhone(p) {
  return String(p || '').replace(/\D/g, '');
}

function buildWaUrl(phone, text) {
  const clean = normalizePhone(phone) || '584120000000';
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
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

async function api(action, payload = {}) {
  switch (action) {
    case 'register': {
      const rows = await sbRpc('register_user', {
        p_name: payload.name,
        p_phone: payload.phone,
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

    case 'login': {
      const rows = await sbRpc('login_user', {
        p_phone: payload.phone,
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
      const rows = await safeSelect(
        'store_settings?id=eq.1&select=business_name,delivery_phone,alerts_muted,points_per_dollar,campaign_enabled,campaign_cadence,campaign_days,campaign_template',
        []
      );
      return rows[0] || {
        business_name: 'GRACE Snacks',
        delivery_phone: '',
        alerts_muted: false,
        points_per_dollar: 10
      };
    }

    case 'config': {
      const patch = {};
      if (typeof payload.delivery_phone === 'string') patch.delivery_phone = normalizePhone(payload.delivery_phone) || null;
      if (typeof payload.deliveryPhone === 'string') patch.delivery_phone = normalizePhone(payload.deliveryPhone) || null;
      if (typeof payload.business_name === 'string' && payload.business_name.trim()) patch.business_name = payload.business_name.trim();
      if (typeof payload.alerts_muted === 'boolean') patch.alerts_muted = payload.alerts_muted;

      if (Object.keys(patch).length > 0) {
        if (currentUser?.id && patch.delivery_phone !== undefined && Object.keys(patch).length === 1) {
          try {
            await sbRpc('set_delivery_phone', { p_admin_id: currentUser.id, p_phone: patch.delivery_phone ?? '' });
          } catch {
            await sbFrom('store_settings?id=eq.1', { method: 'PATCH', body: patch });
          }
        } else {
          await sbFrom('store_settings?id=eq.1', { method: 'PATCH', body: patch });
        }
      }

      const fresh = await api('getStoreSettings');
      const rewards = await safeSelect('rewards?select=*', []);
      const promos = await safeSelect('promotions?select=*', []);

      return {
        businessName: fresh.business_name || 'GRACE Snacks',
        deliveryPhone: fresh.delivery_phone || '',
        alertsMuted: Boolean(fresh.alerts_muted),
        rate: Number(fresh.points_per_dollar ?? 10),
        levels: DEFAULT_LEVELS,
        rewards: rewards.map((r, i) => ({
          id: r.id ?? i + 1,
          name: r.name || 'Recompensa',
          info: r.description || r.info || '',
          cost: Number(r.cost ?? r.points ?? 0),
          stock: Number(r.stock ?? 0),
          active: r.active === false || r.active === 0 ? 0 : 1
        })),
        promos: promos.map((p, i) => ({
          id: p.id ?? i + 1,
          name: p.name || 'Promoción',
          kind: p.kind || 'multiplier',
          value: p.value ?? 2,
          start: p.start_date || p.start || '',
          finish: p.end_date || p.finish || '',
          active: p.active === false || p.active === 0 ? 0 : 1
        }))
      };
    }

    case 'alertsSummary': {
      const settings = await api('getStoreSettings');
      const pendingOrders = await safeSelect('orders?status=eq.pending&select=id,status,created_at&order=created_at.desc', []);
      const pendingResets = await safeSelect('password_reset_requests?status=eq.pending&select=id,phone,created_at&order=created_at.desc', []);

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
      const users = await safeSelect('users?select=id,full_name,phone,role,points,spend_cents', []);
      const orders = await safeSelect('orders?select=*&order=created_at.desc&limit=50', []);
      const moves = await safeSelect('point_moves?select=*&order=created_at.desc&limit=30', []);

      const totalRevenueCents = users.reduce((s, u) => s + Number(u.spend_cents || 0), 0);
      const totalPoints = users.reduce((s, u) => s + Number(u.points || 0), 0);
      const liabilityCents = totalPoints * 10;

      const deliveries = orders.map((o, i) => ({
        id: o.id ?? i + 1,
        date: (o.created_at || '').slice(0, 10) || 'Hoy',
        customerName: o.customer_name || 'Cliente',
        phone: o.customer_phone || o.target_phone || '',
        items: Array.isArray(o.items) ? o.items : [],
        address: o.address || '',
        status: o.status === 'sent' || o.status === 'sent_to_whatsapp' ? 'sent' : 'pending'
      }));

      return {
        stats: {
          Clientes: users.length,
          Pedidos: orders.length,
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
        salesReport: [],
        deliveries
      };
    }

    case 'clients': {
      const q = String(payload.q || '').trim().toLowerCase();
      const users = await safeSelect('users?select=id,full_name,phone,role,points,spend_cents&order=created_at.desc&limit=100', []);
      const filtered = q
        ? users.filter(u =>
            String(u.full_name || '').toLowerCase().includes(q) ||
            String(u.phone || '').toLowerCase().includes(q)
          )
        : users;
      return filtered.map(u => ({ id: u.id, name: u.full_name || 'Cliente', phone: u.phone || '' }));
    }

    case 'client': {
      const rows = await safeSelect(`users?id=eq.${encodeURIComponent(payload.id)}&select=*`, []);
      const u = rows[0] || {};
      return {
        id: u.id,
        name: u.full_name || 'Cliente',
        phone: u.phone || '',
        balance: Number(u.points || 0),
        level: { name: 'Semilla', min: 0, perk: 'Acumula puntos' },
        rank: { topPct: 100, pos: 1, total: 1 },
        purchases: [],
        moves: []
      };
    }

    case 'campaignBatch': {
      const settings = await api('getStoreSettings');
      const resets = await safeSelect('password_reset_requests?status=eq.pending&select=*&order=created_at.desc', []);
      const todayDom = new Date().getDate();
      const days = Array.isArray(settings.campaign_days) && settings.campaign_days.length
        ? settings.campaign_days
        : [14, 28];

      return {
        campaign: {
          enabled: settings.campaign_enabled !== false,
          cadence: settings.campaign_cadence || 'biweekly',
          days,
          template: settings.campaign_template || DEFAULT_TEMPLATE,
          defaultTemplate: DEFAULT_TEMPLATE
        },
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

    case 'saveCampaign': {
      const days = String(payload.days || '14,28')
        .split(',')
        .map(n => Number(n.trim()))
        .filter(n => Number.isInteger(n) && n >= 1 && n <= 31);
      await sbFrom('store_settings?id=eq.1', {
        method: 'PATCH',
        body: {
          campaign_enabled: String(payload.enabled) === '1' || payload.enabled === true,
          campaign_cadence: payload.cadence || 'biweekly',
          campaign_days: days.length ? days : [14, 28],
          campaign_template: payload.template || DEFAULT_TEMPLATE
        }
      });
      return { ok: true };
    }

    case 'resetCampaignTemplate': {
      await sbFrom('store_settings?id=eq.1', {
        method: 'PATCH',
        body: { campaign_template: DEFAULT_TEMPLATE }
      });
      return { ok: true };
    }

    case 'enqueueCampaignToday':
      return { added: 0, todayDom: new Date().getDate(), isScheduledDay: false };

    case 'runCampaignWorker':
      return { sent: 0, retried: 0, failed: 0 };

    case 'retryCampaignMsg':
      return { ok: true };

    case 'deliveryStatus': {
      await sbFrom(`orders?id=eq.${encodeURIComponent(payload.id)}`, {
        method: 'PATCH',
        body: { status: payload.status || 'sent' }
      });
      return { ok: true };
    }

    case 'home': {
      const settings = await api('getStoreSettings');
      const alerts = await api('alertsSummary');
      const prodRows = await safeSelect('products?select=*&limit=50', []);
      const menu = prodRows.length
        ? prodRows.map((p, idx) => ({
            id: p.id ?? `prod-${idx}`,
            name: p.name || p.title || 'Producto',
            desc: p.description || p.desc || '',
            priceCents: Number(p.price_cents ?? p.priceCents ?? 0)
          }))
        : DEFAULT_MENU;

      let deliveries = [];
      if (currentUser?.id) {
        const ordRows = await safeSelect(`orders?user_id=eq.${encodeURIComponent(currentUser.id)}&select=*&order=created_at.desc&limit=20`, []);
        deliveries = ordRows.map(o => ({
          date: (o.created_at || '').slice(0, 10) || 'Hoy',
          items: Array.isArray(o.items) ? o.items : [],
          totalCents: Number(o.total_cents ?? 0),
          status: o.status === 'sent' || o.status === 'sent_to_whatsapp' ? 'sent' : 'pending'
        }));
      }

      return {
        user: currentUser,
        id: currentUser?.id ?? '',
        name: currentUser?.name || '',
        phone: currentUser?.phone || '',
        balance: Number(currentUser?.points ?? 0),
        businessName: settings.business_name || 'GRACE Snacks',
        deliveryPhone: settings.delivery_phone || '',
        storePhone: settings.delivery_phone || '',
        alertsMuted: Boolean(settings.alerts_muted),
        alerts,
        badges: alerts.badges,
        menu,
        deliveries,
        rewards: [],
        promos: [],
        levels: DEFAULT_LEVELS,
        moves: []
      };
    }

    case 'toggleAlerts': {
      const current = await api('getStoreSettings');
      const nextMuted = !Boolean(current.alerts_muted);
      const rows = await sbFrom('store_settings?id=eq.1', {
        method: 'PATCH',
        body: { alerts_muted: nextMuted }
      });
      return { alertsMuted: Boolean(rows[0]?.alerts_muted ?? nextMuted) };
    }

    case 'setDeliveryPhone': {
      if (!currentUser?.id) throw new Error('Inicia sesión como administrador');
      const phone = await sbRpc('set_delivery_phone', {
        p_admin_id: currentUser.id,
        p_phone: normalizePhone(payload.phone ?? '')
      });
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
        'password_reset_requests?status=eq.pending&select=id,user_id,phone,status,created_at&order=created_at.desc',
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
      const settings = await api('getStoreSettings');
      const targetPhone = settings.delivery_phone || '';
      const items = payload.items || [];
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
            delivery_mode: targetPhone ? 'whatsapp_assisted' : 'fallback_selector',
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
    case 'reward':
    case 'toggleReward':
    case 'promo':
    case 'togglePromo':
    case 'purchase':
    case 'void':
    case 'bonus':
    case 'redeemFor':
    case 'resetPassword':
    case 'reset':
      return { ok: true };

    case 'devRoleSwitch':
      throw new Error('Modo prueba desactivado: inicia sesión con tu cuenta real.');

    default:
      throw new Error(`Acción no soportada en api.js: ${action}`);
  }
}
