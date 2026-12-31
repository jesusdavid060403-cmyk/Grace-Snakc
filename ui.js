const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const money = c => '$' + (Number(c || 0) / 100).toFixed(2);
const card = (h, b, id = '') => `<section class="card"${id ? ` id="${id}"` : ''}><h3>${h}</h3>${b}</section>`;
const btn = (a, t, id = '', c = '') => `<button class="${c}" data-a="${a}" data-id="${id}">${t}</button>`;
const table = (h, rows) => {
  const safeRows = Array.isArray(rows) ? rows : [];
  return safeRows.length
    ? `<div class="scroll"><table><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr>${safeRows.map(r => `<tr>${(Array.isArray(r) ? r : []).map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</table></div>`
    : '<p>Sin registros.</p>';
};

function toast(t) {
  const e = $('#toast');
  if (!e) return;
  e.textContent = t;
  e.className = 'show';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { e.className = ''; }, 2800);
}

const activity = s => {
  const purchases = Array.isArray(s?.purchases) ? s.purchases : [];
  const redemptions = Array.isArray(s?.redemptions) ? s.redemptions : [];
  const moves = Array.isArray(s?.moves) ? s.moves : [];

  return (
    card('Compras', table(['Fecha', 'Importe', 'Puntos', 'Estado'], purchases.map(p => [p.date, money(p.cents), p.points, p.voided ? 'Anulada' : 'Válida']))) +
    card('Canjes', table(['Fecha', 'Recompensa', 'Puntos'], redemptions.map(r => [r.date, esc(r.name), r.cost]))) +
    card('Movimientos', table(['Fecha', 'Motivo', 'Puntos'], moves.map(m => [m.date, esc(m.reason), m.points])))
  );
};

const progress = s => {
  const lvl = s?.level || { name: 'Semilla', perk: 'Acumula puntos', min: 0 };
  const spend = Number(s?.spend || 0);
  const minLvl = Number(lvl.min || 0);
  const pct = s?.next
    ? Math.max(0, Math.min(100, ((spend - minLvl) / Math.max(1, Number(s.next.min || 0) - minLvl)) * 100))
    : 100;
  return `<p>Nivel <b>${esc(lvl.name)}</b> · ${esc(lvl.perk)}</p><div class="bar"><i style="width:${pct}%"></i></div><small>${s?.next ? `Acumula ${money(Number(s.next.min || 0) - spend)} más para ${esc(s.next.name)}` : 'Nivel máximo'}</small>`;
};

function modal(title, fields, ok) {
  const d = $('#dlg');
  if (!d) return;
  d.innerHTML = `<form><h3>${title}</h3>${fields.map(([k, label, v]) => `<label>${label}<input name="${k}" value="${esc(v)}" ${k === 'password' || k.toLowerCase().includes('pass') || k.toLowerCase().includes('code') ? 'type="password"' : ''} required></label>`).join('')}<button>Confirmar</button><button type="button" class="s">Cancelar</button></form>`;
  d.querySelector('.s').onclick = () => d.close();
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter;
    if (b) b.disabled = true;
    try {
      await ok(Object.fromEntries(new FormData(e.target)));
      d.close();
      toast('Listo ✔');
    } catch (x) {
      toast(x?.message || 'Error');
      if (b) b.disabled = false;
    }
  };
  d.showModal();
}

let activeTourCleanup = null;
function stopTour() {
  if (activeTourCleanup) { activeTourCleanup(); activeTourCleanup = null; }
}

async function waitForSelector(selector, tries = 12) {
  if (!selector) return null;
  for (let i = 0; i < tries; i++) {
    const el = document.querySelector(selector);
    if (el) return el;
    await new Promise(r => requestAnimationFrame(r));
  }
  return null;
}

async function startTour(steps, onStepEnter) {
  stopTour();
  if (!Array.isArray(steps) || !steps.length) return;
  let idx = 0;
  let closed = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'tour-backdrop';
  const box = document.createElement('div');
  box.className = 'tour-box';
  document.body.append(backdrop, box);

  const clearHighlight = () => document.querySelectorAll('.tour-target').forEach(el => el.classList.remove('tour-target'));

  const renderStep = async () => {
    if (closed) return;
    clearHighlight();
    const step = steps[idx];
    box.innerHTML = `<div class="tour-step">Asistente · Paso ${idx + 1} de ${steps.length}</div><h4>${esc(step.title)}</h4><p>Cargando vista...</p>`;
    if (onStepEnter) await onStepEnter(step, idx);
    if (closed) return;

    const target = await waitForSelector(step.selector);
    if (target) {
      target.classList.add('tour-target');
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    box.innerHTML = `
      <div class="tour-step">Asistente · Paso ${idx + 1} de ${steps.length}</div>
      <h4>${esc(step.title)}</h4>
      <p>${esc(step.body)}</p>
      <div class="tour-actions">
        <button type="button" class="s" data-tour="skip">Salir</button>
        <div>
          ${idx > 0 ? '<button type="button" class="s" data-tour="prev">Anterior</button>' : ''}
          <button type="button" class="s" data-tour="next">${idx === steps.length - 1 ? 'Finalizar' : 'Siguiente'}</button>
        </div>
      </div>`;
  };

  const onClick = async e => {
    const act = e.target.closest('[data-tour]')?.dataset.tour;
    if (!act) return;
    if (act === 'skip') return stopTour();
    if (act === 'prev' && idx > 0) { idx--; await renderStep(); }
    if (act === 'next') {
      if (idx < steps.length - 1) { idx++; await renderStep(); }
      else { stopTour(); toast('Tutorial completado ✔'); }
    }
  };

  box.addEventListener('click', onClick);
  activeTourCleanup = () => {
    closed = true;
    clearHighlight();
    box.removeEventListener('click', onClick);
    box.remove();
    backdrop.remove();
  };

  await renderStep();
}

const graceState = {
  user: null,
  tab: '',
  actions: {},
  registering: false,
  busy: false,
  tourRunning: false,
  pendingClientId: null
};

const head = right => `<header><span><b>GRACE</b> Snacks</span><div class="head-actions">${right}</div></header>`;

function openForgotPasswordModal(defaultPhone = '') {
  stopTour();
  const d = $('#dlg');
  if (!d) return;
  d.innerHTML = `<form id="reset-code-form">
    <h3>Crear nueva contraseña</h3>
    <label>Teléfono registrado<input name="phone" type="tel" value="${esc(defaultPhone)}" required></label>
    <label>Código de recuperación<input name="recoveryCode" type="password" required minlength="4"></label>
    <label>Nueva contraseña (mínimo 8)<input name="newPassword" type="password" required minlength="8"></label>
    <button type="submit">Guardar nueva contraseña</button>
    <button type="button" class="s" id="cancel-reset">Cancelar</button>
  </form>`;
  d.querySelector('#cancel-reset').onclick = () => d.close();
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter;
    if (b) b.disabled = true;
    const data = Object.fromEntries(new FormData(e.target));
    try {
      await api('resetPasswordWithCode', data);
      d.close();
      toast('Contraseña actualizada. Ya puedes iniciar sesión.');
    } catch (x) {
      toast(x?.message || 'Error');
      if (b) b.disabled = false;
    }
  };
  d.showModal();
}

function openForceChangePasswordModal() {
  stopTour();
  const d = $('#dlg');
  if (!d) return;
  d.innerHTML = `<form id="force-pass-form">
    <h3>Cambia tu contraseña</h3>
    <p><small>Entraste con una clave temporal. Crea tu nueva contraseña para continuar.</small></p>
    <label>Contraseña temporal actual<input name="currentPassword" type="password" required minlength="6"></label>
    <label>Nueva contraseña (mínimo 8)<input name="newPassword" type="password" required minlength="8"></label>
    <button type="submit">Guardar contraseña</button>
  </form>`;
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const b = e.submitter;
    if (b) b.disabled = true;
    const data = Object.fromEntries(new FormData(e.target));
    try {
      const res = await api('changePassword', data);
      graceState.user = res?.user || { ...graceState.user, mustChangePassword: false };
      d.close();
      toast('Contraseña actualizada ✔');
      await draw(false);
    } catch (x) {
      toast(x?.message || 'Error');
      if (b) b.disabled = false;
    }
  };
  d.showModal();
}

async function runRoleTour(area, currentUser) {
  const steps = Array.isArray(area?.tourSteps) ? area.tourSteps : [];
  if (!steps.length) return;
  const key = `grace-tour-seen-${currentUser.role}-${currentUser.id}`;
  if (graceState.tourRunning || sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, '1');
  graceState.tourRunning = true;
  try {
    await startTour(steps, async step => {
      if (step.tab && step.tab !== graceState.tab) {
        graceState.tab = step.tab;
        window.admin?.clear?.();
        await draw(true);
      }
    });
  } finally { graceState.tourRunning = false; }
}

function applyQrHashNavigation(currentUser) {
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
  const qrClientId = hashParams.get('client');
  if (!qrClientId) return;
  if (currentUser?.role === 'admin') {
    graceState.tab = 'Clientes';
    window.admin?.openClient?.(qrClientId);
    graceState.pendingClientId = null;
  } else {
    graceState.pendingClientId = qrClientId;
  }
}

async function draw(fromTour = false) {
  if (!fromTour) { stopTour(); graceState.tourRunning = false; }
  const app = $('#app');
  if (!app) return;
  const currentUser = graceState.user;

  if (!currentUser) {
    app.className = 'auth-view';
    app.innerHTML = head('') + `<main><form id="auth" class="card"><h2>${graceState.registering ? 'Crea tu cuenta' : 'Ingresar'}</h2>
      ${graceState.registering ? '<input name="name" placeholder="Nombre y apellido" required>' : ''}
      <input name="phone" type="tel" placeholder="Teléfono (04121234567)" required>
      <input name="password" type="password" placeholder="Contraseña (mínimo 8)" required minlength="8">
      <button>${graceState.registering ? 'Registrarme' : 'Entrar'}</button>
      ${btn('toggle', graceState.registering ? 'Ya tengo cuenta' : 'Quiero registrarme', '', 's')}
      <p><button type="button" class="link-btn" data-a="forgotPassword">¿Olvidaste tu contraseña? Crear nueva</button></p></form></main>`;

    graceState.actions = {
      toggle: () => { graceState.registering = !graceState.registering; draw(); },
      forgotPassword: () => openForgotPasswordModal($('#auth input[name="phone"]')?.value || '')
    };

    $('#auth').onsubmit = async e => {
      e.preventDefault();
      const sub = e.submitter;
      if (sub) sub.disabled = true;
      try {
        graceState.user = await api(graceState.registering ? 'register' : 'login', Object.fromEntries(new FormData(e.target)));
        graceState.tab = graceState.user.role === 'admin' ? 'Dashboard' : 'Inicio';
        if (graceState.user.role === 'admin' && graceState.pendingClientId) {
          graceState.tab = 'Clientes';
          window.admin?.openClient?.(graceState.pendingClientId);
          graceState.pendingClientId = null;
        }
        await draw(false);
        if (graceState.user.mustChangePassword) openForceChangePasswordModal();
      } catch (x) {
        toast(x?.message || 'Error al iniciar sesión');
        if (sub) sub.disabled = false;
      }
    };
    return;
  }

  const area = currentUser.role === 'admin' ? window.admin : window.client;
  const tabs = Array.isArray(area?.tabs) ? area.tabs : ['Inicio'];
  if (!tabs.includes(graceState.tab)) {
    graceState.tab = currentUser.role === 'admin' ? 'Dashboard' : 'Inicio';
  }

  let v = null;
  if (typeof area?.view === 'function') {
    v = await area.view(graceState.tab, () => draw(fromTour));
  }
  const viewObj = v && typeof v === 'object' ? v : {};
  const badges = viewObj.badges && typeof viewObj.badges === 'object' ? viewObj.badges : {};
  const muted = Boolean(viewObj.alertsMuted);

  const navHtml = tabs.map(t => {
    const b = !muted && badges[t];
    const pill = b && Number(b.count) > 0
      ? `<span class="nav-badge ${b.alert ? 'alert' : ''}">${esc(b.count)}</span>`
      : '';
    return `<button class="${t === graceState.tab ? 'on' : 's'}" data-a="tab" data-id="${esc(t)}">${esc(t)}${pill}</button>`;
  }).join('');

  const muteBtn = currentUser.role === 'admin'
    ? btn('toggleAlerts', muted ? 'Activar alertas' : 'Silenciar alertas', '', 's')
    : '';
  app.className = currentUser.role;

  const mainContent = typeof viewObj.html === 'string' ? viewObj.html : '<div id="view"></div>';
  app.innerHTML = head(muteBtn + btn('logout', 'Salir', '', 's')) + `<nav>${navHtml}</nav><main>${mainContent}</main>`;

  graceState.actions = {
    ...(viewObj.actions && typeof viewObj.actions === 'object' ? viewObj.actions : {}),
    toggleAlerts: async () => {
      const r = await api('toggleAlerts');
      toast(r?.alertsMuted ? 'Alertas silenciadas' : 'Alertas activadas');
      await draw(true);
    },
    tab: async t => {
      graceState.tab = t;
      window.admin?.clear?.();
      await draw(false);
    },
    logout: async () => {
      window.client?.clearCart?.();
      try { await api('logout'); } catch {}
      graceState.user = null;
      graceState.tab = '';
      location.reload();
    }
  };

  if (typeof viewObj.bind === 'function') {
    viewObj.bind();
  } else if (currentUser.role === 'client') {
    const host = app.querySelector('#view') || app.querySelector('main');
    if (typeof window.client?.render === 'function') {
      await window.client.render(host);
    }
  }

  if (currentUser.mustChangePassword) {
    openForceChangePasswordModal();
    return;
  }

  if (!fromTour) queueMicrotask(() => runRoleTour(area, currentUser));
}

async function start() {
  try {
    graceState.user = await api('me');
    graceState.tab = graceState.user?.role === 'admin' ? 'Dashboard' : 'Inicio';
  } catch {
    graceState.user = null;
  }
  applyQrHashNavigation(graceState.user);
  await draw(false);
}

window.addEventListener('hashchange', async () => {
  applyQrHashNavigation(graceState.user);
  if (graceState.user) await draw(false);
});

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]');
  if (!b || graceState.busy) return;
  const act = b.dataset.a;
  const handler = graceState.actions?.[act];
  if (typeof handler !== 'function') return;
  e.preventDefault();
  graceState.busy = true;
  b.disabled = true;
  try {
    await handler(b.dataset.id);
  } catch (x) {
    toast(x?.message || 'Error');
  } finally {
    graceState.busy = false;
    b.disabled = false;
  }
});

window.addEventListener('error', e => {
  const app = $('#app');
  if (app && !app.innerHTML.trim()) {
    app.innerHTML = `<main class="card"><h3>Error al cargar</h3><p>${esc(e.message || 'Revisa la consola')}</p></main>`;
  }
});

window.ui = { start, draw, toast, modal };
start();
