const SUPABASE_URL = 'https://biksrualnwjhntzeyfvk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Gl3BcvT1vcHVGWcceHmYqQ_3KucTxOU';
const SESSION_KEY = 'grace_session_user';

const DEFAULT_MENU = [
  { id: 'cookie-clasica', name: 'Galleta Clásica con Chispas', desc: 'Suave por dentro, bordes dorados', priceCents: 250 },
  { id: 'cookie-doble-choco', name: 'Doble Chocolate', desc: 'Cacao intenso y trozos de chocolate', priceCents: 300 },
  { id: 'combo-pareja', name: 'Combo 2 Galletas', desc: 'Ideal para compartir', priceCents: 450 },
  { id: 'caja-6', name: 'Caja x6 Snacks', desc: 'Surtido de la casa', priceCents: 1200 }
];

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
      const rows = await sbFrom('store_settings?id=eq.1&select=business_name,delivery_phone,alerts_muted');
      return rows[0] || { business_name: 'GRACE Snacks', delivery_phone: null, alerts_muted: false };
    }

    case 'config': {
      const patch = {};
      if (typeof payload.delivery_phone === 'string') {
        patch.delivery_phone = payload.delivery_phone.trim() || null;
      }
      if (typeof payload.deliveryPhone === 'string') {
        patch.delivery_phone = payload.deliveryPhone.trim() || null;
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
            await sbRpc('set_delivery_phone', {
              p_admin_id: currentUser.id,
              p_phone: patch.delivery_phone ?? ''
            });
          } catch {
            await sbFrom('store_settings?id=eq.1', { method: 'PATCH', body: patch });
          }
        } else {
          await sbFrom('store_settings?id=eq.1', { method: 'PATCH', body: patch });
        }
      }

      const updated = await api('getStoreSettings');
      return {
        businessName: updated.business_name || 'GRACE Snacks',
        deliveryPhone: updated.delivery_phone || null,
        alertsMuted: Boolean(updated.alerts_muted)
      };
    }

    case 'alertsSummary': {
      let pendingResets = [];
      try {
        pendingResets = await sbFrom(
          'password_reset_requests?status=eq.pending&select=id,phone,created_at&order=created_at.desc'
        );
      } catch {
        pendingResets = [];
      }

      let pendingOrders = [];
      try {
        pendingOrders = await sbFrom(
          'orders?status=eq.pending&select=id,status,created_at&order=created_at.desc'
        );
      } catch {
        pendingOrders = [];
      }

      const resetsCount = Array.isArray(pendingResets) ? pendingResets.length : 0;
      const ordersCount = Array.isArray(pendingOrders) ? pendingOrders.length : 0;
      const emptyBucket = { count: 0, alert: false, items: [] };

      return {
        pendingResets: resetsCount,
        pendingOrders: ordersCount,
        total: resetsCount + ordersCount,
        resets: pendingResets,
        orders: pendingOrders,
        Deliveries: { count: ordersCount, alert: ordersCount > 0, items: pendingOrders },
        deliveries: { count: ordersCount, alert: ordersCount > 0, items: pendingOrders },
        Resets: { count: resetsCount, alert: resetsCount > 0, items: pendingResets },
        resetsBadge: { count: resetsCount, alert: resetsCount > 0 },
        Dashboard: emptyBucket,
        Clientes: emptyBucket,
        Recompensas: emptyBucket,
        Promos: emptyBucket,
        Configuración: emptyBucket
      };
    }

    case 'adminHome':
    case 'dashboard': {
      const settings = await api('getStoreSettings');
      const alerts = await api('alertsSummary');
      return {
        user: currentUser,
        businessName: settings.business_name || 'GRACE Snacks',
        deliveryPhone: settings.delivery_phone || null,
        alertsMuted: Boolean(settings.alerts_muted),
        alerts,
        badges: alerts
      };
    }

    case 'home': {
      const settings = await api('getStoreSettings');
      const alerts = await api('alertsSummary');

      let menu = DEFAULT_MENU;
      try {
        const prodRows = await sbFrom('products?select=*&limit=50');
        if (Array.isArray(prodRows) && prodRows.length > 0) {
          menu = prodRows.map((p, idx) => ({
            id: p.id ?? `prod-${idx}`,
            name: p.name || p.title || 'Producto',
            desc: p.description || p.desc || '',
            priceCents: Number(p.price_cents ?? p.priceCents ?? 0)
          }));
        }
      } catch {
        menu = DEFAULT_MENU;
      }

      let deliveries = [];
      if (currentUser?.id) {
        try {
          const ordRows = await sbFrom(`orders?user_id=eq.${encodeURIComponent(currentUser.id)}&select=*&order=created_at.desc&limit=20`);
          if (Array.isArray(ordRows)) {
            deliveries = ordRows.map(o => ({
              date: (o.created_at || '').slice(0, 10) || 'Hoy',
              items: Array.isArray(o.items) ? o.items : [],
              totalCents: Number(o.total_cents ?? 0),
              status: o.status === 'sent_to_whatsapp' ? 'sent' : (o.status || 'pending')
            }));
          }
        } catch {
          deliveries = [];
        }
      }

      return {
        user: currentUser,
        id: currentUser?.id ?? '',
        name: currentUser?.name || '',
        phone: currentUser?.phone || '',
        balance: Number(currentUser?.points ?? 0),
        businessName: settings.business_name || 'GRACE Snacks',
        deliveryPhone: settings.delivery_phone || null,
        storePhone: settings.delivery_phone || null,
        alertsMuted: Boolean(settings.alerts_muted),
        alerts,
        badges: alerts,
        menu,
        deliveries,
        rewards: [],
        promos: [],
        levels: [],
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
        p_phone: payload.phone ?? ''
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
        throw new Error('Solicitud registrada. Aún no está activo el RPC reset_password_with_code en Supabase.');
      }
    }

    case 'listPasswordResetRequests': {
      return await sbFrom(
        'password_reset_requests?status=eq.pending&select=id,user_id,phone,status,created_at&order=created_at.desc'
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
      const targetPhone = settings.delivery_phone || null;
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
            items,
            total_cents: totalCents,
            target_phone: targetPhone,
            delivery_mode: targetPhone ? 'whatsapp_assisted' : 'fallback_selector',
            status: 'sent_to_whatsapp'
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

    case 'devRoleSwitch': {
      throw new Error('Modo prueba desactivado: inicia sesión con tu cuenta real.');
    }

    default:
      throw new Error(`Acción no soportada en api.js: ${action}`);
  }
}
