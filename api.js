const SUPABASE_URL = 'https://biksrualnwjhntzeyfvk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Gl3BcvT1vcHVGWcceHmYqQ_3KucTxOU';
const SESSION_KEY = 'grace_session_user';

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

    case 'home': {
      const settings = await api('getStoreSettings');
      return {
        user: currentUser,
        businessName: settings.business_name || 'GRACE Snacks',
        deliveryPhone: settings.delivery_phone || null,
        alertsMuted: Boolean(settings.alerts_muted)
      };
    }

    case 'getStoreSettings': {
      const rows = await sbFrom('store_settings?id=eq.1&select=business_name,delivery_phone,alerts_muted');
      return rows[0] || { business_name: 'GRACE Snacks', delivery_phone: null, alerts_muted: false };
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

    case 'createOrder': {
      if (!currentUser?.id) throw new Error('Inicia sesión para enviar el pedido');
      const settings = await api('getStoreSettings');
      const targetPhone = settings.delivery_phone || null;
      const rows = await sbFrom('orders', {
        method: 'POST',
        body: {
          user_id: currentUser.id,
          items: payload.items || [],
          total_cents: Number(payload.total_cents || 0),
          target_phone: targetPhone,
          delivery_mode: targetPhone ? 'whatsapp_assisted' : 'fallback_selector',
          status: 'sent_to_whatsapp'
        }
      });
      return { order: rows[0], delivery_phone: targetPhone };
    }

    case 'devRoleSwitch': {
      throw new Error('Modo prueba desactivado: inicia sesión con tu cuenta real.');
    }

    default:
      throw new Error(`Acción no soportada en api.js: ${action}`);
  }
}
